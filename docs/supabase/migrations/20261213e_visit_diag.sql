-- معلومات تشخيصية لزيارات المستخدمين: معرّف المتصفح، وسبب فشل تفعيل الإشعارات، ونسخة المنصة (إضافة فقط)
alter table public.app_visits add column if not exists ua text;
alter table public.app_visits add column if not exists push_error text;
alter table public.app_visits add column if not exists app_ver text;

create or replace function public.log_visit_diag(p_ua text, p_err text, p_ver text)
returns void language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid();
begin
  if u is null then return; end if;
  update public.app_visits set
    ua = coalesce(left(p_ua, 300), ua),
    push_error = coalesce(left(p_err, 300), push_error),
    app_ver = coalesce(left(p_ver, 40), app_ver)
  where user_id = u and day = (now() at time zone 'Asia/Riyadh')::date;
end $$;
revoke all on function public.log_visit_diag(text, text, text) from public, anon;
grant execute on function public.log_visit_diag(text, text, text) to authenticated;
