-- اختبار القبول كله داخل المنصة: «عند المعلم» أو «عند المتقدم»، مع قبول تلقائي لمن نجح ورفض تلقائي لمن استنفد محاولاته.
-- إضافات فقط: لا حذف. الدوال الأصلية admission_accept وadmin_create_account لا تتغير؛ تُولَّد منهما نسختان داخليتان.

-- 1) المختبِر: معلم مستقل لاختبارات القبول، أو (فارغ) معلم الفترة التي يختارها المتقدم
alter table public.plan_admission add column if not exists test_teacher_id uuid references public.teachers(id) on delete set null;
-- سبب تعذّر القبول التلقائي يراه المشرف في الطلب
alter table public.applications add column if not exists auto_note text;

-- 2) نسخ داخلية بلا شرط «للمشرف فقط» (لا يصل إليها أحد مباشرة)
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin_create_account(text, text, text, text)'::regprocedure);
  if position($a$  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;$a$ in d) = 0 then raise exception 'admin_create_account anchor missing'; end if;
  n := replace(d, $a$  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;$a$, '');
  n := replace(n, 'public.admin_create_account(', 'public.admin_create_account_core(');
  execute n;

  d := pg_get_functiondef('public.admission_accept(uuid, uuid, uuid, date)'::regprocedure);
  if position($a$  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;$a$ in d) = 0 then raise exception 'admission_accept role anchor missing'; end if;
  if position('public.admission_accept(p_app uuid, p_room uuid DEFAULT NULL::uuid, p_teacher uuid DEFAULT NULL::uuid, p_start date DEFAULT NULL::date)' in d) = 0 then raise exception 'admission_accept header anchor missing'; end if;
  if position('public.admin_create_account(' in d) = 0 then raise exception 'admission_accept account anchor missing'; end if;
  n := replace(d, $a$  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;$a$, '');
  n := replace(n, 'public.admission_accept(p_app uuid, p_room uuid DEFAULT NULL::uuid, p_teacher uuid DEFAULT NULL::uuid, p_start date DEFAULT NULL::date)',
                  'public.admission_accept_core(p_app uuid, p_room uuid, p_teacher uuid, p_start date, p_by uuid)');
  n := replace(n, 'public.admin_create_account(', 'public.admin_create_account_core(');
  n := replace(n, 'auth.uid()', 'p_by');
  execute n;
end $$;
revoke all on function public.admin_create_account_core(text, text, text, text) from public, anon, authenticated;
revoke all on function public.admission_accept_core(uuid, uuid, uuid, date, uuid) from public, anon, authenticated;

