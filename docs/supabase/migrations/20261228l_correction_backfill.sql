-- أثر التصحيحات السابقة: إزالة علامات الإنجاز التي نتجت عن رصد أُلغي ولا يسندها رصد قائم، ثم رفع التوقف الخاطئ
do $b$
declare s uuid;
begin
  delete from public.plan_progress pp using public.plan_recitations o, public.plan_days d, public.plan_columns c
    where o.superseded_by is not null and o.memo_to is not null and pp.student_id = o.student_id and pp.done_at = o.created_at
      and d.id = pp.plan_day_id and d.plan_id = o.plan_id
      and c.plan_id = o.plan_id and c.is_progress and c.detail_of is null and c.range_role = 'start' and c.value_type = 'number'
      and (d.vals->>(c.id::text)) ~ '^-?[0-9.]+$'
      and (d.vals->>(c.id::text))::numeric > (select coalesce(max(r.memo_to), 0) from public.plan_recitations r where r.student_id = o.student_id and r.superseded_by is null and r.plan_id = o.plan_id);
  -- الرصد المصحَّح يبقى على اليوم الأصلي في الخطة لا على يوم التصحيح
  update public.plan_recitations n set plan_day_id = d2.id
    from public.plan_recitations o join public.plan_days d on d.id = o.plan_day_id
      join public.plan_days d2 on d2.plan_id = d.plan_id
      join public.plan_columns c on c.plan_id = d.plan_id and c.is_progress and c.detail_of is null and c.range_role = 'start' and c.value_type = 'number'
    where o.superseded_by = n.id and o.id <> n.id and n.memo_from is not null and o.memo_to - n.memo_to > 10
      and d2.day_number = (select min(x.day_number) from public.plan_days x where x.plan_id = d.plan_id and (x.vals->>(c.pair_column_id::text)) ~ '^-?[0-9.]+$' and (x.vals->>(c.pair_column_id::text))::numeric >= n.memo_from);
  for s in select distinct student_id from public.plan_recitations where superseded_by is not null loop perform public.sync_stage_holds(s); end loop;
end $b$;
