-- الطالب يراسل معلمه على واتساب (من بطاقة الجلسة وصفحة الاستئذان): اسم معلمه ورقمه فقط، ولا يرى أرقام غيره
create or replace function public.my_teacher_contact() returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('name', u.name, 'phone', u.phone)
  from public.students s join public.teachers t on t.id = s.teacher_id join public.users u on u.id = t.user_id
  where s.user_id = auth.uid() and public.get_current_user_role() = 'student' and coalesce(u.phone, '') <> ''
  limit 1
$$;
revoke all on function public.my_teacher_contact() from public, anon;
grant execute on function public.my_teacher_contact() to authenticated, service_role;
