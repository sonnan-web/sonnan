-- إشعار الطالب بنتيجة الاختبار من الخادم (كان المعلم ممنوعًا من كتابة الإشعارات، والقناة in_app غير مقبولة)
-- صندوق الوارد + إشعار الجوال (يرسله send-push كل دقيقة). مفتاح منع التكرار لكل محاولة ونتيجة:
-- إعادة الحفظ بالنتيجة نفسها لا تكرر الإشعار، وتغيّر النتيجة (اجتاز/لم يجتز) يرسل إشعارًا جديدًا
create or replace function public.grade_attempt(p_attempt uuid, p_marks jsonb, p_notes text default null::text)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare x record; e record; tot numeric; got numeric; u uuid; ch text; ttl text; bdy text;
begin
  if public.get_current_user_role() not in ('admin', 'teacher') then raise exception 'للمعلم والمشرف فقط'; end if;
  select * into x from public.exam_attempts where id = p_attempt; select * into e from public.exams where id = x.exam_id;
  select sum(q.points) into tot from jsonb_array_elements_text(x.questions) o(qid) join public.exam_questions q on q.id = o.qid::uuid;
  update public.exam_attempts set marks = marks || coalesce(p_marks, '{}') where id = p_attempt;
  select * into x from public.exam_attempts where id = p_attempt;
  select coalesce(sum((x.marks->>(o.qid))::numeric), 0) into got from jsonb_array_elements_text(x.questions) o(qid);
  update public.exam_attempts set status = 'graded', score = round(got / nullif(tot, 0) * 100, 1), passed = (got / nullif(tot, 0) * 100) >= e.pass_score,
    submitted_at = coalesce(submitted_at, now()), graded_by = auth.uid(), graded_at = now(), notes = coalesce(p_notes, notes) where id = p_attempt;
  perform public.close_stage_hold(p_attempt);
  select * into x from public.exam_attempts where id = p_attempt;
  select s.user_id into u from public.students s where s.id = x.student_id;
  if u is not null then
    ttl := case when x.passed then 'اجتزت ' else 'نتيجة ' end || e.title;
    bdy := 'درجتك ' || trim(trailing '.' from trim(trailing '0' from x.score::text)) || '٪. '
      || case when x.passed then 'استُؤنفت خطتك، وتظهر مهامك من جديد.'
         else 'لم تجتز هذه المرة.' || case when (select count(*) from public.exam_attempts a where a.exam_id = x.exam_id and a.student_id = x.student_id) < e.max_attempts then ' بقيت لك محاولة أخرى.' else '' end end;
    foreach ch in array array['inbox', 'push'] loop
      insert into public.notifications (recipient_user_id, channel, kind, title, body, status, sent_at, created_by, dedupe_key)
        values (u, ch, 'exam', ttl, bdy, case when ch = 'inbox' then 'sent' else 'queued' end, case when ch = 'inbox' then now() end, auth.uid(),
          'exam:' || p_attempt || ':' || x.passed || ':' || ch)
        on conflict (dedupe_key) do nothing;
    end loop;
  end if;
end $function$;
