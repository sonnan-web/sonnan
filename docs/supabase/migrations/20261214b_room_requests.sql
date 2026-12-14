-- طلبات فترة التسميع من الطالب: اختيار أول فترة، أو طلب تغييرها، ويعتمدها المشرف.
-- إضافي فقط: جدول جديد ودوال جديدة، بلا تعديل على الموجود.
create table if not exists public.room_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  from_room_id uuid references public.audio_rooms(id) on delete set null,
  to_room_id uuid not null references public.audio_rooms(id) on delete cascade,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  admin_note text,
  decided_by uuid references public.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists room_requests_student_idx on public.room_requests (student_id);
create index if not exists room_requests_to_room_idx on public.room_requests (to_room_id) where status = 'pending';
create unique index if not exists room_requests_one_pending on public.room_requests (student_id) where status = 'pending';
alter table public.room_requests enable row level security;
drop policy if exists rq_student_read on public.room_requests;
create policy rq_student_read on public.room_requests for select to authenticated using (student_id = public.get_student_id_for_current_user());
drop policy if exists rq_admin_read on public.room_requests;
create policy rq_admin_read on public.room_requests for select to authenticated using (public.get_current_user_role() = 'admin');

-- المقاعد المتبقية: السعة − المسندون − الطلبات المعلّقة إليها − طلبات التسجيل الجديدة التي اختارتها (null = بلا حد)
create or replace function public.room_seats_left(p_room uuid, p_except uuid default null)
returns integer language sql stable security definer set search_path = '' as $$
  select case when r.capacity is null then null else
    r.capacity
    - (select count(*) from public.room_assignments ra join public.students s on s.id = ra.assignee_id
        where ra.room_id = r.id and ra.assignee_type = 'student' and s.status = 'active' and not coalesce(s.is_archived, false))::int
    - (select count(*) from public.room_requests q where q.to_room_id = r.id and q.status = 'pending' and q.id is distinct from p_except)::int
    - (select count(*) from public.applications ap where ap.room_id = r.id and ap.status = 'new')::int
  end
  from public.audio_rooms r where r.id = p_room
$$;

-- خيارات الطالب: فترات خطته النشطة، وفترته الحالية، وطلبه المعلّق، وآخر قرار
create or replace function public.my_room_options()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare sid uuid := public.get_student_id_for_current_user(); pid uuid; cur uuid; pend jsonb; last jsonb;
begin
  if sid is null then return null; end if;
  select plan_id into pid from public.plan_assignments where student_id = sid and ended_at is null order by start_date desc limit 1;
  select room_id into cur from public.room_assignments where assignee_type = 'student' and assignee_id = sid limit 1;
  select jsonb_build_object('id', q.id, 'to', q.to_room_id, 'to_name', r.name, 'from', q.from_room_id, 'reason', q.reason, 'at', q.created_at)
    into pend from public.room_requests q join public.audio_rooms r on r.id = q.to_room_id where q.student_id = sid and q.status = 'pending';
  select jsonb_build_object('status', q.status, 'to_name', r.name, 'note', q.admin_note, 'at', q.decided_at)
    into last from public.room_requests q join public.audio_rooms r on r.id = q.to_room_id
    where q.student_id = sid and q.status in ('approved', 'rejected') order by q.decided_at desc limit 1;
  return jsonb_build_object('plan', pid, 'current', cur, 'pending', pend, 'last', last,
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'days', r.days, 'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI'),
        'left', public.room_seats_left(r.id),
        'teacher', (select u.name from public.room_assignments ra join public.teachers t on t.id = ra.assignee_id join public.users u on u.id = t.user_id
                    where ra.room_id = r.id and ra.assignee_type = 'teacher' and not t.is_archived order by ra.created_at limit 1)
      ) order by r.start_time, r.sort, r.name), '[]'::jsonb)
      from public.audio_rooms r where pid is not null and r.active and pid = any(coalesce(r.plan_ids, '{}'))));
end $$;

