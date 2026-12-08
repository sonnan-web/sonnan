-- الصفحة التعريفية للتعليم عن بعد (المرحلة 1 من القبول والتسجيل)
-- جداول جديدة فقط، ولا تعديل على أي جدول أو سياسة أو دالة قائمة.

-- محتوى الصفحة: صف واحد. draft يعدّله المشرف ويعاينه، و content هو المنشور للزوار.
create table public.landing_page (
  id int primary key default 1 check (id = 1),
  content jsonb not null default '{}'::jsonb,
  draft jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.users(id) on delete set null
);
alter table public.landing_page enable row level security;
create policy admin_all on public.landing_page for all to authenticated
  using ((select public.get_current_user_role()) = 'admin')
  with check ((select public.get_current_user_role()) = 'admin');
create index landing_page_updated_by_idx on public.landing_page(updated_by);

-- إعداد التسجيل لكل خطة: هل تظهر في الصفحة التعريفية، وحالة التسجيل، ونوع الاختبار، ومتى يبدأ المقبول
create table public.plan_admission (
  plan_id uuid primary key references public.program_plans(id) on delete cascade,
  listed boolean not null default false,
  reg_mode text not null default 'closed' check (reg_mode in ('open', 'scheduled', 'closed')),
  opens_on date,
  closes_on date,
  title text,
  summary text,
  test_type text not null default 'none' check (test_type in ('none', 'session', 'questions')),
  start_after_days int not null default 1 check (start_after_days between 0 and 60),
  sort int not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.users(id) on delete set null,
  check (closes_on is null or opens_on is null or closes_on >= opens_on)
);
alter table public.plan_admission enable row level security;
create policy admin_all on public.plan_admission for all to authenticated
  using ((select public.get_current_user_role()) = 'admin')
  with check ((select public.get_current_user_role()) = 'admin');
create index plan_admission_updated_by_idx on public.plan_admission(updated_by);

-- حالة التسجيل المحسوبة بتاريخ مكة: open / soon / closed
create or replace function public.admission_reg_state(p_mode text, p_opens date, p_closes date)
returns text language sql stable set search_path = '' as $$
  select case
    when p_mode = 'closed' then 'closed'
    when p_closes is not null and (now() at time zone 'Asia/Riyadh')::date > p_closes then 'closed'
    when p_mode = 'scheduled' and p_opens is not null and (now() at time zone 'Asia/Riyadh')::date < p_opens then 'soon'
    else 'open' end
$$;

-- كل ما تحتاجه الصفحة التعريفية في استدعاء واحد، للزائر بلا دخول.
-- يعيد أرقامًا مجمّعة فقط، بلا أي اسم أو بيانات طالب.
-- p_preview: المشرف وحده يرى المسودة قبل نشرها.
create or replace function public.landing_public(p_preview boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  is_admin boolean := coalesce(public.get_current_user_role() = 'admin', false);
  pg record;
  stats jsonb;
  plans jsonb;
begin
  select * into pg from public.landing_page where id = 1;

  select jsonb_build_object(
    'students_active', (select count(*) from public.students s where s.status = 'active' and not s.is_archived),
    'students_graduated', (select count(*) from public.students s where s.status = 'graduated'),
    'nationalities', (select count(distinct s.nationality) from public.students s where s.status = 'active' and not s.is_archived and coalesce(s.nationality, '') <> ''),
    'teachers', (select count(*) from public.teachers t where not t.is_archived),
    'sessions', (select count(*) from public.plan_recitations r where r.superseded_by is null and r.status in ('present', 'makeup', 'review_only')),
    'sessions_month', (select count(*) from public.plan_recitations r where r.superseded_by is null and r.status in ('present', 'makeup', 'review_only')
                         and r.rec_date >= date_trunc('month', (now() at time zone 'Asia/Riyadh'))::date),
    'hadiths', (select coalesce(round(sum(q.n)), 0) from (
                  select sum(upper(x) - lower(x)) n from (
                    select r.student_id, unnest(range_agg(numrange(least(r.memo_from, r.memo_to) - 0.5, greatest(r.memo_from, r.memo_to) + 0.5, '[)'))) x
                    from public.plan_recitations r
                    where r.superseded_by is null and r.status in ('present', 'makeup') and r.memo_from is not null and r.memo_to is not null and r.memo_from > 0
                    group by r.student_id) u group by u.student_id) q),
    'plans_open', (select count(*) from public.plan_admission a join public.program_plans p on p.id = a.plan_id
                     where a.listed and p.status = 'active' and public.admission_reg_state(a.reg_mode, a.opens_on, a.closes_on) = 'open')
  ) into stats;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'title', coalesce(nullif(btrim(a.title), ''), p.name),
      'summary', coalesce(nullif(btrim(a.summary), ''), p.description),
      'book', p.book_name,
      'workdays', p.workdays,
      'recitation', coalesce(p.recitation_mode, 'none') <> 'none',
      'recitation_days', p.recitation_days,
      'days', (select count(*) from public.plan_days d where d.plan_id = p.id),
      'test_type', a.test_type,
      'state', public.admission_reg_state(a.reg_mode, a.opens_on, a.closes_on),
      'opens_on', a.opens_on,
      'closes_on', a.closes_on
    ) order by a.sort, p.name), '[]'::jsonb)
  into plans
  from public.plan_admission a join public.program_plans p on p.id = a.plan_id
  where a.listed and p.status = 'active';

  return jsonb_build_object(
    'content', case when p_preview and is_admin then coalesce(pg.draft, '{}'::jsonb) else coalesce(pg.content, '{}'::jsonb) end,
    'published', pg.published_at is not null,
    'stats', stats,
    'plans', plans,
    'today', (now() at time zone 'Asia/Riyadh')::date
  );
