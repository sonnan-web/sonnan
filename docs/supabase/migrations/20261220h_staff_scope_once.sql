-- أداء: نطاق عضو الإدارة يُحسب مرة واحدة في الاستعلام (select ...) بدل كل صف
do $$
declare d text; fn text; n int;
begin
  foreach fn in array array['plan_timeline_u', 'track_stumbles', 'day_states', 'day_state_counts', 'plan_metrics', 'honor_board'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = fn;
    n := (length(d) - length(replace(d, 'public.staff_scope_all() or ', ''))) / length('public.staff_scope_all() or ');
    if n <> 1 or position('= any (public.staff_scope_students())' in d) = 0 then raise exception 'anchor missing in % (%)', fn, n; end if;
    d := replace(d, 'public.staff_scope_all() or ', '(select public.staff_scope_all()) or ');
    d := replace(d, '= any (public.staff_scope_students())', '= any ((select public.staff_scope_students())::uuid[])');
    execute d;
  end loop;
end $$;
