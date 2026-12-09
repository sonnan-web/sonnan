-- القبول والتسجيل — الخطوة 2: نموذج التسجيل وطلبات المتقدمين وصفحة «طلبي»
-- إضافة فقط: جدول جديد (applications) وأعمدة على جدولنا الجديد plan_admission، ودوال جديدة.
-- لا مساس بأي جدول أو سياسة أو دالة قائمة. المتقدم ليس طالبًا: لا صف له في users ولا students.

-- شروط الفرز ورابط قروب المرشحين، لكل خطة (في جدول القبول الجديد)
alter table public.plan_admission
  add column if not exists gender_rule text not null default 'all' check (gender_rule in ('all', 'ذكر', 'أنثى')),
  add column if not exists min_parts numeric not null default 0 check (min_parts between 0 and 30),
  add column if not exists candidates_url text;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  plan_id uuid not null references public.program_plans(id) on delete restrict,
  name text not null,
  email text not null,
  phone text not null,                 -- أرقام فقط مع مفتاح الدولة (مثل المسار الحالي)
  residence text,
  nationality text,
  gender text check (gender in ('ذكر', 'أنثى')),
  birth_date date,
  education text,
  quran_parts numeric check (quran_parts between 0 and 30),
  arabic text,
  pledges jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'ineligible', 'rejected', 'withdrawn', 'accepted')),
  status_note text,                    -- يظهر للمتقدم (سبب عدم الاستيفاء مثلًا)
  admin_note text,                     -- للمشرف فقط
  existing_user_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.users(id) on delete set null
);
create index if not exists applications_plan_idx on public.applications (plan_id, status);
create index if not exists applications_phone_idx on public.applications (phone);
create index if not exists applications_email_idx on public.applications (lower(email));
create index if not exists applications_created_idx on public.applications (created_at);
create index if not exists applications_existing_idx on public.applications (existing_user_id);
create index if not exists applications_updated_by_idx on public.applications (updated_by);

alter table public.applications enable row level security;
drop policy if exists admin_all on public.applications;
create policy admin_all on public.applications for all to authenticated
  using ((select public.get_current_user_role()) = 'admin')
  with check ((select public.get_current_user_role()) = 'admin');

