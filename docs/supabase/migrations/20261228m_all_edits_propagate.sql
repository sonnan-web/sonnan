-- كل تعديل يمسّ التوقف للاختبار يسري فورًا: نتيجة الاختبار، خطة الطالب، إعدادات المرحلة، تنفيذ الطالب
-- التوقف المرفوع يُحفظ بتاريخه، ويعود كما كان إذا عاد سببه
create table if not exists public.stage_holds_released (
  student_id uuid not null references public.students(id) on delete cascade,
  stage_id uuid not null references public.plan_stages(id) on delete cascade,
  hold_from date not null, released_at timestamptz not null default now(), primary key (student_id, stage_id));
alter table public.stage_holds_released enable row level security;
revoke all on public.stage_holds_released from anon, authenticated;

-- هل سبب التوقف متحقق الآن؟ (null: الطالب غير منتظم أو بلا خطة، فلا يُحكم عليه)
create or replace function public.stage_hold_valid(p_student uuid, p_stage uuid)
returns boolean language plpgsql stable security definer set search_path to '' as $f$
declare st record; b record; mc uuid; mp uuid; sc uuid; thr numeric; ok boolean; days int; byrec boolean;
begin
  if not exists (select 1 from public.students s join public.plan_assignments pa on pa.student_id = s.id and pa.ended_at is null
    where s.id = p_student and s.status = 'active' and not s.is_archived) then return null; end if;
  select * into st from public.plan_stages where id = p_stage;
  if not exists (select 1 from public.plan_assignments pa where pa.student_id = p_student and pa.ended_at is null and pa.plan_id = st.plan_id) then return false; end if;
  select * into b from public.stage_bounds(p_stage);
  if b.stop_day is null then return false; end if;
  select (p.pointer_mode = 'separate' and p.measure_by = 'recitation') into byrec from public.program_plans p where p.id = st.plan_id;
  select c.id, c.pair_column_id into mc, mp from public.plan_columns c
    where c.plan_id = st.plan_id and c.is_progress and c.detail_of is null and c.range_role in ('start', 'single') order by c.seq limit 1;
  sc := coalesce(st.stop_column_id, st.end_column_id);
  if mc is not null and sc in (mc, mp) then
    if st.stop_value is null then thr := st.end_value;
    else
      select max(case when (pd.vals->>(coalesce(mp, mc)::text)) ~ '^-?[0-9.]+$' then (pd.vals->>(coalesce(mp, mc)::text))::numeric end) into thr
        from public.plan_days pd where pd.plan_id = st.plan_id and pd.day_number < b.stop_day;
    end if;
  end if;
  select count(*), coalesce(bool_or(case when thr is not null
      then greatest(case when byrec then t.t_cov0 else t.cov0 end, case when byrec then t.t_cov1 else t.cov1 end) >= thr
      else (case when byrec then t.t_day_n else t.day_n end) >= b.stop_day end), false) into days, ok
    from public.plan_timeline_compute_u(p_student, st.plan_id) t;
  return case when days = 0 then null else ok end;
end $f$;
revoke all on function public.stage_hold_valid(uuid, uuid) from public, anon, authenticated;

create or replace function public.release_false_holds(p_student uuid default null)
returns integer language plpgsql security definer set search_path to '' as $f$
declare h record; n int := 0;
begin
  for h in select sh.* from public.stage_holds sh where sh.hold_to is null and (p_student is null or sh.student_id = p_student) loop
    if public.stage_hold_valid(h.student_id, h.stage_id) is distinct from false then continue; end if;
    -- محاولة بدأت ولم يُجب فيها شيء ولم يُرصد: لا تُحسب عليه. وما فيه إجابة أو درجة يبقى كما هو
    delete from public.exam_attempts x using public.exams e
      where e.id = x.exam_id and e.stage_id = h.stage_id and x.student_id = h.student_id and x.status = 'in_progress'
        and x.score is null and x.submitted_at is null
        and coalesce(x.answers, '{}'::jsonb) = '{}'::jsonb and coalesce(x.marks, '{}'::jsonb) = '{}'::jsonb;
    insert into public.stage_holds_released (student_id, stage_id, hold_from) values (h.student_id, h.stage_id, h.hold_from)
      on conflict (student_id, stage_id) do update set hold_from = excluded.hold_from, released_at = now();
    delete from public.stage_holds where id = h.id;
    n := n + 1;
  end loop;
  for h in select r.*, st.plan_id, st.seq from public.stage_holds_released r join public.plan_stages st on st.id = r.stage_id
      where p_student is null or r.student_id = p_student order by r.student_id, st.seq loop
    if exists (select 1 from public.stage_holds x where x.student_id = h.student_id and x.stage_id = h.stage_id) then
      delete from public.stage_holds_released where student_id = h.student_id and stage_id = h.stage_id; continue; end if;
    -- المراحل بالترتيب: لا تعود مرحلة وقبلها مرحلة مفتوحة، وإذا عادت مرحلة رُفع توقف ما بعدها حتى تُجتاز
    if exists (select 1 from public.stage_holds x join public.plan_stages s2 on s2.id = x.stage_id where x.student_id = h.student_id and x.hold_to is null and s2.plan_id = h.plan_id and s2.seq < h.seq) then continue; end if;
    if public.stage_hold_valid(h.student_id, h.stage_id) and not exists (select 1 from public.exam_attempts x join public.exams e on e.id = x.exam_id
        where e.stage_id = h.stage_id and x.student_id = h.student_id and x.passed) then
      delete from public.stage_holds_released where student_id = h.student_id and stage_id = h.stage_id;
      insert into public.stage_holds_released (student_id, stage_id, hold_from)
        select x.student_id, x.stage_id, x.hold_from from public.stage_holds x join public.plan_stages s2 on s2.id = x.stage_id
          where x.student_id = h.student_id and x.hold_to is null and s2.plan_id = h.plan_id and s2.seq > h.seq
        on conflict (student_id, stage_id) do update set hold_from = excluded.hold_from, released_at = now();
      delete from public.stage_holds x using public.plan_stages s2 where s2.id = x.stage_id and x.student_id = h.student_id and x.hold_to is null and s2.plan_id = h.plan_id and s2.seq > h.seq;
      insert into public.stage_holds (student_id, stage_id, hold_from) values (h.student_id, h.stage_id, h.hold_from) on conflict do nothing;
    end if;
  end loop;
  return n;
