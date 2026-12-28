-- مُطبَّقة 28 ديسمبر 2026
-- سجلات التسميع السارية في رد واحد للوحة الإدارة، بدل صفحات متتالية. الدالة بصلاحية المستدعي، فسياسات الجدول سارية كما هي
create or replace function public.plan_recitations_j()
returns json language sql stable set search_path to '' as $$
  select coalesce(json_agg(json_build_array(r.id, r.student_id, r.teacher_id, r.rec_date, r.status, r.score, r.memo_from, r.memo_to, r.errors_total, r.notes, r.room_id, r.plan_id, r.vals, r.deductions, r.makes_up_date, r.created_at)
    order by r.rec_date desc, r.id), '[]'::json)
  from public.plan_recitations r where r.superseded_by is null
$$;
revoke all on function public.plan_recitations_j() from public, anon;
grant execute on function public.plan_recitations_j() to authenticated, service_role;
