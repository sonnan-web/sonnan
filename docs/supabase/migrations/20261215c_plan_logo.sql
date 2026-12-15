-- شعار الخطة: يُرفع من إعدادات الخطة، ويظهر مكان ✨ في شريحة «لمحة» وعلى بطاقة البرنامج في الصفحة التعريفية.
-- إضافات فقط: عمود جديد، وإضافة 'logo' إلى landing_public وadmission_form بنمط الاستبدال مع التحقق.

alter table public.program_plans add column if not exists logo_url text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'program_plans_logo_url_check') then
    alter table public.program_plans add constraint program_plans_logo_url_check check (logo_url is null or logo_url ~ '^https://');
  end if;
end $$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.landing_public(boolean)'::regprocedure);
  if position($a$'logo', p.logo_url,$a$ in d) = 0 then
    if position($a$'book', p.book_name,$a$ in d) = 0 then raise exception 'landing_public anchor missing'; end if;
    n := replace(d, $a$'book', p.book_name,$a$, $a$'book', p.book_name,
      'logo', p.logo_url,$a$);
    execute n;
  end if;

  d := pg_get_functiondef('public.admission_form(uuid)'::regprocedure);
  if position($a$'logo', p.logo_url,$a$ in d) = 0 then
    if position($a$'intro_opts', a.intro_opts,$a$ in d) = 0 then raise exception 'admission_form anchor missing'; end if;
    n := replace(d, $a$'intro_opts', a.intro_opts,$a$, $a$'intro_opts', a.intro_opts,
      'logo', p.logo_url,$a$);
    execute n;
  end if;
end $$;
