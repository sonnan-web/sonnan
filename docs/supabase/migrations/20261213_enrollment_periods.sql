-- فترات الاشتراك: كل إسناد خطة فترةٌ لها تاريخ بداية وتاريخ نهاية فعلي وسبب نهاية.
-- إضافية فقط: أعمدة جديدة ودوال جديدة، والدوال القديمة باقية كما هي.

alter table public.plan_assignments add column if not exists end_date date;
alter table public.plan_assignments add column if not exists end_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plan_assignments_end_reason_chk') then
    alter table public.plan_assignments add constraint plan_assignments_end_reason_chk
      check (end_reason is null or end_reason in ('withdrawn', 'dismissed', 'plan_change', 'graduated'));
  end if;
end $$;

-- تعبئة الفترات المغلقة سابقًا
update public.plan_assignments set end_date = (ended_at at time zone 'Asia/Riyadh')::date where ended_at is not null and end_date is null;
update public.plan_assignments set end_reason = 'plan_change' where ended_at is not null and end_reason is null;

-- انسحاب أو فصل بتاريخ فعلي
create or replace function public.end_student_on(p_student uuid, p_kind text, p_reason text default null, p_date date default null)
returns void language plpgsql security definer set search_path to '' as $function$
declare uid uuid; d date := coalesce(p_date, (now() at time zone 'Asia/Riyadh')::date);
begin
  if public.get_current_user_role() <> 'admin' then raise exception 'للمشرف فقط'; end if;
  if p_kind not in ('withdrawn', 'dismissed') then raise exception 'نوع غير صالح'; end if;
  if d > (now() at time zone 'Asia/Riyadh')::date then raise exception 'التاريخ لا يكون في المستقبل'; end if;
  select user_id into uid from public.students where id = p_student; if not found then raise exception 'الطالب غير موجود'; end if;
  -- تُغلق الفترة قبل تغيير الحالة ليُحسب ملخصها والطالب ما زال منتظمًا
  update public.plan_assignments set ended_at = (d::timestamp + time '12:00') at time zone 'Asia/Riyadh', end_date = d, end_reason = p_kind
    where student_id = p_student and ended_at is null;
  update public.students set status = p_kind, notes = concat_ws(E'\n', notes, (case when p_kind = 'withdrawn' then 'انسحب' else 'فُصل' end) || ' في ' || to_char(d, 'YYYY-MM-DD') || coalesce(': ' || nullif(btrim(p_reason), ''), '')) where id = p_student;
  delete from public.room_assignments where assignee_type = 'student' and assignee_id = p_student;
  update public.users set is_active = false where id = uid;
  update auth.users set banned_until = 'infinity' where id = uid;
end $function$;

-- إيقاف بتاريخ فعلي (تتجمد الخطة من ذلك اليوم)
create or replace function public.pause_student_on(p_student uuid, p_reason text default null, p_date date default null)
returns void language plpgsql security definer set search_path to '' as $function$
declare d date := coalesce(p_date, (now() at time zone 'Asia/Riyadh')::date);
begin
  if public.get_current_user_role() <> 'admin' then raise exception 'للمشرف فقط'; end if;
  if exists (select 1 from public.students where id = p_student and status <> 'active') then raise exception 'الطالب ليس منتظمًا'; end if;
  if d > (now() at time zone 'Asia/Riyadh')::date then raise exception 'التاريخ لا يكون في المستقبل'; end if;
  insert into public.holidays (name, date_from, date_to, student_ids, kind, created_by) values ('إيقاف' || coalesce(': ' || nullif(btrim(p_reason), ''), ''), d, '2999-12-31', array[p_student], 'pause', auth.uid());
  update public.students set status = 'paused', notes = concat_ws(E'\n', notes, 'أُوقف في ' || to_char(d, 'YYYY-MM-DD') || coalesce(': ' || nullif(btrim(p_reason), ''), '')) where id = p_student;
end $function$;

-- الإعادة للانتظام: استئناف الفترة السابقة، أو اشتراك جديد بفترة جديدة
create or replace function public.restore_student_v2(p_student uuid, p_mode text default 'resume', p_plan uuid default null, p_start_date date default null, p_start_day integer default 1)
returns void language plpgsql security definer set search_path to '' as $function$
declare s record; t date := (now() at time zone 'Asia/Riyadh')::date; pa record; sd date := coalesce(p_start_date, (now() at time zone 'Asia/Riyadh')::date);
begin
  if public.get_current_user_role() <> 'admin' then raise exception 'للمشرف فقط'; end if;
  select * into s from public.students where id = p_student; if not found then raise exception 'الطالب غير موجود'; end if;
  if s.status = 'active' then return; end if;
  if p_mode not in ('resume', 'new') then raise exception 'طريقة غير صالحة'; end if;
  if s.status = 'paused' or (s.status in ('withdrawn', 'dismissed') and p_mode = 'resume') then
    -- السلوك المعتاد: يُفتح الإسناد السابق وتصير مدة الغياب إجازة
    if s.status in ('withdrawn', 'dismissed') then
      select * into pa from public.plan_assignments where student_id = p_student order by ended_at desc nulls first limit 1;
      if found and pa.ended_at is not null and not exists (select 1 from public.plan_assignments where student_id = p_student and ended_at is null) then
        update public.plan_assignments set ended_at = null, end_date = null, end_reason = null, summary = null where id = pa.id;
        if coalesce(pa.end_date, (pa.ended_at at time zone 'Asia/Riyadh')::date) < t then
          insert into public.holidays (name, date_from, date_to, student_ids, kind, created_by)
            values ('غياب حتى الإعادة للانتظام', coalesce(pa.end_date, (pa.ended_at at time zone 'Asia/Riyadh')::date) + 1, t - 1, array[p_student], 'pause', auth.uid());
        end if;
      end if;
      update public.users set is_active = true where id = s.user_id;
      update auth.users set banned_until = null where id = s.user_id;
      update public.students set status = 'active', notes = concat_ws(E'\n', notes, 'أُعيد للانتظام في ' || to_char(t, 'YYYY-MM-DD') || ' (استئناف)') where id = p_student;
    else
      perform public.restore_student(p_student);
    end if;
    return;
  end if;
  -- اشتراك جديد: الفترة السابقة تبقى مغلقة، وتُنشأ فترة جديدة
  if p_plan is null then raise exception 'اختر الخطة للاشتراك الجديد'; end if;
  if not exists (select 1 from public.program_plans where id = p_plan) then raise exception 'الخطة غير موجودة'; end if;
  update public.plan_assignments set ended_at = now(), end_date = coalesce(end_date, t), end_reason = coalesce(end_reason, s.status) where student_id = p_student and ended_at is null;
  insert into public.plan_assignments (plan_id, student_id, start_date, start_day, assigned_by) values (p_plan, p_student, sd, greatest(1, coalesce(p_start_day, 1)), auth.uid());
  update public.users set is_active = true where id = s.user_id;
  update auth.users set banned_until = null where id = s.user_id;
  update public.students set status = 'active', join_date = sd, notes = concat_ws(E'\n', notes, 'اشتراك جديد من ' || to_char(sd, 'YYYY-MM-DD') || ' (أُعيد للانتظام في ' || to_char(t, 'YYYY-MM-DD') || ')') where id = p_student;
end $function$;

grant execute on function public.end_student_on(uuid, text, text, date) to authenticated;
grant execute on function public.pause_student_on(uuid, text, date) to authenticated;
grant execute on function public.restore_student_v2(uuid, text, uuid, date, integer) to authenticated;
