-- عضو الإدارة يقرأ الإشعارات التي أنشأها هو فقط.
-- بدونها يُرفض إرساله كله: الحفظ بـ on conflict يشترط سياسة قراءة على الصف نفسه، وكانت القراءة لمن له «سجل الإشعارات» فقط.
create policy staff_read_own on public.notifications for select to authenticated
  using (created_by = (select auth.uid()) and (select public.staff_active()));
