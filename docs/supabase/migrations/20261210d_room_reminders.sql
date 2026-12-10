-- «إشعار تذكير الطلاب»: زر عند المعلم في الغرفة الصوتية يذكّر طلاب الجلسة الذين لم يُرصدوا اليوم.
-- إضافي فقط: أعمدة جديدة لـ audio_rooms، وجدولان جديدان، ودالتان.

alter table public.audio_rooms
  add column if not exists reminder_enabled boolean not null default false,
  add column if not exists reminder_before_min integer not null default 30,
  add column if not exists reminder_daily_limit integer not null default 1;

create table if not exists public.room_reminder_settings (
  id int primary key default 1 check (id = 1),
  title text not null default 'تذكير بجلسة التسميع',
  body text not null default 'جلسة التسميع «{الجلسة}» من {من} إلى {إلى} بتوقيت مكة. ننتظرك الآن، اضغط للدخول.',
  updated_at timestamptz not null default now()
);
insert into public.room_reminder_settings (id) values (1) on conflict do nothing;
alter table public.room_reminder_settings enable row level security;
create policy rrs_read on public.room_reminder_settings for select to authenticated using (true);
create policy rrs_admin on public.room_reminder_settings for all to authenticated using (public.get_current_user_role() = 'admin') with check (public.get_current_user_role() = 'admin');

create table if not exists public.room_reminders (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.audio_rooms(id) on delete cascade,
  teacher_id uuid references public.teachers(id) on delete set null,
  sent_by uuid references public.users(id) on delete set null,
  student_id uuid references public.students(id) on delete cascade,
  day date not null,
  recipients integer not null default 0,
  sent_at timestamptz not null default now()
);
create index if not exists room_reminders_room_day on public.room_reminders (room_id, day);
alter table public.room_reminders enable row level security;
create policy rr_admin on public.room_reminders for select to authenticated using (public.get_current_user_role() = 'admin');
create policy rr_teacher on public.room_reminders for select to authenticated
  using (exists (select 1 from public.room_assignments a join public.teachers t on t.id = a.assignee_id
                 where a.room_id = room_reminders.room_id and a.assignee_type = 'teacher' and t.user_id = auth.uid()));

