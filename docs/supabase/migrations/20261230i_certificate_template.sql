-- نموذج الشهادة المعتمد: الرقم HFZ، ورقم الإثبات في جدول منفصل، والتوقيعان والختم في مخزن خاص
alter table public.cert_templates add column if not exists opts jsonb not null default '{}';

-- رقم الإثبات منفصل عن الشهادة: لا يراه المعلم، ولا صفحة التحقق، ولا سجل النشاط
create table if not exists public.certificate_private (
  certificate_id uuid primary key references public.certificates(id) on delete cascade, id_label text, id_number text);
alter table public.certificate_private enable row level security;
revoke all on public.certificate_private from anon, authenticated;
grant select on public.certificate_private to authenticated;
create policy own_read on public.certificate_private for select to authenticated using (exists (select 1 from public.certificates c where c.id = certificate_id and c.student_id = (select public.get_student_id_for_current_user())));
create policy staff_read on public.certificate_private for select to authenticated using ((select public.has_perm('certs')) and not (select public.staff_hide()) and exists (select 1 from public.certificates c where c.id = certificate_id));

-- الاسم الذي راجعه الطالب لشهادته، ويعتمده المشرف عند الإصدار
create table if not exists public.cert_names (student_id uuid primary key references public.students(id) on delete cascade, name text not null, updated_at timestamptz not null default now());
alter table public.cert_names enable row level security;
revoke all on public.cert_names from anon, authenticated;
create or replace function public.my_cert_name(p_name text) returns void
 language plpgsql security definer set search_path to '' as $$
declare sid uuid := public.get_student_id_for_current_user(); n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if sid is null then raise exception 'لا يوجد ملف طالب'; end if;
  if length(n) not between 5 and 120 then raise exception 'اكتب اسمك كاملًا'; end if;
  insert into public.cert_names (student_id, name) values (sid, n) on conflict (student_id) do update set name = excluded.name, updated_at = now();
end $$;

-- المخزن الخاص: الأصول يقرؤها محرر الشهادات فقط. وصاحب الشهادة يقرأ شريط التوقيع المدموج كما يظهر في شهادته
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('certs-private', 'certs-private', false, 3145728, array['image/png', 'image/jpeg', 'image/webp']) on conflict (id) do nothing;
create policy certs_private_insert on storage.objects for insert to authenticated with check (bucket_id = 'certs-private' and public.can_edit('certs') and (public.get_current_user_role() = 'admin' or public.staff_scope_all()));
create policy certs_private_edit_read on storage.objects for select to authenticated using (bucket_id = 'certs-private' and public.can_edit('certs') and (public.get_current_user_role() = 'admin' or public.staff_scope_all()));
create policy certs_private_strip_read on storage.objects for select to authenticated using (bucket_id = 'certs-private' and name like 'strip-%'
  and (public.has_perm('certs') or exists (select 1 from public.certificates c where c.status = 'valid' and c.tpl->'opts'->>'strip' = objects.name)));

-- نوع الإثبات مكتوب يدويًا بصيغ كثيرة، وأحيانًا كُتب الرقم مكانه: يُوحَّد الاسم ويُستخرج الرقم
create or replace function public.cert_ident(p_student uuid) returns jsonb
 language plpgsql stable security definer set search_path to '' as $$
declare t text; n text; x text; l text;
begin
  select id_type, id_number into t, n from public.student_private where student_id = p_student;
  if coalesce(n, '') = '' then select p.id_type, p.id_number into t, n from public.user_profiles p join public.students s on s.user_id = p.id where s.id = p_student; end if;
  t := translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'); n := btrim(translate(coalesce(n, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')); x := lower(t || ' ' || n);
  if n !~ '^[A-Za-z0-9 /.-]+$' or length(regexp_replace(n, '\D', '', 'g')) < 5 then n := coalesce((regexp_match(n, '[A-Za-z]*[0-9]{5,}[A-Za-z0-9]*'))[1], (regexp_match(t, '[A-Za-z0-9]*[0-9]{5,}[A-Za-z0-9]*'))[1]); end if;
  if x ~ 'هاتف|جوال' then n := null; end if;
  l := case when x ~ 'جواز|passport' then 'رقم جواز السفر' when x ~ 'قام|قاك|مقيم|iqama' then 'رقم الإقامة' when x ~ 'وطني|هوي|national|nin' then 'رقم الهوية الوطنية' else 'رقم الهوية' end;
  return jsonb_build_object('label', l, 'number', n);
