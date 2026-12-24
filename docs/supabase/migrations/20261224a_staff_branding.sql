-- عضو الإدارة: رفع شعار الخطة (بصلاحية تعديل «خطط البرامج») وشعار المنصة (بصلاحية تعديل «الصفحة التعريفية»)
-- إضافة فقط: سياسات المشرف كما هي
create policy branding_staff_select on storage.objects for select to authenticated using (bucket_id = 'branding' and ((name like 'plan-%' and public.can_edit('plans')) or (name like 'logo-%' and public.can_edit('landing'))));
create policy branding_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'branding' and ((name like 'plan-%' and public.can_edit('plans')) or (name like 'logo-%' and public.can_edit('landing'))));
create policy branding_staff_update on storage.objects for update to authenticated using (bucket_id = 'branding' and ((name like 'plan-%' and public.can_edit('plans')) or (name like 'logo-%' and public.can_edit('landing'))));
create policy branding_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'branding' and ((name like 'plan-%' and public.can_edit('plans')) or (name like 'logo-%' and public.can_edit('landing'))));
