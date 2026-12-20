-- المرحلة الرابعة: صلاحية التعديل لأعضاء الإدارة حسب أقسام مجموعتهم، داخل نطاق خططهم (إضافات فقط)

-- هل يملك المستخدم الحالي التعديل في القسم (والطالب/الخطة داخل نطاقه)؟ المشرف دائمًا نعم
create or replace function public.can_edit(p_section text, p_student uuid default null, p_plan uuid default null) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce(public.get_current_user_role() = 'admin', false)
    or (public.staff_active() and public.has_perm(p_section, 'edit')
        and (p_student is null or public.staff_scope_all() or p_student = any (public.staff_scope_students()))
        and (p_plan is null or public.staff_scope_all() or p_plan = any (public.staff_scope_plans())))
$$;
-- تعديل حساب مستخدم: الطالب داخل النطاق (قسم الطلاب) أو المعلم (قسم المعلمين)
create or replace function public.can_edit_user(p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce(public.get_current_user_role() = 'admin', false)
    or exists (select 1 from public.students s where s.user_id = p_user and public.can_edit('students', s.id))
    or (exists (select 1 from public.users u where u.id = p_user and u.role = 'teacher') and public.can_edit('teachers'))
$$;
revoke all on function public.can_edit(text, uuid, uuid) from public, anon;
revoke all on function public.can_edit_user(uuid) from public, anon;
grant execute on function public.can_edit(text, uuid, uuid) to authenticated, service_role;
grant execute on function public.can_edit_user(uuid) to authenticated, service_role;

-- سياسات الكتابة (إضافة/تعديل/حذف) لأعضاء الإدارة؛ لا تمس القراءة ولا المشرف ولا المعلم ولا الطالب
do $$
declare
  SS text := '((select public.staff_scope_all()) or %s = any ((select public.staff_scope_students())::uuid[]))';
  SP text := '((select public.staff_scope_all()) or %s = any ((select public.staff_scope_plans())::uuid[]))';
  t text; q text; op text;
  ce text := '(select public.can_edit(''%s''))';
begin
  for t, q in select * from (values
    ('plan_recitations', '(' || format(ce, 'recs') || ' or ' || format(ce, 'daily') || ' or ' || format(ce, 'srecs') || ') and ' || format(SS, 'student_id')),
    ('plan_progress', '(' || format(ce, 'srecs') || ' or ' || format(ce, 'dexec') || ' or ' || format(ce, 'recs') || ') and ' || format(SS, 'student_id')),
    ('leave_requests', format(ce, 'leaves') || ' and ' || format(SS, 'student_id')),
    ('holidays', format(ce, 'leaves') || ' and (select public.staff_scope_all())'),
    ('discipline_events', format(ce, 'actions') || ' and ' || format(SS, 'student_id')),
    ('follow_up_actions', format(ce, 'actions') || ' and ' || format(SS, 'student_id')),
    ('follow_up_contacts', format(ce, 'actions') || ' and exists (select 1 from public.follow_up_actions a where a.id = follow_up_contacts.action_id and ' || format(SS, 'a.student_id') || ')'),
    ('notifications', '(' || format(ce, 'notify') || ' or ' || format(ce, 'actions') || ' or ' || format(ce, 'leaves') || ') and ((select public.staff_scope_all()) or exists (select 1 from public.students s where s.user_id = notifications.recipient_user_id and ' || format(SS, 's.id') || '))'),
    ('exam_attempts', '(application_id is null and ' || format(ce, 'examScores') || ' and ' || format(SS, 'student_id') || ') or (application_id is not null and ' || format(ce, 'apps') || ')'),
    ('periodic_exams', format(ce, 'examScores') || ' and ' || format(SS, 'student_id')),
    ('stage_holds', '(' || format(ce, 'examScores') || ' or ' || format(ce, 'students') || ') and ' || format(SS, 'student_id')),
    ('students', format(ce, 'students') || ' and ' || format(SS, 'id')),
    ('student_private', format(ce, 'students') || ' and ' || format(SS, 'student_id')),
    ('users', '(' || format(ce, 'students') || ' and exists (select 1 from public.students s where s.user_id = users.id and ' || format(SS, 's.id') || ')) or (' || format(ce, 'teachers') || ' and role = ''teacher'')'),
    ('user_profiles', format(ce, 'teachers') || ' and exists (select 1 from public.teachers t where t.user_id = user_profiles.id)'),
    ('plan_assignments', '(' || format(ce, 'students') || ' or ' || format(ce, 'plans') || ') and ' || format(SP, 'plan_id')),
    ('room_assignments', '(assignee_type = ''student'' and (' || format(ce, 'students') || ' or ' || format(ce, 'rooms') || ') and ' || format(SS, 'assignee_id') || ') or (assignee_type = ''teacher'' and (' || format(ce, 'teachers') || ' or ' || format(ce, 'rooms') || '))'),
    ('teachers', format(ce, 'teachers')),
    ('audio_rooms', format(ce, 'rooms')),
    ('room_reminder_settings', format(ce, 'rooms')),
    ('program_plans', format(ce, 'plans') || ' and ' || format(SP, 'id')),
    ('plan_columns', format(ce, 'plans') || ' and ' || format(SP, 'plan_id')),
    ('plan_days', format(ce, 'plans') || ' and ' || format(SP, 'plan_id')),
    ('plan_stages', format(ce, 'plans') || ' and ' || format(SP, 'plan_id')),
    ('programs', format(ce, 'plans') || ' and (select public.staff_scope_all())'),
    ('exams', format(ce, 'exams')),
    ('exam_questions', format(ce, 'exams')),
    ('applications', format(ce, 'apps') || ' and ' || format(SP, 'plan_id')),
    ('plan_admission', format(ce, 'admplans') || ' and ' || format(SP, 'plan_id')),
    ('landing_page', format(ce, 'landing')),
    ('site_brand', format(ce, 'landing')),
    ('notification_templates', format(ce, 'nttpl')),
    ('nationality_names', format(ce, 'students'))
  ) v(t, q) loop
    if to_regclass('public.' || t) is null then continue; end if;
    foreach op in array array['insert', 'update', 'delete'] loop
      if t = 'site_brand' and op <> 'update' then continue; end if;
      if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'staff_' || op) then continue; end if;
      execute case op
        when 'insert' then format('create policy staff_insert on public.%I for insert to authenticated with check (%s)', t, q)
        when 'update' then format('create policy staff_update on public.%I for update to authenticated using (%s) with check (%s)', t, q, q)
        else format('create policy staff_delete on public.%I for delete to authenticated using (%s)', t, q) end;
    end loop;
  end loop;
