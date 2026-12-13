-- اسم المنصة واسم الجهة: يعدّلهما المشرف من «الصفحة التعريفية» ويظهران في كل الصفحات
alter table public.site_brand add column if not exists platform_name text default 'منصة سنن للتعليم عن بعد';
alter table public.site_brand add column if not exists org_name text default 'جمعية سنن التعليمية';
update public.site_brand set platform_name = coalesce(platform_name, 'منصة سنن للتعليم عن بعد'), org_name = coalesce(org_name, 'جمعية سنن التعليمية') where id = 1;
