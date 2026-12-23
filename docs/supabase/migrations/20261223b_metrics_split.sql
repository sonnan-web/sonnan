-- مؤشرات لوحة التقارير مفصولة: الالتزام ومستوى الإنجاز لكلٍّ من رصد المعلم (التسميع) وتنفيذ الطالب (الواجب)، والضبط
-- إضافة فقط: دالتان جديدتان، ولا يتغير شيء من الدوال القائمة.
-- الالتزام: لكل يوم دراسة مضى في الفترة، نصيب المهام المطلوبة (بأوزانها في الخطة) التي أُنجزت؛ ثم متوسط الأيام.
--   التسميع: مهام المعلم (executor = teacher/both) التي رُصدت أو عُوّضت. الواجب: مهام الطالب (student/both) التي علّم عليها.
-- مستوى الإنجاز: ما بلغه في المهمة الأساسية ÷ ما كان مطلوبًا في الفترة (مؤشر المعلم للتسميع، ومؤشر الطالب للواجب).
-- الضبط: متوسط درجة التسميع ÷ الدرجة العظمى × 100.

create or replace function public.plan_metrics_split_core(p_plan uuid default null, p_from date default null, p_to date default null)
returns table(student_id uuid, iltizam_t numeric, iltizam_s numeric, dabt numeric, ach_t numeric, ach_s numeric)
language sql stable security definer set search_path to '' as $function$
with tl as (select t.student_id, t.plan_id, t.dt, t.day_n, t.kind,
    t.cov0, t.cov1, coalesce(t.t_cov0, t.cov0) tcov0, coalesce(t.t_cov1, t.cov1) tcov1
  from public.plan_timeline_core_u(null, p_plan) t),
today as (select (now() at time zone 'Asia/Riyadh')::date t),
st as (
  select s.id sid, a.plan_id pid, greatest(1, coalesce(a.start_day, 1)) sday, p.recitation_mode, p.student_execution,
    coalesce((p.score_rules->>'max')::numeric, 10) smax,
    (select max(d.day_number) from public.plan_days d where d.plan_id = a.plan_id) nd
  from public.students s
  join public.plan_assignments a on a.student_id = s.id and a.ended_at is null
  join public.program_plans p on p.id = a.plan_id
  where s.status = 'active' and not s.is_archived and (p_plan is null or a.plan_id = p_plan)),
win as (select tl.* from tl, today where tl.kind = 'work' and tl.dt < today.t and (p_from is null or tl.dt >= p_from) and (p_to is null or tl.dt <= p_to)),
pd as (select win.student_id sid, win.dt, d.id day_id, d.vals, st.pid
  from win join st on st.sid = win.student_id join public.plan_days d on d.plan_id = st.pid and d.day_number = win.day_n),
tk as (select c.plan_id pid, c.id main, c.pair_column_id pair, c.weight, c.executor from public.plan_columns c
  where c.counts and c.detail_of is null and c.range_role in ('start', 'single') and c.executor not in ('none', 'info')),
req as (select pd.sid, pd.dt, tk.weight, tk.executor,
    exists (select 1 from public.plan_progress pp where pp.student_id = pd.sid and pp.plan_day_id = pd.day_id and pp.column_id in (tk.main, tk.pair)) sdone,
    (exists (select 1 from public.plan_recitations r where r.student_id = pd.sid and r.rec_date = pd.dt and r.superseded_by is null and r.status in ('present', 'makeup', 'review_only')
        and not (r.status = 'makeup' and r.makes_up_date is not null)
        and (r.vals ? tk.main::text or (tk.pair is not null and r.vals ? tk.pair::text)))
     or exists (select 1 from public.plan_recitations r where r.student_id = pd.sid and r.makes_up_date = pd.dt and r.superseded_by is null and r.status = 'makeup'
        and (r.vals ? tk.main::text or (tk.pair is not null and r.vals ? tk.pair::text)))) tdone
  from pd join tk on tk.pid = pd.pid
  where pd.vals ? tk.main::text and coalesce(pd.vals->>(tk.main::text), '') not in ('', 'false')),
side as (select sid, dt, 't'::text sd, weight, tdone dn from req where executor in ('teacher', 'both')
  union all select sid, dt, 's', weight, sdone from req where executor in ('student', 'both')),
w as (select side.*, coalesce(sum(weight) over (partition by sid, dt, sd), 0) given,
    count(*) filter (where weight is null) over (partition by sid, dt, sd) free, count(*) over (partition by sid, dt, sd) n from side),
w2 as (select w.*, coalesce(weight, greatest(0, 100 - given) / nullif(free, 0), 0) raw from w),
w3 as (select w2.*, case when sum(raw) over (partition by sid, dt, sd) > 0 then raw / sum(raw) over (partition by sid, dt, sd) else 1.0 / n end wt from w2),
sc as (select sid, sd, dt, sum(wt * dn::int) s from w3 group by sid, sd, dt),
mcol as (select distinct on (c.plan_id) c.plan_id pid, c.id mc, c.pair_column_id mp, c.range_role = 'start' isrange from public.plan_columns c
  where c.is_progress and c.detail_of is null and c.range_role in ('start', 'single') order by c.plan_id, c.seq),
