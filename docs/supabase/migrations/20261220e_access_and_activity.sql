-- المرحلة الأولى من نظام الحسابات والصلاحيات: الأساس وسجل النشاط (إضافات فقط، لا يغيّر شيئًا قائمًا)

-- 1) دور جديد «عضو إدارة» (staff): صلاحياته من مجموعة الصلاحيات المسندة إليه
alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check check (role = any (array['admin', 'teacher', 'student', 'staff']));

-- 2) مجموعات الصلاحيات: لكل قسم مستوى view أو edit (وغياب القسم = لا يراه)
create table if not exists public.access_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text,
  perms jsonb not null default '{}' check (jsonb_typeof(perms) = 'object'),
  hide_personal boolean not null default false,
  is_template boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create unique index if not exists access_roles_name_key on public.access_roles (lower(btrim(name)));

-- 3) صلاحية كل عضو: مجموعته، والخطط المسموحة (null = كل الخطط)، ومدة الحساب
create table if not exists public.staff_access (
  user_id uuid primary key references public.users(id) on delete cascade,
  role_id uuid not null references public.access_roles(id),
  plan_ids uuid[],
  expires_on date,
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.access_roles enable row level security;
alter table public.staff_access enable row level security;
grant select, insert, update, delete on public.access_roles, public.staff_access to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'access_roles' and policyname = 'access_roles_admin') then
    create policy access_roles_admin on public.access_roles for all to authenticated
      using (public.get_current_user_role() = 'admin') with check (public.get_current_user_role() = 'admin');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'access_roles' and policyname = 'access_roles_own') then
    create policy access_roles_own on public.access_roles for select to authenticated
      using (id = (select s.role_id from public.staff_access s where s.user_id = auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'staff_access' and policyname = 'staff_access_admin') then
    create policy staff_access_admin on public.staff_access for all to authenticated
      using (public.get_current_user_role() = 'admin') with check (public.get_current_user_role() = 'admin');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'staff_access' and policyname = 'staff_access_own') then
    create policy staff_access_own on public.staff_access for select to authenticated using (user_id = auth.uid());
  end if;
end $$;

-- 4) فحص الصلاحية: المشرف كل شيء؛ عضو الإدارة حسب مجموعته وخططه وصلاحية حسابه
create or replace function public.has_perm(p_section text, p_level text default 'view', p_plan uuid default null)
returns boolean language sql stable security definer set search_path to '' as $$
  select case
    when u.role = 'admin' then true
    when u.role = 'staff' then coalesce(
      u.is_active is not false
      and (s.expires_on is null or s.expires_on >= (now() at time zone 'Asia/Riyadh')::date)
      and (case when p_level = 'edit' then r.perms->>p_section = 'edit' else r.perms->>p_section in ('view', 'edit') end)
      and (p_plan is null or s.plan_ids is null or p_plan = any (s.plan_ids)), false)
    else false end
  from public.users u
  left join public.staff_access s on s.user_id = u.id
  left join public.access_roles r on r.id = s.role_id
  where u.id = auth.uid()
$$;
revoke all on function public.has_perm(text, text, uuid) from public, anon;
grant execute on function public.has_perm(text, text, uuid) to authenticated, service_role;

-- صلاحيات الحساب الحالي كاملة (لرسم القائمة في الواجهة)
create or replace function public.my_access()
returns jsonb language sql stable security definer set search_path to '' as $$
  select case when u.role = 'admin' then jsonb_build_object('role', 'admin', 'all', true)
    when u.role = 'staff' then jsonb_build_object('role', 'staff', 'perms', coalesce(r.perms, '{}'), 'plan_ids', to_jsonb(s.plan_ids),
      'hide_personal', coalesce(r.hide_personal, false), 'group', r.name, 'expires_on', s.expires_on,
      'active', u.is_active is not false and (s.expires_on is null or s.expires_on >= (now() at time zone 'Asia/Riyadh')::date) and r.id is not null)
    else jsonb_build_object('role', u.role) end
  from public.users u left join public.staff_access s on s.user_id = u.id left join public.access_roles r on r.id = s.role_id
  where u.id = auth.uid()
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated, service_role;

-- 5) قوالب جاهزة (تُعدَّل لاحقًا من صفحة الحسابات)
insert into public.access_roles (name, description, perms, hide_personal, is_template, sort) values
 ('إدارة عامة (متابعة)', 'يرى كل الأقسام ولا يعدّل شيئًا',
  '{"home":"view","daily":"view","dexec":"view","recs":"view","srecs":"view","students":"view","leaves":"view","actions":"view","honor":"view","apps":"view","landing":"view","admplans":"view","plans":"view","exams":"view","examScores":"view","teachers":"view","rooms":"view","ntlog":"view","summary":"view","tsess":"view","reports":"view","activity":"view"}', false, true, 1),
 ('مسؤول خطة', 'يتابع خطته: الطلاب والرصد والإجازات والإجراءات',
  '{"home":"view","daily":"view","dexec":"view","recs":"edit","srecs":"view","students":"view","leaves":"edit","actions":"edit","honor":"view","examScores":"view","summary":"view","reports":"view"}', false, true, 2),
 ('مصحح اختبارات', 'يصحح محاولات الاختبارات ويرصد درجاتها فقط',
  '{"examScores":"edit"}', false, true, 3),
 ('مسؤول إجراءات', 'يتابع الطلاب المتعثرين ويسجل الإجراءات',
  '{"students":"view","leaves":"view","actions":"edit"}', false, true, 4),
 ('داعم', 'يرى التقارير والإحصاءات بلا بيانات شخصية',
  '{"summary":"view","reports":"view","honor":"view"}', true, true, 5)