end $f$;
revoke all on function public.release_false_holds(uuid) from public, anon, authenticated;

-- نتيجة الاختبار: تصحيحها أو حذفها يفتح التوقف أو يغلقه
create or replace function public.exam_change_propagate()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare st uuid;
begin
  if old.student_id is null or not exists (select 1 from public.students where id = old.student_id) then return null; end if;
  select e.stage_id into st from public.exams e where e.id = old.exam_id;
  if st is null then return null; end if;
  if exists (select 1 from public.exam_attempts x join public.exams e on e.id = x.exam_id where e.stage_id = st and x.student_id = old.student_id and x.passed) then
    update public.stage_holds set hold_to = (now() at time zone 'Asia/Riyadh')::date where student_id = old.student_id and stage_id = st and hold_to is null;
  elsif old.passed then
    update public.stage_holds set hold_to = null where student_id = old.student_id and stage_id = st and hold_to is not null;
  end if;
  perform public.sync_stage_holds(old.student_id);
  return null;
end $f$;
revoke all on function public.exam_change_propagate() from public, anon, authenticated;
drop trigger if exists zz_exam_propagate_upd on public.exam_attempts;
create trigger zz_exam_propagate_upd after update on public.exam_attempts for each row when (old.passed is distinct from new.passed) execute function public.exam_change_propagate();
drop trigger if exists zz_exam_propagate_del on public.exam_attempts;
create trigger zz_exam_propagate_del after delete on public.exam_attempts for each row when (old.passed) execute function public.exam_change_propagate();

-- خطة الطالب (نقل، تاريخ البداية، يوم البداية، إنهاء) وإلغاء التنفيذ
create or replace function public.holds_sync_students()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare sid uuid;
begin
  if tg_op = 'DELETE' then for sid in select distinct student_id from old_rows loop perform public.sync_stage_holds(sid); end loop;
  else for sid in select distinct student_id from new_rows loop perform public.sync_stage_holds(sid); end loop; end if;
  return null;
end $f$;
revoke all on function public.holds_sync_students() from public, anon, authenticated;
drop trigger if exists zz_holds_ins on public.plan_assignments;
create trigger zz_holds_ins after insert on public.plan_assignments referencing new table as new_rows for each statement execute function public.holds_sync_students();
drop trigger if exists zz_holds_upd on public.plan_assignments;
create trigger zz_holds_upd after update on public.plan_assignments referencing new table as new_rows for each statement execute function public.holds_sync_students();
drop trigger if exists zz_holds_del on public.plan_progress;
create trigger zz_holds_del after delete on public.plan_progress referencing old table as old_rows for each statement execute function public.holds_sync_students();

-- إعدادات المرحلة
create or replace function public.stage_change_propagate()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare pid uuid := coalesce(new.plan_id, old.plan_id); sid uuid;
begin
  for sid in select pa.student_id from public.plan_assignments pa join public.students s on s.id = pa.student_id and s.status = 'active' and not s.is_archived
      where pa.plan_id = pid and pa.ended_at is null loop perform public.sync_stage_holds(sid); end loop;
  for sid in select distinct h.student_id from public.stage_holds h join public.plan_stages st on st.id = h.stage_id
      where st.plan_id = pid and h.hold_to is null loop perform public.refresh_student_cache(sid); end loop;
  return null;
end $f$;
revoke all on function public.stage_change_propagate() from public, anon, authenticated;
drop trigger if exists zz_stage_propagate on public.plan_stages;
create trigger zz_stage_propagate after insert or update or delete on public.plan_stages for each row execute function public.stage_change_propagate();
