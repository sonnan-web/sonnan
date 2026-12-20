-- المرحلة الثالثة: قراءة أعضاء الإدارة للبيانات داخل نطاق خططهم (إضافات فقط: سياسات قراءة جديدة ودوال مساعدة)

-- نطاق العضو الحالي (تُحسب مرة واحدة في كل استعلام عبر (select ...))
create or replace function public.staff_active() returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.users u join public.staff_access s on s.user_id = u.id join public.access_roles r on r.id = s.role_id
    where u.id = auth.uid() and u.role = 'staff' and u.is_active is not false
      and (s.expires_on is null or s.expires_on >= (now() at time zone 'Asia/Riyadh')::date))
$$;
create or replace function public.staff_scope_all() returns boolean language sql stable security definer set search_path to '' as $$
  select public.staff_active() and exists (select 1 from public.staff_access s where s.user_id = auth.uid() and s.plan_ids is null)
$$;
create or replace function public.staff_scope_plans() returns uuid[] language sql stable security definer set search_path to '' as $$
  select case when public.staff_active() then coalesce((select s.plan_ids from public.staff_access s where s.user_id = auth.uid()), '{}') else '{}' end
$$;
-- طلاب الخطط المسموحة (من أُسند إليها في أي وقت، ليظهر سجله السابق أيضًا)
create or replace function public.staff_scope_students() returns uuid[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(distinct a.student_id), '{}') from public.plan_assignments a where a.plan_id = any (public.staff_scope_plans())
$$;
create or replace function public.staff_hide() returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((select r.hide_personal from public.staff_access s join public.access_roles r on r.id = s.role_id where s.user_id = auth.uid()), true)
$$;
do $$ declare f text; begin
  foreach f in array array['staff_active()', 'staff_scope_all()', 'staff_scope_plans()', 'staff_scope_students()', 'staff_hide()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- سياسات القراءة لأعضاء الإدارة
do $$
declare
  S text := '(select public.staff_active()) and ((select public.staff_scope_all()) or %s = any ((select public.staff_scope_students())::uuid[]))';
  P text := '(select public.staff_active()) and ((select public.staff_scope_all()) or %s = any ((select public.staff_scope_plans())::uuid[]))';
  t text; q text;
begin
  for t, q in select * from (values
    ('students', format(S, 'id')),
    ('plan_assignments', format(S, 'student_id')), ('plan_recitations', format(S, 'student_id')), ('plan_progress', format(S, 'student_id')),
    ('leave_requests', format(S, 'student_id')), ('discipline_events', format(S, 'student_id')), ('follow_up_actions', format(S, 'student_id')),
    ('stage_holds', format(S, 'student_id')), ('room_requests', format(S, 'student_id')), ('periodic_exams', format(S, 'student_id')),
    ('follow_up_contacts', '(select public.staff_active()) and exists (select 1 from public.follow_up_actions a where a.id = follow_up_contacts.action_id)'),
    ('exam_attempts', '(application_id is null and ' || format(S, 'student_id') || ') or (application_id is not null and (select public.has_perm(''apps'')))'),
    ('program_plans', format(P, 'id')), ('plan_columns', format(P, 'plan_id')), ('plan_days', format(P, 'plan_id')),
    ('teachers', '(select public.staff_active())'), ('room_assignments', '(select public.staff_active())'),
    ('exam_questions', '(select public.has_perm(''exams''))'),
    ('applications', '(select public.has_perm(''apps'')) and ' || format(P, 'plan_id')),
    ('plan_admission', '(select public.has_perm(''admplans'')) or (select public.has_perm(''apps'')) or (select public.has_perm(''landing''))'),
    ('landing_page', '(select public.has_perm(''landing''))'),
    ('notifications', '(select public.has_perm(''ntlog''))'),
    ('notification_templates', '(select public.has_perm(''nttpl'')) or (select public.has_perm(''notify''))'),
    ('notification_rule_log', '(select public.has_perm(''ntlog''))'),
    ('app_visits', '(select public.has_perm(''activity''))'), ('push_subscriptions', '(select public.has_perm(''activity''))'),
    ('room_reminders', '(select public.has_perm(''rooms''))'),
    ('student_private', '(select public.staff_active()) and not (select public.staff_hide()) and ((select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[]))'),
    ('user_profiles', '(select public.staff_active()) and not (select public.staff_hide()) and (exists (select 1 from public.teachers t where t.user_id = user_profiles.id) or exists (select 1 from public.students s where s.user_id = user_profiles.id))'),
    ('users', '(select public.staff_active()) and not (select public.staff_hide()) and (role <> ''student'' or exists (select 1 from public.students s where s.user_id = users.id))')
  ) v(t, q) loop
    if to_regclass('public.' || t) is not null and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'staff_read') then
      execute format('create policy staff_read on public.%I for select to authenticated using (%s)', t, q);
    end if;
  end loop;