end $$;

-- الدوال: تسمح لعضو الإدارة الذي يملك تعديل القسم، داخل نطاقه
do $$
declare d text; fn regprocedure; o text; n text; r record;
begin
  for r in select * from (values
    ('public.admin_create_account(text,text,text,text)', 'if public.get_current_user_role() is distinct from ''admin'' then raise exception',
       'if not (public.get_current_user_role() = ''admin'' or (p_role = ''student'' and public.can_edit(''students'') and public.staff_scope_all()) or (p_role = ''teacher'' and public.can_edit(''teachers''))) then raise exception'),
    ('public.admin_set_password(uuid,text)', 'if public.get_current_user_role() is distinct from ''admin'' then raise exception',
       'if not public.can_edit_user(p_user) then raise exception'),
    ('public.admin_update_account(uuid,text,text)', 'if public.get_current_user_role() is distinct from ''admin'' then raise exception',
       'if not public.can_edit_user(p_user) then raise exception'),
    ('public.admission_accept(uuid,uuid,uuid,date)', 'if public.get_current_user_role() is distinct from ''admin'' then raise exception',
       'if not public.can_edit(''apps'', null, (select ap.plan_id from public.applications ap where ap.id = p_app)) then raise exception'),
    ('public.cancel_scheduled_notifications(uuid[])', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not public.can_edit(''notify'') then raise exception'),
    ('public.decide_room_request(uuid,boolean,text)', 'if public.get_current_user_role() is distinct from ''admin'' then raise exception',
       'if not public.can_edit(''rooms'', (select rr.student_id from public.room_requests rr where rr.id = p_id)) then raise exception'),
    ('public.email_secret_create()', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not public.can_edit(''ntmail'') then raise exception'),
    ('public.email_status()', 'where public.get_current_user_role() = ''admin''',
       'where (public.get_current_user_role() = ''admin'' or public.has_perm(''ntmail'') or public.has_perm(''notify''))'),
    ('public.end_student(uuid,text,text)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.end_student_on(uuid,text,text,date)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.pause_student(uuid,text)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.pause_student_on(uuid,text,date)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.reactivate_student(uuid)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.restore_student(uuid)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.restore_student_v2(uuid,text,uuid,date,integer)', 'if public.get_current_user_role() <> ''admin'' then raise exception',
       'if not (public.can_edit(''students'', p_student) or public.can_edit(''actions'', p_student)) then raise exception'),
    ('public.oral_result(uuid,uuid,numeric,text)', 'if public.get_current_user_role() not in (''admin'', ''teacher'') then raise exception',
       'if public.get_current_user_role() not in (''admin'', ''teacher'') and not public.can_edit(''examScores'', p_student) then raise exception'),
    ('public.start_oral_exam(uuid,uuid)', 'if public.get_current_user_role() not in (''admin'', ''teacher'') then raise exception',
       'if public.get_current_user_role() not in (''admin'', ''teacher'') and not public.can_edit(''examScores'', p_student) then raise exception'),
    ('public.landing_publish()', 'if public.get_current_user_role() is distinct from ''admin'' then raise exception',
       'if not public.can_edit(''landing'') then raise exception'),
    ('public.leave_min_days_check()', 'if public.get_current_user_role() = ''admin'' then return new; end if;',
       'if public.get_current_user_role() = ''admin'' or public.can_edit(''leaves'', new.student_id) then return new; end if;'),
    ('public.rec_origin_guard()', 'if coalesce(public.get_current_user_role(), '''') <> ''admin'' then new.origin_at := now(); end if;',
       'if coalesce(public.get_current_user_role(), '''') <> ''admin'' and not public.can_edit(''recs'', new.student_id) then new.origin_at := now(); end if;'),
    ('public.memorized_of(uuid)', 'or public.is_my_student(p_student)',
       'or public.is_my_student(p_student) or (public.get_current_user_role() = ''staff'' and public.staff_active() and (public.staff_scope_all() or p_student = any (public.staff_scope_students())))')
  ) v(f, a, b) loop
    fn := r.f::regprocedure; d := pg_get_functiondef(fn);
    if position(r.a in d) = 0 then raise exception 'anchor missing in %', r.f; end if;
    execute replace(d, r.a, r.b);
  end loop;

  -- تصحيح الاختبارات: عضو الإدارة بقسم «درجات الاختبارات» (طلاب نطاقه) أو «طلبات التسجيل» (اختبارات القبول في خططه)
  d := pg_get_functiondef('public.grade_attempt(uuid,jsonb,text)'::regprocedure);
  o := 'if public.get_current_user_role() not in (''admin'', ''teacher'') then raise exception ''للمعلم والمشرف فقط''; end if;';
  if position(o in d) = 0 then raise exception 'anchor 1 missing in grade_attempt'; end if;
  d := replace(d, o, 'if public.get_current_user_role() not in (''admin'', ''teacher'') and not (public.can_edit(''examScores'') or public.can_edit(''apps'')) then raise exception ''للمعلم والمشرف فقط''; end if;');
  o := 'select * into x from public.exam_attempts where id = p_attempt; select * into e from public.exams where id = x.exam_id;';
  if position(o in d) = 0 then raise exception 'anchor 2 missing in grade_attempt'; end if;
  d := replace(d, o, o || E'\n  if public.get_current_user_role() = ''staff'' and not (case when x.application_id is null then public.can_edit(''examScores'', x.student_id) else public.can_edit(''apps'', null, (select ap.plan_id from public.applications ap where ap.id = x.application_id)) end) then raise exception ''ليست لديك صلاحية تصحيح هذا الاختبار''; end if;');
  o := 'if x.application_id is not null and public.get_current_user_role() <> ''admin''';
  if position(o in d) = 0 then raise exception 'anchor 3 missing in grade_attempt'; end if;
  d := replace(d, o, 'if x.application_id is not null and public.get_current_user_role() = ''teacher''');
  execute d;

  d := pg_get_functiondef('public.start_app_oral_exam(uuid)'::regprocedure);
  o := 'if public.get_current_user_role() not in (''admin'', ''teacher'') then raise exception ''للمعلم والمشرف فقط''; end if;';
  if position(o in d) = 0 then raise exception 'anchor 1 missing in start_app_oral_exam'; end if;
  d := replace(d, o, 'if public.get_current_user_role() not in (''admin'', ''teacher'') and not public.can_edit(''apps'', null, (select x.plan_id from public.applications x where x.id = p_app)) then raise exception ''للمعلم والمشرف فقط''; end if;');
  o := 'if public.get_current_user_role() <> ''admin'' then' || E'\n' || '    select id into me';
  if position(o in d) = 0 then raise exception 'anchor 2 missing in start_app_oral_exam'; end if;
  d := replace(d, o, 'if public.get_current_user_role() = ''teacher'' then' || E'\n' || '    select id into me');
  execute d;
end $$;
