-- نظام الدخول لا يقرأ القيمة infinity في auth.users.banned_until فيعطي خطأ 500 (تظهر «الخادم مشغول»)؛ نستعمل تاريخًا بعيدًا
do $t$ declare r record; s text; n int; begin
for r in select p.oid, p.proname from pg_proc p where pronamespace='public'::regnamespace and proname in ('staff_set_active','end_student_on','end_student') loop
 s := pg_get_functiondef(r.oid); n := (length(s)-length(replace(s,'''infinity''','')))/length('''infinity'''); if n<>1 then raise exception 'anchor % %', r.proname, n; end if;
 execute replace(s,'''infinity''','''2999-12-31 00:00:00+00'''); end loop;
update auth.users set banned_until='2999-12-31 00:00:00+00' where banned_until='infinity';
end $t$;