-- الطالب يطلب فترة (اختيار أول أو تغيير)
create or replace function public.request_room(p_room uuid, p_reason text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare sid uuid := public.get_student_id_for_current_user(); st text; pid uuid; cur uuid; lastok timestamptz; left_ int; rid uuid;
begin
  if sid is null then raise exception 'هذا الحساب ليس حساب طالب'; end if;
  select status into st from public.students where id = sid;
  if st is distinct from 'active' then raise exception 'حسابك غير نشط في البرنامج'; end if;
  select plan_id into pid from public.plan_assignments where student_id = sid and ended_at is null order by start_date desc limit 1;
  if pid is null then raise exception 'لم تُسند لك خطة بعد، تواصل مع الإدارة'; end if;
  if not exists (select 1 from public.audio_rooms r where r.id = p_room and r.active and pid = any(coalesce(r.plan_ids, '{}'))) then
    raise exception 'هذه الفترة ليست من فترات خطتك'; end if;
  select room_id into cur from public.room_assignments where assignee_type = 'student' and assignee_id = sid limit 1;
  if cur = p_room then raise exception 'هذه فترتك الحالية'; end if;
  if exists (select 1 from public.room_requests where student_id = sid and status = 'pending') then
    raise exception 'لديك طلب قيد المراجعة، ألغه أولًا إن أردت تغييره'; end if;
  if cur is not null then
    if coalesce(btrim(p_reason), '') = '' then raise exception 'اكتب سبب طلب التغيير'; end if;
    select max(decided_at) into lastok from public.room_requests where student_id = sid and status = 'approved' and from_room_id is not null;
    if lastok is not null and lastok > now() - interval '14 days' then
      raise exception 'غُيّرت فترتك قبل أقل من 14 يومًا، يمكنك الطلب بعد %', to_char((lastok + interval '14 days') at time zone 'Asia/Riyadh', 'YYYY-MM-DD'); end if;
  end if;
  left_ := public.room_seats_left(p_room);
  if left_ is not null and left_ <= 0 then raise exception 'هذه الفترة مكتملة، اختر فترة أخرى'; end if;
  insert into public.room_requests (student_id, from_room_id, to_room_id, reason)
    values (sid, cur, p_room, nullif(btrim(coalesce(p_reason, '')), '')) returning id into rid;
  return rid;
end $$;

-- الطالب يلغي طلبه المعلّق
create or replace function public.cancel_room_request(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.room_requests set status = 'cancelled', decided_at = now()
    where id = p_id and student_id = public.get_student_id_for_current_user() and status = 'pending';
  if not found then raise exception 'لا يوجد طلب معلّق بهذا الرقم'; end if;
end $$;

-- المشرف يعتمد أو يرفض، ويصل الطالب إشعار بالقرار
create or replace function public.decide_room_request(p_id uuid, p_approve boolean, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare q public.room_requests; r public.audio_rooms; uid uuid; left_ int; ttl text; bdy text; ch text;
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  select * into q from public.room_requests where id = p_id for update;
  if q.id is null or q.status <> 'pending' then raise exception 'الطلب غير موجود أو سبق البت فيه'; end if;
  select * into r from public.audio_rooms where id = q.to_room_id for update;
  if p_approve then
    left_ := public.room_seats_left(q.to_room_id, q.id);
    if left_ is not null and left_ <= 0 then raise exception 'الفترة «%» مكتملة الآن، ارفض الطلب أو زد سعتها', r.name; end if;
    delete from public.room_assignments where assignee_type = 'student' and assignee_id = q.student_id;
    insert into public.room_assignments (room_id, assignee_type, assignee_id) values (q.to_room_id, 'student', q.student_id);
    ttl := 'اعتُمد طلب فترة التسميع';
    bdy := 'فترتك الآن: «' || r.name || '»' || coalesce(' من ' || to_char(r.start_time, 'HH24:MI') || ' إلى ' || to_char(r.end_time, 'HH24:MI') || ' بتوقيت مكة', '') || '.';
  else
    ttl := 'لم يُعتمد طلب فترة التسميع';
    bdy := 'طلبك الانتقال إلى «' || r.name || '» لم يُعتمد' || coalesce(': ' || nullif(btrim(p_note), ''), '.') ;
  end if;
  update public.room_requests set status = case when p_approve then 'approved' else 'rejected' end,
    admin_note = nullif(btrim(coalesce(p_note, '')), ''), decided_by = auth.uid(), decided_at = now() where id = q.id;
  select user_id into uid from public.students where id = q.student_id;
  if uid is not null then
    foreach ch in array array['inbox', 'push'] loop
      insert into public.notifications (recipient_user_id, channel, kind, title, body, status, sent_at, created_by, dedupe_key)
        values (uid, ch, 'room_request', ttl, bdy, case when ch = 'inbox' then 'sent' else 'queued' end,
                case when ch = 'inbox' then now() end, auth.uid(), 'rq:' || q.id || ':' || ch)
        on conflict (dedupe_key) do nothing;
    end loop;
  end if;
  return jsonb_build_object('status', case when p_approve then 'approved' else 'rejected' end);
end $$;

revoke all on function public.room_seats_left(uuid, uuid) from public, anon;
revoke all on function public.my_room_options() from public, anon;
revoke all on function public.request_room(uuid, text) from public, anon;
revoke all on function public.cancel_room_request(uuid) from public, anon;
revoke all on function public.decide_room_request(uuid, boolean, text) from public, anon;
grant execute on function public.room_seats_left(uuid, uuid) to authenticated;
grant execute on function public.my_room_options() to authenticated;
grant execute on function public.request_room(uuid, text) to authenticated;
grant execute on function public.cancel_room_request(uuid) to authenticated;
grant execute on function public.decide_room_request(uuid, boolean, text) to authenticated;
