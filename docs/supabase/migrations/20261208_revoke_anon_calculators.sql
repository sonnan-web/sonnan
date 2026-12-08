-- منع غير المسجّلين من استدعاء الحاسبات التي لا تتحقق من هوية المستدعي.
-- كانت تُنفَّذ لأي زائر بالمفتاح العام فتعيد أسماء الطلاب ودرجاتهم (لوحة الشرف والمؤشرات).
-- المسجّلون (الطالب والمعلم والمشرف) يبقى لهم الاستدعاء كما كان، ولا يتغير شيء في الصفحات.
-- المهام المجدولة (pg_cron) والدوال الأخرى تستدعيها بصلاحية المالك فلا تتأثر.

revoke execute on function public.honor_board(uuid, date, date) from public, anon;
revoke execute on function public.plan_metrics(uuid, date, date, uuid) from public, anon;
revoke execute on function public.plan_summary(uuid, uuid) from public, anon;
revoke execute on function public.plan_commitment(uuid, date, date, uuid) from public, anon;
revoke execute on function public.stage_bounds(uuid) from public, anon;
revoke execute on function public.exam_open_date(uuid, uuid) from public, anon;
revoke execute on function public.close_stage_hold(uuid) from public, anon;
revoke execute on function public.sync_stage_holds(uuid) from public, anon;
revoke execute on function public.grade_attempt_auto(uuid) from public, anon;

grant execute on function public.honor_board(uuid, date, date) to authenticated, service_role;
grant execute on function public.plan_metrics(uuid, date, date, uuid) to authenticated, service_role;
grant execute on function public.plan_summary(uuid, uuid) to authenticated, service_role;
grant execute on function public.plan_commitment(uuid, date, date, uuid) to authenticated, service_role;
grant execute on function public.stage_bounds(uuid) to authenticated, service_role;
grant execute on function public.exam_open_date(uuid, uuid) to authenticated, service_role;
grant execute on function public.close_stage_hold(uuid) to authenticated, service_role;
grant execute on function public.sync_stage_holds(uuid) to authenticated, service_role;
grant execute on function public.grade_attempt_auto(uuid) to authenticated, service_role;