end $$;

-- الأسماء والطلاب لأعضاء الإدارة (مع إخفاء البيانات الشخصية لمن مجموعته تخفيها)
create or replace function public.staff_people() returns setof jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', u.id, 'name', u.name, 'role', u.role, 'created_at', u.created_at,
      'email', case when public.staff_hide() then null else u.email end, 'phone', case when public.staff_hide() then null else u.phone end)
  from public.users u
  where public.staff_active() and (u.role in ('admin', 'teacher', 'staff')
    or exists (select 1 from public.students s where s.user_id = u.id and (public.staff_scope_all() or s.id = any (public.staff_scope_students()))))
  order by u.id
$$;
create or replace function public.staff_students() returns setof jsonb language sql stable security definer set search_path to '' as $$
  select case when public.staff_hide() then to_jsonb(s) - array['phone', 'birth_date', 'residence', 'nationality', 'notes'] else to_jsonb(s) end
  from public.students s
  where public.staff_active() and (public.staff_scope_all() or s.id = any (public.staff_scope_students()))
  order by s.id
$$;
revoke all on function public.staff_people() from public, anon;
revoke all on function public.staff_students() from public, anon;
grant execute on function public.staff_people() to authenticated;
grant execute on function public.staff_students() to authenticated;

-- الدوال التي تقرأ منها اللوحة: تسمح لعضو الإدارة وتقصره على طلاب نطاقه
do $$
declare d text; fn text;
  r text := 'role not in (''admin'', ''teacher'', ''supervisor'')) then return;';
  r2 text := 'role not in (''admin'', ''teacher'', ''supervisor'', ''staff'') or (role = ''staff'' and not public.staff_active())) then return;';
  flt text := ' x where role is distinct from ''staff'' or public.staff_scope_all() or x.student_id = any (public.staff_scope_students());';
