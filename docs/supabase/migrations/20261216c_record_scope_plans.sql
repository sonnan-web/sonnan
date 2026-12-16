-- «الطلاب الظاهرون في رصد جلسة التسميع»: خيار ثالث «طلاب خطط محددة»
alter table public.teachers add column if not exists record_plan_ids uuid[] not null default '{}';
-- توسيع القيد ليقبل 'plans' (القيم القائمة كلها تبقى صالحة)
alter table public.teachers drop constraint if exists teachers_record_scope_check;
alter table public.teachers add constraint teachers_record_scope_check check (record_scope in ('all', 'assigned', 'plans'));
