-- الخروج من صفحة الاختبار يسلّمه: لا يرجع الطالب أو المتقدم إلى أسئلة رآها.
-- تُحفظ الإجابات على الخادم أولًا بأول، وعند الخروج تُسلَّم المحاولة بما أجاب عنه وتُصحَّح.
-- إضافات فقط: دوال جديدة، وتعديل start_exam و apply_exam_start بنمط الاستبدال مع التحقق.

-- 1) داخلية: تسليم محاولة جارية لأن صاحبها خرج من الصفحة
create or replace function public.exam_close_left(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.exam_attempts;
begin
  select * into x from public.exam_attempts where id = p_attempt for update;
  if x.id is null then raise exception 'المحاولة غير موجودة'; end if;
  if x.status = 'in_progress' then
    update public.exam_attempts set submitted_at = least(now(), coalesce(deadline_at + interval '2 minutes', now())),
      notes = 'خرج من صفحة الاختبار فسُلّم بما أجاب عنه'
    where id = p_attempt;
    perform public.grade_attempt_auto(p_attempt);
    select * into x from public.exam_attempts where id = p_attempt;
  end if;
  return jsonb_build_object('left', true, 'status', x.status, 'passed', x.passed, 'score', x.score);
end $$;

-- 2) الطالب: حفظ الإجابات أثناء الاختبار
create or replace function public.exam_save(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.exam_attempts;
begin
  select * into x from public.exam_attempts where id = p_attempt for update;
  if x.id is null or x.student_id is distinct from public.get_student_id_for_current_user() or x.taken_by is not null then raise exception 'غير مسموح'; end if;
  if x.status <> 'in_progress' then return jsonb_build_object('closed', true); end if;
  if x.deadline_at is null or now() <= x.deadline_at + interval '2 minutes' then
    update public.exam_attempts set answers = coalesce(p_answers, '{}') where id = p_attempt;
  end if;
  return jsonb_build_object('saved', true);
end $$;

-- 3) الطالب: خرج من صفحة الاختبار فتُسلَّم
create or replace function public.exam_leave(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.exam_attempts;
begin
  select * into x from public.exam_attempts where id = p_attempt for update;
  if x.id is null or x.student_id is distinct from public.get_student_id_for_current_user() or x.taken_by is not null then raise exception 'غير مسموح'; end if;
  if x.status = 'in_progress' and p_answers is not null and (x.deadline_at is null or now() <= x.deadline_at + interval '2 minutes') then
    update public.exam_attempts set answers = p_answers where id = p_attempt;
  end if;
  return public.exam_close_left(p_attempt);
end $$;

-- 4) المتقدم: حفظ الإجابات برقم طلبه وجواله
create or replace function public.apply_exam_save(p_code text, p_phone text, p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ap public.applications; x public.exam_attempts;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  select * into x from public.exam_attempts where id = p_attempt for update;
  if x.id is null or x.application_id is distinct from ap.id or x.taken_by is not null then raise exception 'غير مسموح'; end if;
  if x.status <> 'in_progress' then return jsonb_build_object('closed', true); end if;
  if x.deadline_at is null or now() <= x.deadline_at + interval '2 minutes' then
    update public.exam_attempts set answers = coalesce(p_answers, '{}') where id = p_attempt;
  end if;
  return jsonb_build_object('saved', true);
end $$;

-- 5) المتقدم: خرج من صفحة الاختبار فتُسلَّم (ويتبعها القبول أو الرفض التلقائي من التصحيح)
create or replace function public.apply_exam_leave(p_code text, p_phone text, p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ap public.applications; x public.exam_attempts;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  select * into x from public.exam_attempts where id = p_attempt for update;
  if x.id is null or x.application_id is distinct from ap.id or x.taken_by is not null then raise exception 'غير مسموح'; end if;
  if x.status = 'in_progress' and p_answers is not null and (x.deadline_at is null or now() <= x.deadline_at + interval '2 minutes') then
    update public.exam_attempts set answers = p_answers where id = p_attempt;
  end if;
  perform public.exam_close_left(p_attempt);
  return jsonb_build_object('received', true, 'left', true);
end $$;

revoke all on function public.exam_close_left(uuid) from public, anon, authenticated;
revoke all on function public.exam_save(uuid, jsonb) from public, anon;
revoke all on function public.exam_leave(uuid, jsonb) from public, anon;
grant execute on function public.exam_save(uuid, jsonb) to authenticated;
grant execute on function public.exam_leave(uuid, jsonb) to authenticated;
grant execute on function public.apply_exam_save(text, text, uuid, jsonb) to anon, authenticated;
grant execute on function public.apply_exam_leave(text, text, uuid, jsonb) to anon, authenticated;

-- 6) لا إكمال لمحاولة جارية: من رجع إلى الاختبار تُسلَّم محاولته بما حُفظ من إجاباته
do $$
declare d text; n text; p int; head text;
begin
  -- apply_exam_start: بدل إعادة الأسئلة نفسها
  d := pg_get_functiondef('public.apply_exam_start(text, text)'::regprocedure);
  if position($a$if cur.id is not null then return public.app_exam_paper(cur.id); end if;$a$ in d) = 0 then raise exception 'apply_exam_start anchor missing'; end if;
  n := replace(d, $a$if cur.id is not null then return public.app_exam_paper(cur.id); end if;$a$,
    $a$if cur.id is not null then perform public.exam_close_left(cur.id); return jsonb_build_object('left', true); end if;$a$);
  execute n;

  -- start_exam: فحص في أول جسم الدالة قبل أي إكمال
  d := pg_get_functiondef('public.start_exam(uuid)'::regprocedure);
  p := position(E'\nbegin\n' in d);
  if p = 0 then raise exception 'start_exam anchor missing'; end if;
  head := substr(d, 1, p);
  if position('$function$' in head) = 0 or head ~* '\m(if|loop|case)\M' and position('declare' in head) = 0 then raise exception 'start_exam head unexpected'; end if;
  n := overlay(d placing E'\nbegin\n' || $a$  if exists (select 1 from public.exam_attempts where exam_id = p_exam and student_id = public.get_student_id_for_current_user() and status = 'in_progress' and taken_by is null) then
    return public.exam_close_left((select id from public.exam_attempts where exam_id = p_exam and student_id = public.get_student_id_for_current_user() and status = 'in_progress' and taken_by is null order by started_at desc limit 1));
  end if;
$a$ from p for 7);
  execute n;
end $$;
