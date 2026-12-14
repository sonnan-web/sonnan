-- متابعة الطلب برقم الطلب أو البريد الإلكتروني، مع رقم الجوال
create or replace function public.apply_find(p_key text, p_phone text)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare k text := lower(btrim(coalesce(p_key, ''))); ph text := public.app_phone(p_phone); r text[];
begin
  if k = '' or length(ph) < 8 then return '{}'; end if;
  if position('@' in k) > 0 then
    select coalesce(array_agg(code order by created_at desc), '{}') into r
      from public.applications where lower(btrim(email)) = k and phone = ph;
  else
    select coalesce(array_agg(code), '{}') into r
      from public.applications where code = upper(k) and phone = ph;
  end if;
  return r;
end $$;
revoke execute on function public.apply_find(text, text) from public;
grant execute on function public.apply_find(text, text) to anon, authenticated, service_role;