-- حالة الزر لغرفة: هل يظهر، وكم بقي، ومن يحتاج تذكيرًا
create or replace function public.room_reminder_status(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare r public.audio_rooms; today date := (now() at time zone 'Asia/Riyadh')::date; nowt time := (now() at time zone 'Asia/Riyadh')::time;
  dn text; isadm boolean := public.get_current_user_role() = 'admin'; mine boolean; win boolean; used int; elig uuid[]; done uuid[]; ind uuid[]; last timestamptz;
begin
  select * into r from public.audio_rooms where id = p_room;
  if r.id is null then return null; end if;
  select exists (select 1 from public.room_assignments a join public.teachers t on t.id = a.assignee_id where a.room_id = p_room and a.assignee_type = 'teacher' and t.user_id = auth.uid()) into mine;
  if not (mine or isadm) then return null; end if;
  dn := (array['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'])[extract(dow from today)::int + 1];
  win := r.active and r.reminder_enabled and dn = any(coalesce(r.days, '{}')) and r.start_time is not null
         and nowt >= r.start_time - make_interval(mins => r.reminder_before_min) and nowt <= coalesce(r.end_time, '23:59');
  select count(*), max(sent_at) into used, last from public.room_reminders where room_id = p_room and day = today and student_id is null;
  select coalesce(array_agg(s.id), '{}') into elig from public.room_assignments a join public.students s on s.id = a.assignee_id
    where a.room_id = p_room and a.assignee_type = 'student' and s.status = 'active' and not coalesce(s.is_archived, false)
      and not exists (select 1 from public.plan_recitations x where x.student_id = s.id and x.rec_date = today and x.superseded_by is null)
      and not exists (select 1 from public.leave_requests l where l.student_id = s.id and l.status = 'approved' and today between l.date_from and l.date_to);
  select coalesce(array_agg(s.id), '{}') into done from public.room_assignments a join public.students s on s.id = a.assignee_id
    where a.room_id = p_room and a.assignee_type = 'student' and s.status = 'active' and not coalesce(s.is_archived, false) and not (s.id = any(elig));
  select coalesce(array_agg(distinct student_id), '{}') into ind from public.room_reminders where room_id = p_room and day = today and student_id is not null;
  return jsonb_build_object('enabled', r.reminder_enabled, 'window', win, 'used', used, 'limit', r.reminder_daily_limit, 'last', last,
    'from', to_char(r.start_time - make_interval(mins => r.reminder_before_min), 'HH24:MI'), 'eligible', to_jsonb(elig), 'done', to_jsonb(done), 'individual', to_jsonb(ind));
end $$;

-- الإرسال: p_student فارغ = كل من يحتاج تذكيرًا في الغرفة؛ وإلا لطالب واحد (مرة في اليوم)
create or replace function public.send_room_reminder(p_room uuid, p_student uuid default null)
returns jsonb language plpgsql volatile security definer set search_path to '' as $$
declare st jsonb; r public.audio_rooms; tid uuid; today date := (now() at time zone 'Asia/Riyadh')::date; ids uuid[]; rid uuid; n int := 0;
  ttl text; bdy text; u uuid; ch text; url text;
begin
  st := public.room_reminder_status(p_room);
  if st is null then raise exception 'هذه الغرفة ليست من غرفك'; end if;
  if not (st->>'enabled')::boolean then raise exception 'إشعار تذكير الطلاب غير مفعّل لهذه الجلسة'; end if;
  if not (st->>'window')::boolean then raise exception 'الإشعار متاح من % حتى نهاية الجلسة في أيامها فقط', st->>'from'; end if;
  select * into r from public.audio_rooms where id = p_room;
  select t.id into tid from public.teachers t where t.user_id = auth.uid() limit 1;
  if p_student is null then
    if (st->>'used')::int >= (st->>'limit')::int then raise exception 'استُعمل الإشعار الجماعي % مرة اليوم، وهذا هو الحد', st->>'limit'; end if;
    select coalesce(array_agg(x::uuid), '{}') into ids from jsonb_array_elements_text(st->'eligible') x;
  else
    if not (st->'eligible' ? p_student::text) then raise exception 'هذا الطالب رُصد اليوم أو مستأذن، فلا يحتاج تذكيرًا'; end if;
    if st->'individual' ? p_student::text then raise exception 'ذُكّر هذا الطالب اليوم'; end if;
    ids := array[p_student];
  end if;
  if cardinality(ids) = 0 then raise exception 'لا يوجد طلاب يحتاجون تذكيرًا الآن'; end if;
  insert into public.room_reminders (room_id, teacher_id, sent_by, student_id, day, recipients)
    values (p_room, tid, auth.uid(), p_student, today, 0) returning id into rid;
  select s.title, s.body into ttl, bdy from public.room_reminder_settings s where s.id = 1;
  bdy := replace(replace(replace(coalesce(bdy, ''), '{الجلسة}', r.name), '{من}', coalesce(to_char(r.start_time, 'HH24:MI'), '')), '{إلى}', coalesce(to_char(r.end_time, 'HH24:MI'), ''));
  url := nullif(trim(coalesce(r.meet_url, '')), '');
  if url is not null and url !~* '^https?://' then url := 'https://' || regexp_replace(url, '^/+', ''); end if;
  for u in select s.user_id from public.students s where s.id = any(ids) and s.user_id is not null loop
    n := n + 1;
    foreach ch in array array['inbox', 'push'] loop
      insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, created_by, dedupe_key)
        values (u, ch, 'reminder', coalesce(ttl, 'تذكير بجلسة التسميع'), bdy, url, case when ch = 'inbox' then 'sent' else 'queued' end,
                case when ch = 'inbox' then now() end, auth.uid(), 'rr:' || rid || ':' || u || ':' || ch)
        on conflict (dedupe_key) do nothing;
    end loop;
  end loop;
  update public.room_reminders set recipients = n where id = rid;
  return jsonb_build_object('sent', n);
end $$;

revoke all on function public.room_reminder_status(uuid) from public, anon;
revoke all on function public.send_room_reminder(uuid, uuid) from public, anon;
grant execute on function public.room_reminder_status(uuid) to authenticated;
grant execute on function public.send_room_reminder(uuid, uuid) to authenticated;
