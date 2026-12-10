-- ربط الفترة (الغرفة) بخطة أو أكثر؛ فارغ = فترة عامة لكل الخطط. إضافي فقط.
alter table public.audio_rooms add column if not exists plan_ids uuid[] not null default '{}';
comment on column public.audio_rooms.plan_ids is 'الخطط التي تخدمها الفترة؛ فارغ = فترة عامة لكل الخطط';
