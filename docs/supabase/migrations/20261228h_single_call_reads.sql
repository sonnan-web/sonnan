-- مُطبَّقة 28 ديسمبر 2026
-- حالات الأيام والمسار لكل الطلاب في رد واحد، بدل صفحات يُعاد الحساب كاملًا مع كل صفحة منها
-- الصلاحيات والنطاق كما هي: كلتاهما تقرأ من الدالة الأصلية نفسها
create or replace function public.day_states_j(p_student uuid default null, p_plan uuid default null)
returns json language sql stable set search_path to '' as $$
  select coalesce(json_object_agg(g.student_id, g.m), '{}'::json) from (
    select x.student_id, json_object_agg(x.dt, x.state order by x.dt) m
    from public.day_states(p_student, p_plan) x group by x.student_id) g
$$;
create or replace function public.plan_timeline_j(p_student uuid default null, p_plan uuid default null)
returns json language sql stable set search_path to '' as $$
  select coalesce(json_agg(json_build_array(x.student_id, x.plan_id, x.dt, x.day_n, x.adv, x.cov0, x.cov1, x.kind, x.stumble, x.has_main, x.t_day_n, x.t_adv, x.t_cov0, x.t_cov1)
    order by x.student_id, x.dt), '[]'::json)
  from public.plan_timeline_u(p_student, p_plan) x
$$;
revoke all on function public.day_states_j(uuid, uuid), public.plan_timeline_j(uuid, uuid) from public, anon;
grant execute on function public.day_states_j(uuid, uuid), public.plan_timeline_j(uuid, uuid) to authenticated, service_role;
-- حذف الفترة يبحث عن سجلاتها في هذه الجداول
create index if not exists plan_recitations_room_id_idx on public.plan_recitations (room_id);
create index if not exists session_checkins_room_id_idx on public.session_checkins (room_id);
create index if not exists room_requests_from_room_id_idx on public.room_requests (from_room_id);
