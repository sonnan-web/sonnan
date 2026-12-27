-- «الملتقى»: مساحة نقاش لطلاب خطة أو أكثر داخل المنصة (المرحلة الأولى)
-- العضوية تُحسب تلقائيًا: طالب منتظم خطته الحالية من خطط الملتقى وقد بدأت. لا قوائم يدوية.
-- الكتابة كلها عبر دوال تتحقق من الوضع والإبطاء والحد اليومي والروابط والكلمات الممنوعة؛ لا كتابة مباشرة في الجداول.
-- بلا إشعارات: رقم غير المقروء فقط.

create table if not exists public.forums (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'الملتقى',
  description text,
  rules text,
  rules_version int not null default 0,
  plan_ids uuid[],                      -- null = كل الخطط
  active boolean not null default true,
  teachers_in boolean not null default false,
  teachers_links boolean not null default false,
  mode text not null default 'open' check (mode in ('open', 'announce', 'closed')),
  closed_until timestamptz,             -- مع closed: يُفتح وحده بعده
  slow_seconds int not null default 0 check (slow_seconds >= 0),
  daily_limit int check (daily_limit is null or daily_limit > 0),
  max_len int not null default 1000 check (max_len between 50 and 5000),
  students_links boolean not null default false,
  hide_after_days int check (hide_after_days is null or hide_after_days > 0),
  banned_words text[] not null default '{}',
  sort int not null default 100,
  created_at timestamptz not null default now(),
  created_by uuid references public.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.users(id)
);

create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  forum_id uuid not null references public.forums(id) on delete cascade,
  author_id uuid references public.users(id) on delete set null,
  author_name text not null,            -- يبقى الاسم كما هو ولو خرج الطالب
  author_kind text not null check (author_kind in ('mod', 'teacher', 'student')),
  kind text not null default 'msg' check (kind in ('msg', 'announce')),
  body text not null default '',
  pinned boolean not null default false,
  reacts jsonb not null default '{}',
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid references public.users(id)
);
create index if not exists forum_posts_forum_at on public.forum_posts (forum_id, created_at desc);
create index if not exists forum_posts_author on public.forum_posts (forum_id, author_id, created_at desc);

-- نص الرسالة المحذوفة يُحفظ هنا للمشرفين فقط
create table if not exists public.forum_deleted (
  post_id uuid primary key references public.forum_posts(id) on delete cascade,
  forum_id uuid not null references public.forums(id) on delete cascade,
  body text not null,
  deleted_by uuid references public.users(id),
  by_owner boolean not null default false,
  deleted_at timestamptz not null default now()
);

