-- القبول لا يشترط «البرنامج» (خانة قديمة غير مستعملة): يُقبل الطالب بالخطة والفترة كبقية الطلاب
do $$
declare d text := pg_get_functiondef('public.admission_accept(uuid, uuid, uuid, date)'::regprocedure);
  o text := $o$if (select count(*) from public.programs) = 1 then select id into v_prog from public.programs;
    else raise exception 'حدد البرنامج في «إعداد التسجيل» لهذه الخطة'; end if;$o$;
  n text := $n$if (select count(*) from public.programs) = 1 then select id into v_prog from public.programs;
    elsif (select count(*) from public.programs) > 1 then raise exception 'حدد البرنامج في «إعداد التسجيل» لهذه الخطة'; end if;$n$;
begin
  if position(o in d) = 0 then raise exception 'admission_accept: النص المتوقع غير موجود'; end if;
  execute replace(d, o, n);
end $$;
