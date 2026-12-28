-- الملتقى، المرحلة الثانية: الرد على رسالة، الإشارة بالاسم، من قرأها، المتواجدون ومن يكتب،
-- المرفقات (صور، ملفات، صوت، فيديو)، بطاقات الاجتماع والاستبيان والتهنئة، وصلاحيات المعلم بإعدادات لكل ملتقى.

-- ===== إعدادات جديدة =====
alter table public.forums add column if not exists teachers_obey_mode boolean not null default true;  -- المعلم يخضع للوضع والإبطاء مثل الطالب
alter table public.forums add column if not exists teachers_cards boolean not null default false;     -- المعلم ينشر إعلانات وتهنئة واجتماعات واستبيانات
alter table public.forums add column if not exists teachers_attach boolean not null default false;    -- المعلم يرسل مرفقات
alter table public.forums add column if not exists max_file_mb int not null default 10 check (max_file_mb between 1 and 50);

-- ===== أعمدة الرسالة =====
alter table public.forum_posts add column if not exists reply_to uuid references public.forum_posts(id) on delete set null;
alter table public.forum_posts add column if not exists reply_snip jsonb;            -- {a: الكاتب, b: مقتطف, k: النوع}
alter table public.forum_posts add column if not exists mentions uuid[] not null default '{}';
alter table public.forum_posts add column if not exists attachments jsonb not null default '[]';  -- [{path,name,size,type}]
alter table public.forum_posts add column if not exists meta jsonb not null default '{}';
alter table public.forum_posts drop constraint if exists forum_posts_kind_check;
alter table public.forum_posts add constraint forum_posts_kind_check check (kind in ('msg', 'announce', 'congrats', 'meeting', 'poll'));
create index if not exists forum_posts_mentions on public.forum_posts using gin (mentions);
alter table public.forum_deleted add column if not exists attachments jsonb;

create table if not exists public.forum_poll_votes (
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  choice int[] not null,
  at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.forum_poll_votes enable row level security;
revoke all on public.forum_poll_votes from anon, authenticated;  -- القراءة عبر forum_poll_results فقط (الاستبيان المجهول لا تُكشف أصواته)

-- uuid آمن من نص (مسار الملف، اسم القناة)
create or replace function public.forum_uuid(t text)
returns uuid language plpgsql immutable set search_path to '' as $$
begin return t::uuid; exception when others then return null; end $$;

-- ماذا يستطيع المستخدم الحالي في هذا الملتقى؟ write: يكتب الآن، cards: البطاقات، attach: المرفقات، links: الروابط
create or replace function public.forum_caps(p_forum uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare r text := public.forum_role(p_forum); f public.forums; closed boolean;
begin
  if r is null then return null; end if;
  select * into f from public.forums where id = p_forum;
  closed := f.mode = 'closed' and (f.closed_until is null or f.closed_until > now());
  return jsonb_build_object('role', r,
    'cards', r = 'mod' or (r = 'teacher' and f.teachers_cards),
    'attach', r = 'mod' or (r = 'teacher' and f.teachers_attach),
    'links', r = 'mod' or (r = 'teacher' and f.teachers_links) or (r = 'student' and f.students_links),
    'obey', r = 'student' or (r = 'teacher' and f.teachers_obey_mode),
    'closed', closed);
end $$;

-- ===== فحص النص =====
create or replace function public.forum_check_text(f public.forums, p_role text, p_body text, p_allow_empty boolean)
returns text language plpgsql stable set search_path to '' as $$
declare b text := btrim(coalesce(p_body, '')); w text; lim int := (case when p_role = 'mod' then 5000 else f.max_len end);
begin
  if b = '' and not p_allow_empty then raise exception 'اكتب الرسالة'; end if;
  if length(b) > lim then raise exception 'الرسالة أطول من المسموح (% حرف)', lim; end if;
  if (p_role = 'student' and not f.students_links) or (p_role = 'teacher' and not f.teachers_links) then
    if regexp_replace(b, '[^\s@]+@[^\s@]+', '', 'g') ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|sa|io|me|ly|info|co|app|link|xyz|edu|gov)(/|\M))' then
      raise exception 'لا يُسمح بالروابط في الملتقى'; end if;
  end if;
  if p_role <> 'mod' then
    foreach w in array f.banned_words loop
      if w <> '' and position(lower(w) in lower(b)) > 0 then raise exception 'رسالتك فيها كلمة غير مسموحة في الملتقى'; end if;
    end loop;
  end if;
  return b;