create table if not exists public.forum_mutes (
  forum_id uuid not null references public.forums(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  until timestamptz,                    -- null = دائم
  reason text,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  primary key (forum_id, user_id)
);

create table if not exists public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  forum_id uuid not null references public.forums(id) on delete cascade,
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  reporter_id uuid not null references public.users(id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.users(id),
  action text,
  unique (post_id, reporter_id)
);

create table if not exists public.forum_reads (
  forum_id uuid not null references public.forums(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  rules_version int not null default 0,
  primary key (forum_id, user_id)
);

-- ===== العضوية: دور المستخدم الحالي في الملتقى =====
-- mod: المشرف وأعضاء الإدارة بصلاحية تعديل · viewer: عضو إدارة بصلاحية مشاهدة · teacher · student · null: لا يدخل
create or replace function public.forum_role(p_forum uuid)
returns text language plpgsql stable security definer set search_path to '' as $$
declare f public.forums; u public.users;
begin
  select * into f from public.forums where id = p_forum;
  if f.id is null then return null; end if;
  select * into u from public.users where id = auth.uid();
  if u.id is null or u.is_active is false then return null; end if;
  if u.role = 'admin' then return 'mod'; end if;
  if u.role = 'staff' then
    if not public.has_perm('forums', 'view') then return null; end if;
    if not (public.staff_scope_all() or (f.plan_ids is not null and f.plan_ids <@ public.staff_scope_plans())) then return null; end if;
    return case when public.has_perm('forums', 'edit') then 'mod' else 'viewer' end;
  end if;
  if not f.active then return null; end if;
  if u.role = 'teacher' then
    if f.teachers_in and exists (select 1 from public.teachers t join public.students s on s.teacher_id = t.id
        join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
        where t.user_id = u.id and not coalesce(t.is_archived, false) and s.status = 'active' and not coalesce(s.is_archived, false)
          and (f.plan_ids is null or pa.plan_id = any (f.plan_ids))) then return 'teacher'; end if;
    return null;
  end if;
  if u.role = 'student' and exists (select 1 from public.students s join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
      where s.user_id = u.id and s.status = 'active' and not coalesce(s.is_archived, false)
        and pa.start_date <= (now() at time zone 'Asia/Riyadh')::date
        and (f.plan_ids is null or pa.plan_id = any (f.plan_ids))) then return 'student'; end if;
  return null;
end $$;

-- هل يرى المستخدم الحالي هذه الرسالة؟ (القديم يختفي عن الطلاب والمعلمين بعد المدة، إلا المثبت)
create or replace function public.forum_post_visible(p_forum uuid, p_at timestamptz, p_pinned boolean)
returns boolean language sql stable security definer set search_path to '' as $$
  select case public.forum_role(p_forum)
    when 'mod' then true when 'viewer' then true
    when 'teacher' then (select f.hide_after_days is null or p_pinned or p_at > now() - make_interval(days => f.hide_after_days) from public.forums f where f.id = p_forum)
    when 'student' then (select f.hide_after_days is null or p_pinned or p_at > now() - make_interval(days => f.hide_after_days) from public.forums f where f.id = p_forum)
    else false end
$$;

-- الطلاب أعضاء الملتقى (للمشرفين: العدد والكتم)
create or replace function public.forum_member_list(p_forum uuid)
returns table(user_id uuid, name text, kind text, plan_name text, muted_until timestamptz, muted boolean)
language plpgsql stable security definer set search_path to '' as $$
declare f public.forums;
begin
  if public.forum_role(p_forum) not in ('mod', 'viewer') then raise exception 'للمشرفين فقط'; end if;
  select * into f from public.forums where id = p_forum;
  return query
  select u.id, u.name, 'student'::text, pp.name, m.until, m.user_id is not null and (m.until is null or m.until > now())
  from public.students s join public.users u on u.id = s.user_id
  join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
  join public.program_plans pp on pp.id = pa.plan_id
  left join public.forum_mutes m on m.forum_id = f.id and m.user_id = u.id
  where s.status = 'active' and not coalesce(s.is_archived, false) and pa.start_date <= (now() at time zone 'Asia/Riyadh')::date
    and (f.plan_ids is null or pa.plan_id = any (f.plan_ids))
  union all
  select distinct u.id, u.name, 'teacher'::text, null::text, m.until, m.user_id is not null and (m.until is null or m.until > now())
  from public.teachers t join public.users u on u.id = t.user_id
  join public.students s on s.teacher_id = t.id join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
  left join public.forum_mutes m on m.forum_id = f.id and m.user_id = u.id
  where f.teachers_in and not coalesce(t.is_archived, false) and s.status = 'active' and not coalesce(s.is_archived, false)
    and (f.plan_ids is null or pa.plan_id = any (f.plan_ids))
  order by 3 desc, 2;
end $$;

-- ===== قائمة ملتقياتي مع غير المقروء =====
create or replace function public.forum_list()
returns table(id uuid, name text, description text, rules text, rules_version int, plan_ids uuid[], active boolean, teachers_in boolean, teachers_links boolean,
  mode text, closed_until timestamptz, slow_seconds int, daily_limit int, max_len int, students_links boolean, hide_after_days int, banned_words text[],
  my_role text, unread int, last_at timestamptz, rules_ok boolean, muted_until timestamptz, muted boolean, open_reports int)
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
    case when x.r = 'mod' then (select count(*)::int from public.forum_reports r where r.forum_id = f.id and r.resolved_at is null) end
  from public.forums f
  cross join lateral (select public.forum_role(f.id) r) x
  left join public.forum_reads rd on rd.forum_id = f.id and rd.user_id = auth.uid()
  left join public.forum_mutes m on m.forum_id = f.id and m.user_id = auth.uid()
  where x.r is not null
  order by f.sort, f.created_at
$$;

-- ===== إنشاء الملتقى وتعديله =====
create or replace function public.forum_save(p jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare fid uuid := nullif(p->>'id', '')::uuid; old public.forums; nm text := btrim(coalesce(p->>'name', '')); rl text := nullif(btrim(coalesce(p->>'rules', '')), '');
  pids uuid[]; words text[];
begin
  if not (public.get_current_user_role() = 'admin' or (public.has_perm('forums', 'edit') and public.staff_scope_all())) then raise exception 'ليس لك صلاحية إعداد الملتقيات'; end if;
  if nm = '' then raise exception 'اكتب اسم الملتقى'; end if;
  pids := case when jsonb_typeof(p->'plan_ids') = 'array' then array(select jsonb_array_elements_text(p->'plan_ids')::uuid) end;
  if pids is not null and cardinality(pids) = 0 then raise exception 'اختر خطة واحدة على الأقل، أو «كل الخطط»'; end if;
  words := array(select btrim(w) from jsonb_array_elements_text(coalesce(p->'banned_words', '[]')) w where btrim(w) <> '');
  if coalesce(p->>'mode', 'open') not in ('open', 'announce', 'closed') then raise exception 'وضع غير صحيح'; end if;
  if fid is null then
    insert into public.forums (name, description, rules, rules_version, plan_ids, active, teachers_in, teachers_links, mode, closed_until, slow_seconds, daily_limit,
      max_len, students_links, hide_after_days, banned_words, created_by, updated_by)
    values (nm, nullif(btrim(coalesce(p->>'description', '')), ''), rl, case when rl is null then 0 else 1 end, pids, coalesce((p->>'active')::boolean, true),
      coalesce((p->>'teachers_in')::boolean, false), coalesce((p->>'teachers_links')::boolean, false), coalesce(p->>'mode', 'open'), nullif(p->>'closed_until', '')::timestamptz,
      coalesce((p->>'slow_seconds')::int, 0), nullif(p->>'daily_limit', '')::int, coalesce((p->>'max_len')::int, 1000), coalesce((p->>'students_links')::boolean, false),
      nullif(p->>'hide_after_days', '')::int, words, auth.uid(), auth.uid())
    returning id into fid;
  else
    select * into old from public.forums where id = fid for update;
    if old.id is null then raise exception 'الملتقى غير موجود'; end if;
    update public.forums set name = nm, description = nullif(btrim(coalesce(p->>'description', '')), ''), rules = rl,
      rules_version = case when rl is distinct from old.rules and rl is not null then old.rules_version + 1 else old.rules_version end,
      plan_ids = pids, active = coalesce((p->>'active')::boolean, true), teachers_in = coalesce((p->>'teachers_in')::boolean, false),
      teachers_links = coalesce((p->>'teachers_links')::boolean, false), mode = coalesce(p->>'mode', 'open'), closed_until = nullif(p->>'closed_until', '')::timestamptz,
      slow_seconds = coalesce((p->>'slow_seconds')::int, 0), daily_limit = nullif(p->>'daily_limit', '')::int, max_len = coalesce((p->>'max_len')::int, 1000),
      students_links = coalesce((p->>'students_links')::boolean, false), hide_after_days = nullif(p->>'hide_after_days', '')::int, banned_words = words,
      updated_at = now(), updated_by = auth.uid()
    where id = fid;
  end if;
  return fid;
end $$;

-- وضع الكتابة وحده (للمشرف من داخل الملتقى)
create or replace function public.forum_set_mode(p_forum uuid, p_mode text, p_until timestamptz default null)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if public.forum_role(p_forum) is distinct from 'mod' then raise exception 'للمشرفين فقط'; end if;
  if p_mode not in ('open', 'announce', 'closed') then raise exception 'وضع غير صحيح'; end if;
  update public.forums set mode = p_mode, closed_until = case when p_mode = 'closed' then p_until end, updated_at = now(), updated_by = auth.uid() where id = p_forum;
end $$;

-- ===== فحص نص الرسالة =====
create or replace function public.forum_check_body(f public.forums, p_kind text, p_body text)
returns text language plpgsql stable set search_path to '' as $$
declare b text := btrim(coalesce(p_body, '')); w text; lim int := (case when p_kind = 'mod' then 5000 else f.max_len end);
begin
  if b = '' then raise exception 'اكتب الرسالة'; end if;
  if length(b) > lim then raise exception 'الرسالة أطول من المسموح (% حرف)', lim; end if;
  if (p_kind = 'student' and not f.students_links) or (p_kind = 'teacher' and not f.teachers_links) then
    if regexp_replace(b, '[^\s@]+@[^\s@]+', '', 'g') ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|sa|io|me|ly|info|co|app|link|xyz|edu|gov)(/|\M))' then
      raise exception 'لا يُسمح بالروابط في الملتقى'; end if;
  end if;
  if p_kind <> 'mod' then
    foreach w in array f.banned_words loop
      if w <> '' and position(lower(w) in lower(b)) > 0 then raise exception 'رسالتك فيها كلمة غير مسموحة في الملتقى'; end if;
    end loop;
  end if;
  return b;
end $$;

-- ===== إرسال رسالة =====
create or replace function public.forum_post(p_forum uuid, p_body text, p_announce boolean default false)
returns uuid language plpgsql security definer set search_path to '' as $$
declare r text := public.forum_role(p_forum); f public.forums; b text; nm text; last_at timestamptz; n int; pid uuid; m public.forum_mutes; wait int;
begin
  if r is null then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  if r = 'viewer' then raise exception 'صلاحيتك في الملتقيات مشاهدة فقط'; end if;
  select * into f from public.forums where id = p_forum;
  if p_announce and r <> 'mod' then raise exception 'الإعلان للمشرفين فقط'; end if;
  if r <> 'mod' then
    if not f.active then raise exception 'الملتقى موقوف'; end if;
    select * into m from public.forum_mutes where forum_id = p_forum and user_id = auth.uid();
    if m.user_id is not null and (m.until is null or m.until > now()) then
      raise exception 'لا تستطيع الكتابة في الملتقى%', case when m.until is null then '' else ' حتى ' || to_char(m.until at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || ' بتوقيت مكة' end; end if;
  end if;
  if r = 'student' then
    if f.mode = 'announce' then raise exception 'الملتقى الآن للإعلانات فقط'; end if;
    if f.mode = 'closed' and (f.closed_until is null or f.closed_until > now()) then
      raise exception 'الملتقى مغلق%', case when f.closed_until is null then '' else ' حتى ' || to_char(f.closed_until at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || ' بتوقيت مكة' end; end if;
    if nullif(btrim(coalesce(f.rules, '')), '') is not null and not exists (select 1 from public.forum_reads where forum_id = p_forum and user_id = auth.uid() and rules_version >= f.rules_version) then
      raise exception 'وافق على قواعد الملتقى أولًا'; end if;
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
  b := public.forum_check_body(f, r, p_body);
  select name into nm from public.users where id = auth.uid();
  insert into public.forum_posts (forum_id, author_id, author_name, author_kind, kind, body)
  values (p_forum, auth.uid(), coalesce(nm, '—'), case when r = 'mod' then 'mod' else r end, case when p_announce then 'announce' else 'msg' end, b)
  returning id into pid;
  insert into public.forum_reads (forum_id, user_id, last_read_at) values (p_forum, auth.uid(), now())
    on conflict (forum_id, user_id) do update set last_read_at = now();
  return pid;
end $$;

-- تعديل رسالتي خلال 15 دقيقة
create or replace function public.forum_edit(p_post uuid, p_body text)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; f public.forums; r text;
begin
  select * into p from public.forum_posts where id = p_post for update;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  r := public.forum_role(p.forum_id);
  if r is null or p.author_id is distinct from auth.uid() then raise exception 'تعدّل رسائلك فقط'; end if;
  if r <> 'mod' and p.created_at < now() - interval '15 minutes' then raise exception 'انتهت مدة التعديل (15 دقيقة)'; end if;
  select * into f from public.forums where id = p.forum_id;
  update public.forum_posts set body = public.forum_check_body(f, r, p_body), edited_at = now() where id = p_post;
end $$;

-- حذف: صاحب الرسالة في أي وقت، أو المشرف
create or replace function public.forum_delete(p_post uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; r text;
begin
  select * into p from public.forum_posts where id = p_post for update;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  r := public.forum_role(p.forum_id);
  if not (r = 'mod' or (r is not null and p.author_id = auth.uid())) then raise exception 'لا تستطيع حذف هذه الرسالة'; end if;
  insert into public.forum_deleted (post_id, forum_id, body, deleted_by, by_owner) values (p.id, p.forum_id, p.body, auth.uid(), p.author_id = auth.uid())
    on conflict (post_id) do nothing;
  update public.forum_posts set body = '', deleted_at = now(), deleted_by = auth.uid(), pinned = false, reacts = '{}' where id = p_post;
  update public.forum_reports set resolved_at = coalesce(resolved_at, now()), resolved_by = coalesce(resolved_by, auth.uid()), action = coalesce(action, 'deleted') where post_id = p_post;
end $$;

create or replace function public.forum_pin(p_post uuid, p_on boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts;
begin
  select * into p from public.forum_posts where id = p_post;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  if public.forum_role(p.forum_id) is distinct from 'mod' then raise exception 'للمشرفين فقط'; end if;
  update public.forum_posts set pinned = p_on where id = p_post;
end $$;

-- تفاعل بالرموز: إضافة أو إزالة
create or replace function public.forum_react(p_post uuid, p_emoji text)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; r text; me text := auth.uid()::text; arr jsonb;
begin
  if p_emoji not in ('👍', '❤️', '🤲') then raise exception 'تفاعل غير متاح'; end if;
  select * into p from public.forum_posts where id = p_post for update;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  r := public.forum_role(p.forum_id);
  if r is null or r = 'viewer' or not public.forum_post_visible(p.forum_id, p.created_at, p.pinned) then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  arr := coalesce(p.reacts->p_emoji, '[]');
  arr := case when arr ? me then (select coalesce(jsonb_agg(e), '[]') from jsonb_array_elements_text(arr) e where e <> me) else arr || to_jsonb(me) end;
  update public.forum_posts set reacts = case when jsonb_array_length(arr) = 0 then reacts - p_emoji else jsonb_set(reacts, array[p_emoji], arr) end where id = p_post;
end $$;

create or replace function public.forum_report(p_post uuid, p_reason text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare p public.forum_posts; r text;
begin
  select * into p from public.forum_posts where id = p_post;
  if p.id is null or p.deleted_at is not null then raise exception 'الرسالة غير موجودة'; end if;
  r := public.forum_role(p.forum_id);
  if r is null or r = 'viewer' or not public.forum_post_visible(p.forum_id, p.created_at, p.pinned) then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  if p.author_id = auth.uid() then raise exception 'لا تبلّغ عن رسالتك'; end if;
  insert into public.forum_reports (forum_id, post_id, reporter_id, reason) values (p.forum_id, p.id, auth.uid(), left(nullif(btrim(coalesce(p_reason, '')), ''), 300))
    on conflict (post_id, reporter_id) do nothing;
end $$;

-- البلاغات للمشرفين
create or replace function public.forum_report_list(p_forum uuid)
returns table(id uuid, post_id uuid, reason text, created_at timestamptz, reporter text, author_name text, author_id uuid, body text, post_at timestamptz, deleted boolean, resolved_at timestamptz, action text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if public.forum_role(p_forum) not in ('mod', 'viewer') then raise exception 'للمشرفين فقط'; end if;
  return query select r.id, r.post_id, r.reason, r.created_at, u.name, p.author_name, p.author_id, coalesce(d.body, p.body), p.created_at, p.deleted_at is not null, r.resolved_at, r.action
    from public.forum_reports r join public.forum_posts p on p.id = r.post_id left join public.users u on u.id = r.reporter_id
    left join public.forum_deleted d on d.post_id = p.id
    where r.forum_id = p_forum order by r.resolved_at is not null, r.created_at desc limit 300;
end $$;

create or replace function public.forum_report_resolve(p_report uuid, p_action text default 'kept')
returns void language plpgsql security definer set search_path to '' as $$
declare r public.forum_reports;
begin
  select * into r from public.forum_reports where id = p_report;
  if r.id is null then raise exception 'البلاغ غير موجود'; end if;
  if public.forum_role(r.forum_id) is distinct from 'mod' then raise exception 'للمشرفين فقط'; end if;
  update public.forum_reports set resolved_at = now(), resolved_by = auth.uid(), action = left(coalesce(p_action, 'kept'), 30) where post_id = r.post_id and resolved_at is null;
end $$;

-- الكتم
create or replace function public.forum_mute(p_forum uuid, p_user uuid, p_days int default null, p_reason text default null)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if public.forum_role(p_forum) is distinct from 'mod' then raise exception 'للمشرفين فقط'; end if;
  if (select role from public.users where id = p_user) not in ('student', 'teacher') then raise exception 'يُكتم الطلاب والمعلمون فقط'; end if;
  insert into public.forum_mutes (forum_id, user_id, until, reason, created_by)
  values (p_forum, p_user, case when p_days is null then null else now() + make_interval(days => p_days) end, left(nullif(btrim(coalesce(p_reason, '')), ''), 200), auth.uid())
  on conflict (forum_id, user_id) do update set until = excluded.until, reason = excluded.reason, created_by = excluded.created_by, created_at = now();
end $$;

create or replace function public.forum_unmute(p_forum uuid, p_user uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if public.forum_role(p_forum) is distinct from 'mod' then raise exception 'للمشرفين فقط'; end if;
  delete from public.forum_mutes where forum_id = p_forum and user_id = p_user;
end $$;

create or replace function public.forum_accept_rules(p_forum uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare v int;
begin
  if public.forum_role(p_forum) is null then raise exception 'لست عضوًا في هذا الملتقى'; end if;
  select rules_version into v from public.forums where id = p_forum;
  insert into public.forum_reads (forum_id, user_id, rules_version, last_read_at) values (p_forum, auth.uid(), v, '-infinity')
    on conflict (forum_id, user_id) do update set rules_version = v;
end $$;

create or replace function public.forum_mark_read(p_forum uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if public.forum_role(p_forum) is null then return; end if;
  insert into public.forum_reads (forum_id, user_id, last_read_at) values (p_forum, auth.uid(), now())
    on conflict (forum_id, user_id) do update set last_read_at = now();
end $$;

-- عدد غير المقروء في كل ملتقياتي (لزر الصفحة)
create or replace function public.forum_unread_total()
returns int language sql stable security definer set search_path to '' as $$
  select coalesce(sum(unread), 0)::int from public.forum_list()
$$;

-- ===== الصلاحيات =====
alter table public.forums enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_deleted enable row level security;
alter table public.forum_mutes enable row level security;
alter table public.forum_reports enable row level security;
alter table public.forum_reads enable row level security;

create policy forums_member_select on public.forums for select to authenticated using (public.forum_role(id) is not null);
create policy forum_posts_member_select on public.forum_posts for select to authenticated using (public.forum_post_visible(forum_id, created_at, pinned));
create policy forum_deleted_mod_select on public.forum_deleted for select to authenticated using (public.forum_role(forum_id) in ('mod', 'viewer'));
create policy forum_mutes_select on public.forum_mutes for select to authenticated using (user_id = auth.uid() or public.forum_role(forum_id) in ('mod', 'viewer'));
create policy forum_reports_mod_select on public.forum_reports for select to authenticated using (public.forum_role(forum_id) in ('mod', 'viewer'));
create policy forum_reads_own_select on public.forum_reads for select to authenticated using (user_id = auth.uid());

-- لا كتابة مباشرة: كل الكتابة عبر الدوال
revoke all on public.forums, public.forum_posts, public.forum_deleted, public.forum_mutes, public.forum_reports, public.forum_reads from anon;
revoke insert, update, delete, truncate on public.forums, public.forum_posts, public.forum_deleted, public.forum_mutes, public.forum_reports, public.forum_reads from authenticated;
grant select on public.forums, public.forum_posts, public.forum_deleted, public.forum_mutes, public.forum_reports, public.forum_reads to authenticated;

do $g$
declare fn text;
begin
  foreach fn in array array['forum_role(uuid)', 'forum_post_visible(uuid,timestamptz,boolean)', 'forum_member_list(uuid)', 'forum_list()', 'forum_save(jsonb)',
    'forum_set_mode(uuid,text,timestamptz)', 'forum_post(uuid,text,boolean)', 'forum_edit(uuid,text)', 'forum_delete(uuid)', 'forum_pin(uuid,boolean)',
    'forum_react(uuid,text)', 'forum_report(uuid,text)', 'forum_report_list(uuid)', 'forum_report_resolve(uuid,text)', 'forum_mute(uuid,uuid,int,text)',
    'forum_unmute(uuid,uuid)', 'forum_accept_rules(uuid)', 'forum_mark_read(uuid)', 'forum_unread_total()'] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
  execute 'revoke all on function public.forum_check_body(public.forums,text,text) from public, anon, authenticated';
end $g$;

-- ===== التحديث اللحظي =====
alter publication supabase_realtime add table public.forum_posts;

-- ===== سجل النشاط (إجراءات الطاقم فقط؛ الدالة تتجاهل الطلاب) =====
create trigger zz_activity_log after insert or update or delete on public.forums for each row execute function public.log_change('forums');
create trigger zz_activity_log after insert or update or delete on public.forum_mutes for each row execute function public.log_change('forums');
create trigger zz_activity_log after update on public.forum_reports for each row execute function public.log_change('forums');
create trigger zz_activity_log_mod after update on public.forum_posts for each row
  when (old.deleted_at is distinct from new.deleted_at or old.pinned is distinct from new.pinned)
  execute function public.log_change('forums');
