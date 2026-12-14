-- اختبار القبول الإلكتروني: نموذج من «نماذج الاختبارات» بنوع «قبول»، يحله المتقدم من صفحة «طلبي» برقم طلبه وجواله.
-- إضافات فقط: لا حذف لأي بيانات. نماذج المراحل ومحاولاتها الحالية لا تتأثر.

-- 1) نوع النموذج: مرحلة (الحالي) أو قبول (بلا مرحلة)
alter table public.exams add column if not exists kind text not null default 'stage';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'exams_kind_check') then
    alter table public.exams add constraint exams_kind_check check (kind in ('stage', 'admission'));
  end if;
end $$;
alter table public.exams alter column stage_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'exams_kind_stage_check') then
    alter table public.exams add constraint exams_kind_stage_check check ((kind = 'stage') = (stage_id is not null));
  end if;
end $$;

-- 2) محاولة المتقدم مربوطة بطلبه، وتُنسب للطالب عند قبوله
alter table public.exam_attempts add column if not exists application_id uuid references public.applications(id) on delete cascade;
alter table public.exam_attempts alter column student_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'exam_attempts_owner_check') then
    alter table public.exam_attempts add constraint exam_attempts_owner_check check (student_id is not null or application_id is not null);
  end if;
end $$;
create index if not exists exam_attempts_application_idx on public.exam_attempts (application_id) where application_id is not null;

-- 3) إعداد التسجيل: النموذج المختار وعدد المحاولات
alter table public.plan_admission add column if not exists test_exam_id uuid references public.exams(id) on delete set null;
alter table public.plan_admission add column if not exists test_attempts int not null default 1;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plan_admission_test_attempts_check') then
    alter table public.plan_admission add constraint plan_admission_test_attempts_check check (test_attempts between 1 and 5);
  end if;
end $$;

-- 4) هل نجح المتقدم؟
create or replace function public.app_exam_passed(p_app uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exam_attempts x join public.applications ap on ap.id = x.application_id
    join public.plan_admission a on a.plan_id = ap.plan_id
    where x.application_id = p_app and x.exam_id = a.test_exam_id and x.passed)
$$;

