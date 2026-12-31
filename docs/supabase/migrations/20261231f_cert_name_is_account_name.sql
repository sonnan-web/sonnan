-- اسم الشهادة هو اسم الحساب نفسه: ما يحفظه الطالب من بطاقة الختم يعدّل اسم حسابه،
-- ويبقى في cert_names أنه راجعه فلا تظهر له الخانة ثانية.
do $$
declare d text; a text;
begin
  d := pg_get_functiondef('public.my_cert_name(text)'::regprocedure); a := '  insert into public.cert_names';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor my_cert_name'; end if;
  execute replace(d, a, '  perform public.update_my_name(n);' || chr(10) || a);
  d := pg_get_functiondef('public.my_cert_progress()'::regprocedure); a := '''name'', coalesce(n.name, u.name)';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor my_cert_progress'; end if;
  execute replace(d, a, '''name'', u.name, ''named'', n.student_id is not null');
end $$;
