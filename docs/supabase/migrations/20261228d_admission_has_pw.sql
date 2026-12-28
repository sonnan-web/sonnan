-- معاينة رسالة القبول: هل كتب المتقدم كلمة المرور في نموذج التسجيل؟ (نعم/لا فقط، لا يُكشف شيء آخر)
create or replace function public.admission_has_pw(p_app uuid)
returns boolean language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.can_edit('apps', null, (select ap.plan_id from public.applications ap where ap.id = p_app)) then return null; end if;
  return exists (select 1 from public.application_secrets s where s.app_id = p_app);
end $$;
revoke all on function public.admission_has_pw(uuid) from public, anon;
grant execute on function public.admission_has_pw(uuid) to authenticated;