-- 3) معلم الفترة، والمختبِر، وطريقة الاختبار
create or replace function public.room_main_teacher(p_room uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.room_assignments ra join public.teachers t on t.id = ra.assignee_id
  where ra.room_id = p_room and ra.assignee_type = 'teacher' and not t.is_archived order by ra.created_at limit 1
$$;

create or replace function public.app_tester(p_app uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(a.test_teacher_id, public.room_main_teacher(ap.room_id))
  from public.applications ap join public.plan_admission a on a.plan_id = ap.plan_id where ap.id = p_app
$$;

-- هل اختبار قبول الخطة «عند المعلم»؟
create or replace function public.app_exam_oral(p_plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select e.mode <> 'online' from public.plan_admission a join public.exams e on e.id = a.test_exam_id
    where a.plan_id = p_plan and a.test_type = 'questions' and e.kind = 'admission' and e.active), false)
$$;

-- 4) قبول تلقائي: يحتاج فترة؛ إن تعذّر يبقى الطلب قيد المراجعة مع السبب
create or replace function public.app_try_accept(p_app uuid, p_by uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ap public.applications;
begin
  select * into ap from public.applications where id = p_app;
  if ap.id is null or ap.status <> 'new' or ap.room_id is null then return false; end if;
  begin
    perform public.admission_accept_core(ap.id, ap.room_id, public.room_main_teacher(ap.room_id), null, p_by);
    update public.applications set auto_note = null where id = ap.id;
    return true;
  exception when others then
    update public.applications set auto_note = 'تعذّر القبول التلقائي: ' || sqlerrm, updated_at = now() where id = ap.id;
    return false;
  end;
end $$;

-- 5) بعد تصحيح محاولة متقدم: نجح ← قبول (إن اختار فترته)، رسب واستنفد محاولاته ← رفض
create or replace function public.app_exam_after(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.exam_attempts; ap public.applications; a public.plan_admission; n int;
begin
  select * into x from public.exam_attempts where id = p_attempt;
  if x.application_id is null or x.status <> 'graded' then return; end if;
  select * into ap from public.applications where id = x.application_id;
  if ap.status <> 'new' then return; end if;
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  if x.passed then
    perform public.app_try_accept(ap.id, x.graded_by);
  else
    select count(*) into n from public.exam_attempts where application_id = ap.id and exam_id = x.exam_id;
    if n >= coalesce(a.test_attempts, 1) and not exists (select 1 from public.exam_attempts where application_id = ap.id and status <> 'graded')
       and not public.app_exam_passed(ap.id) then
      update public.applications set status = 'rejected', status_note = 'لم يجتز اختبار القبول', room_id = null, room_chosen_at = null,
        updated_at = now(), updated_by = x.graded_by where id = ap.id;
    end if;
  end if;
end $$;

-- 6) بعد اختيار المتقدم فترته: من نجح يُقبل، ومن اختباره عند المعلم يصل إشعار لمختبِره
create or replace function public.app_room_chosen(p_app uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ap public.applications; u uuid; ch text;
begin
  select * into ap from public.applications where id = p_app;
  if ap.status <> 'new' or ap.room_id is null then return; end if;
  if public.app_exam_passed(ap.id) then perform public.app_try_accept(ap.id, null); return; end if;
  if public.app_exam_oral(ap.plan_id) then
    select t.user_id into u from public.teachers t where t.id = public.app_tester(ap.id);
    if u is null then return; end if;
    foreach ch in array array['inbox', 'push'] loop
      insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, dedupe_key)
      values (u, ch, 'admission', 'متقدم جديد بانتظار اختبار القبول',
        ap.name || ' اختار فترته، وينتظر أن تختبره. تجده في «اختبارات القبول» في صفحتك.', 'teacher.html#admtests',
        case when ch = 'inbox' then 'sent' else 'queued' end, case when ch = 'inbox' then now() end,
        'admexam:' || ap.id || ':' || ap.room_id || ':' || ch)
      on conflict (dedupe_key) do nothing;
    end loop;
  end if;
end $$;

