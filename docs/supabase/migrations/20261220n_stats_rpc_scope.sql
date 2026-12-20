-- سد ثغرة: دوال الإحصاءات كانت تُرجع بيانات كل الطلاب لأي مستخدم (إضافات فقط، بتعديل شرط الدوال)
-- plan_metrics: المشرف ومهام النظام كل شيء؛ عضو الإدارة نطاقه؛ المعلم طلابه؛ الطالب نفسه فقط
-- honor_board: الطالب يرى لوحة خطته الحالية فقط (كما تعرضها صفحته)؛ المتقدم ومن لا دور له لا شيء
-- rule_matches: المشرف وعضو الإدارة بصلاحية القوالب ومهام النظام فقط
-- plan_commitment وfill_template: لدوال الخادم فقط
do $$ declare d text; o text; begin
  -- لوحة الشرف تحسب الالتزام عبر plan_commitment؛ تُحوَّل إلى الدالة الأساسية الداخلية حتى لا يقيدها شرط plan_metrics
  d := pg_get_functiondef('public.plan_commitment(uuid,date,date,uuid)'::regprocedure);
  o := 'from public.plan_metrics(p_plan, p_from, p_to, p_student) m';
  if position(o in d) > 0 then execute replace(d, o, 'from public.plan_metrics_base(p_plan, p_from, p_to, p_student) m');
  elsif position('plan_metrics_base(' in d) = 0 then raise exception 'anchor missing in plan_commitment'; end if;

  d := pg_get_functiondef('public.plan_metrics(uuid,date,date,uuid)'::regprocedure);
  o := 'where public.get_current_user_role() is distinct from ''staff'' or (select public.staff_scope_all()) or m.student_id = any ((select public.staff_scope_students())::uuid[])';
  if position(o in d) = 0 then raise exception 'anchor missing in plan_metrics'; end if;
  execute replace(d, o, 'where case (select public.get_current_user_role())
      when ''admin'' then true
      when ''staff'' then (select public.staff_scope_all()) or m.student_id = any ((select public.staff_scope_students())::uuid[])
      when ''teacher'' then public.is_my_student(m.student_id)
      when ''student'' then m.student_id = (select public.get_student_id_for_current_user())
      else auth.uid() is null end');

  d := pg_get_functiondef('public.honor_board(uuid,date,date)'::regprocedure);
  o := 'where public.get_current_user_role() is distinct from ''staff'' or (select public.staff_scope_all()) or h.student_id = any ((select public.staff_scope_students())::uuid[])';
  if position(o in d) = 0 then raise exception 'anchor missing in honor_board'; end if;
  execute replace(d, o, 'where case (select public.get_current_user_role())
      when ''admin'' then true
      when ''teacher'' then true
      when ''staff'' then (select public.staff_scope_all()) or h.student_id = any ((select public.staff_scope_students())::uuid[])
      when ''student'' then exists (select 1 from public.plan_assignments a, public.plan_assignments mine
          where a.student_id = h.student_id and a.ended_at is null
            and mine.student_id = (select public.get_student_id_for_current_user()) and mine.ended_at is null and mine.plan_id = a.plan_id)
      else auth.uid() is null end');

  d := pg_get_functiondef('public.rule_matches(uuid)'::regprocedure);
  o := 'select * into tp from public.notification_templates where id = p_template;';
  if position(o in d) = 0 then raise exception 'anchor missing in rule_matches'; end if;
  if position('ليست لديك صلاحية' in d) = 0 then
    execute replace(d, o, 'if auth.uid() is not null and coalesce(public.get_current_user_role(), '''') <> ''admin'' and not public.has_perm(''nttpl'') then raise exception ''ليست لديك صلاحية''; end if;' || E'\n  ' || o);
  end if;
end $$;

-- دوال داخلية لا تستعملها الواجهة، وكانت تُرجع بيانات أي طالب لأي مستخدم: تبقى لدوال الخادم ومهامه فقط
revoke execute on function public.plan_commitment(uuid, date, date, uuid) from public, anon, authenticated;
revoke execute on function public.fill_template(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.plan_commitment(uuid, date, date, uuid) to service_role;
grant execute on function public.fill_template(text, uuid, jsonb) to service_role;
