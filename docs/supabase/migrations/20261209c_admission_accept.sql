-- القبول والتسجيل — الخطوة 3: اختيار فترة التسميع، واعتماد المتقدم، وكلمة المرور من صفحة «طلبي»
-- الكتابة في الجداول الحالية (users، students، room_assignments، plan_assignments) تحدث فقط داخل admission_accept،
-- وبنفس القيم التي ينتجها مسار «إضافة طالب» في لوحة المشرف. لا تعديل لأي جدول أو سياسة أو دالة قائمة.

-- إعداد البرنامج: الفترات المعروضة للاختيار (فارغ = كل الفترات النشطة)، والبرنامج الذي يُسجَّل فيه المقبول
alter table public.plan_admission
  add column if not exists room_ids uuid[] not null default '{}',
  add column if not exists program_id uuid references public.programs(id) on delete set null;

alter table public.applications
  add column if not exists room_id uuid references public.audio_rooms(id) on delete set null,
  add column if not exists room_chosen_at timestamptz,
  add column if not exists teacher_id uuid references public.teachers(id) on delete set null,
  add column if not exists user_id uuid references public.users(id) on delete set null,
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists account_new boolean,
  add column if not exists password_set_at timestamptz,
  add column if not exists accepted_at timestamptz,
  add column if not exists accepted_by uuid references public.users(id) on delete set null,
  add column if not exists start_date date;
create index if not exists applications_room_idx on public.applications (room_id) where status = 'new';
create index if not exists applications_teacher_idx on public.applications (teacher_id);
create index if not exists applications_user_idx on public.applications (user_id);
create index if not exists applications_student_idx on public.applications (student_id);
create index if not exists applications_accepted_by_idx on public.applications (accepted_by);
create index if not exists plan_admission_program_idx on public.plan_admission (program_id);

-- المقاعد المتبقية في فترة: السعة − الطلاب المسندون فعلًا − المتقدمون الذين اختاروها ولم يُعتمدوا (null = بلا حد)
create or replace function public.admission_room_left(p_room uuid, p_except uuid default null)
returns integer language sql stable security definer set search_path = '' as $$
  select case when r.capacity is null then null else
    r.capacity
    - (select count(*) from public.room_assignments ra where ra.room_id = r.id and ra.assignee_type = 'student')::int
    - (select count(*) from public.applications ap where ap.room_id = r.id and ap.status = 'new' and ap.id is distinct from p_except)::int
  end
  from public.audio_rooms r where r.id = p_room
$$;

-- الفترات المتاحة لبرنامج
create or replace function public.admission_rooms_of(p_plan uuid, p_except uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name, 'days', r.days, 'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI'),
      'left', public.admission_room_left(r.id, p_except),
      'teacher', (select u.name from public.room_assignments ra join public.teachers t on t.id = ra.assignee_id join public.users u on u.id = t.user_id
                  where ra.room_id = r.id and ra.assignee_type = 'teacher' and not t.is_archived order by ra.created_at limit 1)
    ) order by r.start_time, r.sort, r.name), '[]'::jsonb)
  from public.audio_rooms r
  join public.plan_admission a on a.plan_id = p_plan
  where r.active and (cardinality(a.room_ids) = 0 or r.id = any(a.room_ids))
$$;

-- الطلب برقمه وجواله (داخلي)
create or replace function public.app_by_code(p_code text, p_phone text)
returns public.applications language sql stable security definer set search_path = '' as $$
  select * from public.applications where code = upper(btrim(coalesce(p_code, ''))) and phone = public.app_phone(p_phone)
$$;

