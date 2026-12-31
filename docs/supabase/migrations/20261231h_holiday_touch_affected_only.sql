-- كان أي إدخال أو تعديل في holidays (ولو لم يغيّر صفًا) يعيد حساب كل الطلاب المنتظمين، فتنتهي مهلة قبول طالب له حساب سابق.
-- الآن: يُعاد حساب الطلاب المعنيين بالصفوف التي تغيّرت فقط. الإجازة العامة لكل الطلاب، وإجازة الخطة لطلابها، وغيرها لأصحابها.
create or replace function public.tl_touch_holidays() returns trigger
language plpgsql security definer set search_path to '' as $function$
declare s record; h jsonb := '[]';
begin
  if tg_op = 'INSERT' then select coalesce(jsonb_agg(to_jsonb(n)), '[]') into h from new_rows n;
  elsif tg_op = 'DELETE' then select coalesce(jsonb_agg(to_jsonb(o)), '[]') into h from old_rows o;
  else
    select coalesce(jsonb_agg(x.j), '[]') into h from (
      select unnest(array[to_jsonb(o), to_jsonb(n)]) j from old_rows o join new_rows n on n.id = o.id
      where (o.date_from, o.date_to, o.plan_id, o.student_ids, o.kind) is distinct from (n.date_from, n.date_to, n.plan_id, n.student_ids, n.kind)) x;
  end if;
  if h = '[]' then return null; end if;
  for s in select st.id from public.students st where st.status = 'active' and not st.is_archived and exists (
      select 1 from jsonb_array_elements(h) r
      where (r->>'plan_id' is null or exists (select 1 from public.plan_assignments a where a.student_id = st.id and a.plan_id = (r->>'plan_id')::uuid))
        and (coalesce(jsonb_typeof(r->'student_ids'), 'null') = 'null' or r->'student_ids' ? st.id::text)) loop
    perform public.refresh_student_cache(s.id);
  end loop;
  return null;
end $function$;
revoke all on function public.tl_touch_holidays() from public, anon, authenticated;

create or replace trigger tl_hol_i after insert on public.holidays referencing new table as new_rows for each statement execute function public.tl_touch_holidays();
create or replace trigger tl_hol_u after update on public.holidays referencing old table as old_rows new table as new_rows for each statement execute function public.tl_touch_holidays();
create or replace trigger tl_hol_d after delete on public.holidays referencing old table as old_rows for each statement execute function public.tl_touch_holidays();
