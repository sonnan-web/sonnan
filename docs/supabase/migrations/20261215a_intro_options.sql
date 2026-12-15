-- خيارات شرائح التعريف: إظهار/إخفاء بنود «لمحة»، وبنود إضافية (الختم المتوقع، المراحل، المقاعد)، وأسئلة شائعة.
-- إضافات فقط: عمودان جديدان، وتعديل admission_form بنمط الاستبدال مع التحقق.

alter table public.plan_admission add column if not exists intro_opts jsonb not null default '{}'::jsonb;
alter table public.plan_admission add column if not exists faq jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plan_admission_intro_opts_check') then
    alter table public.plan_admission add constraint plan_admission_intro_opts_check check (jsonb_typeof(intro_opts) = 'object');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'plan_admission_faq_check') then
    alter table public.plan_admission add constraint plan_admission_faq_check check (jsonb_typeof(faq) = 'array' and jsonb_array_length(faq) <= 30);
  end if;
end $$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admission_form(uuid)'::regprocedure);
  if position($a$'intro_opts', a.intro_opts,$a$ in d) > 0 then return; end if;
  if position($a$'intro', a.intro,$a$ in d) = 0 then raise exception 'admission_form anchor missing'; end if;
  n := replace(d, $a$'intro', a.intro,$a$,
    $a$'intro', a.intro,
      'intro_opts', a.intro_opts,
      'faq', a.faq,
      'stages', (select count(*) from public.plan_stages s where s.plan_id = p.id),
      'stage_pass', (select min(e.pass_score) from public.plan_stages s join public.exams e on e.stage_id = s.id where s.plan_id = p.id and e.pass_score is not null),
      'seats', (select case when bool_or(public.room_seats_left(r.id) is null) then null else sum(greatest(public.room_seats_left(r.id), 0)) end
        from public.audio_rooms r where r.active and (coalesce(array_length(a.room_ids, 1), 0) = 0 or r.id = any(a.room_ids))),$a$);
  execute n;
end $$;
