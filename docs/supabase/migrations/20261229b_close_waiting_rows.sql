-- إغلاق صفوف «بانتظار رد الطالب» تلقائيًا
-- 1) عند إغلاق الحالة تُغلق كل صفوف التواصل السابقة فيها: «رد الطالب» لمن له رد مسجّل، وإلا «لم يتم التجاوب»
-- 2) عند فصل الطالب أو انسحابه من أي مكان تُغلق حالاته المفتوحة بسببها
create or replace function public.follow_up_close_rows() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  update public.follow_up_contacts
     set status = 'أُغلق الإجراء',
         close_reason = case when nullif(btrim(coalesce(reply, '')), '') is not null then 'رد الطالب' else 'لم يتم التجاوب' end
   where action_id = new.id and status = 'بانتظار رد الطالب';
  return null;
end $f$;

create or replace function public.follow_up_close_on_end() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare e timestamptz;
begin
  select max(ended_at) into e from public.plan_assignments where student_id = new.id;
  update public.follow_up_actions
     set status = 'أُغلق الإجراء',
         close_reason = case new.status when 'dismissed' then 'مفصول' else 'منسحب' end,
         closed_at = greatest(created_at, least(now(), coalesce(e, now())))
   where student_id = new.id and closed_at is null;
  return null;
end $f$;

revoke all on function public.follow_up_close_rows() from public, anon, authenticated;
revoke all on function public.follow_up_close_on_end() from public, anon, authenticated;

create or replace trigger zy_close_rows after update of closed_at on public.follow_up_actions
  for each row when (old.closed_at is null and new.closed_at is not null) execute function public.follow_up_close_rows();
create or replace trigger zy_close_cases_on_end after update of status on public.students
  for each row when (new.status in ('dismissed', 'withdrawn') and old.status is distinct from new.status) execute function public.follow_up_close_on_end();

-- الموجود الآن: حالات مفتوحة لطلاب انتهى التحاقهم، ثم صفوف عالقة في حالات مغلقة
update public.follow_up_actions f
   set status = 'أُغلق الإجراء',
       close_reason = case s.status when 'dismissed' then 'مفصول' else 'منسحب' end,
       closed_at = greatest(f.created_at, least(now(), coalesce((select max(a.ended_at) from public.plan_assignments a where a.student_id = s.id), now())))
  from public.students s
 where s.id = f.student_id and s.status in ('dismissed', 'withdrawn') and f.closed_at is null;

update public.follow_up_contacts c
   set status = 'أُغلق الإجراء',
       close_reason = case when nullif(btrim(coalesce(c.reply, '')), '') is not null then 'رد الطالب' else 'لم يتم التجاوب' end
  from public.follow_up_actions f
 where f.id = c.action_id and f.closed_at is not null and c.status = 'بانتظار رد الطالب';
