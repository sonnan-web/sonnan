-- دقائق استعمال المنصة + مدة الرصد (نشاط المستخدمين ← الدقائق)
-- 1) الثواني تُحفظ في سطر اليوم نفسه من app_visits (سطر واحد لكل شخص في اليوم)
alter table public.app_visits add column if not exists active_secs integer;
alter table public.app_visits add column if not exists active_at timestamptz;
comment on column public.app_visits.active_secs is 'ثواني استعمال المنصة في اليوم؛ فارغ = لم يُحسب';

-- 2) الإعدادات
create table if not exists public.usage_settings (
  id smallint primary key default 1 check (id = 1),
  teachers boolean not null default true,
  students boolean not null default true,
  idle_min smallint not null default 5 check (idle_min between 1 and 30),
  teacher_sees boolean not null default false,
  bulk_on boolean not null default true,
  bulk_students smallint not null default 3 check (bulk_students between 2 and 30),
  bulk_min smallint not null default 5 check (bulk_min between 1 and 60),
  teachers_since date, students_since date,
  updated_at timestamptz not null default now());
insert into public.usage_settings (id, teachers_since, students_since)
values (1, (now() at time zone 'Asia/Riyadh')::date, (now() at time zone 'Asia/Riyadh')::date) on conflict (id) do nothing;
alter table public.usage_settings enable row level security;
revoke all on public.usage_settings from anon;
create policy us_read on public.usage_settings for select to authenticated
  using ((select public.get_current_user_role()) = 'admin' or (select public.has_perm('activity')));
create policy us_update on public.usage_settings for update to authenticated
  using ((select public.get_current_user_role()) = 'admin' or (select public.can_edit('activity')))
  with check ((select public.get_current_user_role()) = 'admin' or (select public.can_edit('activity')));

create trigger zz_activity_log after insert or delete or update on public.usage_settings for each row execute function public.log_change('activity');

-- 3) إضافة ثوانٍ لصاحب الحساب نفسه فقط. لا يُقبل أكثر من الوقت الذي مضى فعلًا منذ آخر إرسال
create or replace function public.log_active(p_secs integer, p_day date default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid(); r text; s public.usage_settings; v_on boolean; d date := (now() at time zone 'Asia/Riyadh')::date; n int;
begin
  select role into r from public.users where id = u;
  if r is null or r not in ('teacher', 'student') then return jsonb_build_object('on', false); end if;
  select * into s from public.usage_settings where id = 1;
  v_on := case r when 'teacher' then s.teachers else s.students end;
  if not coalesce(v_on, false) then return jsonb_build_object('on', false); end if;
  if p_day = d - 1 then d := p_day; end if;  -- بقية أمس التي لم تُرسل
  n := least(greatest(coalesce(p_secs, 0), 0), 900);
  if n > 0 then
    insert into public.app_visits as a (user_id, role, day, active_secs, active_at) values (u, r, d, n, now())
    on conflict (user_id, day) do update set
      active_secs = least(86400, coalesce(a.active_secs, 0) + least(n, coalesce(ceil(extract(epoch from now() - a.active_at))::int, n))),
      active_at = now();
  end if;
  return jsonb_build_object('on', true, 'idle', s.idle_min);
end $$;
revoke all on function public.log_active(integer, date) from public, anon;
grant execute on function public.log_active(integer, date) to authenticated;

-- 4) مدة الرصد لكل معلم في كل يوم وكل فترة: من أول رصد إلى آخر رصد داخل وقت الفترة
--    (من قبل بدايتها بربع ساعة إلى بعد نهايتها بنصف ساعة). تعمل بصلاحية من يطلبها، فلا يرى أحد ما ليس له.
create or replace function public.teacher_rec_spans(p_from date, p_to date)
returns table (teacher_id uuid, rec_date date, room_id uuid, first_at timestamptz, last_at timestamptz, secs int, students int, inside int, outside int)
language sql stable security invoker set search_path to '' as $$
  with r as (
    select p.teacher_id, p.rec_date, p.room_id, p.student_id, coalesce(p.origin_at, p.created_at) c,
      coalesce(p.origin_at, p.created_at) at time zone 'Asia/Riyadh' between p.rec_date + a.start_time - interval '15 min' and p.rec_date + a.end_time + interval '30 min' as ok
    from public.plan_recitations p left join public.audio_rooms a on a.id = p.room_id left join public.teachers t on t.id = p.teacher_id
    where p.rec_date between p_from and p_to and p.teacher_id is not null and p.superseded_by is null
      -- ما رصدته الإدارة نيابةً عن المعلم لا يدخل في مدته، أما تعديلها لرصدٍ كتبه هو فيبقى بوقته الأصلي
      and (t.user_id is null or p.created_by = t.user_id or p.origin_at < p.created_at))
  select r.teacher_id, r.rec_date, r.room_id, min(c) filter (where ok), max(c) filter (where ok),
    extract(epoch from max(c) filter (where ok) - min(c) filter (where ok))::int,
    count(distinct student_id)::int, (count(distinct student_id) filter (where ok))::int, (count(distinct student_id) filter (where ok is not true))::int
  from r group by 1, 2, 3 $$;
revoke all on function public.teacher_rec_spans(date, date) from public, anon;
grant execute on function public.teacher_rec_spans(date, date) to authenticated;

-- 5) دقائق المعلم في صفحته، إن سمحت الإدارة
create or replace function public.my_usage(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare t uuid; s public.usage_settings;
begin
  select * into s from public.usage_settings where id = 1;
  select id into t from public.teachers where user_id = auth.uid();
  if t is null or not coalesce(s.teacher_sees, false) then return null; end if;
  return jsonb_build_object('on', s.teachers, 'since', s.teachers_since,
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'secs', active_secs) order by day) from public.app_visits where user_id = auth.uid() and day between p_from and p_to), '[]'),
    'spans', coalesce((select jsonb_agg(jsonb_build_object('day', x.rec_date, 'secs', x.secs, 'students', x.students)) from public.teacher_rec_spans(p_from, p_to) x where x.teacher_id = t), '[]'));
end $$;
revoke all on function public.my_usage(date, date) from public, anon;
grant execute on function public.my_usage(date, date) to authenticated;