end $$;
create or replace function public.cert_gender(p_student uuid) returns text
 language sql stable security definer set search_path to '' as $$
  select case when coalesce(nullif(s.gender, ''), p.gender) ~* 'نث|امرأ|نساء|^f' then 'f' else 'm' end from public.students s left join public.user_profiles p on p.id = s.user_id where s.id = p_student $$;

-- تعديل الدوال: كل موضع يُستبدل مرة واحدة بالضبط وإلا يتوقف
create or replace function pg_temp.rep(p_fn regprocedure, p_pairs text[]) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn); i int;
begin
  for i in 1 .. array_length(p_pairs, 1) loop
    if (length(d) - length(replace(d, p_pairs[i][1], ''))) <> length(p_pairs[i][1]) then raise exception 'anchor %: %', p_fn, p_pairs[i][1]; end if;
    d := replace(d, p_pairs[i][1], p_pairs[i][2]);
  end loop;
  execute d;
end $$;
select pg_temp.rep('public.cert_eval(uuid, jsonb, text)', array[[$a$'exams', np, 'stumbles', st)$a$, $a$'exams', np, 'last_ok', lastok, 'stumbles', st)$a$]]);
select pg_temp.rep('public.cert_issue_core(uuid, text, text, uuid, boolean)', array[
  [$a$p_by uuid, p_auto boolean)$a$, $a$p_by uuid, p_auto boolean, p_over jsonb DEFAULT '{}'::jsonb)$a$],
  [$a$gr text; nm text; ttl text;$a$, $a$gr text; nm text; ttl text; idn jsonb;$a$],
  [$a$max(split_part(c.no, '-', 2)::int)$a$, $a$max(split_part(c.no, '-', 3)::int)$a$],
  [$a$where c.no like hy || '-%';$a$, $a$where c.no like 'HFZ-' || hy || '-%';$a$],
  [$a$v_no := hy || '-' || lpad(n::text, 4, '0');$a$, $a$v_no := 'HFZ-' || hy || '-' || lpad(n::text, greatest(4, length(n::text)), '0');$a$],
  [$a$order by (g->>'min')::numeric desc limit 1;$a$, $a$order by (g->>'min')::numeric desc limit 1;
  gr := nullif(btrim(coalesce(p_over->>'grade', gr)), '');
  idn := public.cert_ident(p_student);
  idn := jsonb_build_object('label', coalesce(nullif(btrim(p_over->>'id_label'), ''), idn->>'label'), 'number', case when p_over ? 'id_number' then nullif(btrim(p_over->>'id_number'), '') else idn->>'number' end);$a$],
  [$a$jsonb_build_object('grade', gr,$a$, $a$jsonb_build_object('gender', case when p_over->>'gender' in ('m', 'f') then p_over->>'gender' else public.cert_gender(p_student) end, 'grade', gr,$a$],
  [$a$'fields', c.fields) from$a$, $a$'fields', c.fields, 'opts', c.opts) from$a$],
  [$a$returning id into cid;$a$, $a$returning id into cid;
  insert into public.certificate_private (certificate_id, id_label, id_number) values (cid, idn->>'label', idn->>'number');$a$]]);
drop function public.cert_issue_core(uuid, text, text, uuid, boolean);

drop function public.cert_issue(uuid, text, text);
create function public.cert_issue(p_student uuid, p_name text default null, p_exception text default null, p_over jsonb default '{}') returns uuid
 language plpgsql security definer set search_path to '' as $$
begin
  if not public.can_edit('certs', p_student) then raise exception 'ليست لديك صلاحية إصدار الشهادات'; end if;
  return public.cert_issue_core(p_student, p_name, p_exception, auth.uid(), false, coalesce(p_over, '{}'));
end $$;

drop function public.cert_update(uuid, text, boolean);
create function public.cert_update(p_id uuid, p_name text default null, p_retemplate boolean default false, p_over jsonb default '{}') returns void
 language plpgsql security definer set search_path to '' as $$