-- أرقام الجوال: أرقام فقط، بلا 00 في أولها
create or replace function public.app_phone(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^00', '')
$$;

-- بيانات نموذج التسجيل لخطة معروضة (عامة بلا دخول)
create or replace function public.admission_form(p_plan uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  select jsonb_build_object(
      'id', p.id,
      'title', coalesce(nullif(btrim(a.title), ''), p.name),
      'summary', coalesce(nullif(btrim(a.summary), ''), p.description),
      'state', public.admission_reg_state(a.reg_mode, a.opens_on, a.closes_on),
      'opens_on', a.opens_on, 'closes_on', a.closes_on,
      'test_type', a.test_type,
      'gender_rule', a.gender_rule,
      'min_parts', a.min_parts)
  into r
  from public.plan_admission a join public.program_plans p on p.id = a.plan_id
  where a.plan_id = p_plan and a.listed and p.status = 'active';
  if r is null then return null; end if;
  return r || jsonb_build_object('nationalities',
    (select coalesce(jsonb_agg(c order by c), '[]'::jsonb) from (select distinct canonical c from public.nationality_names) x));
end $$;

-- إرسال طلب التسجيل (عام بلا دخول): يتحقق ويفرز ويعيد رقم الطلب
create or replace function public.apply_submit(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.plan_admission; pl public.program_plans;
  v_name text := btrim(regexp_replace(coalesce(p->>'name', ''), '\s+', ' ', 'g'));
  v_email text := lower(btrim(coalesce(p->>'email', '')));
  v_phone text := public.app_phone(p->>'phone');
  v_gender text := nullif(btrim(coalesce(p->>'gender', '')), '');
  v_parts numeric; v_birth date; v_nat text;
  v_status text := 'new'; v_note text; v_code text; v_uid uuid;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  select * into a from public.plan_admission where plan_id = (p->>'plan_id')::uuid and listed;
  select * into pl from public.program_plans where id = a.plan_id and status = 'active';
  if a.plan_id is null or pl.id is null then raise exception 'البرنامج غير متاح للتسجيل'; end if;
  if public.admission_reg_state(a.reg_mode, a.opens_on, a.closes_on) <> 'open' then raise exception 'التسجيل في هذا البرنامج غير مفتوح الآن'; end if;

  -- التحقق من الحقول
  if coalesce(array_length(string_to_array(v_name, ' '), 1), 0) < 3 or length(v_name) > 120 then raise exception 'اكتب الاسم ثلاثيًا على الأقل'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 120 then raise exception 'البريد الإلكتروني غير صحيح'; end if;
  if length(v_phone) not between 8 and 15 then raise exception 'رقم الجوال غير صحيح'; end if;
  if v_gender is null or v_gender not in ('ذكر', 'أنثى') then raise exception 'اختر الجنس'; end if;
  begin v_parts := nullif(p->>'quran_parts', '')::numeric; exception when others then raise exception 'مقدار الحفظ غير صحيح'; end;
  if v_parts is null or v_parts < 0 or v_parts > 30 then raise exception 'اكتب مقدار حفظك من القرآن بالأجزاء (0 إلى 30)'; end if;
  begin v_birth := nullif(p->>'birth_date', '')::date; exception when others then raise exception 'تاريخ الميلاد غير صحيح'; end;
  if v_birth is null or v_birth > current_date - 365 * 5 or v_birth < date '1930-01-01' then raise exception 'تاريخ الميلاد غير صحيح'; end if;
  if coalesce(btrim(p->>'nationality'), '') = '' then raise exception 'اختر الجنسية'; end if;
  if coalesce(btrim(p->>'residence'), '') = '' then raise exception 'اكتب بلد الإقامة'; end if;
  if not (coalesce((p->'pledges'->>'terms')::boolean, false) and coalesce((p->'pledges'->>'phone')::boolean, false) and coalesce((p->'pledges'->>'daily')::boolean, false)) then
    raise exception 'يلزم الإقرار بالبنود الثلاثة'; end if;
  v_nat := coalesce(public.canon_nationality(btrim(p->>'nationality')), btrim(p->>'nationality'));

  -- حدّ للإرسال: يحمي من الرسائل الآلية
  if (select count(*) from public.applications where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'ضغط كبير على التسجيل الآن، أعد المحاولة بعد دقيقة'; end if;
  if (select count(*) from public.applications where phone = v_phone and created_at > now() - interval '1 day') >= 3 then
    raise exception 'وصلنا عدد كافٍ من الطلبات من هذا الرقم اليوم'; end if;

  -- منع التكرار على البرنامج نفسه
  if exists (select 1 from public.applications where plan_id = a.plan_id and status in ('new', 'accepted') and (lower(email) = v_email or phone = v_phone)) then
    raise exception 'لديك طلب سابق في هذا البرنامج. تابعه من صفحة «طلبي» برقم طلبك'; end if;

  -- الفرز الآلي
  if a.gender_rule <> 'all' and v_gender <> a.gender_rule then
    v_status := 'ineligible'; v_note := case a.gender_rule when 'ذكر' then 'هذا البرنامج مخصص للذكور' else 'هذا البرنامج مخصص للإناث' end;
  elsif v_parts < a.min_parts then
    v_status := 'ineligible'; v_note := 'يشترط البرنامج حفظ ' || rtrim(rtrim(to_char(a.min_parts, 'FM990.0'), '0'), '.') || ' من أجزاء القرآن على الأقل';
  end if;

  select id into v_uid from public.users where lower(email) = v_email limit 1;

  -- رقم طلب فريد من 8 خانات
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '') into v_code from generate_series(1, 8);
    exit when not exists (select 1 from public.applications where code = v_code);
  end loop;

  insert into public.applications (code, plan_id, name, email, phone, residence, nationality, gender, birth_date, education, quran_parts, arabic, pledges, status, status_note, existing_user_id)
  values (v_code, a.plan_id, v_name, v_email, v_phone, left(btrim(p->>'residence'), 80), left(v_nat, 80), v_gender, v_birth,
          left(nullif(btrim(coalesce(p->>'education', '')), ''), 80), v_parts, left(nullif(btrim(coalesce(p->>'arabic', '')), ''), 40),
          jsonb_build_object('terms', true, 'phone', true, 'daily', true, 'at', now()), v_status, v_note, v_uid);

  return jsonb_build_object('code', v_code, 'status', v_status, 'note', v_note,
    'candidates_url', case when v_status = 'new' then a.candidates_url end);
end $$;

-- متابعة الطلب برقم الطلب + رقم الجوال (عام بلا دخول)
create or replace function public.apply_track(p_code text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r record;
begin
  select ap.*, coalesce(nullif(btrim(a.title), ''), pl.name) title, a.test_type, a.candidates_url
  into r
  from public.applications ap
  join public.program_plans pl on pl.id = ap.plan_id
  left join public.plan_admission a on a.plan_id = ap.plan_id
  where ap.code = upper(btrim(coalesce(p_code, ''))) and ap.phone = public.app_phone(p_phone);
  if r.id is null then return null; end if;
  return jsonb_build_object('code', r.code, 'name', r.name, 'title', r.title, 'test_type', r.test_type,
    'status', r.status, 'note', r.status_note, 'created_at', r.created_at, 'updated_at', r.updated_at,
    'candidates_url', case when r.status = 'new' then r.candidates_url end);
end $$;

revoke execute on function public.app_phone(text) from public;
revoke execute on function public.admission_form(uuid) from public;
revoke execute on function public.apply_submit(jsonb) from public;
revoke execute on function public.apply_track(text, text) from public;
grant execute on function public.app_phone(text) to authenticated, service_role;
grant execute on function public.admission_form(uuid) to anon, authenticated, service_role;
grant execute on function public.apply_submit(jsonb) to anon, authenticated, service_role;
grant execute on function public.apply_track(text, text) to anon, authenticated, service_role;