begin
  foreach fn in array array['plan_timeline_u:plan_timeline_core_u', 'track_stumbles:track_stumbles_core', 'day_states:day_states_core'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = split_part(fn, ':', 1);
    if position(r in d) = 0 then raise exception 'anchor (role) missing in %', fn; end if;
    d := replace(d, r, r2);
    if position('return query select * from public.' || split_part(fn, ':', 2) || '(p_student, p_plan);' in d) = 0 then raise exception 'anchor (return) missing in %', fn; end if;
    d := replace(d, 'return query select * from public.' || split_part(fn, ':', 2) || '(p_student, p_plan);',
      'return query select x.* from public.' || split_part(fn, ':', 2) || '(p_student, p_plan)' || flt);
    execute d;
  end loop;

  select pg_get_functiondef('public.day_state_counts'::regproc) into d;
  if position('not in (''admin'', ''teacher'', ''supervisor'') then return;' in d) = 0 or position('where (p_from is null or d.dt >= p_from)' in d) = 0 then raise exception 'anchor missing in day_state_counts'; end if;
  d := replace(d, 'not in (''admin'', ''teacher'', ''supervisor'') then return;',
    'not in (''admin'', ''teacher'', ''supervisor'', ''staff'') or (public.get_current_user_role() = ''staff'' and not public.staff_active()) then return;');
  d := replace(d, 'where (p_from is null or d.dt >= p_from)',
    'where (public.get_current_user_role() is distinct from ''staff'' or public.staff_scope_all() or d.student_id = any (public.staff_scope_students())) and (p_from is null or d.dt >= p_from)');
  execute d;

  select pg_get_functiondef('public.user_last_sign_in'::regproc) into d;
  if position('if public.get_current_user_role() is distinct from ''admin'' then return; end if;' in d) = 0 then raise exception 'anchor missing in user_last_sign_in'; end if;
  execute replace(d, 'if public.get_current_user_role() is distinct from ''admin'' then return; end if;',
    'if public.get_current_user_role() is distinct from ''admin'' and not public.has_perm(''activity'') then return; end if;');

  select pg_get_functiondef('public.exam_paper'::regproc) into d;
  if position('staff := public.get_current_user_role() in (''admin'', ''teacher'');' in d) = 0 then raise exception 'anchor missing in exam_paper'; end if;
  execute replace(d, 'staff := public.get_current_user_role() in (''admin'', ''teacher'');',
    'staff := public.get_current_user_role() in (''admin'', ''teacher'') or public.has_perm(''examScores'') or public.has_perm(''exams'');');
end $$;

-- مقاييس الطلاب ولوحة الشرف: تبقى كما هي للجميع، ويُقصر عضو الإدارة على نطاقه (الأصل يُحفظ باسم *_base)
do $$ begin
  if to_regprocedure('public.plan_metrics_base(uuid, date, date, uuid)') is null then alter function public.plan_metrics(uuid, date, date, uuid) rename to plan_metrics_base; end if;
  if to_regprocedure('public.honor_board_base(uuid, date, date)') is null then alter function public.honor_board(uuid, date, date) rename to honor_board_base; end if;
end $$;
create or replace function public.plan_metrics(p_plan uuid default null, p_from date default null, p_to date default null, p_student uuid default null)
returns table(student_id uuid, iltizam numeric, dabt numeric, days integer, ach numeric, ach_days integer, ach_due integer, ach_total integer, ach_left integer, elapsed integer, stumbles integer, stumble_dates date[])
language sql stable security definer set search_path to '' as $$
  select m.* from public.plan_metrics_base(p_plan, p_from, p_to, p_student) m
  where public.get_current_user_role() is distinct from 'staff' or public.staff_scope_all() or m.student_id = any (public.staff_scope_students())
$$;
create or replace function public.honor_board(p_plan uuid default null, p_from date default null, p_to date default null)
returns table(student_id uuid, name text, memorized numeric, sessions integer, avg_score numeric, teacher_id uuid, teacher_name text, iltizam numeric, dabt numeric)
language sql stable security definer set search_path to '' as $$
  select h.* from public.honor_board_base(p_plan, p_from, p_to) h
  where public.get_current_user_role() is distinct from 'staff' or public.staff_scope_all() or h.student_id = any (public.staff_scope_students())
$$;
revoke all on function public.plan_metrics(uuid, date, date, uuid) from public, anon;
revoke all on function public.honor_board(uuid, date, date) from public, anon;
grant execute on function public.plan_metrics(uuid, date, date, uuid) to authenticated, service_role;
grant execute on function public.honor_board(uuid, date, date) to authenticated, service_role;
-- الأصل لا يُستدعى مباشرة (حتى لا يتجاوز عضو الإدارة النطاق)؛ الدالتان الجديدتان تستدعيانه بصلاحية المالك
revoke all on function public.plan_metrics_base(uuid, date, date, uuid) from public, anon, authenticated;
revoke all on function public.honor_board_base(uuid, date, date) from public, anon, authenticated;
grant execute on function public.plan_metrics_base(uuid, date, date, uuid) to service_role;
grant execute on function public.honor_board_base(uuid, date, date) to service_role;

-- من تخفي مجموعته البيانات الشخصية لا يقرأ جدول الطلاب مباشرة (فيه الجوال والميلاد والسكن)، بل عبر staff_students() التي تحذفها
alter policy staff_read on public.students using ((select public.staff_active()) and not (select public.staff_hide()) and ((select public.staff_scope_all()) or id = any ((select public.staff_scope_students())::uuid[])));