on conflict do nothing;

-- 6) سجل النشاط
create table if not exists public.activity_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid,
  role text,
  kind text not null check (kind in ('insert', 'update', 'delete', 'login', 'page', 'section', 'student_file')),
  section text,
  tbl text,
  row_id text,
  student_id uuid,
  plan_id uuid,
  summary text,
  before jsonb,
  after jsonb
);
create index if not exists activity_log_at_idx on public.activity_log (at desc);
create index if not exists activity_log_user_idx on public.activity_log (user_id, at desc);
create index if not exists activity_log_student_idx on public.activity_log (student_id, at desc) where student_id is not null;
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'activity_log' and policyname = 'activity_log_read') then
    create policy activity_log_read on public.activity_log for select to authenticated using (public.has_perm('audit'));
  end if;
end $$;

-- تسجيل كل إضافة وتعديل وحذف يقوم به المشرف وأعضاء الإدارة والمعلمون (لا الطلاب ولا المتقدمون ولا مهام النظام)
-- القسم في TG_ARGV[0]. في التعديل تُحفظ الحقول المتغيرة فقط (قبل/بعد). أي خطأ هنا لا يمنع العملية الأصلية
create or replace function public.log_change()
returns trigger language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); urole text; o jsonb; n jsonb; b jsonb := '{}'; a jsonb := '{}'; k text; r jsonb;
begin
  if uid is null then return null; end if;
  select role into urole from public.users where id = uid;
  if urole is null or urole = 'student' then return null; end if;
  begin
    o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
    n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
    if tg_op = 'UPDATE' then
      for k in select jsonb_object_keys(n) loop
        if k not in ('updated_at', 'updated_by') and (o->k) is distinct from (n->k) then b := b || jsonb_build_object(k, o->k); a := a || jsonb_build_object(k, n->k); end if;
      end loop;
      if a = '{}' then return null; end if;
    end if;
    r := coalesce(n, o);
    insert into public.activity_log (user_id, role, kind, section, tbl, row_id, student_id, plan_id, before, after)
    values (uid, urole, lower(tg_op), tg_argv[0], tg_table_name,
      coalesce(r->>'id', r->>'student_id', r->>'plan_id'),
      case when tg_table_name = 'students' then (r->>'id')::uuid when r ? 'student_id' then nullif(r->>'student_id', '')::uuid end,
      case when tg_table_name = 'program_plans' then (r->>'id')::uuid when r ? 'plan_id' then nullif(r->>'plan_id', '')::uuid end,
      case when tg_op = 'UPDATE' then b when tg_op = 'DELETE' then o end,
      case when tg_op = 'UPDATE' then a when tg_op = 'INSERT' then n end);
  exception when others then raise warning 'activity_log: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.log_change() from public, anon, authenticated;

do $$ declare t text; s text; begin
  for t, s in select * from (values
    ('students', 'students'), ('student_private', 'students'), ('user_profiles', 'students'), ('users', 'accounts'),
    ('plan_assignments', 'students'), ('stage_holds', 'students'),
    ('plan_recitations', 'recs'), ('plan_progress', 'recs'),
    ('leave_requests', 'leaves'), ('discipline_events', 'actions'), ('follow_up_actions', 'actions'), ('follow_up_contacts', 'actions'),
    ('applications', 'apps'), ('plan_admission', 'admplans'), ('landing_page', 'landing'), ('site_brand', 'landing'),
    ('program_plans', 'plans'), ('plan_columns', 'plans'), ('plan_days', 'plans'), ('plan_stages', 'plans'), ('holidays', 'plans'),
    ('exams', 'exams'), ('exam_questions', 'exams'), ('exam_attempts', 'examScores'),
    ('teachers', 'teachers'), ('audio_rooms', 'rooms'), ('room_assignments', 'rooms'), ('room_requests', 'rooms'), ('room_reminder_settings', 'rooms'),
    ('notification_templates', 'nttpl'), ('access_roles', 'accounts'), ('staff_access', 'accounts')) v(t, s)
  loop
    if to_regclass('public.' || t) is not null and not exists (select 1 from pg_trigger where tgname = 'zz_activity_log' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger zz_activity_log after insert or update or delete on public.%I for each row execute function public.log_change(%L)', t, s);
    end if;
  end loop;
end $$;

-- تسجيل المشاهدة من الواجهة: الدخول، وفتح صفحة أو قسم، وفتح ملف طالب (لغير الطلاب فقط، ويُتجاهل المكرر خلال دقيقتين)
create or replace function public.log_activity(p_kind text, p_section text default null, p_student uuid default null, p_summary text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); urole text;
begin
  if uid is null or p_kind not in ('login', 'page', 'section', 'student_file') then return; end if;
  select role into urole from public.users where id = uid;
  if urole is null or urole = 'student' then return; end if;
  if exists (select 1 from public.activity_log l where l.user_id = uid and l.kind = p_kind and l.section is not distinct from p_section
      and l.student_id is not distinct from p_student and l.at > now() - interval '2 minutes') then return; end if;
  insert into public.activity_log (user_id, role, kind, section, student_id, summary)
  values (uid, urole, p_kind, left(p_section, 60), p_student, left(p_summary, 200));
end $$;
revoke all on function public.log_activity(text, text, uuid, text) from public, anon;
grant execute on function public.log_activity(text, text, uuid, text) to authenticated;

-- حفظ السجل سنة واحدة: حذف يومي لما مضى عليه أكثر من سنة
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'activity_log_retention') then
    perform cron.schedule('activity_log_retention', '17 3 * * *', $c$delete from public.activity_log where at < now() - interval '1 year'$c$);
  end if;
end $$;
