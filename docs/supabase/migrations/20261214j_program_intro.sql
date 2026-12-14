-- شرائح تعريف البرنامج قبل نموذج التسجيل: شرائح يكتبها المشرف لكل خطة، وحقائق تُبنى تلقائيًا من الخطة.
-- إضافات فقط: عمود جديد، وتعديل admission_form بنمط الاستبدال مع التحقق.

alter table public.plan_admission add column if not exists intro jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plan_admission_intro_check') then
    alter table public.plan_admission add constraint plan_admission_intro_check check (jsonb_typeof(intro) = 'array' and jsonb_array_length(intro) <= 20);
  end if;
end $$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admission_form(uuid)'::regprocedure);
  if position($a$'intro', a.intro,$a$ in d) > 0 then return; end if;
  if position($a$'test_type', a.test_type,$a$ in d) = 0 then raise exception 'admission_form anchor missing'; end if;
  n := replace(d, $a$'test_type', a.test_type,$a$,
    $a$'test_type', a.test_type,
      'intro', a.intro,
      'book', p.book_name,
      'workdays', p.workdays,
      'recitation', coalesce(p.recitation_mode, 'none') <> 'none',
      'recitation_mode', p.recitation_mode,
      'recitation_days', case when p.recitation_mode = 'days' then p.recitation_days end,
      'days', (select count(*) from public.plan_days pd where pd.plan_id = p.id),
      'start_after_days', a.start_after_days,$a$);
  execute n;
end $$;
