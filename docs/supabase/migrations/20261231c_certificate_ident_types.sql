-- نوع الإثبات في الشهادة: يُقرأ مما سجّله الطالب، بأنواع أكثر (زيارة، رخصة، ميلاد، إخراج قيد، مدنية، شخصية)
-- «هوية» وحدها: رقم يبدأ بـ1 من عشر خانات وطنية، وبـ2 إقامة، وغيرهما «رقم الهوية»
create or replace function public.cert_ident(p_student uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare t text; n text; x text; l text;
begin
  select id_type, id_number into t, n from public.student_private where student_id = p_student;
  if coalesce(n, '') = '' then select p.id_type, p.id_number into t, n from public.user_profiles p join public.students s on s.user_id = p.id where s.id = p_student; end if;
  t := translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'); n := btrim(translate(coalesce(n, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')); x := lower(t || ' ' || n);
  if n !~ '^[A-Za-z0-9 /.-]+$' or length(regexp_replace(n, '\D', '', 'g')) < 5 then n := coalesce((regexp_match(n, '[A-Za-z]*[0-9]{5,}[A-Za-z0-9]*'))[1], (regexp_match(t, '[A-Za-z0-9]*[0-9]{5,}[A-Za-z0-9]*'))[1]); end if;
  if x ~ 'هاتف|جوال' then n := null; end if;
  l := case when x ~ 'جواز|passport' then 'رقم جواز السفر' when x ~ 'زيار|تأشير|تاشير|visit|visa' then 'رقم تأشيرة الزيارة'
    when x ~ 'قام|قاك|مقيم|iqama|residen' then 'رقم الإقامة' when x ~ 'رخص|licen' then 'رقم رخصة القيادة' when x ~ 'ميلاد|birth' then 'رقم شهادة الميلاد'
    when x ~ 'قيد' then 'رقم إخراج القيد' when x ~ 'مدني' then 'رقم البطاقة المدنية' when x ~ 'شخصي' then 'رقم البطاقة الشخصية'
    when x ~ 'وطني|national|\mnin\M' then 'رقم الهوية الوطنية'
    when x ~ 'هوي' and n ~ '^1\d{9}$' then 'رقم الهوية الوطنية' when x ~ 'هوي' and n ~ '^2\d{9}$' then 'رقم الإقامة' else 'رقم الهوية' end;
  return jsonb_build_object('label', l, 'number', n);
end $$;
