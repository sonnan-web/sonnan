-- روابط الإحصائيات: عدد المعلمين غير المؤرشفين وتوزيعهم على البرامج (من خطط طلابهم المنتظمين)، بلا أسماء
do $mig$
declare s text; a text := $a$'actions', (select count(*) from follow_up_actions f join st on st.id = f.student_id where f.case_date between p_from and p_to)$a$;
begin
  s := pg_get_functiondef('public.stats_feed(text,date,date)'::regprocedure);
  if position(a in s) = 0 then raise exception 'anchor missing'; end if;
  s := replace(s, a, a || $b$,
    'teachers', jsonb_build_object(
      'total', (select count(*) from teachers t where not t.is_archived),
      'plans', (select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'n', x.n) order by x.n desc, p.name), '[]') from (
        select pa.plan_id, count(distinct t.id) n from teachers t join st on st.teacher_id = t.id and st.status = 'active'
          join plan_assignments pa on pa.student_id = st.id and pa.ended_at is null
        where not t.is_archived group by 1) x join program_plans p on p.id = x.plan_id))$b$);
  execute s;
end $mig$;