-- 5) حالة الاختبار كما يراها المتقدم: بلا درجة ولا نتيجة
create or replace function public.app_exam_state(p_app uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare ap public.applications; a public.plan_admission; e public.exams; n int; cur public.exam_attempts; last public.exam_attempts;
  passed boolean; nq int; wait_until date; today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  select * into ap from public.applications where id = p_app;
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  if coalesce(a.test_type, 'none') <> 'questions' then return null; end if;
  select * into e from public.exams where id = a.test_exam_id and kind = 'admission' and active;
  if e.id is null then return jsonb_build_object('available', false); end if;
  select count(*) into n from public.exam_attempts where application_id = p_app and exam_id = e.id;
  select * into cur from public.exam_attempts where application_id = p_app and exam_id = e.id and status = 'in_progress' order by started_at desc limit 1;
  select * into last from public.exam_attempts where application_id = p_app and exam_id = e.id order by started_at desc limit 1;
  passed := public.app_exam_passed(p_app);
  if e.dist = 'forms' then
    select min(c) into nq from (select count(*) c from public.exam_questions where exam_id = e.id group by form) f;
  else
    select least(count(*), coalesce(e.question_count, count(*))) into nq from public.exam_questions where exam_id = e.id;
  end if;
  if last.id is not null and cur.id is null then wait_until := (coalesce(last.submitted_at, last.started_at) at time zone 'Asia/Riyadh')::date + coalesce(e.retry_wait_days, 0); end if;
  return jsonb_build_object('available', true, 'title', e.title, 'minutes', e.duration_min, 'questions', nq, 'instructions', e.instructions,
    'used', n, 'max', a.test_attempts, 'in_progress', cur.id is not null, 'submitted', last.id is not null and cur.id is null,
    'can_start', ap.status = 'new' and not passed and (cur.id is not null or (n < a.test_attempts and (last.id is null or (last.status = 'graded' and today >= wait_until)))),
    'retry_on', case when ap.status = 'new' and not passed and cur.id is null and last.status = 'graded' and n < a.test_attempts and today < wait_until then wait_until end);
end $$;

-- 6) إنشاء محاولة لطلب (نسخة من exam_make_attempt تعدّ المحاولات حسب الطلب)
create or replace function public.exam_make_app_attempt(p_exam uuid, p_app uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e record; n int; fm int; qs jsonb; oo jsonb; att uuid; dl timestamptz;
begin
  select * into e from public.exams where id = p_exam;
  select count(*) into n from public.exam_attempts where exam_id = p_exam and application_id = p_app;
  if e.dist = 'forms' then
    select fs.f into fm from (select distinct q.form f from public.exam_questions q where q.exam_id = p_exam) fs
      order by exists (select 1 from public.exam_attempts x where x.exam_id = p_exam and x.application_id = p_app and x.form = fs.f),
               (select count(*) from public.exam_attempts x where x.exam_id = p_exam and x.form = fs.f), random() limit 1;
    select coalesce(jsonb_agg(q.id order by case when e.shuffle then random() else q.seq end), '[]') into qs from public.exam_questions q where q.exam_id = p_exam and q.form = fm;
  else
    select coalesce(jsonb_agg(id order by r), '[]') into qs from (select id, case when e.shuffle then random() else seq end r from public.exam_questions where exam_id = p_exam order by 2 limit coalesce(e.question_count, 100000)) q;
  end if;
  if jsonb_array_length(qs) = 0 then raise exception 'لا توجد أسئلة في هذا الاختبار بعد'; end if;
  if e.opt_shuffle then
    select coalesce(jsonb_object_agg(q.id::text, (select jsonb_agg(g.i - 1 order by random()) from generate_series(1, jsonb_array_length(q.options)) g(i))), '{}') into oo
      from public.exam_questions q where q.id in (select (v #>> '{}')::uuid from jsonb_array_elements(qs) v) and q.kind in ('mcq', 'multi') and jsonb_array_length(coalesce(q.options, '[]')) > 1;
  end if;
  dl := case when e.duration_min is not null then now() + make_interval(mins => e.duration_min) end;
  insert into public.exam_attempts (exam_id, application_id, attempt_no, deadline_at, questions, form, opt_order)
    values (p_exam, p_app, n + 1, dl, qs, fm, oo) returning id into att;
  return att;
end $$;

-- 7) ورقة المتقدم: الأسئلة بترتيب خياراتها، بلا الإجابات الصحيحة
create or replace function public.app_exam_paper(p_attempt uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.exam_attempts; e public.exams; a public.plan_admission;
begin
  select * into x from public.exam_attempts where id = p_attempt;
  select * into e from public.exams where id = x.exam_id;
  select pa.* into a from public.plan_admission pa join public.applications ap on ap.plan_id = pa.plan_id where ap.id = x.application_id;
  return jsonb_build_object('attempt', x.id, 'attempt_no', x.attempt_no, 'max_attempts', a.test_attempts, 'title', e.title, 'instructions', e.instructions,
    'deadline', x.deadline_at, 'answers', x.answers,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'text', q.text, 'points', q.points,
      'options', case when x.opt_order ? q.id::text then (select jsonb_agg(q.options->((p #>> '{}')::int) order by o2) from jsonb_array_elements(x.opt_order->(q.id::text)) with ordinality pp(p, o2)) else q.options end)
      order by o.n), '[]') from jsonb_array_elements_text(x.questions) with ordinality o(qid, n) join public.exam_questions q on q.id = o.qid::uuid));
end $$;

-- 8) بدء الاختبار أو إكماله
create or replace function public.apply_exam_start(p_code text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ap public.applications; a public.plan_admission; e public.exams; st jsonb; cur public.exam_attempts; att uuid;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  perform pg_advisory_xact_lock(hashtextextended('admission-exam:' || ap.id::text, 0));
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  if coalesce(a.test_type, 'none') <> 'questions' then raise exception 'لا يوجد اختبار إلكتروني لهذا البرنامج'; end if;
  if ap.status <> 'new' then raise exception 'لا يمكن دخول الاختبار الآن'; end if;
  select * into e from public.exams where id = a.test_exam_id and kind = 'admission' and active;
  if e.id is null then raise exception 'الاختبار غير متاح الآن'; end if;
  -- محاولة جارية انتهى وقتها: تُسلَّم بما فيها
  select * into cur from public.exam_attempts where application_id = ap.id and exam_id = e.id and status = 'in_progress' order by started_at desc limit 1;
  if cur.id is not null and cur.deadline_at is not null and now() > cur.deadline_at + interval '2 minutes' then
    update public.exam_attempts set submitted_at = cur.deadline_at, notes = 'انتهى الوقت قبل التسليم' where id = cur.id;
    perform public.grade_attempt_auto(cur.id); cur := null;
  end if;
  if cur.id is not null then return public.app_exam_paper(cur.id); end if;
  st := public.app_exam_state(ap.id);
  if not coalesce((st->>'can_start')::boolean, false) then
    if public.app_exam_passed(ap.id) or (st->>'submitted')::boolean then raise exception 'استلمنا إجاباتك من قبل، وستظهر نتيجة طلبك في صفحة «طلبي»'; end if;
    raise exception 'لا يمكن بدء الاختبار الآن';
  end if;
  att := public.exam_make_app_attempt(e.id, ap.id);
  return public.app_exam_paper(att);
end $$;

-- 9) تسليم الإجابات: تُصحَّح تلقائيًا، ويُعاد «استُلمت» فقط
create or replace function public.apply_exam_submit(p_code text, p_phone text, p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ap public.applications; x public.exam_attempts;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  select * into x from public.exam_attempts where id = p_attempt for update;
  if x.id is null or x.application_id is distinct from ap.id then raise exception 'غير مسموح'; end if;
  if x.status <> 'in_progress' then return jsonb_build_object('received', true); end if;
  update public.exam_attempts set answers = coalesce(p_answers, '{}'), submitted_at = now(),
    notes = case when deadline_at is not null and now() > deadline_at + interval '2 minutes' then 'سُلّمت بعد انتهاء الوقت' else notes end
  where id = p_attempt;
  perform public.grade_attempt_auto(p_attempt);
  return jsonb_build_object('received', true);
end $$;

-- الصلاحيات: المتقدم يصل للدالتين فقط برقم طلبه وجواله؛ الدوال الداخلية مغلقة
revoke all on function public.app_exam_passed(uuid) from public, anon, authenticated;
revoke all on function public.app_exam_state(uuid) from public, anon, authenticated;
revoke all on function public.exam_make_app_attempt(uuid, uuid) from public, anon, authenticated;
revoke all on function public.app_exam_paper(uuid) from public, anon, authenticated;
grant execute on function public.apply_exam_start(text, text) to anon, authenticated;
grant execute on function public.apply_exam_submit(text, text, uuid, jsonb) to anon, authenticated;

-- 10) تعديل دوال موجودة (بنمط الاستبدال مع التحقق من النص)
do $$
declare d text; n text;
begin
  -- apply_track: حالة الاختبار، واختيار الفترة لمن نجح
  d := pg_get_functiondef('public.apply_track(text, text)'::regprocedure);
  if position($a$'can_choose', ap.status = 'new' and coalesce(a.test_type, 'none') = 'none',$a$ in d) = 0 then raise exception 'apply_track anchor missing'; end if;
  n := replace(d, $a$'can_choose', ap.status = 'new' and coalesce(a.test_type, 'none') = 'none',$a$,
    $a$'can_choose', ap.status = 'new' and (coalesce(a.test_type, 'none') = 'none' or (a.test_type = 'questions' and public.app_exam_passed(ap.id))),
    'test', public.app_exam_state(ap.id),$a$);
  execute n;

  -- apply_choose_room: يسمح لمن نجح في الاختبار الإلكتروني
  d := pg_get_functiondef('public.apply_choose_room(text, text, uuid)'::regprocedure);
  if position($a$if coalesce(a.test_type, 'none') <> 'none' then raise exception$a$ in d) = 0 then raise exception 'apply_choose_room anchor missing'; end if;
  n := replace(d, $a$if coalesce(a.test_type, 'none') <> 'none' then raise exception$a$,
    $a$if coalesce(a.test_type, 'none') <> 'none' and not (a.test_type = 'questions' and public.app_exam_passed(ap.id)) then raise exception$a$);
  execute n;

  -- admission_accept: تُنسب محاولات الطلب للطالب الجديد
  d := pg_get_functiondef('public.admission_accept(uuid, uuid, uuid, date)'::regprocedure);
  if position($a$  update public.applications set status = 'accepted', user_id = v_uid$a$ in d) = 0 then raise exception 'admission_accept anchor missing'; end if;
  n := replace(d, $a$  update public.applications set status = 'accepted', user_id = v_uid$a$,
    $a$  update public.exam_attempts set student_id = v_sid where application_id = ap.id;
  update public.applications set status = 'accepted', user_id = v_uid$a$);
  execute n;

  -- admission_form: مدة الاختبار وعدد أسئلته لصفحة التسجيل
  d := pg_get_functiondef('public.admission_form(uuid)'::regprocedure);
  if position($a$'test_type', a.test_type,$a$ in d) = 0 then raise exception 'admission_form anchor missing'; end if;
  n := replace(d, $a$'test_type', a.test_type,$a$,
    $a$'test_type', a.test_type,
      'test_minutes', (select e.duration_min from public.exams e where e.id = a.test_exam_id),$a$);
  execute n;
end $$;
