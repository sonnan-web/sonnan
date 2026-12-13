-- شعار المنصة: رابط واحد يُقرأ من كل الصفحات، ويرفعه المشرف من «الصفحة التعريفية»
create table if not exists public.site_brand (
  id int primary key default 1 check (id = 1),
  logo_url text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.site_brand (id) values (1) on conflict (id) do nothing;
alter table public.site_brand enable row level security;
grant select on public.site_brand to anon, authenticated;
grant update on public.site_brand to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_brand' and policyname = 'brand_read') then
    create policy brand_read on public.site_brand for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_brand' and policyname = 'brand_admin_update') then
    create policy brand_admin_update on public.site_brand for update to authenticated
      using (public.get_current_user_role() = 'admin') with check (public.get_current_user_role() = 'admin');
  end if;
end $$;

-- مستودع ملفات الشعار: عام للقراءة، والكتابة للمشرف
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'branding_admin_insert') then
    create policy branding_admin_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'branding' and public.get_current_user_role() = 'admin');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'branding_admin_update') then
    create policy branding_admin_update on storage.objects for update to authenticated
      using (bucket_id = 'branding' and public.get_current_user_role() = 'admin');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'branding_admin_delete') then
    create policy branding_admin_delete on storage.objects for delete to authenticated
      using (bucket_id = 'branding' and public.get_current_user_role() = 'admin');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'branding_admin_select') then
    create policy branding_admin_select on storage.objects for select to authenticated
      using (bucket_id = 'branding' and public.get_current_user_role() = 'admin');
  end if;
end $$;
