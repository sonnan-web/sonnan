-- توحيد حالات إجراءات المشرف
-- حالة الإجراء قيمتان فقط: «بانتظار رد الطالب» أو «أُغلق الإجراء»، ومع الإغلاق «سبب الإغلاق» من قائمة ثابتة.
-- الاسم القديم يحدد سبب الإغلاق بنفسه (حتى لو كان للحالة سبب سابق).
-- قاعدة (trigger) تحوّل أي اسم قديم إلى الشكل الجديد، فتبقى البيانات موحّدة حتى لو كتبت نسخة قديمة من الصفحة.

alter table public.follow_up_actions add column if not exists close_reason text;
alter table public.follow_up_contacts add column if not exists close_reason text;

create or replace function public.follow_up_normalize()
returns trigger language plpgsql set search_path to '' as $$
declare s text := btrim(coalesce(new.status, '')); r text := nullif(btrim(coalesce(new.close_reason, '')), '');
  has_closed boolean := (tg_table_name = 'follow_up_actions');
  closed_at_v timestamptz;
begin
  if has_closed then closed_at_v := new.closed_at; end if;
  if s = 'أُغلق الإجراء' then
    r := coalesce(r, 'إبلاغ دون انتظار رد');
  elsif s in ('أغلقت الحالة', 'أُغلقت الحالة') then s := 'أُغلق الإجراء'; r := 'رد الطالب';
  elsif s in ('لم يتم التجاوب', 'لم يتم الاستجابة', 'لم يرد الطالب') then
    if has_closed and closed_at_v is null and s = 'لم يتم الاستجابة' then s := 'بانتظار رد الطالب'; r := null;  -- نسخة قديمة: كانت تُبقي الحالة مفتوحة
    else s := 'أُغلق الإجراء'; r := 'لم يتم التجاوب'; end if;
  elsif s in ('انسحب', 'منسحب') then s := 'أُغلق الإجراء'; r := 'منسحب';
  elsif s = 'مفصول' then s := 'أُغلق الإجراء'; r := 'مفصول';
  elsif s in ('متوقف', 'إيقاف مؤقت') then s := 'أُغلق الإجراء'; r := 'متوقف';
  elsif s in ('بانتظار رد الطالب', 'رد الطالب', 'مفتوحة', '') then s := 'بانتظار رد الطالب'; r := null;
  else
    -- اسم آخر كتبه المشرف بيده: إغلاق بسبب «أخرى» إن كانت الحالة مغلقة، والاسم يبقى في الملاحظة
    if has_closed and closed_at_v is not null then
      if new.outcome is null or btrim(new.outcome) = '' then new.outcome := s; end if;
      s := 'أُغلق الإجراء'; r := coalesce(r, 'أخرى');
    elsif not has_closed and r is not null then s := 'أُغلق الإجراء';
    else s := 'بانتظار رد الطالب'; r := null; end if;
  end if;
  if s = 'بانتظار رد الطالب' then r := null; end if;
  new.status := s; new.close_reason := r;
  return new;
end $$;

drop trigger if exists aa_follow_up_normalize on public.follow_up_actions;
create trigger aa_follow_up_normalize before insert or update of status, close_reason, closed_at on public.follow_up_actions
  for each row execute function public.follow_up_normalize();
drop trigger if exists aa_follow_up_normalize on public.follow_up_contacts;
create trigger aa_follow_up_normalize before insert or update of status, close_reason on public.follow_up_contacts
  for each row execute function public.follow_up_normalize();

-- تحويل السجلات الحالية (القاعدة أعلاه تحوّلها)
update public.follow_up_actions set status = status;
update public.follow_up_contacts set status = status;

alter table public.follow_up_actions drop constraint if exists follow_up_actions_status_ck;
alter table public.follow_up_actions add constraint follow_up_actions_status_ck check (status in ('بانتظار رد الطالب', 'أُغلق الإجراء'));
alter table public.follow_up_contacts drop constraint if exists follow_up_contacts_status_ck;
alter table public.follow_up_contacts add constraint follow_up_contacts_status_ck check (status in ('بانتظار رد الطالب', 'أُغلق الإجراء'));
alter table public.follow_up_actions drop constraint if exists follow_up_actions_reason_ck;
alter table public.follow_up_actions add constraint follow_up_actions_reason_ck check (close_reason is null or close_reason in ('إبلاغ دون انتظار رد', 'رد الطالب', 'لم يتم التجاوب', 'متوقف', 'منسحب', 'مفصول', 'أخرى'));
alter table public.follow_up_contacts drop constraint if exists follow_up_contacts_reason_ck;
alter table public.follow_up_contacts add constraint follow_up_contacts_reason_ck check (close_reason is null or close_reason in ('إبلاغ دون انتظار رد', 'رد الطالب', 'لم يتم التجاوب', 'متوقف', 'منسحب', 'مفصول', 'أخرى'));