-- 7) حالة الاختبار كما يراها المتقدم (تُستبدل كاملة: أُنشئت في 20261214g)
create or replace function public.app_exam_state(p_app uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare ap public.applications; a public.plan_admission; e public.exams; n int; cur public.exam_attempts; last public.exam_attempts;
  passed boolean; nq int; wait_until date; today date := (now() at time zone 'Asia/Riyadh')::date; oral boolean;
begin
  select * into ap from public.applications where id = p_app;
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  if coalesce(a.test_type, 'none') <> 'questions' then return null; end if;
  select * into e from public.exams where id = a.test_exam_id and kind = 'admission' and active;
  if e.id is null then return jsonb_build_object('available', false); end if;
  oral := e.mode <> 'online';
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
  return jsonb_build_object('available', true, 'mode', case when oral then 'oral' else 'online' end, 'title', e.title,
    'minutes', case when oral then null else e.duration_min end, 'questions', nq, 'instructions', case when oral then null else e.instructions end,
    'used', n, 'max', a.test_attempts, 'in_progress', cur.id is not null, 'submitted', last.id is not null and cur.id is null,
    'waiting_grade', last.status = 'submitted',
    'can_start', not oral and ap.status = 'new' and not passed and (cur.id is not null or (n < a.test_attempts and (last.id is null or (last.status = 'graded' and today >= wait_until)))),
    'retry_on', case when not oral and ap.status = 'new' and not passed and cur.id is null and last.status = 'graded' and n < a.test_attempts and today < wait_until then wait_until end);
end $$;
revoke all on function public.app_exam_state(uuid) from public, anon, authenticated;

-- 8) قائمة المعلم: المتقدمون الذين هو مختبِرهم (اختاروا فتراتهم)، وآخر من اختبرهم خلال 30 يومًا
create or replace function public.teacher_admission_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid; adm boolean := public.get_current_user_role() = 'admin';
begin
  if public.get_current_user_role() not in ('admin', 'teacher') then raise exception 'للمعلم والمشرف فقط'; end if;
  select id into me from public.teachers where user_id = auth.uid();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', ap.id, 'code', ap.code, 'name', ap.name, 'phone', ap.phone, 'gender', ap.gender, 'status', ap.status, 'note', ap.status_note,
      'auto_note', ap.auto_note, 'created_at', ap.created_at, 'room_chosen_at', ap.room_chosen_at,
      'plan', coalesce(nullif(btrim(a.title), ''), pl.name), 'exam', e.title, 'exam_id', e.id, 'pass_score', e.pass_score, 'max', a.test_attempts,
      'room', case when rm.id is not null then jsonb_build_object('name', rm.name, 'days', rm.days, 'start', to_char(rm.start_time, 'HH24:MI'), 'end', to_char(rm.end_time, 'HH24:MI')) end,
      'attempts', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'no', x.attempt_no, 'status', x.status, 'score', x.score, 'passed', x.passed,
          'at', coalesce(x.graded_at, x.started_at)) order by x.started_at), '[]') from public.exam_attempts x where x.application_id = ap.id and x.exam_id = e.id)
    ) order by ap.status <> 'new', coalesce(ap.room_chosen_at, ap.created_at))
    from public.applications ap
    join public.plan_admission a on a.plan_id = ap.plan_id and a.test_type = 'questions'
    join public.exams e on e.id = a.test_exam_id and e.kind = 'admission' and e.mode <> 'online'
    join public.program_plans pl on pl.id = ap.plan_id
    left join public.audio_rooms rm on rm.id = ap.room_id
    where (adm or public.app_tester(ap.id) = me
             or exists (select 1 from public.exam_attempts x where x.application_id = ap.id and x.graded_by = auth.uid()))
      and ((ap.status = 'new' and ap.room_id is not null)
        or (ap.status <> 'new' and ap.updated_at > now() - interval '30 days'
            and exists (select 1 from public.exam_attempts x where x.application_id = ap.id and x.graded_by = auth.uid())))), '[]');
end $$;
grant execute on function public.teacher_admission_list() to authenticated;

