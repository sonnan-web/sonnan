-- أي تصحيح أو حذف لرصد يسري على المنصة كلها: علامات الإنجاز، وتوقف الاختبار، ومحاولة الاختبار الفارغة.

-- ١) رفع التوقف للاختبار إذا لم يعد شرطه متحققًا (نفس شرط إنشائه في sync_stage_holds)
create or replace function public.release_false_holds(p_student uuid default null)
returns integer language plpgsql security definer set search_path to '' as $f$
declare h record; b record; mc uuid; mp uuid; sc uuid; thr numeric; ok boolean; days int; n int := 0;
begin
  for h in select sh.id hid, sh.student_id sid, st.*, (p.pointer_mode = 'separate' and p.measure_by = 'recitation') byrec
      from public.stage_holds sh
      join public.plan_stages st on st.id = sh.stage_id
      join public.program_plans p on p.id = st.plan_id
      join public.students s on s.id = sh.student_id and s.status = 'active' and not s.is_archived
      join public.plan_assignments pa on pa.student_id = sh.student_id and pa.plan_id = st.plan_id and pa.ended_at is null
      where sh.hold_to is null and (p_student is null or sh.student_id = p_student) loop
    mc := null; mp := null; thr := null;
    select c.id, c.pair_column_id into mc, mp from public.plan_columns c
      where c.plan_id = h.plan_id and c.is_progress and c.detail_of is null and c.range_role in ('start', 'single') order by c.seq limit 1;
    select * into b from public.stage_bounds(h.id);
    if b.stop_day is null then continue; end if;
    sc := coalesce(h.stop_column_id, h.end_column_id);
    if mc is not null and sc in (mc, mp) then
      if h.stop_value is null then thr := h.end_value;
      else
        select max(case when (pd.vals->>(coalesce(mp, mc)::text)) ~ '^-?[0-9.]+$' then (pd.vals->>(coalesce(mp, mc)::text))::numeric end) into thr
          from public.plan_days pd where pd.plan_id = h.plan_id and pd.day_number < b.stop_day;
      end if;
    end if;
    select count(*), coalesce(bool_or(case when thr is not null
        then greatest(case when h.byrec then t.t_cov0 else t.cov0 end, case when h.byrec then t.t_cov1 else t.cov1 end) >= thr
        else (case when h.byrec then t.t_day_n else t.day_n end) >= b.stop_day end), false) into days, ok
      from public.plan_timeline_compute_u(h.sid, h.plan_id) t;
    if days = 0 or ok then continue; end if;
    -- محاولة بدأت ولم يُجب فيها شيء ولم يُرصد: لا تُحسب عليه. وما فيه إجابة أو درجة يبقى كما هو
    delete from public.exam_attempts x using public.exams e
      where e.id = x.exam_id and e.stage_id = h.id and x.student_id = h.sid and x.status = 'in_progress'
        and x.score is null and x.submitted_at is null
        and coalesce(x.answers, '{}'::jsonb) = '{}'::jsonb and coalesce(x.marks, '{}'::jsonb) = '{}'::jsonb;
    delete from public.stage_holds where id = h.hid;
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function public.release_false_holds(uuid) from public, anon, authenticated;

-- ٢) المزامنة (كل ساعة، وعند فتح صفحة الطالب أو قسم الاختبارات) ترفع الخاطئ قبل أن تنشئ الجديد
do $m$
declare s text := pg_get_functiondef('public.sync_stage_holds(uuid)'::regprocedure);
  k text := E'begin\n  for a in select s.id sid, pa.plan_id,';
begin
  if (length(s) - length(replace(s, k, ''))) / length(k) <> 1 then raise exception 'anchor'; end if;
  execute replace(s, k, E'begin\n  perform public.release_false_holds(p_student);\n  for a in select s.id sid, pa.plan_id,');
end $m$;

-- ٣) عند تصحيح رصد أو حذفه أو استرجاعه: تزول علامات الإنجاز التي نتجت عنه وحده، ثم تُراجع التوقفات فورًا
create or replace function public.rec_change_propagate()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare mc uuid; top numeric; retired boolean;
begin
  if pg_trigger_depth() > 3 then return null; end if;
  if not exists (select 1 from public.students where id = old.student_id) then return null; end if;
  retired := tg_op = 'DELETE' or (old.superseded_by is null and new.superseded_by is not null);
  if retired and old.memo_to is not null and old.plan_id is not null then
    select c.id into mc from public.plan_columns c
      where c.plan_id = old.plan_id and c.is_progress and c.detail_of is null and c.range_role = 'start' and c.value_type = 'number' order by c.seq limit 1;
    if mc is not null then
      select coalesce(max(r.memo_to), 0) into top from public.plan_recitations r
        where r.student_id = old.student_id and r.superseded_by is null and r.plan_id = old.plan_id and r.id <> old.id;
      delete from public.plan_progress pp using public.plan_days d
        where d.id = pp.plan_day_id and d.plan_id = old.plan_id and pp.student_id = old.student_id and pp.done_at = old.created_at
          and (d.vals->>(mc::text)) ~ '^-?[0-9.]+$' and (d.vals->>(mc::text))::numeric > top;
    end if;
  end if;
  perform public.refresh_student_cache(old.student_id); -- المزامنة تقرأ المسار المخزّن، فيُحدَّث أولًا
  perform public.sync_stage_holds(old.student_id);
  return null;
end $f$;
revoke all on function public.rec_change_propagate() from public, anon, authenticated;

drop trigger if exists zz_rec_propagate_upd on public.plan_recitations;
create trigger zz_rec_propagate_upd after update on public.plan_recitations for each row
  when (old.superseded_by is distinct from new.superseded_by or old.memo_to is distinct from new.memo_to or old.vals is distinct from new.vals or old.rec_date is distinct from new.rec_date or old.status is distinct from new.status)
  execute function public.rec_change_propagate();
drop trigger if exists zz_rec_propagate_del on public.plan_recitations;
create trigger zz_rec_propagate_del after delete on public.plan_recitations for each row execute function public.rec_change_propagate();
