-- التحقق اليدوي: رقم الشهادة مع رمز قصير مكتوب تحت الباركود (أول ستة من رمزها العشوائي). لا يكفي الرقم وحده لأن الأرقام متسلسلة
create or replace function public.cert_verify_no(p_no text, p_key text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select public.cert_verify(c.code) from public.certificates c
  where length(p_no) between 5 and 24 and length(btrim(p_key)) = 6
    and c.no = 'HFZ-' || regexp_replace(upper(btrim(p_no)), '^HFZ-?', '') and left(c.code, 6) = upper(btrim(p_key)) $$;
revoke all on function public.cert_verify_no(text, text) from public;
grant execute on function public.cert_verify_no(text, text) to anon, authenticated;
