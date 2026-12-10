-- خيار في ضوابط الخطة: discipline_rules.makeup_keeps_stumble = 'true'
-- عندها يبقى يوم التعثر محسوبًا في الانضباط حتى لو عُوِّض، ويُعرض اليوم «معوَّض».
-- بلا الخيار (الافتراضي) يبقى السلوك كما هو: التعويض خلال المهلة يلغي التعثر.

CREATE OR REPLACE FUNCTION public.track_stumbles_core(p_student uuid DEFAULT NULL::uuid, p_plan uuid DEFAULT NULL::uuid)
 RETURNS TABLE(student_id uuid, plan_id uuid, dt date, track text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with tl as (select * from public.plan_timeline_core(p_student, p_plan)),
  today as (select (now() at time zone 'Asia/Riyadh')::date t),
  pl as (select p.id, p.recitation_mode, p.recitation_days, p.student_execution, p.discipline_rules r,
           coalesce((p.discipline_rules->>'makeup_within_days')::int, 100000) mkw,
           coalesce(p.discipline_rules->>'makeup_keeps_stumble', '') = 'true' keep,
           coalesce(nullif(p.discipline_rules->>'leave_max', '')::int, nullif(p.discipline_rules->>'leave_max_month', '')::int) lmax from public.program_plans p),
  st as (select a.student_id, a.start_date from public.plan_assignments a where a.ended_at is null),
  w as (select tl.student_id, tl.plan_id, tl.dt, tl.kind, pl.recitation_mode, pl.recitation_days, pl.student_execution, pl.r, pl.mkw, pl.keep, pl.lmax, st.start_date
        from tl join pl on pl.id = tl.plan_id join st on st.student_id = tl.student_id, today where tl.dt < today.t),
  lv as (select w.*, row_number() over (partition by w.student_id, public.disc_period_key(w.r, w.start_date, w.dt) order by w.dt) rn from w where w.kind = 'leave'),
  over as (select * from lv where lv.lmax is not null and lv.rn > lv.lmax),
  cand as (select w.student_id, w.plan_id, w.dt, w.kind, w.recitation_mode, w.recitation_days, w.mkw, w.keep from w where w.kind in ('work', 'pretask')
           union all select o.student_id, o.plan_id, o.dt, o.kind, o.recitation_mode, o.recitation_days, o.mkw, o.keep from over o)
  select c.student_id, c.plan_id, c.dt, 'recitation' from cand c
  where c.recitation_mode <> 'none' and (c.recitation_mode = 'daily' or extract(dow from c.dt)::int = any(coalesce(c.recitation_days, '{}')))
    and (c.kind = 'leave' or (
      not exists (select 1 from public.plan_recitations r where r.student_id = c.student_id and r.superseded_by is null and r.rec_date = c.dt and r.status in ('present', 'makeup', 'review_only'))
      and (c.keep or not exists (select 1 from public.plan_recitations r where r.student_id = c.student_id and r.superseded_by is null and r.status = 'makeup' and r.makes_up_date = c.dt and r.rec_date - c.dt <= c.mkw))))
  union all
  select w.student_id, w.plan_id, w.dt, 'execution' from w
  where w.student_execution = 'counts' and (
    (w.kind = 'work' and not exists (select 1 from public.plan_progress pp where pp.student_id = w.student_id and (pp.done_at at time zone 'Asia/Riyadh')::date = w.dt))
    or exists (select 1 from over o where o.student_id = w.student_id and o.dt = w.dt))
$function$;

CREATE OR REPLACE FUNCTION public.day_states_core(p_student uuid DEFAULT NULL::uuid, p_plan uuid DEFAULT NULL::uuid)
 RETURNS TABLE(student_id uuid, plan_id uuid, dt date, day_n integer, state text, made_up_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with tl as (select * from public.plan_timeline_core(p_student, p_plan)),
  today as (select (now() at time zone 'Asia/Riyadh')::date t),
  ts as (select distinct t.student_id, t.dt from public.track_stumbles_core(p_student, p_plan) t),
  mcol as (select distinct on (c.plan_id) c.plan_id pid, c.id mc, c.pair_column_id mp from public.plan_columns c
           where c.is_progress and c.detail_of is null and c.range_role in ('start', 'single') order by c.plan_id, c.seq),
  x as (select tl.*, p.recitation_mode rm, d.vals dv, m.mc, m.mp,
      coalesce(p.discipline_rules->>'makeup_keeps_stumble', '') = 'true' keep,
      (select min(r.rec_date) from public.plan_recitations r where r.student_id = tl.student_id and r.superseded_by is null and r.status = 'makeup' and r.makes_up_date = tl.dt) mk,
      case when p.recitation_mode = 'none' then exists (select 1 from public.plan_progress pp where pp.student_id = tl.student_id and (pp.done_at at time zone 'Asia/Riyadh')::date = tl.dt)
           else exists (select 1 from public.plan_recitations r where r.student_id = tl.student_id and r.superseded_by is null and r.rec_date = tl.dt and r.status in ('present', 'makeup', 'review_only')) end rec,
      (select bool_or(r.vals ? m.mc::text) from public.plan_recitations r where r.student_id = tl.student_id and r.superseded_by is null and r.rec_date = tl.dt and r.status in ('present', 'makeup', 'review_only')) main_rec
    from tl join public.program_plans p on p.id = tl.plan_id
    left join public.plan_days d on d.plan_id = tl.plan_id and d.day_number = tl.day_n
    left join mcol m on m.pid = tl.plan_id)
  select x.student_id, x.plan_id, x.dt, x.day_n,
    case when x.kind = 'hold' then 'hold'
         when x.kind = 'vacation' then case when x.mk is not null then 'madeup' else 'vacation' end
         when x.kind = 'leave' then case when x.mk is not null then 'madeup' when exists (select 1 from ts where ts.student_id = x.student_id and ts.dt = x.dt) then 'stumble' else 'leave' end
         when x.rec then
           case when x.rm = 'none' then 'done'
                when x.mc is not null and x.dv ? x.mc::text and coalesce(x.dv->>(x.mc::text), '') not in ('', 'false') and not coalesce(x.main_rec, false) then 'done'
                when x.mc is not null and x.mp is not null and (x.dv->>(x.mp::text)) ~ '^-?[0-9.]+$' and x.cov1 < (x.dv->>(x.mp::text))::numeric then 'done'
                else 'done' end
         when x.dt >= (select t from today) then 'pending'
         when x.mk is not null and (x.keep or not exists (select 1 from ts where ts.student_id = x.student_id and ts.dt = x.dt)) then 'madeup'
         else 'stumble' end,
    x.mk
  from x
$function$;
