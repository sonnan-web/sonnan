-- أسماء المراحل المطلوب اختبارها بالترتيب وحالة كل منها، لتظهر للطالب: ما اجتازه وما بقي
do $$
declare d text; x text[]; r text[][] := array[
  ['miss text[] := ''{}'';', 'miss text[] := ''{}''; stl jsonb := ''[]'';'],
  ['nn := nn + 1; lastok := s.pass;', 'nn := nn + 1; lastok := s.pass; stl := stl || jsonb_build_object(''n'', s.name, ''ok'', s.pass);'],
  ['''miss'', to_jsonb(miss))', '''miss'', to_jsonb(miss), ''st'', stl)']];
begin
  d := pg_get_functiondef('public.cert_eval(uuid,jsonb,text)'::regprocedure);
  foreach x slice 1 in array r loop
    if (length(d) - length(replace(d, x[1], ''))) / length(x[1]) <> 1 then raise exception 'anchor %', x[1]; end if;
    d := replace(d, x[1], x[2]);
  end loop;
  execute d;
end $$;