declare c public.certificates;
begin
  select * into c from public.certificates where id = p_id; if c.id is null then raise exception 'الشهادة غير موجودة'; end if;
  if not public.can_edit('certs', c.student_id) then raise exception 'ليست لديك صلاحية تعديل الشهادات'; end if;
  if p_name is not null and length(btrim(p_name)) not between 2 and 120 then raise exception 'اكتب الاسم'; end if;
  update public.certificates set name = coalesce(btrim(p_name), name),
    data = data || case when p_over ? 'grade' then jsonb_build_object('grade', nullif(btrim(p_over->>'grade'), '')) else '{}' end || case when p_over->>'gender' in ('m', 'f') then jsonb_build_object('gender', p_over->>'gender') else '{}' end,
    tpl = case when p_retemplate then (select jsonb_build_object('mode', t.mode, 'img_url', t.img_url, 'ratio', t.ratio, 'fields', t.fields, 'opts', t.opts) from public.cert_templates t where t.kind = 'cert' and (t.plan_id = c.plan_id or t.plan_id is null) order by t.plan_id nulls last limit 1) else tpl end where id = p_id;
  if p_over ? 'id_number' and not public.staff_hide() then
    insert into public.certificate_private (certificate_id, id_label, id_number) values (p_id, btrim(p_over->>'id_label'), nullif(btrim(p_over->>'id_number'), ''))
      on conflict (certificate_id) do update set id_label = excluded.id_label, id_number = excluded.id_number; end if;
  if p_name is not null then update public.congrats set name = btrim(p_name) where occasion = 'graduate' and ref = p_id::text; end if;
end $$;

select pg_temp.rep('public.cert_queue()', array[[$a$o := o || e;$a$, $a$o := o || (e || jsonb_build_object('name', (select u.name from public.users u join public.students s on s.user_id = u.id where s.id = r.student_id),
      'name_req', (select n.name from public.cert_names n where n.student_id = r.student_id), 'gender', public.cert_gender(r.student_id),
      'ident', case when public.staff_hide() then null else public.cert_ident(r.student_id) end,
      'dup', (select c.no from public.certificates c where c.student_id = r.student_id and c.plan_id = (e->>'plan_id')::uuid and c.status = 'valid' limit 1)));$a$]]);
select pg_temp.rep('public.my_cert_progress()', array[[$a$return public.cert_eval(sid, null, 'preview');$a$, $a$return public.cert_eval(sid, null, 'preview') || (select jsonb_build_object('mode', c.mode, 'name', coalesce(n.name, u.name)) from public.students s join public.users u on u.id = s.user_id
    join public.plan_assignments a on a.student_id = s.id and a.ended_at is null join public.plan_cert c on c.plan_id = a.plan_id left join public.cert_names n on n.student_id = s.id where s.id = sid limit 1);$a$]]);
select pg_temp.rep('public.cert_verify(text)', array[[$a$'done_on', done_on,$a$, $a$'done_on', done_on, 'grade', data->>'grade', 'issued_on', (issued_at at time zone 'Asia/Riyadh')::date,$a$]]);

revoke all on function public.cert_ident(uuid), public.cert_gender(uuid), public.cert_issue_core(uuid, text, text, uuid, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.my_cert_name(text), public.cert_issue(uuid, text, text, jsonb), public.cert_update(uuid, text, boolean, jsonb) from public, anon;
grant execute on function public.my_cert_name(text), public.cert_issue(uuid, text, text, jsonb), public.cert_update(uuid, text, boolean, jsonb) to authenticated;

-- رقم الإثبات: يراه المشرف، وعضو الإدارة الذي لا تُخفى عنه البيانات الشخصية
create or replace function public.cert_ids_visible() returns boolean
 language sql stable security definer set search_path to '' as $$ select public.get_current_user_role() = 'admin' or (public.has_perm('certs') and not public.staff_hide()) $$;
revoke all on function public.cert_ids_visible() from public, anon; grant execute on function public.cert_ids_visible() to authenticated;
drop policy staff_read on public.certificate_private;
create policy staff_read on public.certificate_private for select to authenticated using ((select public.cert_ids_visible()) and exists (select 1 from public.certificates c where c.id = certificate_id));
do $$ declare d text;
begin
  d := pg_get_functiondef('public.cert_queue()'::regprocedure);
  if d not like '%case when public.staff_hide() then null%' then raise exception 'a1'; end if;
  execute replace(d, 'case when public.staff_hide() then null', 'case when not public.cert_ids_visible() then null');
  d := pg_get_functiondef('public.cert_update(uuid, text, boolean, jsonb)'::regprocedure);
  if d not like '%and not public.staff_hide() then%' then raise exception 'a2'; end if;
  execute replace(d, 'and not public.staff_hide() then', 'and public.cert_ids_visible() then');
  d := pg_get_functiondef('public.cert_issue(uuid, text, text, jsonb)'::regprocedure);
  execute replace(d, $q$coalesce(p_over, '{}'))$q$, $q$coalesce(p_over, '{}') - case when public.cert_ids_visible() then '{}'::text[] else array['id_label', 'id_number'] end)$q$);
end $$;
