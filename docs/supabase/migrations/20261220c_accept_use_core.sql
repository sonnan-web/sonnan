-- دالة القبول التي تستدعيها لوحة المشرف كانت نسخة مكررة من المنطق القديم؛
-- تصير غلافًا لـ admission_accept_core (التحقق من المشرف ثم المنطق الموحّد، ومنه قبول الطالب السابق في حسابه)
do $mig$
declare d text := pg_get_functiondef('public.admission_accept(uuid,uuid,uuid,date)'::regprocedure);
  i int := position('declare' in d); j int;
begin
  if position($a$raise exception 'هذا البريد مسجل لطالب موجود'$a$ in d) = 0 then raise exception 'anchor missing'; end if;
  j := length(d) - position(reverse('end $function$') in reverse(d)) - length('end $function$') + 2;
  d := substr(d, 1, i - 1) || $b$begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  return public.admission_accept_core(p_app, p_room, p_teacher, p_start, auth.uid());
$b$ || substr(d, j);
  execute d;
end $mig$;
