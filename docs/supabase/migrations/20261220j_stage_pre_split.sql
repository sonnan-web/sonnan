-- مهمة ما قبل اختبار المرحلة: يُقسم المقدار على الأيام (الافتراضي، كما كان) أو يُنفَّذ كاملًا كل يوم
alter table public.plan_stages add column if not exists pre_split text not null default 'split';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plan_stages_pre_split_check') then
    alter table public.plan_stages add constraint plan_stages_pre_split_check check (pre_split in ('split', 'full'));
  end if;
end $$;