end $$;

revoke execute on function public.landing_public(boolean) from public;
grant execute on function public.landing_public(boolean) to anon, authenticated, service_role;
revoke execute on function public.admission_reg_state(text, date, date) from public;
grant execute on function public.admission_reg_state(text, date, date) to anon, authenticated, service_role;

-- نشر المسودة (للمشرف فقط)
create or replace function public.landing_publish()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  update public.landing_page set content = draft, published_at = now(), updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;
revoke execute on function public.landing_publish() from public, anon;
grant execute on function public.landing_publish() to authenticated, service_role;

-- محتوى أولي (مسودة ومنشور) يعدّله المشرف لاحقًا من لوحته
insert into public.landing_page (id, content, draft, published_at) values (1, $j${
  "hero_title": "التعليم عن بعد في جمعية سنن",
  "hero_sub": "احفظ السنة النبوية من بيتك، بخطة يومية واضحة، وتسميع مباشر مع معلم متقن.",
  "intro": "برامج سنن عن بعد تعينك على حفظ أحاديث النبي ﷺ ومراجعتها بانتظام: تحفظ مقدارًا يسيرًا كل يوم، وتسمّعه لمعلمك في حلقة صوتية، وتتابع إنجازك في المنصة.",
  "video_url": "",
  "sections": [
    {"title": "خطة يومية", "body": "لكل يوم مقدار محدد للحفظ والمراجعة، يظهر لك في المنصة."},
    {"title": "تسميع مباشر", "body": "تسمّع لمعلمك في فترة تختارها تناسب وقتك."},
    {"title": "متابعة وإنجاز", "body": "ترى محفوظك والتزامك، وتصلك التنبيهات والإشعارات."}
  ],
  "stats": [
    {"key": "students_active", "label": "طالب منتظم"},
    {"key": "hadiths", "label": "حديث محفوظ"},
    {"key": "nationalities", "label": "جنسية"},
    {"key": "sessions", "label": "جلسة تسميع"}
  ],
  "journey": [
    {"title": "اختر البرنامج", "body": "اطّلع على البرامج المفتوحة وشروطها."},
    {"title": "سجّل بياناتك", "body": "املأ نموذج التسجيل، وثبّت التطبيق لتصلك الإشعارات."},
    {"title": "اختبار القبول", "body": "إن كان في البرنامج اختبار، تحجز موعده أو تحلّ أسئلته."},
    {"title": "اختر فترة التسميع", "body": "من الفترات المتاحة في البرنامج."},
    {"title": "ابدأ رحلتك", "body": "بعد قبولك تضع كلمة مرورك وتبدأ خطتك."}
  ],
  "footer": "جمعية سنن التعليمية"
}$j$::jsonb, $j${}$j$::jsonb, now())
on conflict (id) do nothing;
update public.landing_page set draft = content where id = 1 and draft = '{}'::jsonb;