-- 9) المعلم يبدأ اختبار المتقدم: تظهر له الأسئلة بإجاباتها، ويرصد درجة كل سؤال (grade_attempt)
create or replace function public.start_app_oral_exam(p_app uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ap public.applications; a public.plan_admission; e public.exams; cur public.exam_attempts; n int; att uuid; me uuid;
begin
  if public.get_current_user_role() not in ('admin', 'teacher') then raise exception 'للمعلم والمشرف فقط'; end if;
  select * into ap from public.applications where id = p_app;
  if ap.id is null then raise exception 'الطلب غير موجود'; end if;
  perform pg_advisory_xact_lock(hashtextextended('admission-exam:' || ap.id::text, 0));
  if public.get_current_user_role() <> 'admin' then
    select id into me from public.teachers where user_id = auth.uid();
    if public.app_tester(ap.id) is distinct from me then raise exception 'هذا المتقدم ليس عندك'; end if;
  end if;
  if ap.status <> 'new' then raise exception 'هذا الطلب ليس قيد المراجعة'; end if;
  if ap.room_id is null then raise exception 'لم يختر المتقدم فترته بعد'; end if;
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  select * into e from public.exams where id = a.test_exam_id and kind = 'admission' and active and mode <> 'online';
  if e.id is null then raise exception 'لا يوجد اختبار قبول عند المعلم لهذه الخطة'; end if;
  if public.app_exam_passed(ap.id) then raise exception 'اجتاز المتقدم الاختبار'; end if;
  select * into cur from public.exam_attempts where application_id = ap.id and exam_id = e.id and status = 'in_progress' order by started_at desc limit 1;
  if cur.id is not null then att := cur.id;
  else
    select count(*) into n from public.exam_attempts where application_id = ap.id and exam_id = e.id;
    if n >= a.test_attempts then raise exception 'انتهت محاولات المتقدم (%)', a.test_attempts; end if;
    att := public.exam_make_app_attempt(e.id, ap.id);
    update public.exam_attempts set taken_by = auth.uid(), deadline_at = null where id = att;
  end if;
  return public.exam_paper(att) || jsonb_build_object('max_attempts', a.test_attempts, 'applicant', ap.name);
end $$;
grant execute on function public.start_app_oral_exam(uuid) to authenticated;

revoke all on function public.room_main_teacher(uuid) from public, anon, authenticated;
revoke all on function public.app_tester(uuid) from public, anon, authenticated;
revoke all on function public.app_exam_oral(uuid) from public, anon, authenticated;
revoke all on function public.app_try_accept(uuid, uuid) from public, anon, authenticated;
revoke all on function public.app_exam_after(uuid) from public, anon, authenticated;
revoke all on function public.app_room_chosen(uuid) from public, anon, authenticated;

-- 10) تعديل دوال موجودة (بنمط الاستبدال مع التحقق من النص)
do $$
declare d text; n text;
begin
  -- grade_attempt: محاولة المتقدم يصححها مختبِره (في الاختبار عند المعلم) أو المشرف، ثم قبول أو رفض تلقائي
  d := pg_get_functiondef('public.grade_attempt(uuid, jsonb, text)'::regprocedure);
  if position($a$select * into x from public.exam_attempts where id = p_attempt; select * into e from public.exams where id = x.exam_id;$a$ in d) = 0 then raise exception 'grade_attempt select anchor missing'; end if;
  -- يُستدعى في آخر الدالة: بعد إشعار الطالب (المتقدم ليس طالبًا بعد، فلا يصله إشعار «استُؤنفت خطتك» عند قبوله)
  if (length(d) - length(replace(d, E'\nend $function$', ''))) / length(E'\nend $function$') <> 1 then raise exception 'grade_attempt end anchor missing'; end if;
  n := replace(d, $a$select * into x from public.exam_attempts where id = p_attempt; select * into e from public.exams where id = x.exam_id;$a$,
    $a$select * into x from public.exam_attempts where id = p_attempt; select * into e from public.exams where id = x.exam_id;
  if x.application_id is not null and public.get_current_user_role() <> 'admin'
     and (e.mode = 'online' or public.app_tester(x.application_id) is distinct from (select t.id from public.teachers t where t.user_id = auth.uid())) then
    raise exception 'تصحيح هذا الاختبار ليس لك'; end if;$a$);
  n := replace(n, E'\nend $function$', E'\n  perform public.app_exam_after(p_attempt);\nend $function$');
  execute n;

  -- grade_attempt_auto: بعد التصحيح التلقائي (المقالي يبقى بانتظار المشرف)
  d := pg_get_functiondef('public.grade_attempt_auto(uuid)'::regprocedure);
  if (length(d) - length(replace(d, 'perform public.close_stage_hold(p_attempt);', ''))) / length('perform public.close_stage_hold(p_attempt);') <> 1 then raise exception 'grade_attempt_auto anchor missing'; end if;
  n := replace(d, 'perform public.close_stage_hold(p_attempt);', 'perform public.close_stage_hold(p_attempt); perform public.app_exam_after(p_attempt);');
  execute n;

  -- apply_track: في الاختبار عند المعلم يختار المتقدم فترته أولًا
  d := pg_get_functiondef('public.apply_track(text, text)'::regprocedure);
  if position($a$(a.test_type = 'questions' and public.app_exam_passed(ap.id))$a$ in d) = 0 then raise exception 'apply_track anchor missing'; end if;
  n := replace(d, $a$(a.test_type = 'questions' and public.app_exam_passed(ap.id))$a$,
    $a$(a.test_type = 'questions' and (public.app_exam_passed(ap.id) or public.app_exam_oral(ap.plan_id)))$a$);
  execute n;

  -- apply_choose_room: الفترة أولًا في الاختبار عند المعلم، ولا تغيير بعد بدء الاختبار، ثم قبول أو إشعار المختبِر
  d := pg_get_functiondef('public.apply_choose_room(text, text, uuid)'::regprocedure);
  if position($a$(a.test_type = 'questions' and public.app_exam_passed(ap.id)) then raise exception 'تختار الفترة بعد اجتياز اختبار القبول'; end if;$a$ in d) = 0 then raise exception 'apply_choose_room test anchor missing'; end if;
  if position($a$  return public.apply_track(p_code, p_phone);$a$ in d) = 0 then raise exception 'apply_choose_room return anchor missing'; end if;
  n := replace(d, $a$(a.test_type = 'questions' and public.app_exam_passed(ap.id)) then raise exception 'تختار الفترة بعد اجتياز اختبار القبول'; end if;$a$,
    $a$(a.test_type = 'questions' and (public.app_exam_passed(ap.id) or public.app_exam_oral(ap.plan_id))) then raise exception 'تختار الفترة بعد اجتياز اختبار القبول'; end if;
  if ap.room_id is distinct from p_room and public.app_exam_oral(ap.plan_id) and exists (select 1 from public.exam_attempts where application_id = ap.id) then
    raise exception 'لا يمكن تغيير الفترة بعد بدء اختبار القبول'; end if;$a$);
  n := replace(n, $a$  return public.apply_track(p_code, p_phone);$a$,
    $a$  if ap.room_id is distinct from p_room then perform public.app_room_chosen(ap.id); end if;
  return public.apply_track(p_code, p_phone);$a$);
  execute n;

  -- apply_exam_start: الاختبار عند المعلم لا يبدؤه المتقدم
  d := pg_get_functiondef('public.apply_exam_start(text, text)'::regprocedure);
  if position($a$if e.id is null then raise exception 'الاختبار غير متاح الآن'; end if;$a$ in d) = 0 then raise exception 'apply_exam_start anchor missing'; end if;
  n := replace(d, $a$if e.id is null then raise exception 'الاختبار غير متاح الآن'; end if;$a$,
    $a$if e.id is null then raise exception 'الاختبار غير متاح الآن'; end if;
  if e.mode <> 'online' then raise exception 'اختبار القبول يُجرى مع المعلم، وسيتواصل معك على جوالك'; end if;$a$);
  execute n;

  -- admission_form: طريقة الاختبار لصفحة التسجيل
  d := pg_get_functiondef('public.admission_form(uuid)'::regprocedure);
  if position($a$'test_minutes', (select e.duration_min from public.exams e where e.id = a.test_exam_id),$a$ in d) = 0 then raise exception 'admission_form anchor missing'; end if;
  n := replace(d, $a$'test_minutes', (select e.duration_min from public.exams e where e.id = a.test_exam_id),$a$,
    $a$'test_minutes', (select e.duration_min from public.exams e where e.id = a.test_exam_id),
      'test_mode', (select e.mode from public.exams e where e.id = a.test_exam_id),$a$);
  execute n;
end $$;
