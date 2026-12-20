-- اسم التطبيق المختصر: يظهر في عبارات «ثبّت التطبيق» في المنصة وصفحة الطلب، ويحدده المشرف من «الصفحة التعريفية»
alter table public.site_brand add column if not exists app_name text not null default 'حفاظ';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'site_brand_app_name_len') then
    alter table public.site_brand add constraint site_brand_app_name_len check (char_length(btrim(app_name)) between 1 and 30);
  end if;
end $$;
