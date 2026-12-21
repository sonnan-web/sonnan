-- جلسة التسميع: الطالب يضغط «دخول» ثم الجرس (مرة واحدة في اليوم) فيصل لمعلمه إشعار، ثم يتفعّل واتساب المعلم
-- كل ذلك في وقت فترته فقط، والتحقق في الخادم. وخيار في بيانات المعلم لإظهار واتسابه للطلاب أو إخفائه (إضافات فقط)

alter table public.teachers add column if not exists show_whatsapp boolean not null default true;

create table if not exists public.session_checkins (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  room_id uuid references public.audio_rooms(id) on delete set null,
  day date not null,
  entered_at timestamptz not null default now(),
  rang_at timestamptz,
  unique (student_id, day)
);
create index if not exists session_checkins_day_idx on public.session_checkins (day, rang_at);
alter table public.session_checkins enable row level security;
revoke all on public.session_checkins from anon, authenticated;
grant select on public.session_checkins to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'session_checkins' and policyname = 'session_checkins_read') then
    create policy session_checkins_read on public.session_checkins for select to authenticated using (
      coalesce(public.get_current_user_role() = 'admin', false)
      or student_id = (select public.get_student_id_for_current_user())
      or public.is_my_student(student_id)
      or ((select public.staff_active()) and ((select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[]))));
  end if;
end $$;

-- فترة الطالب إن كانت قائمة الآن (بتوقيت مكة)
create or replace function public.session_live_room(p_student uuid) returns setof public.audio_rooms
language sql stable security definer set search_path to '' as $$
  select r.* from public.room_assignments ra join public.audio_rooms r on r.id = ra.room_id
  where ra.assignee_type = 'student' and ra.assignee_id = p_student and r.active and r.start_time is not null
    and (array['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'])[extract(dow from (now() at time zone 'Asia/Riyadh'))::int + 1] = any (r.days)
    and (now() at time zone 'Asia/Riyadh')::time >= r.start_time
    and (now() at time zone 'Asia/Riyadh')::time < coalesce(r.end_time, '23:59'::time) + interval '1 minute'
  limit 1
$$;
revoke all on function public.session_live_room(uuid) from public, anon, authenticated;

-- ضغط «دخول غرفة التسميع»
create or replace function public.session_enter() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare sid uuid := public.get_student_id_for_current_user(); r public.audio_rooms; d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if public.get_current_user_role() is distinct from 'student' or sid is null then raise exception 'للطالب فقط'; end if;
  select * into r from public.session_live_room(sid);
  if not found then raise exception 'ليست فترة جلستك الآن'; end if;
  insert into public.session_checkins (student_id, room_id, day) values (sid, r.id, d) on conflict (student_id, day) do nothing;
  return (select to_jsonb(c) from public.session_checkins c where c.student_id = sid and c.day = d);
end $$;

-- الجرس: مرة واحدة في اليوم، بعد «دخول»، وفي وقت الفترة
create or replace function public.session_ring() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare sid uuid := public.get_student_id_for_current_user(); r public.audio_rooms; c public.session_checkins; tu uuid; nm text; ch text;
  d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if public.get_current_user_role() is distinct from 'student' or sid is null then raise exception 'للطالب فقط'; end if;
  select * into c from public.session_checkins where student_id = sid and day = d for update;
  if c.id is null then raise exception 'اضغط «دخول غرفة التسميع» أولًا'; end if;
  if c.rang_at is not null then raise exception 'نبّهت معلمك في هذه الجلسة من قبل'; end if;
  select * into r from public.session_live_room(sid);
  if not found then raise exception 'انتهى وقت الجلسة'; end if;
  select t.user_id, u.name into tu, nm from public.students s join public.teachers t on t.id = s.teacher_id join public.users u on u.id = s.user_id where s.id = sid;
  if tu is null then raise exception 'لا يوجد معلم مسند لك'; end if;
  update public.session_checkins set rang_at = now() where id = c.id returning * into c;
  foreach ch in array array['inbox', 'push'] loop
    insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, created_by, dedupe_key)
    values (tu, ch, 'session', 'طالب ينتظرك في غرفة التسميع', coalesce(nm, 'طالب') || ' دخل غرفة التسميع (' || r.name || ') وينتظرك.', 'teacher.html',
      case when ch = 'inbox' then 'sent' else 'queued' end, case when ch = 'inbox' then now() end, auth.uid(), 'ring:' || c.id || ':' || ch)
    on conflict (dedupe_key) do nothing;
  end loop;
  return to_jsonb(c);
end $$;

-- «ينتظرون الآن» للمعلم: من نبّهه اليوم ولم يُرصد له تسميع اليوم
create or replace function public.teacher_waiting() returns table (student_id uuid, name text, room text, entered_at timestamptz, rang_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select c.student_id, u.name, r.name, c.entered_at, c.rang_at
  from public.session_checkins c join public.students s on s.id = c.student_id join public.users u on u.id = s.user_id
  left join public.audio_rooms r on r.id = c.room_id
  where c.day = (now() at time zone 'Asia/Riyadh')::date and c.rang_at is not null
    and s.teacher_id = (select t.id from public.teachers t where t.user_id = auth.uid() limit 1)
    and not exists (select 1 from public.plan_recitations pr where pr.student_id = c.student_id and pr.rec_date = c.day and pr.superseded_by is null)
  order by c.rang_at
$$;

revoke all on function public.session_enter() from public, anon;
revoke all on function public.session_ring() from public, anon;
revoke all on function public.teacher_waiting() from public, anon;
grant execute on function public.session_enter() to authenticated, service_role;
grant execute on function public.session_ring() to authenticated, service_role;
grant execute on function public.teacher_waiting() to authenticated, service_role;

-- واتساب المعلم يُعطى للطالب فقط إن كان ظاهرًا في بيانات المعلم
create or replace function public.my_teacher_contact() returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('name', u.name, 'phone', coalesce(nullif(u.phone, ''), t.phone))
  from public.students s join public.teachers t on t.id = s.teacher_id join public.users u on u.id = t.user_id
  where s.user_id = auth.uid() and public.get_current_user_role() = 'student' and t.show_whatsapp
    and coalesce(nullif(u.phone, ''), t.phone, '') <> ''
  limit 1
$$;