-- متابعة الطلب (تحل محل نسخة الخطوة 2): تضيف الفترة المختارة، وما بعد القبول
create or replace function public.apply_track(p_code text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ap public.applications; a public.plan_admission; pl public.program_plans; rm public.audio_rooms;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then return null; end if;
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  select * into pl from public.program_plans where id = ap.plan_id;
  select * into rm from public.audio_rooms where id = ap.room_id;
  return jsonb_build_object('code', ap.code, 'name', ap.name, 'title', coalesce(nullif(btrim(a.title), ''), pl.name), 'test_type', a.test_type,
    'status', ap.status, 'note', ap.status_note, 'created_at', ap.created_at, 'updated_at', ap.updated_at,
    'candidates_url', case when ap.status = 'new' then a.candidates_url end,
    'can_choose', ap.status = 'new' and coalesce(a.test_type, 'none') = 'none',
    'room', case when rm.id is not null then jsonb_build_object('id', rm.id, 'name', rm.name, 'days', rm.days,
      'start', to_char(rm.start_time, 'HH24:MI'), 'end', to_char(rm.end_time, 'HH24:MI')) end,
    'start_date', case when ap.status = 'accepted' then ap.start_date end,
    'email', case when ap.status = 'accepted' then ap.email end,
    'needs_password', ap.status = 'accepted' and coalesce(ap.account_new, false) and ap.password_set_at is null,
    'group_url', case when ap.status = 'accepted' then pl.whatsapp_url end);
end $$;

-- الفترات المتاحة للمتقدم
create or replace function public.apply_rooms(p_code text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ap public.applications;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then return null; end if;
  return public.admission_rooms_of(ap.plan_id, ap.id);
end $$;

-- اختيار الفترة أو تغييرها (بقفل حتى لا تُتجاوز السعة)
create or replace function public.apply_choose_room(p_code text, p_phone text, p_room uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare ap public.applications; a public.plan_admission; v_left int;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  select * into a from public.plan_admission where plan_id = ap.plan_id;
  if ap.status <> 'new' then raise exception 'لا يمكن تغيير الفترة الآن'; end if;
  if coalesce(a.test_type, 'none') <> 'none' then raise exception 'تختار الفترة بعد اجتياز اختبار القبول'; end if;
  if not exists (select 1 from public.audio_rooms r where r.id = p_room and r.active and (cardinality(a.room_ids) = 0 or r.id = any(a.room_ids))) then
    raise exception 'هذه الفترة غير متاحة'; end if;
  perform pg_advisory_xact_lock(hashtextextended('admission-room:' || p_room::text, 0));
  v_left := public.admission_room_left(p_room, ap.id);
  if v_left is not null and v_left <= 0 then raise exception 'اكتملت هذه الفترة، اختر فترة أخرى'; end if;
  update public.applications set room_id = p_room, room_chosen_at = now(), updated_at = now() where id = ap.id;
  return public.apply_track(p_code, p_phone);
end $$;

-- كلمة المرور يضعها المقبول بنفسه (مرة واحدة، لحساب أُنشئ له عند القبول)
create or replace function public.apply_set_password(p_code text, p_phone text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare ap public.applications;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  if ap.status <> 'accepted' or ap.user_id is null then raise exception 'لم يُقبل الطلب بعد'; end if;
  if not coalesce(ap.account_new, false) then raise exception 'لك حساب سابق؛ ادخل بكلمة مرورك المعتادة'; end if;
  if ap.password_set_at is not null then raise exception 'وُضعت كلمة المرور من قبل. إن نسيتها تواصل مع الإدارة'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة المرور 8 أحرف على الأقل'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = ap.user_id;
  update public.applications set password_set_at = now(), updated_at = now() where id = ap.id;
  return jsonb_build_object('email', ap.email);
end $$;

-- اعتماد المتقدم (للمشرف): ينشئ الحساب والطالب والإسناد كما في «إضافة طالب»
create or replace function public.admission_accept(p_app uuid, p_room uuid default null, p_teacher uuid default null, p_start date default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  ap public.applications; a public.plan_admission; v_prog uuid; v_uid uuid; v_new boolean; v_sid uuid; v_start date;
  v_cap int; v_used int; v_room text;
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  select * into ap from public.applications where id = p_app for update;
  if ap.id is null then raise exception 'الطلب غير موجود'; end if;
  if ap.status <> 'new' then raise exception 'هذا الطلب ليس قيد المراجعة'; end if;
  select * into a from public.plan_admission where plan_id = ap.plan_id;

  v_prog := a.program_id;
  if v_prog is null then
    if (select count(*) from public.programs) = 1 then select id into v_prog from public.programs;
    else raise exception 'حدد البرنامج في «إعداد التسجيل» لهذه الخطة'; end if;
  end if;
  v_start := coalesce(p_start, (now() at time zone 'Asia/Riyadh')::date + coalesce(a.start_after_days, 1));

  -- الحساب: نفس دالة الإضافة الحالية (إن كان البريد مسجلًا يُستخدم حسابه)
  select id into v_uid from public.users where lower(email) = lower(ap.email);
  v_new := v_uid is null;
  if not v_new then
    if (select role from public.users where id = v_uid) <> 'student' then raise exception 'هذا البريد مسجل لحساب معلم أو مشرف'; end if;
    if exists (select 1 from public.students where user_id = v_uid) then raise exception 'هذا البريد مسجل لطالب موجود'; end if;
  end if;
  v_uid := public.admin_create_account(ap.email, ap.name, 'student', md5(random()::text || clock_timestamp()::text));

  insert into public.students (user_id, phone, gender, nationality, residence, birth_date, education, quran_parts, app_status, notes, program_id, status, teacher_id)
  values (v_uid, ap.phone, ap.gender, ap.nationality, ap.residence, ap.birth_date, ap.education, ap.quran_parts, 'مقبول', null, v_prog, 'active', p_teacher)
  returning id into v_sid;
  update public.users set phone = ap.phone where id = v_uid;

  if p_room is not null then
    perform pg_advisory_xact_lock(hashtextextended('admission-room:' || p_room::text, 0));
    select capacity, name into v_cap, v_room from public.audio_rooms where id = p_room;
    select count(*) into v_used from public.room_assignments where room_id = p_room and assignee_type = 'student';
    if v_cap is not null and v_used >= v_cap then raise exception 'اكتملت سعة الفترة «%»', v_room; end if;
    insert into public.room_assignments (room_id, assignee_type, assignee_id) values (p_room, 'student', v_sid);
  end if;

  insert into public.plan_assignments (plan_id, student_id, start_date, start_day, assigned_by)
  values (ap.plan_id, v_sid, v_start, 1, auth.uid());

  update public.applications set status = 'accepted', user_id = v_uid, student_id = v_sid, account_new = v_new, room_id = p_room, teacher_id = p_teacher,
    start_date = v_start, accepted_at = now(), accepted_by = auth.uid(), updated_at = now(), updated_by = auth.uid()
  where id = ap.id;
  return jsonb_build_object('student_id', v_sid, 'user_id', v_uid, 'account_new', v_new, 'start_date', v_start);
end $$;

revoke execute on function public.admission_room_left(uuid, uuid) from public;
revoke execute on function public.admission_rooms_of(uuid, uuid) from public;
revoke execute on function public.app_by_code(text, text) from public;
revoke execute on function public.apply_rooms(text, text) from public;
revoke execute on function public.apply_choose_room(text, text, uuid) from public;
revoke execute on function public.apply_set_password(text, text, text) from public;
revoke execute on function public.admission_accept(uuid, uuid, uuid, date) from public;
grant execute on function public.admission_room_left(uuid, uuid) to authenticated, service_role;
grant execute on function public.admission_rooms_of(uuid, uuid) to authenticated, service_role;
grant execute on function public.app_by_code(text, text) to service_role;
grant execute on function public.apply_rooms(text, text) to anon, authenticated, service_role;
grant execute on function public.apply_choose_room(text, text, uuid) to anon, authenticated, service_role;
grant execute on function public.apply_set_password(text, text, text) to anon, authenticated, service_role;
grant execute on function public.admission_accept(uuid, uuid, uuid, date) to authenticated, service_role;