end $$;

-- ===== إرسال رسالة بكل أنواعها =====
-- p: {body, kind, reply_to, mentions[], attachments[{path,name,type}], meta, pin}
create or replace function public.forum_send(p_forum uuid, p jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare r text := public.forum_role(p_forum); c jsonb; f public.forums; b text; nm text; last_at timestamptz; n int; pid uuid; m public.forum_mutes; wait int;
  k text := coalesce(nullif(p->>'kind', ''), 'msg'); rt public.forum_posts; snip jsonb; ments uuid[]; atts jsonb := '[]'; a jsonb; o_name text; o_meta jsonb; meta jsonb := '{}'; opts jsonb;
begin
  if r is null then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  if r = 'viewer' then raise exception 'صلاحيتك في الملتقيات مشاهدة فقط'; end if;
  if k not in ('msg', 'announce', 'congrats', 'meeting', 'poll') then raise exception 'نوع رسالة غير صحيح'; end if;
  select * into f from public.forums where id = p_forum;
  c := public.forum_caps(p_forum);
  if k <> 'msg' and not (c->>'cards')::boolean then raise exception 'ليس لك نشر هذا النوع في الملتقى'; end if;
  if jsonb_array_length(coalesce(p->'attachments', '[]')) > 0 and not (c->>'attach')::boolean then raise exception 'لا يُسمح لك بالمرفقات في الملتقى'; end if;
  if r <> 'mod' then
    if not f.active then raise exception 'الملتقى موقوف'; end if;
    select * into m from public.forum_mutes where forum_id = p_forum and user_id = auth.uid();
    if m.user_id is not null and (m.until is null or m.until > now()) then
      raise exception 'لا تستطيع الكتابة في الملتقى%', case when m.until is null then '' else ' حتى ' || to_char(m.until at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || ' بتوقيت مكة' end; end if;
  end if;
  if (c->>'obey')::boolean then
    if f.mode = 'announce' then raise exception 'الملتقى الآن للإعلانات فقط'; end if;
    if (c->>'closed')::boolean then
      raise exception 'الملتقى مغلق%', case when f.closed_until is null then '' else ' حتى ' || to_char(f.closed_until at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || ' بتوقيت مكة' end; end if;
    perform pg_advisory_xact_lock(hashtextextended('forum-post:' || p_forum || ':' || auth.uid(), 0));
    if f.slow_seconds > 0 then
      select max(created_at) into last_at from public.forum_posts where forum_id = p_forum and author_id = auth.uid();
      if last_at is not null and last_at > now() - make_interval(secs => f.slow_seconds) then
        wait := ceil(extract(epoch from (last_at + make_interval(secs => f.slow_seconds) - now())))::int;
        raise exception 'تستطيع الإرسال بعد %', case when wait >= 60 then ceil(wait / 60.0)::int || ' دقيقة' else wait || ' ثانية' end; end if;
    end if;
    if f.daily_limit is not null then
      select count(*) into n from public.forum_posts where forum_id = p_forum and author_id = auth.uid()
        and created_at >= ((now() at time zone 'Asia/Riyadh')::date)::timestamp at time zone 'Asia/Riyadh';
      if n >= f.daily_limit then raise exception 'وصلت حد الرسائل اليومي في الملتقى (%)', f.daily_limit; end if;
    end if;
  end if;
  if r = 'student' and nullif(btrim(coalesce(f.rules, '')), '') is not null
     and not exists (select 1 from public.forum_reads where forum_id = p_forum and user_id = auth.uid() and rules_version >= f.rules_version) then
    raise exception 'وافق على قواعد الملتقى أولًا'; end if;

  -- المرفقات: ملفات رُفعت فعلًا في مجلد هذا الملتقى
  for a in select * from jsonb_array_elements(coalesce(p->'attachments', '[]')) loop
    o_name := null; o_meta := null;
    select o.name, o.metadata into o_name, o_meta from storage.objects o where o.bucket_id = 'forum' and o.name = a->>'path';
    if o_name is null or split_part(o_name, '/', 1) <> p_forum::text then raise exception 'مرفق غير صالح'; end if;
    if coalesce((o_meta->>'size')::bigint, 0) > f.max_file_mb::bigint * 1048576 then raise exception 'حجم الملف أكبر من المسموح (% ميجابايت)', f.max_file_mb; end if;
    atts := atts || jsonb_build_object('path', o_name, 'name', left(coalesce(nullif(a->>'name', ''), split_part(o_name, '/', 2)), 150),
      'size', coalesce((o_meta->>'size')::bigint, 0), 'type', coalesce(o_meta->>'mimetype', a->>'type', 'application/octet-stream'),
      'dur', case when a ? 'dur' then (a->>'dur')::numeric end);
  end loop;
  if jsonb_array_length(atts) > 10 then raise exception 'عشرة مرفقات على الأكثر في الرسالة'; end if;

  -- بطاقات
  if k = 'meeting' then
    if nullif(btrim(coalesce(p->'meta'->>'title', '')), '') is null or nullif(p->'meta'->>'at', '') is null then raise exception 'اكتب عنوان الاجتماع وموعده'; end if;
    if coalesce(p->'meta'->>'url', '') <> '' and (p->'meta'->>'url') !~* '^https?://' then raise exception 'رابط الاجتماع يبدأ بـ https://'; end if;
    meta := jsonb_build_object('title', left(btrim(p->'meta'->>'title'), 150), 'at', (p->'meta'->>'at')::timestamptz, 'url', nullif(btrim(coalesce(p->'meta'->>'url', '')), ''),
      'mins', coalesce(nullif(p->'meta'->>'mins', '')::int, 60));
  elsif k = 'poll' then
    opts := (select coalesce(jsonb_agg(left(btrim(o), 150)), '[]') from jsonb_array_elements_text(coalesce(p->'meta'->'options', '[]')) o where btrim(o) <> '');
    if nullif(btrim(coalesce(p->'meta'->>'q', '')), '') is null then raise exception 'اكتب سؤال الاستبيان'; end if;
    if jsonb_array_length(opts) < 2 or jsonb_array_length(opts) > 12 then raise exception 'الاستبيان من خيارين إلى 12 خيارًا'; end if;
    meta := jsonb_build_object('q', left(btrim(p->'meta'->>'q'), 300), 'options', opts, 'multi', coalesce((p->'meta'->>'multi')::boolean, false),
      'anon', coalesce((p->'meta'->>'anon')::boolean, false), 'results', case when p->'meta'->>'results' in ('all', 'voters', 'mods') then p->'meta'->>'results' else 'voters' end,
      'closes_at', nullif(p->'meta'->>'closes_at', '')::timestamptz);
  elsif k = 'congrats' then
    if nullif(btrim(coalesce(p->'meta'->>'to_name', '')), '') is null then raise exception 'اختر من تهنّئه'; end if;
    meta := jsonb_build_object('to_name', left(btrim(p->'meta'->>'to_name'), 120), 'to_id', public.forum_uuid(p->'meta'->>'to_id'));
  end if;

  b := public.forum_check_text(f, r, p->>'body', jsonb_array_length(atts) > 0 or k in ('meeting', 'poll', 'congrats'));

  -- الرد
  if nullif(p->>'reply_to', '') is not null then
    select * into rt from public.forum_posts where id = public.forum_uuid(p->>'reply_to');
    if rt.id is null or rt.forum_id <> p_forum then raise exception 'الرسالة التي ترد عليها غير موجودة'; end if;
    snip := jsonb_build_object('a', rt.author_name, 'k', rt.kind,
      'b', case when rt.deleted_at is not null then '' else left(coalesce(nullif(rt.body, ''), rt.meta->>'title', rt.meta->>'q', case when jsonb_array_length(rt.attachments) > 0 then '📎 مرفق' end, ''), 140) end);
  end if;

  -- الإشارات: أعضاء حقيقيون فقط
  ments := array(select distinct x from (select public.forum_uuid(e) x from jsonb_array_elements_text(coalesce(p->'mentions', '[]')) e) s
    where x is not null and x <> auth.uid() and x in (select pp.user_id from public.forum_people(p_forum) pp) limit 30);
  if k = 'congrats' and meta->>'to_id' is not null then ments := array(select distinct unnest(ments || (meta->>'to_id')::uuid)); end if;

  select name into nm from public.users where id = auth.uid();
  insert into public.forum_posts (forum_id, author_id, author_name, author_kind, kind, body, reply_to, reply_snip, mentions, attachments, meta, pinned)
  values (p_forum, auth.uid(), coalesce(nm, '—'), case when r = 'mod' then 'mod' else r end, k, b, rt.id, snip, ments, atts, meta,
    coalesce((p->>'pin')::boolean, false) and (r = 'mod'))
  returning id into pid;
  insert into public.forum_reads (forum_id, user_id, last_read_at) values (p_forum, auth.uid(), now())
    on conflict (forum_id, user_id) do update set last_read_at = now();
  return pid;
end $$;

-- الإرسال القديم يمر عبر الجديد
create or replace function public.forum_post(p_forum uuid, p_body text, p_announce boolean default false)
returns uuid language sql security definer set search_path to '' as $$
  select public.forum_send(p_forum, jsonb_build_object('body', p_body, 'kind', case when p_announce then 'announce' else 'msg' end))
$$;

-- التعديل بقواعد النص الجديدة (المرفقات لا تُعدَّل)
create or replace function public.forum_edit(p_post uuid, p_body text)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; f public.forums; r text;
begin
  select * into p from public.forum_posts where id = p_post for update;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  r := public.forum_role(p.forum_id);
  if r is null or p.author_id is distinct from auth.uid() then raise exception 'تعدّل رسائلك فقط'; end if;
  if r <> 'mod' and p.created_at < now() - interval '15 minutes' then raise exception 'انتهت مدة التعديل (15 دقيقة)'; end if;
  if p.kind = 'poll' then raise exception 'الاستبيان لا يُعدَّل'; end if;
  select * into f from public.forums where id = p.forum_id;
  update public.forum_posts set body = public.forum_check_text(f, r, p_body, jsonb_array_length(p.attachments) > 0 or p.kind in ('meeting', 'congrats')), edited_at = now() where id = p_post;
end $$;

drop function if exists public.forum_delete(uuid);
-- الحذف يحفظ المرفقات في سجل المحذوفات (الملفات نفسها تحذفها الواجهة من التخزين)
create or replace function public.forum_delete(p_post uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; r text;
begin
  select * into p from public.forum_posts where id = p_post for update;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  r := public.forum_role(p.forum_id);
  if not (r = 'mod' or (r is not null and p.author_id = auth.uid())) then raise exception 'لا تستطيع حذف هذه الرسالة'; end if;
  insert into public.forum_deleted (post_id, forum_id, body, deleted_by, by_owner, attachments)
  values (p.id, p.forum_id, coalesce(nullif(p.body, ''), p.meta->>'title', p.meta->>'q', ''), auth.uid(), p.author_id = auth.uid(), nullif(p.attachments, '[]'))
    on conflict (post_id) do nothing;
  update public.forum_posts set body = '', deleted_at = now(), deleted_by = auth.uid(), pinned = false, reacts = '{}', attachments = '[]', meta = '{}' where id = p_post;
  update public.forum_reports set resolved_at = coalesce(resolved_at, now()), resolved_by = coalesce(resolved_by, auth.uid()), action = coalesce(action, 'deleted') where post_id = p_post;
  return coalesce(p.attachments, '[]');
end $$;

-- ===== الاستبيان =====
create or replace function public.forum_poll_results(p_post uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare p public.forum_posts; r text; mine int[]; cnt jsonb; tot int; show boolean; closed boolean; voters jsonb;
begin
  select * into p from public.forum_posts where id = p_post;
  if p.id is null or p.kind <> 'poll' or p.deleted_at is not null then return null; end if;
  r := public.forum_role(p.forum_id);
  if r is null then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  select choice into mine from public.forum_poll_votes where post_id = p_post and user_id = auth.uid();
  closed := (p.meta->>'closes_at') is not null and (p.meta->>'closes_at')::timestamptz <= now();
  show := r in ('mod', 'viewer') or p.author_id = auth.uid()
    or (p.meta->>'results' = 'all') or (p.meta->>'results' = 'voters' and (mine is not null or closed));
  select count(*) into tot from public.forum_poll_votes where post_id = p_post;
  if show then
    select jsonb_agg((select count(*) from public.forum_poll_votes v where v.post_id = p_post and i - 1 = any (v.choice)) order by i) into cnt
      from generate_series(1, jsonb_array_length(p.meta->'options')) i;
    if not coalesce((p.meta->>'anon')::boolean, false) and (r in ('mod', 'viewer') or p.author_id = auth.uid() or p.meta->>'results' = 'all') then
      select coalesce(jsonb_agg(jsonb_build_object('n', u.name, 'c', v.choice) order by v.at), '[]') into voters
        from public.forum_poll_votes v join public.users u on u.id = v.user_id where v.post_id = p_post;
    end if;
  end if;
  return jsonb_build_object('total', tot, 'mine', to_jsonb(mine), 'counts', cnt, 'voters', voters, 'closed', closed, 'show', show);
end $$;

create or replace function public.forum_vote(p_post uuid, p_choice int[])
returns jsonb language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; r text; n int; ch int[];
begin
  select * into p from public.forum_posts where id = p_post;
  if p.id is null or p.kind <> 'poll' or p.deleted_at is not null then raise exception 'الاستبيان غير موجود'; end if;
  r := public.forum_role(p.forum_id);
  if r is null or r = 'viewer' then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  if (p.meta->>'closes_at') is not null and (p.meta->>'closes_at')::timestamptz <= now() then raise exception 'أُغلق الاستبيان'; end if;
  n := jsonb_array_length(p.meta->'options');
  ch := array(select distinct x from unnest(coalesce(p_choice, '{}')) x where x between 0 and n - 1 order by 1);
  if cardinality(ch) = 0 then delete from public.forum_poll_votes where post_id = p_post and user_id = auth.uid();
  else
    if cardinality(ch) > 1 and not coalesce((p.meta->>'multi')::boolean, false) then raise exception 'اختر خيارًا واحدًا'; end if;
    insert into public.forum_poll_votes (post_id, user_id, choice) values (p_post, auth.uid(), ch)
      on conflict (post_id, user_id) do update set choice = excluded.choice, at = now();
  end if;
  return public.forum_poll_results(p_post);
end $$;

-- ===== من قرأها (للمشرفين) =====
create or replace function public.forum_post_readers(p_post uuid)
returns table(user_id uuid, name text, kind text, read_at timestamptz)
language plpgsql stable security definer set search_path to '' as $$
declare p public.forum_posts;
begin
  select * into p from public.forum_posts where id = p_post;
  if p.id is null then raise exception 'الرسالة غير موجودة'; end if;
  if public.forum_role(p.forum_id) not in ('mod', 'viewer') then raise exception 'للمشرفين فقط'; end if;
  return query select m.user_id, m.name, m.kind, case when rd.last_read_at >= p.created_at then rd.last_read_at end
    from public.forum_member_list(p.forum_id) m left join public.forum_reads rd on rd.forum_id = p.forum_id and rd.user_id = m.user_id
    where m.user_id is distinct from p.author_id
    order by (rd.last_read_at >= p.created_at) desc nulls last, m.name;
end $$;

-- ===== أسماء الأعضاء للإشارة بـ@ (الاسم فقط) =====
create or replace function public.forum_people(p_forum uuid)
returns table(user_id uuid, name text, kind text)
language plpgsql stable security definer set search_path to '' as $$
declare f public.forums;
begin
  if public.forum_role(p_forum) is null then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  select * into f from public.forums where id = p_forum;
  return query
  select u.id, u.name, 'mod'::text from public.users u where u.role = 'admin' and u.is_active is not false
  union
  select distinct u.id, u.name, 'mod'::text from public.forum_posts p join public.users u on u.id = p.author_id where p.forum_id = p_forum and p.author_kind = 'mod' and u.role = 'staff'
  union
  select u.id, u.name, 'student'::text from public.students s join public.users u on u.id = s.user_id
    join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
    where s.status = 'active' and not coalesce(s.is_archived, false) and pa.start_date <= (now() at time zone 'Asia/Riyadh')::date
      and (f.plan_ids is null or pa.plan_id = any (f.plan_ids))
  union
  select distinct u.id, u.name, 'teacher'::text from public.teachers t join public.users u on u.id = t.user_id
    join public.students s on s.teacher_id = t.id join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
    where f.teachers_in and not coalesce(t.is_archived, false) and s.status = 'active' and not coalesce(s.is_archived, false)
      and (f.plan_ids is null or pa.plan_id = any (f.plan_ids));
end $$;

-- مساحة التخزين المستخدمة للمرفقات
create or replace function public.forum_storage_used()
returns jsonb language sql stable security definer set search_path to '' as $$
  select case when public.get_current_user_role() = 'admin' or public.has_perm('forums', 'edit') then
    jsonb_build_object('forum', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'forum'),
                       'all', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects)) end
$$;

-- ===== قائمة الملتقيات: الإعدادات الجديدة وعدد الإشارات غير المقروءة =====
drop function if exists public.forum_unread_total();
drop function if exists public.forum_list();
create function public.forum_list()
returns table(id uuid, name text, description text, rules text, rules_version int, plan_ids uuid[], active boolean, teachers_in boolean, teachers_links boolean,
  mode text, closed_until timestamptz, slow_seconds int, daily_limit int, max_len int, students_links boolean, hide_after_days int, banned_words text[],
  my_role text, unread int, last_at timestamptz, rules_ok boolean, muted_until timestamptz, muted boolean, open_reports int,
  teachers_obey_mode boolean, teachers_cards boolean, teachers_attach boolean, max_file_mb int, caps jsonb, mentions_unread int)
language sql stable security definer set search_path to '' as $$
  select f.id, f.name, f.description, f.rules, f.rules_version, f.plan_ids, f.active, f.teachers_in, f.teachers_links,
    f.mode, f.closed_until, f.slow_seconds, f.daily_limit, f.max_len, f.students_links, f.hide_after_days,
    case when x.r in ('mod', 'viewer') then f.banned_words else '{}'::text[] end,
    x.r,
    (select count(*)::int from public.forum_posts p where p.forum_id = f.id and p.deleted_at is null and p.author_id is distinct from auth.uid()
       and p.created_at > coalesce(rd.last_read_at, '-infinity') and public.forum_post_visible(f.id, p.created_at, p.pinned)),
    (select max(p.created_at) from public.forum_posts p where p.forum_id = f.id and p.deleted_at is null),
    coalesce(nullif(btrim(coalesce(f.rules, '')), '') is null or rd.rules_version >= f.rules_version, false),
    m.until, m.user_id is not null and (m.until is null or m.until > now()),
    case when x.r = 'mod' then (select count(*)::int from public.forum_reports r where r.forum_id = f.id and r.resolved_at is null) end,
    f.teachers_obey_mode, f.teachers_cards, f.teachers_attach, f.max_file_mb, public.forum_caps(f.id),
    (select count(*)::int from public.forum_posts p where p.forum_id = f.id and p.deleted_at is null and auth.uid() = any (p.mentions)
       and p.created_at > coalesce(rd.last_read_at, '-infinity'))
  from public.forums f
  cross join lateral (select public.forum_role(f.id) r) x
  left join public.forum_reads rd on rd.forum_id = f.id and rd.user_id = auth.uid()
  left join public.forum_mutes m on m.forum_id = f.id and m.user_id = auth.uid()
  where x.r is not null
  order by f.sort, f.created_at
$$;
create function public.forum_unread_total()
returns int language sql stable security definer set search_path to '' as $$
  select coalesce(sum(unread), 0)::int from public.forum_list()
$$;

-- ===== حفظ الإعدادات الجديدة (forum_save يحفظ الأساسية ثم هذه) =====
create or replace function public.forum_save2(p jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare fid uuid;
begin
  fid := public.forum_save(p);
  update public.forums set teachers_obey_mode = coalesce((p->>'teachers_obey_mode')::boolean, true), teachers_cards = coalesce((p->>'teachers_cards')::boolean, false),
    teachers_attach = coalesce((p->>'teachers_attach')::boolean, false), max_file_mb = least(50, greatest(1, coalesce((p->>'max_file_mb')::int, 10)))
  where id = fid;
  return fid;
end $$;

-- ===== مخزن المرفقات: خاص، يُقرأ بروابط مؤقتة لأعضاء الملتقى فقط =====
insert into storage.buckets (id, name, public, file_size_limit)
values ('forum', 'forum', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

create policy forum_files_select on storage.objects for select to authenticated
  using (bucket_id = 'forum' and public.forum_role(public.forum_uuid(split_part(name, '/', 1))) is not null);
create policy forum_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'forum' and coalesce((public.forum_caps(public.forum_uuid(split_part(name, '/', 1)))->>'attach')::boolean, false));
create policy forum_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'forum' and (owner_id = auth.uid()::text or public.forum_role(public.forum_uuid(split_part(name, '/', 1))) = 'mod'));

-- ===== القناة اللحظية الخاصة: المتواجدون ومن يكتب، لأعضاء الملتقى فقط =====
create policy forum_rt_read on realtime.messages for select to authenticated
  using (realtime.topic() like 'forum:%' and public.forum_role(public.forum_uuid(substr(realtime.topic(), 7))) is not null);
create policy forum_rt_write on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'forum:%' and public.forum_role(public.forum_uuid(substr(realtime.topic(), 7))) is not null);

-- ===== الصلاحيات =====
do $g$
declare fn text;
begin
  foreach fn in array array['forum_caps(uuid)', 'forum_send(uuid,jsonb)', 'forum_poll_results(uuid)', 'forum_vote(uuid,int[])', 'forum_post_readers(uuid)',
    'forum_people(uuid)', 'forum_storage_used()', 'forum_list()', 'forum_unread_total()', 'forum_save2(jsonb)', 'forum_delete(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
  execute 'revoke all on function public.forum_check_text(public.forums,text,text,boolean) from public, anon, authenticated';
  execute 'grant execute on function public.forum_uuid(text) to authenticated';
end $g$;
