-- نوع سؤال جديد «اختيار من متعدد» (multi): أكثر من إجابة صحيحة، مربعات تحديد
-- answer = مصفوفة أرقام الخيارات الصحيحة، grading = partial (جزئية) أو all (الكل أو لا شيء)
alter table public.exam_questions drop constraint if exists exam_questions_kind_check,
  add constraint exam_questions_kind_check check (kind in ('mcq', 'multi', 'tf', 'short', 'essay'));
alter table public.exam_questions add column if not exists grading text not null default 'partial'
  check (grading in ('partial', 'all'));

create or replace function public.exam_make_attempt(p_exam uuid, p_student uuid, p_taken_by uuid default null::uuid)
 returns uuid language plpgsql security definer set search_path to ''
as $function$
declare e record; n int; fm int; qs jsonb; oo jsonb; att uuid; dl timestamptz;
begin
  select * into e from public.exams where id = p_exam;
  select count(*) into n from public.exam_attempts where exam_id = p_exam and student_id = p_student;
  if e.dist = 'forms' then
    select fs.f into fm from (select distinct q.form f from public.exam_questions q where q.exam_id = p_exam) fs
      order by exists (select 1 from public.exam_attempts x where x.exam_id = p_exam and x.student_id = p_student and x.form = fs.f),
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
  dl := case when e.duration_min is not null and p_taken_by is null then now() + make_interval(mins => e.duration_min) end;
  insert into public.exam_attempts (exam_id, student_id, attempt_no, deadline_at, questions, form, opt_order, taken_by)
    values (p_exam, p_student, n + 1, dl, qs, fm, oo, p_taken_by) returning id into att;
  return att;
end $function$;

create or replace function public.exam_paper(p_attempt uuid)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare x record; e record; staff boolean;
begin
  select * into x from public.exam_attempts where id = p_attempt;
  staff := public.get_current_user_role() in ('admin', 'teacher');
  if not found or (x.student_id is distinct from public.get_student_id_for_current_user() and not staff) then raise exception 'غير مسموح'; end if;
  select * into e from public.exams where id = x.exam_id;
  return jsonb_build_object('attempt', x.id, 'attempt_no', x.attempt_no, 'title', e.title, 'instructions', e.instructions, 'deadline', x.deadline_at, 'status', x.status, 'answers', x.answers,
    'max_attempts', e.max_attempts, 'pass_score', e.pass_score, 'form', x.form, 'oral', x.taken_by is not null, 'marks', case when staff then x.marks end,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'text', q.text, 'points', q.points,
        'grading', case when q.kind = 'multi' then q.grading end,
        'options', case when x.opt_order ? q.id::text then (select jsonb_agg(q.options->((p #>> '{}')::int) order by o2) from jsonb_array_elements(x.opt_order->(q.id::text)) with ordinality pp(p, o2)) else q.options end,
        'answer', case when staff then
            case when q.kind = 'mcq' and x.opt_order ? q.id::text
              then (select to_jsonb(o2 - 1) from jsonb_array_elements(x.opt_order->(q.id::text)) with ordinality pp(p, o2) where p = q.answer limit 1)
            when q.kind = 'multi' and x.opt_order ? q.id::text and jsonb_typeof(q.answer) = 'array'
              then (select coalesce(jsonb_agg(o2 - 1 order by o2), '[]') from jsonb_array_elements(x.opt_order->(q.id::text)) with ordinality pp(p, o2) where q.answer @> jsonb_build_array(p))
            else q.answer end end) order by o.ord), '[]')
      from jsonb_array_elements_text(x.questions) with ordinality o(qid, ord) join public.exam_questions q on q.id = o.qid::uuid));
end $function$;

create or replace function public.grade_attempt_auto(p_attempt uuid)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare x record; e record; q record; ans jsonb; mk jsonb := '{}'; manual boolean := false; tot numeric := 0; got numeric := 0; norm text;
  nc int; hit int; bad int;
begin
  select * into x from public.exam_attempts where id = p_attempt; select * into e from public.exams where id = x.exam_id;
  mk := x.marks;
  for q in select eq.* from jsonb_array_elements_text(x.questions) o(qid) join public.exam_questions eq on eq.id = o.qid::uuid loop
    tot := tot + q.points; ans := x.answers->(q.id::text);
    -- الخيارات مخلوطة: الإجابة رقم الخيار كما ظهر للطالب، فتُرد لرقمه الأصلي
    if q.kind = 'mcq' and ans is not null and jsonb_typeof(ans) = 'number' and x.opt_order ? q.id::text then ans := x.opt_order->(q.id::text)->((ans #>> '{}')::int); end if;
    if q.kind = 'multi' and ans is not null and jsonb_typeof(ans) = 'array' and x.opt_order ? q.id::text then
      select coalesce(jsonb_agg(x.opt_order->(q.id::text)->((v #>> '{}')::int)), '[]') into ans from jsonb_array_elements(ans) v where jsonb_typeof(v) = 'number';
    end if;
    if q.kind in ('mcq', 'tf') then
      mk := mk || jsonb_build_object(q.id::text, case when ans is not null and ans = q.answer then q.points else 0 end);
    elsif q.kind = 'multi' and jsonb_typeof(q.answer) = 'array' then
      if ans is null or jsonb_typeof(ans) <> 'array' then ans := '[]'; end if;
      nc := jsonb_array_length(q.answer);
      select count(distinct v) filter (where q.answer @> jsonb_build_array(v)), count(distinct v) filter (where not q.answer @> jsonb_build_array(v))
        into hit, bad from jsonb_array_elements(ans) v;
      mk := mk || jsonb_build_object(q.id::text, case
        when nc = 0 then 0
        when q.grading = 'all' then case when hit = nc and bad = 0 then q.points else 0 end
        else round(q.points * greatest(0, (hit - bad)::numeric / nc), 2) end);
    elsif q.kind = 'short' and q.answer is not null and jsonb_typeof(q.answer) = 'string' then
      norm := regexp_replace(translate(lower(btrim(coalesce(ans #>> '{}', ''))), 'أإآىة', 'اااية'), '\s+', ' ', 'g');
      mk := mk || jsonb_build_object(q.id::text, case when norm <> '' and norm = regexp_replace(translate(lower(btrim(q.answer #>> '{}')), 'أإآىة', 'اااية'), '\s+', ' ', 'g') then q.points else 0 end);
    elsif not (mk ? q.id::text) then manual := true;
    end if;
    got := got + coalesce((mk->>(q.id::text))::numeric, 0);
  end loop;
  update public.exam_attempts set marks = mk,
    status = case when manual then 'submitted' else 'graded' end,
    score = case when manual then null else round(got / nullif(tot, 0) * 100, 1) end,
    passed = case when manual then null else (got / nullif(tot, 0) * 100) >= e.pass_score end,
    graded_at = case when manual then null else now() end
  where id = p_attempt;
  perform public.close_stage_hold(p_attempt);
end $function$;