dv as (select d.plan_id pid, d.day_number dn, m.isrange,
    (d.vals ? m.mc::text and coalesce(d.vals->>(m.mc::text), '') not in ('', 'false')) hm,
    case when coalesce(d.vals->>(coalesce(m.mp, m.mc)::text), '') ~ '^-?[0-9.]+$' then (d.vals->>(coalesce(m.mp, m.mc)::text))::numeric end tov
  from public.plan_days d join mcol m on m.pid = d.plan_id),
tg as (select pid, dn, case when isrange then coalesce(max(case when hm then tov end) over (partition by pid order by dn), 0)
    else count(*) filter (where hm) over (partition by pid order by dn) end t from dv),
tla as (select tl.student_id sid,
    count(*) filter (where tl.kind = 'work' and tl.dt < today.t and p_from is not null and tl.dt < p_from)::int n0,
    count(*) filter (where tl.kind = 'work' and tl.dt < today.t and (p_to is null or tl.dt <= p_to))::int n1,
    (array_agg(tl.cov0 order by tl.dt))[1] s_init,
    (array_agg(tl.cov1 order by tl.dt desc) filter (where tl.dt < today.t and p_from is not null and tl.dt < p_from))[1] s_pre,
    (array_agg(tl.cov1 order by tl.dt desc) filter (where tl.dt < today.t and (p_to is null or tl.dt <= p_to)))[1] s_end,
    (array_agg(tl.tcov0 order by tl.dt))[1] t_init,
    (array_agg(tl.tcov1 order by tl.dt desc) filter (where tl.dt < today.t and p_from is not null and tl.dt < p_from))[1] t_pre,
    (array_agg(tl.tcov1 order by tl.dt desc) filter (where tl.dt < today.t and (p_to is null or tl.dt <= p_to)))[1] t_end
  from tl, today group by tl.student_id),
agg as (select st.sid, st.pid, st.sday, st.nd, coalesce(tla.n0, 0) n0, coalesce(tla.n1, 0) n1,
    coalesce(tla.s_init, 0) si, tla.s_pre, tla.s_end, coalesce(tla.t_init, 0) ti, tla.t_pre, tla.t_end
  from st left join tla on tla.sid = st.sid where exists (select 1 from mcol where mcol.pid = st.pid)),
a2 as (select agg.*,
    (select t from tg where tg.pid = agg.pid and tg.dn = least(agg.nd, agg.sday + agg.n0 - 1)) t0x,
    (select t from tg where tg.pid = agg.pid and tg.dn = least(agg.nd, agg.sday + agg.n1 - 1)) t1x
  from agg),
a3 as (select sid,
    greatest(0, coalesce(s_end, si) - coalesce(s_pre, si)) done_s,
    greatest(0, (case when n1 > 0 then greatest(coalesce(t1x, si), si) else si end) - (case when n0 > 0 then greatest(coalesce(t0x, si), si) else si end)) due_s,
    greatest(0, coalesce(t_end, ti) - coalesce(t_pre, ti)) done_t,
    greatest(0, (case when n1 > 0 then greatest(coalesce(t1x, ti), ti) else ti end) - (case when n0 > 0 then greatest(coalesce(t0x, ti), ti) else ti end)) due_t
  from a2),
dab as (select r.student_id sid, avg(r.score) a from public.plan_recitations r join st on st.sid = r.student_id and r.plan_id = st.pid
  where r.superseded_by is null and r.score is not null and (p_from is null or r.rec_date >= p_from) and (p_to is null or r.rec_date <= p_to)
  group by r.student_id)
select st.sid,
  case when st.recitation_mode <> 'none' then (select round(avg(sc.s) * 100, 1) from sc where sc.sid = st.sid and sc.sd = 't') end,
  case when st.student_execution <> 'none' then (select round(avg(sc.s) * 100, 1) from sc where sc.sid = st.sid and sc.sd = 's') end,
  (select round(dab.a / nullif(st.smax, 0) * 100, 1) from dab where dab.sid = st.sid),
  case when st.recitation_mode <> 'none' then (select case when a3.due_t > 0 then round(least(100, a3.done_t / a3.due_t * 100), 1) when a3.done_t > 0 then 100 end from a3 where a3.sid = st.sid) end,
  case when st.student_execution <> 'none' then (select case when a3.due_s > 0 then round(least(100, a3.done_s / a3.due_s * 100), 1) when a3.done_s > 0 then 100 end from a3 where a3.sid = st.sid) end
from st;
$function$;

revoke all on function public.plan_metrics_split_core(uuid, date, date) from public, anon, authenticated;

-- الواجهة: نفس قيود الرؤية في plan_metrics
create or replace function public.plan_metrics_split(p_plan uuid default null, p_from date default null, p_to date default null)
returns table(student_id uuid, iltizam_t numeric, iltizam_s numeric, dabt numeric, ach_t numeric, ach_s numeric)
language sql stable security definer set search_path to '' as $function$
  select m.* from public.plan_metrics_split_core(p_plan, p_from, p_to) m
  where case (select public.get_current_user_role())
      when 'admin' then true
      when 'staff' then (select public.staff_scope_all()) or m.student_id = any ((select public.staff_scope_students())::uuid[])
      when 'teacher' then public.is_my_student(m.student_id)
      when 'student' then m.student_id = (select public.get_student_id_for_current_user())
      else false end
$function$;

revoke all on function public.plan_metrics_split(uuid, date, date) from public, anon;
grant execute on function public.plan_metrics_split(uuid, date, date) to authenticated;
