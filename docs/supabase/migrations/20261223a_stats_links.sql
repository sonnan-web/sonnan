-- روابط الإحصائيات الخارجية (لوحة إجمالية مع منصة التعليم الحضوري)
-- إضافات فقط: جدول للروابط ودوال قراءة محمية بمفتاح الرابط. لا أسماء ولا جوالات ولا بريد.

create table if not exists public.stats_links (
  id uuid primary key default gen_random_uuid(),
  key text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  label text,
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.stats_links enable row level security;
drop policy if exists stats_links_admin on public.stats_links;
create policy stats_links_admin on public.stats_links for all to authenticated
  using ((select public.get_current_user_role()) = 'admin') with check ((select public.get_current_user_role()) = 'admin');

-- يتحقق من المفتاح ويسجّل آخر استعمال
create or replace function public.stats_key_ok(p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.stats_links set last_used_at = now() where key = p_key and active;
  if not found then raise exception 'رابط غير صالح أو موقوف'; end if;
end $$;
revoke all on function public.stats_key_ok(text) from public, anon, authenticated;

-- الأرقام الإجمالية التي تُحسب في قاعدة البيانات + بيانات الحساب (بلا هوية) لمهام الخطط
create or replace function public.stats_feed(p_key text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ksa text := '(سعود|المملك|الرياض|جده|جدة|مكه|مكة|المدينه المنوره|المدينة المنورة|المدينة النبوية|المدينه النبويه|المذنب|الهفوف|الرس|الدمام|الخبر|الطائف|القصيم|بريده|بريدة|عنيزه|عنيزة|تبوك|ابها|أبها|حائل|الدوادمي|ينبع|الاحساء|الأحساء|جازان|جيزان|نجران|خميس|الجبيل|الظهران|الخرج|القطيف|حفر الباطن|الباحه|الباحة|عرعر|سكاكا|الجوف|^ksa|saudi)';
  today date := (now() at time zone 'Asia/Riyadh')::date;
  out jsonb;
begin
  perform public.stats_key_ok(p_key);
  with st as (select * from students where not is_archived),
  ages as (select extract(year from age(today, birth_date))::int y from st where birth_date is not null),
  ag as (select y from ages where y > 3 and y < 100),
  recs as (select r.* from plan_recitations r join st on st.id = r.student_id where r.superseded_by is null and r.rec_date between p_from and p_to)
  select jsonb_build_object(
    'today', today, 'from', p_from, 'to', p_to,
    'status', (select jsonb_object_agg(status, n) from (select status, count(*) n from st group by status) x),
    'total', (select count(*) from st),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'n', x.n) order by x.n desc), '[]') from (select pa.plan_id, count(*) n from st join plan_assignments pa on pa.student_id = st.id and pa.ended_at is null where st.status = 'active' group by 1) x join program_plans p on p.id = x.plan_id),
    'no_plan', (select count(*) from st where status = 'active' and not exists (select 1 from plan_assignments pa where pa.student_id = st.id and pa.ended_at is null)),
    'residence', jsonb_build_object(
      'in_ksa', (select count(*) from st where btrim(coalesce(residence, '')) <> '' and btrim(residence) ~* ksa),
      'out_ksa', (select count(*) from st where btrim(coalesce(residence, '')) <> '' and btrim(residence) !~* ksa),
      'missing', (select count(*) from st where btrim(coalesce(residence, '')) = '')),
    'quran', jsonb_build_object(
      'lt1', (select count(*) from st where quran_parts < 1), 'p1_10', (select count(*) from st where quran_parts >= 1 and quran_parts <= 10),
      'p11_20', (select count(*) from st where quran_parts > 10 and quran_parts <= 20), 'p21_29', (select count(*) from st where quran_parts > 20 and quran_parts < 30),
      'p30', (select count(*) from st where quran_parts >= 30), 'avg', (select round(avg(quran_parts)::numeric, 1) from st), 'missing', (select count(*) from st where quran_parts is null)),
    'nationality', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]') from (select btrim(nationality) k, count(*) n from st where btrim(coalesce(nationality, '')) <> '' group by 1) x),
    'nationality_missing', (select count(*) from st where btrim(coalesce(nationality, '')) = ''),
    'age', jsonb_build_object('avg', (select round(avg(y)::numeric, 1) from ag), 'missing', (select count(*) from st) - (select count(*) from ag),
      'bands', (select jsonb_agg(jsonb_build_object('name', b.l, 'n', (select count(*) from ag where y between b.a and b.z)) order by b.o)
        from (values (1, 0, 10, '10 فأقل'), (2, 11, 15, '11–15'), (3, 16, 20, '16–20'), (4, 21, 25, '21–25'), (5, 26, 30, '26–30'), (6, 31, 35, '31–35'), (7, 36, 40, '36–40'), (8, 41, 45, '41–45'), (9, 46, 50, '46–50'), (10, 51, 55, '51–55'), (11, 56, 200, 'أكثر من 55')) b(o, a, z, l))),
    'education', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]') from (select btrim(education) k, count(*) n from st where btrim(coalesce(education, '')) <> '' group by 1) x),
    'education_missing', (select count(*) from st where btrim(coalesce(education, '')) = ''),
    'sessions', jsonb_build_object(
      'present', (select count(*) from recs where status = 'present'),
      'makeup', (select count(*) from recs where status = 'makeup' and makes_up_date is not null),
      'catchup', (select count(*) from recs where status = 'makeup' and makes_up_date is null),
      'excused', (select count(*) from recs where status = 'excused')),
    'exams', (select jsonb_build_object('graded', count(*), 'passed', count(*) filter (where x.passed)) from exam_attempts x join exams e on e.id = x.exam_id and e.stage_id is not null
      where x.status = 'graded' and x.application_id is null and coalesce((x.graded_at at time zone 'Asia/Riyadh')::date, (x.submitted_at at time zone 'Asia/Riyadh')::date) between p_from and p_to),
    'actions', (select count(*) from follow_up_actions f join st on st.id = f.student_id where f.case_date between p_from and p_to)
  ) into out;
  -- بيانات حساب مهام الخطط (معرّفات فقط)
  out := out || jsonb_build_object(
    'students', (select coalesce(jsonb_agg(jsonb_build_array(id, status, is_archived, join_date)), '[]') from students),
    'assigns', (select coalesce(jsonb_agg(jsonb_build_object('student_id', student_id, 'plan_id', plan_id, 'start_date', start_date, 'start_day', start_day)), '[]') from plan_assignments where ended_at is null),
    'holds', (select coalesce(jsonb_agg(jsonb_build_object('student_id', student_id, 'hold_from', hold_from, 'hold_to', hold_to)), '[]') from stage_holds),
    'program_plans', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from program_plans p),
    'plan_columns', (select coalesce(jsonb_agg(to_jsonb(c) order by c.seq), '[]') from plan_columns c),
    'plan_days', (select coalesce(jsonb_agg(jsonb_build_array(d.id, d.plan_id, d.day_number, d.vals)), '[]') from plan_days d),
    'timeline', (select coalesce(jsonb_agg(jsonb_build_array(t.student_id, t.dt, t.day_n, t.adv) order by t.student_id, t.dt), '[]') from public.plan_timeline_core_u(null, null) t),
    'recs', (select coalesce(jsonb_agg(jsonb_build_array(r.student_id, r.plan_id, r.status, r.score, r.vals, r.memo_from, r.memo_to, r.rec_date)), '[]')
      from plan_recitations r where r.superseded_by is null and r.rec_date between p_from and p_to),
    'leaves', (select coalesce(jsonb_agg(jsonb_build_array(student_id, date_from, date_to)), '[]') from leave_requests where status = 'approved' and date_from <= p_to and date_to >= p_from));
  return out;
end $$;
revoke all on function public.stats_feed(text, date, date) from public;
grant execute on function public.stats_feed(text, date, date) to anon, authenticated;

-- تعليمات الطلاب في خطة (لتنفيذ الطالب): [طالب، يوم الخطة، العمود، وقت التعليم، القيم]
create or replace function public.stats_progress(p_key text, p_plan uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.stats_key_ok(p_key);
  return (select coalesce(jsonb_agg(jsonb_build_array(x.student_id, x.plan_day_id, x.column_id, x.done_at, nullif(x.vals, '{}'::jsonb))), '[]')
    from plan_progress x join plan_days d on d.id = x.plan_day_id where d.plan_id = p_plan);
end $$;
revoke all on function public.stats_progress(text, uuid) from public;
grant execute on function public.stats_progress(text, uuid) to anon, authenticated;
