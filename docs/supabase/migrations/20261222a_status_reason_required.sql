-- سبب الإيقاف والانسحاب والفصل إلزامي في كل دوال تغيير الحالة
do $mig$
declare f text; d text; n text;
begin
  foreach f in array array['public.end_student_on(uuid,text,text,date)', 'public.end_student(uuid,text,text)', 'public.pause_student_on(uuid,text,date)', 'public.pause_student(uuid,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := regexp_replace(d, E'\\nbegin\\n', E'\nbegin\n  if nullif(btrim(coalesce(p_reason, \'\')), \'\') is null then raise exception \'اكتب سبب الإيقاف أو الانسحاب أو الفصل\'; end if;\n');
    if n = d then raise exception 'anchor missing: %', f; end if;
    execute n;
  end loop;
end $mig$;
