-- نوع الإثبات ورقمه في صفحة التسجيل: يُحفظان في جدول خاص، وينتقلان إلى ملف الطالب عند القبول، ومنه إلى الشهادة
alter table public.plan_admission add column if not exists id_rule text not null default 'optional' check (id_rule in ('required', 'optional', 'hidden'));

create table if not exists public.application_private (
  app_id uuid primary key references public.applications(id) on delete cascade, id_type text, id_number text, created_at timestamptz not null default now());
alter table public.application_private enable row level security;
revoke all on public.application_private from anon;
create policy admin_all on public.application_private for all to authenticated using ((select public.get_current_user_role()) = 'admin') with check ((select public.get_current_user_role()) = 'admin');
create policy staff_read on public.application_private for select to authenticated using ((select public.has_perm('apps')) and (select public.staff_active()) and not (select public.staff_hide())
  and exists (select 1 from public.applications a where a.id = app_id and ((select public.staff_scope_all()) or a.plan_id = any ((select public.staff_scope_plans())::uuid[]))));

-- يفحص النوع والرقم ويوحّد كتابتهما
create or replace function public.ident_clean(p_type text, p_number text, p_rule text) returns jsonb language plpgsql immutable set search_path to '' as $$
declare t text := nullif(btrim(regexp_replace(coalesce(p_type, ''), '\s+', ' ', 'g')), ''); n text := nullif(btrim(translate(coalesce(p_number, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')), '');
begin
  if p_rule = 'hidden' or (t is null and n is null and p_rule <> 'required') then return null; end if;
  if t is null then raise exception 'اختر نوع الإثبات'; end if;
  if t = 'أخرى' then raise exception 'اكتب نوع الإثبات'; end if;
  if length(t) > 40 then raise exception 'نوع الإثبات طويل جدًا'; end if;
  if n is null then raise exception 'اكتب رقم الإثبات'; end if;
  if n !~ '^[A-Za-z0-9 /.-]{5,30}$' or length(regexp_replace(n, '\D', '', 'g')) < 3 then raise exception 'رقم الإثبات غير صحيح: اكتبه بالأرقام والحروف الإنجليزية كما في الوثيقة'; end if;
  return jsonb_build_object('type', t, 'number', upper(n));
end $$;
revoke all on function public.ident_clean(text, text, text) from public, anon, authenticated;

-- ما يُكتب في الشهادة: من النوع المسجّل، والنوع المكتوب باليد يُكتب كما هو «رقم …»
create or replace function public.cert_ident(p_student uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare t text; n text; x text; l text; own text;
begin
  select id_type, id_number into t, n from public.student_private where student_id = p_student;
  if coalesce(n, '') = '' then select p.id_type, p.id_number into t, n from public.user_profiles p join public.students s on s.user_id = p.id where s.id = p_student; end if;
  t := translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'); n := btrim(translate(coalesce(n, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')); x := lower(t || ' ' || n);
  if n !~ '^[A-Za-z0-9 /.-]+$' or length(regexp_replace(n, '[^A-Za-z0-9]', '', 'g')) < 5 or length(regexp_replace(n, '\D', '', 'g')) < 3 then n := coalesce((regexp_match(n, '[A-Za-z]*[0-9]{5,}[A-Za-z0-9]*'))[1], (regexp_match(t, '[A-Za-z0-9]*[0-9]{5,}[A-Za-z0-9]*'))[1]); end if;
  if x ~ 'هاتف|جوال' then n := null; end if;
  own := btrim(regexp_replace(regexp_replace(t, '\s+', ' ', 'g'), '^\s*رقم\s+', ''));
  l := case when x ~ 'جواز|passport' then 'رقم جواز السفر' when x ~ 'زيار|تأشير|تاشير|visit|visa' then 'رقم تأشيرة الزيارة'
    when x ~ 'قام|قاك|مقيم|iqama|residen' then 'رقم الإقامة' when x ~ 'رخص|licen' then 'رقم رخصة القيادة' when x ~ 'ميلاد|birth' then 'رقم شهادة الميلاد'
    when x ~ 'قيد' then 'رقم إخراج القيد' when x ~ 'مدني' then 'رقم البطاقة المدنية' when x ~ 'شخصي' then 'رقم البطاقة الشخصية'
    when x ~ 'وطني|national|\mnin\M' then 'رقم الهوية الوطنية'
    when x ~ 'هوي' and n ~ '^1\d{9}$' then 'رقم الهوية الوطنية' when x ~ 'هوي' and n ~ '^2\d{9}$' then 'رقم الإقامة'
    when x ~ 'قومي' then 'الرقم القومي' when x ~ 'هاتف|جوال' then 'رقم الهوية'
    when own !~ '^(أخرى|اخرى|هوية|الهوية|بطاقة الهوية)?$' and own !~ '[0-9]' and own ~ '[ء-ي]' and length(own) <= 40 then 'رقم ' || own else 'رقم الهوية' end;
  return jsonb_build_object('label', l, 'number', n);
end $$;

do $m$
declare d text; r record;
begin
  for r in select * from (values
    ('public.admission_form(uuid)', $a$'min_parts', a.min_parts)$a$, $b$'min_parts', a.min_parts, 'id_rule', a.id_rule)$b$),
    ('public.apply_submit(jsonb)', $a$v_uid uuid; v_prior jsonb;$a$, $b$v_uid uuid; v_prior jsonb; v_ident jsonb;$b$),
    ('public.apply_submit(jsonb)', $a$  v_nat := coalesce(public.canon_nationality($a$, $b$  v_ident := public.ident_clean(p->>'id_type', p->>'id_number', a.id_rule);
  v_nat := coalesce(public.canon_nationality($b$),
    ('public.apply_submit(jsonb)', $a$  if v_uid is not null then delete from public.apply_tickets$a$, $b$  if v_ident is not null then insert into public.application_private (app_id, id_type, id_number) select id, v_ident->>'type', v_ident->>'number' from public.applications where code = v_code; end if;
  if v_uid is not null then delete from public.apply_tickets$b$),
    ('public.admission_accept_core(uuid,uuid,uuid,date,uuid)', $a$  update public.users set phone = ap.phone where id = v_uid;$a$, $b$  update public.users set phone = ap.phone where id = v_uid;
  insert into public.student_private (student_id, id_type, id_number, updated_at) select v_sid, k.id_type, k.id_number, now() from public.application_private k where k.app_id = ap.id and k.id_number is not null
    on conflict (student_id) do update set id_type = excluded.id_type, id_number = excluded.id_number, updated_at = now();$b$),
    ('public.account_check(text,text,uuid)', $a$'arabic', ap.arabic));$a$, $b$'arabic', ap.arabic)
    || coalesce((select jsonb_build_object('id_type', k.id_type, 'id_number', k.id_number) from public.student_private k where k.student_id = s.id and coalesce(k.id_number, '') <> ''), '{}'));$b$)
  ) v(f, a, b) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if (length(d) - length(replace(d, r.a, ''))) / length(r.a) <> 1 then raise exception 'anchor % in %', r.a, r.f; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $m$;

-- الطالب نفسه: يرى ما سُجّل له، ويكمله إن كان ناقصًا أو نوعه غير واضح
create or replace function public.my_ident() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare sid uuid; i jsonb; rule text;
begin
  select id into sid from public.students where user_id = auth.uid(); if sid is null then return null; end if;
  i := public.cert_ident(sid);
  select a.id_rule into rule from public.plan_assignments pa join public.plan_admission a on a.plan_id = pa.plan_id where pa.student_id = sid and pa.ended_at is null order by pa.start_date desc limit 1;
  return i || jsonb_build_object('can_edit', i->>'number' is null or i->>'label' = 'رقم الهوية',
    'ask', i->>'number' is null and coalesce(rule, 'required') <> 'hidden' and exists (select 1 from public.plan_assignments pa where pa.student_id = sid and pa.ended_at is null));
end $$;
create or replace function public.my_ident_save(p_type text, p_number text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare sid uuid; i jsonb; c jsonb;
begin
  select id into sid from public.students where user_id = auth.uid(); if sid is null then raise exception 'هذه الصفحة للطلاب'; end if;
  i := public.cert_ident(sid);
  if i->>'number' is not null and i->>'label' <> 'رقم الهوية' then raise exception 'بيانات إثباتك مسجّلة. لتعديلها تواصل مع إدارة البرنامج'; end if;
  c := public.ident_clean(p_type, p_number, 'required');
  insert into public.student_private (student_id, id_type, id_number, updated_at) values (sid, c->>'type', c->>'number', now())
    on conflict (student_id) do update set id_type = excluded.id_type, id_number = excluded.id_number, updated_at = now();
  return public.my_ident();
end $$;
revoke all on function public.my_ident(), public.my_ident_save(text, text) from public, anon;
grant execute on function public.my_ident(), public.my_ident_save(text, text) to authenticated;

-- طُبّقت أولًا بقيمة «اختياري» حتى نُشرت الصفحة الجديدة، ثم صارت إلزامية
alter table public.plan_admission alter column id_rule set default 'required';
update public.plan_admission set id_rule = 'required' where id_rule = 'optional';
