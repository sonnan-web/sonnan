-- إيقاف المرحلة حسب القيمة التي حددها المشرف في عمود المرحلة (مثل «الحفظ إلى حديث = 130»)
-- كان الإيقاف يُحسب بمؤشر يوم الخطة، والمؤشر يتقدم يومًا مع كل جلسة حتى لو سمّع الطالب أقل من الواجب،
-- فيُوقَف الطالب البطيء قبل أن يبلغ نهاية المرحلة فعلًا.
-- الآن: إذا كان عمود المرحلة هو عمود التقدم الأساسي في الخطة، يُوقَف الطالب في أول يوم عمل
-- يكون فيه ما سمّعه قد بلغ القيمة المحددة. وأي مرحلة على عمود آخر تبقى على الطريقة السابقة.
-- استبدال للدالة فقط، بلا حذف ولا تغيير في الجداول.

create or replace function public.sync_stage_holds(p_student uuid default null::uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare a record; st record; b record; h record; passed boolean; d date; since date;
  mc uuid; mp uuid; sc uuid; thr numeric;
begin
  for a in select s.id sid, pa.plan_id, (p.pointer_mode = 'separate' and p.measure_by = 'recitation') byrec from public.students s
      join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
      join public.program_plans p on p.id = pa.plan_id
      where s.status = 'active' and not s.is_archived and (p_student is null or s.id = p_student) loop
    mc := null; mp := null;
    select c.id, c.pair_column_id into mc, mp from public.plan_columns c
      where c.plan_id = a.plan_id and c.is_progress and c.detail_of is null and c.range_role in ('start', 'single') order by c.seq limit 1;
    for st in select * from public.plan_stages where plan_id = a.plan_id order by seq loop
      select * into h from public.stage_holds where student_id = a.sid and stage_id = st.id;
      if found then if h.hold_to is null then exit; end if; continue; end if;
      select * into b from public.stage_bounds(st.id);
      if b.stop_day is null then continue; end if;
      select exists (select 1 from public.exam_attempts x join public.exams e on e.id = x.exam_id where e.stage_id = st.id and x.student_id = a.sid and x.passed) into passed;
      if passed then continue; end if;
      since := coalesce(st.active_from, (st.created_at at time zone 'Asia/Riyadh')::date);
      sc := coalesce(st.stop_column_id, st.end_column_id);
      thr := null;
      if mc is not null and sc in (mc, mp) then
        if st.stop_value is null then thr := st.end_value;
        else
          -- نقطة توقف مخصصة: يتوقف قبل يوم التوقف، أي بعد بلوغ آخر قيمة في اليوم الذي قبله
          select max(case when (pd.vals->>(coalesce(mp, mc)::text)) ~ '^-?[0-9.]+$' then (pd.vals->>(coalesce(mp, mc)::text))::numeric end) into thr
            from public.plan_days pd where pd.plan_id = a.plan_id and pd.day_number < b.stop_day;
        end if;
      end if;
      if thr is not null then
        select min(t.dt) into d from public.plan_timeline_core_u(a.sid, a.plan_id) t
          where t.kind = 'work' and (case when a.byrec then t.t_cov0 else t.cov0 end) >= thr;
      else
        select min(t.dt) into d from public.plan_timeline_core_u(a.sid, a.plan_id) t where t.kind = 'work' and (case when a.byrec then t.t_day_n else t.day_n end) >= b.stop_day;
      end if;
      if d is not null and d >= since then insert into public.stage_holds (student_id, stage_id, hold_from) values (a.sid, st.id, d) on conflict do nothing; end if;
      if d is not null and d < since then continue; end if;
      exit;
    end loop;
  end loop;
end $function$;
