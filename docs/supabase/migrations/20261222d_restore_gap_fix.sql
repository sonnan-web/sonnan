-- إعادة المنسحب/المفصول للانتظام: «غياب حتى الإعادة» يُضاف فقط إذا كان بين الانسحاب والإعادة يوم واحد على الأقل.
-- كان يُضاف أيضًا حين يكون الانسحاب أمس، فيصير تاريخ نهايته قبل بدايته ويرفضه holidays_check.
do $$ declare d text := pg_get_functiondef('public.restore_student_v2'::regproc);
  a text := 'if coalesce(pa.end_date, (pa.ended_at at time zone ''Asia/Riyadh'')::date) < t then';
  b text := 'if coalesce(pa.end_date, (pa.ended_at at time zone ''Asia/Riyadh'')::date) < t - 1 then';
begin
  if position(a in d) = 0 then raise exception 'anchor missing'; end if;
  execute replace(d, a, b);
end $$;
