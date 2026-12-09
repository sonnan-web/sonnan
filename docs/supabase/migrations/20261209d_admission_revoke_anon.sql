-- إغلاق الدوال الداخلية عن الزوار بلا دخول (Supabase يمنح anon صلاحية مباشرة على الدوال الجديدة افتراضيًا)
revoke execute on function public.admission_accept(uuid, uuid, uuid, date) from anon;
revoke execute on function public.admission_room_left(uuid, uuid) from anon;
revoke execute on function public.admission_rooms_of(uuid, uuid) from anon;
revoke execute on function public.app_by_code(text, text) from anon, authenticated;
revoke execute on function public.app_phone(text) from anon;
