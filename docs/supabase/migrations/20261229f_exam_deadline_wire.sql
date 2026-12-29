-- أيام التأخر المحتسبة تدخل في التعثر (مسار التسميع، أو التنفيذ لخطة بلا تسميع) وتظهر في حالة اليوم
do $$ declare d text; a text; b text; begin
  d := pg_get_functiondef('public.track_stumbles_core(uuid,uuid)'::regprocedure);
  if position('exam_late_days' in d) = 0 then
    a := 'or exists (select 1 from xover o where o.student_id = w.student_id and o.dt = w.dt))';
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor stumbles'; end if;
    execute replace(d, a, a || E'\n  union all\n  select w.student_id, w.plan_id, w.dt, case when w.recitation_mode = ''none'' then ''execution'' else ''recitation'' end from w join public.exam_late_days ld on ld.student_id = w.student_id and ld.dt = w.dt where w.kind = ''hold''');
  end if;
  d := pg_get_functiondef('public.day_states_core(uuid,uuid)'::regprocedure);
  if position('exam_late' in d) = 0 then
    a := 'case when x.kind = ''hold'' then ''hold'''; b := 'case when x.kind = ''hold'' then case when exists (select 1 from ts /* exam_late */ where ts.student_id = x.student_id and ts.dt = x.dt) then ''stumble'' else ''hold'' end';
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor day_states'; end if;
    execute replace(d, a, b);
  end if;
end $$;

select cron.schedule('run-exam-deadlines', '11 * * * *', 'select public.run_exam_deadlines()');
