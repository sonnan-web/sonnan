-- تجميع أيام التعثر لكل طالب ومسار في صف واحد، ليُجلب كله في طلب واحد بدل صفحات متوازية
-- (كل صفحة كانت تعيد الحساب كاملًا فيتجاوز أحيانًا مهلة الاستعلام)
create or replace function public.track_stumbles_agg(p_plan uuid default null, p_student uuid default null)
returns table(student_id uuid, track text, dts date[])
language sql stable security definer set search_path to ''
as $$
  select t.student_id, t.track, array_agg(t.dt order by t.dt)
  from public.track_stumbles(p_plan, p_student) t
  group by t.student_id, t.track
$$;
revoke all on function public.track_stumbles_agg(uuid, uuid) from public, anon;
grant execute on function public.track_stumbles_agg(uuid, uuid) to authenticated, service_role;
