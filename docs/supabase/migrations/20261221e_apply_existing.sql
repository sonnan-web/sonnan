-- التسجيل: فحص البريد أولًا. المشترك في خطة سارية يرى خطته ولا يقدّم،
-- والطالب السابق (أنهى أو انسحب أو فُصل) يدخل بكلمة مروره فتُعبأ بياناته تلقائيًا.

-- 1) فحص البريد (متاح لصفحة التسجيل العامة)
create or replace function public.apply_check(p_plan uuid, p_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); u public.users; sid uuid; pa public.plan_assignments; r public.audio_rooms; tn text; pend timestamptz;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'البريد الإلكتروني غير صحيح'; end if;
  select * into u from public.users where lower(email) = v_email limit 1;
  if u.id is not null and u.role <> 'student' then return jsonb_build_object('state', 'staff'); end if;
  if u.id is not null then
    select id into sid from public.students where user_id = u.id;
    if sid is not null then
      select * into pa from public.plan_assignments where student_id = sid and ended_at is null order by start_date desc limit 1;
      if pa.id is not null then
        select ar.* into r from public.room_assignments ra join public.audio_rooms ar on ar.id = ra.room_id where ra.assignee_type = 'student' and ra.assignee_id = sid limit 1;
        select tu.name into tn from public.students s join public.teachers t on t.id = s.teacher_id join public.users tu on tu.id = t.user_id where s.id = sid;
        return jsonb_build_object('state', 'active', 'name', u.name,
          'plan', (select name from public.program_plans where id = pa.plan_id), 'same', pa.plan_id = p_plan, 'start', pa.start_date, 'teacher', tn,
          'room', case when r.id is not null then jsonb_build_object('name', r.name, 'days', r.days, 'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI')) end);
      end if;
    end if;
  end if;
  select created_at into pend from public.applications where plan_id = p_plan and status = 'new' and lower(email) = v_email order by created_at desc limit 1;
  if pend is not null then return jsonb_build_object('state', 'pending', 'at', pend); end if;
  return jsonb_build_object('state', case when u.id is null then 'new' else 'returning' end);
end $$;
revoke all on function public.apply_check(uuid, text) from public;
grant execute on function public.apply_check(uuid, text) to anon, authenticated;

-- 2) بيانات الطالب السابق بعد دخوله (لتعبئة النموذج)
create or replace function public.apply_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u public.users; s public.students; ap public.applications;
begin
  select * into u from public.users where id = auth.uid();
  if u.id is null or u.role <> 'student' then return null; end if;
  select * into s from public.students where user_id = u.id;
  select * into ap from public.applications where existing_user_id = u.id or lower(email) = lower(u.email) order by created_at desc limit 1;
  return jsonb_build_object('name', u.name, 'email', u.email,
    'gender', coalesce(s.gender, ap.gender), 'birth_date', coalesce(s.birth_date, ap.birth_date), 'nationality', coalesce(s.nationality, ap.nationality),
    'residence', coalesce(s.residence, ap.residence), 'phone', coalesce(nullif(s.phone, ''), nullif(u.phone, ''), ap.phone),
    'education', coalesce(s.education, ap.education), 'quran_parts', coalesce(s.quran_parts, ap.quran_parts), 'arabic', ap.arabic);
end $$;
revoke all on function public.apply_me() from public;
grant execute on function public.apply_me() to authenticated;

-- 3) إرسال الطلب: صاحب الحساب يجب أن يكون داخلًا بحسابه، ولا يقدّم من له خطة سارية
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.apply_submit(jsonb)'::regprocedure);
  n := replace(d,
    'and status in (''new'', ''accepted'') and (lower(email) = v_email or phone = v_phone)) then',
    'and (status = ''new'' or (status = ''accepted'' and exists (select 1 from public.users uu join public.students ss on ss.user_id = uu.id join public.plan_assignments pp on pp.student_id = ss.id and pp.ended_at is null where lower(uu.email) = lower(applications.email)))) and (lower(email) = v_email or phone = v_phone)) then');
  if n = d then raise exception 'anchor missing: apply_submit dup'; end if;
  d := n;
  n := replace(d,
    '  select id into v_uid from public.users where lower(email) = v_email limit 1;
',
    '  select id into v_uid from public.users where lower(email) = v_email limit 1;
  if v_uid is not null then
    if (select role from public.users where id = v_uid) <> ''student'' then raise exception ''هذا البريد لحساب معلم أو مشرف، استعمل بريدًا آخر''; end if;
    if exists (select 1 from public.students ss join public.plan_assignments pp on pp.student_id = ss.id and pp.ended_at is null where ss.user_id = v_uid) then
      raise exception ''أنت مسجل حاليًا في خطة سارية، فلا يمكنك التقديم الآن''; end if;
    if auth.uid() is distinct from v_uid then raise exception ''لهذا البريد حساب في المنصة، ادخل بكلمة مرورك أولًا''; end if;
  end if;
');
  if n = d then raise exception 'anchor missing: apply_submit uid'; end if;
  execute n;
end $mig$;
