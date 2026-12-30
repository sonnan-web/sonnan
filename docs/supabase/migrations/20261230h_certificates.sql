-- الشهادات والتهاني: القوالب، ومعايير كل خطة، والإصدار بالموافقة أو تلقائيًا، وحالة «خاتم»، وفتح اختبار المرحلة الأخيرة

create table if not exists public.cert_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cert', 'cong')),
  plan_id uuid references public.program_plans(id) on delete cascade,
  mode text not null default 'def' check (mode in ('def', 'up')),
  img_url text, ratio numeric not null default 1.414, fields jsonb not null default '[]',
  updated_at timestamptz not null default now(), updated_by uuid default auth.uid());
create unique index if not exists cert_templates_one on public.cert_templates (kind, coalesce(plan_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table if not exists public.plan_cert (
  plan_id uuid primary key references public.program_plans(id) on delete cascade,
  enabled boolean not null default false,
  mode text not null default 'approve' check (mode in ('approve', 'auto')),
  criteria jsonb not null default '{"khatm":{"on":true,"v":100},"exams":{"on":true,"v":"all"}}',
  title text, show_student boolean not null default true, free_room boolean not null default true,
  grades jsonb not null default '[{"min":90,"name":"ممتاز"},{"min":80,"name":"جيد جدًا"},{"min":70,"name":"جيد"},{"min":0,"name":"مقبول"}]',
  congrats jsonb not null default '{"graduate":{"on":true}}',
  next_plan uuid references public.program_plans(id) on delete set null,
  updated_at timestamptz not null default now(), updated_by uuid);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  no text not null unique, code text not null unique,
  student_id uuid not null references public.students(id) on delete cascade,
  plan_id uuid references public.program_plans(id) on delete set null,
  assignment_id uuid references public.plan_assignments(id) on delete set null,
  teacher_id uuid references public.teachers(id) on delete set null,
  name text not null, title text not null, done_on date not null, issued_at timestamptz not null default now(), issued_by uuid,
  auto boolean not null default false, exception text, data jsonb not null default '{}', tpl jsonb,
  status text not null default 'valid' check (status in ('valid', 'revoked')), revoke_reason text, revoked_at timestamptz, revoked_by uuid);
create index if not exists certificates_student on public.certificates (student_id);
create unique index if not exists certificates_one_valid on public.certificates (assignment_id) where status = 'valid';

create table if not exists public.congrats (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  plan_id uuid not null references public.program_plans(id) on delete cascade,
  occasion text not null check (occasion in ('graduate', 'stage', 'half', 'top')), ref text not null default '',
  label text, msg text, name text, title text, data jsonb not null default '{}',
  hidden boolean not null default false, created_at timestamptz not null default now(), seen_at timestamptz,
  unique (student_id, plan_id, occasion, ref));

alter table public.cert_templates enable row level security;
alter table public.plan_cert enable row level security;
alter table public.certificates enable row level security;
alter table public.congrats enable row level security;
revoke all on public.cert_templates, public.plan_cert, public.certificates, public.congrats from anon;
revoke all on public.certificates, public.congrats, public.plan_cert, public.cert_templates from authenticated;
grant select on public.certificates, public.congrats to authenticated;
grant select, insert, update, delete on public.cert_templates, public.plan_cert to authenticated;

create policy read_all on public.cert_templates for select to authenticated using (true);
create policy edit_ins on public.cert_templates for insert to authenticated with check (public.can_edit('certs', null, plan_id) and (plan_id is not null or public.get_current_user_role() = 'admin' or public.staff_scope_all()));
create policy edit_upd on public.cert_templates for update to authenticated using (public.can_edit('certs', null, plan_id) and (plan_id is not null or public.get_current_user_role() = 'admin' or public.staff_scope_all()))
  with check (public.can_edit('certs', null, plan_id) and (plan_id is not null or public.get_current_user_role() = 'admin' or public.staff_scope_all()));
create policy edit_del on public.cert_templates for delete to authenticated using (public.can_edit('certs', null, plan_id) and (plan_id is not null or public.get_current_user_role() = 'admin' or public.staff_scope_all()));

create policy staff_read on public.plan_cert for select to authenticated using ((select public.has_perm('certs')) or (select public.has_perm('plans')));
create policy edit_ins on public.plan_cert for insert to authenticated with check (public.can_edit('certs', null, plan_id) or public.can_edit('plans', null, plan_id));
create policy edit_upd on public.plan_cert for update to authenticated using (public.can_edit('certs', null, plan_id) or public.can_edit('plans', null, plan_id)) with check (public.can_edit('certs', null, plan_id) or public.can_edit('plans', null, plan_id));

create policy own_read on public.certificates for select to authenticated using (student_id = (select public.get_student_id_for_current_user()));
create policy teacher_read on public.certificates for select to authenticated using (teacher_id = (select public.get_teacher_id_for_current_user()) or public.is_my_student(student_id));
create policy staff_read on public.certificates for select to authenticated using (((select public.has_perm('certs')) or (select public.has_perm('students')))
  and ((select public.get_current_user_role()) = 'admin' or (select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[])));
create policy own_read on public.congrats for select to authenticated using (not hidden and student_id = (select public.get_student_id_for_current_user()));
create policy staff_read on public.congrats for select to authenticated using (((select public.has_perm('certs')) or (select public.has_perm('students')))
  and ((select public.get_current_user_role()) = 'admin' or (select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[])));

create trigger zz_activity_log after insert or update or delete on public.cert_templates for each row execute function public.log_change('certs');
create trigger zz_activity_log after insert or update or delete on public.plan_cert for each row execute function public.log_change('certs');
create trigger zz_activity_log after insert or update or delete on public.certificates for each row execute function public.log_change('certs');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('certs', 'certs', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']) on conflict (id) do nothing;
create policy certs_edit_insert on storage.objects for insert to authenticated with check (bucket_id = 'certs' and public.can_edit('certs'));
create policy certs_edit_select on storage.objects for select to authenticated using (bucket_id = 'certs' and public.can_edit('certs'));

do $$ declare d text; a text := E'and coalesce(d.vals->>(coalesce(s.stop_column_id, s.end_column_id)::text), \'\') not in (\'\', \'false\'))\n    end';
begin
  d := pg_get_functiondef('public.stage_bounds(uuid)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor stage_bounds'; end if;
  d := replace(d, 'else (select min(d.day_number) from public.plan_days d, s where d.plan_id = s.plan_id and d.day_number > e.n', 'else coalesce((select min(d.day_number) from public.plan_days d, s where d.plan_id = s.plan_id and d.day_number > e.n');
  d := replace(d, a, E'and coalesce(d.vals->>(coalesce(s.stop_column_id, s.end_column_id)::text), \'\') not in (\'\', \'false\')),\n        -- المرحلة الأخيرة: لا يوم بعدها، فالتوقف بعد آخر أيام الخطة\n        case when e.n is not null then (select max(d.day_number) + 1 from public.plan_days d, s where d.plan_id = s.plan_id) end)\n    end');
  if d not like '%else coalesce((select min(d.day_number)%' then raise exception 'anchor2'; end if;
  execute d;
  d := pg_get_functiondef('public.grade_attempt(uuid, jsonb, text)'::regprocedure);
  a := $q$then 'استُؤنفت خطتك، وتظهر مهامك من جديد.'$q$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor grade'; end if;
  execute replace(d, a, $q$then case when exists (select 1 from public.plan_stages s1 where s1.id = e.stage_id and s1.seq = (select max(s2.seq) from public.plan_stages s2 where s2.plan_id = s1.plan_id)) then 'أتممت بذلك اختبارات خطتك.' else 'استُؤنفت خطتك، وتظهر مهامك من جديد.' end$q$);
end $$;

do $$ declare d text;
begin
  d := pg_get_functiondef('public.plan_metrics_split_core(uuid, date, date)'::regprocedure);
  d := replace(d, 'FUNCTION public.plan_metrics_split_core(p_plan uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)', 'FUNCTION public.plan_metrics_split_one(p_plan uuid, p_from date, p_to date, p_student uuid)');
  if d not like '%plan_metrics_split_one%' then raise exception 'anchor split name'; end if;
  if d not like '%plan_timeline_core_u(null, p_plan) t),%' or d not like '%and (p_plan is null or a.plan_id = p_plan)),%' then raise exception 'anchor split'; end if;
  d := replace(d, 'plan_timeline_core_u(null, p_plan) t),', 'plan_timeline_core_u(p_student, p_plan) t),');
  d := replace(d, 'and (p_plan is null or a.plan_id = p_plan)),', 'and (p_plan is null or a.plan_id = p_plan) and (p_student is null or s.id = p_student)),');
  execute d;
end $$;
create or replace function public.plan_metrics_split_core(p_plan uuid default null, p_from date default null, p_to date default null)
 returns table(student_id uuid, iltizam_t numeric, iltizam_s numeric, dabt numeric, ach_t numeric, ach_s numeric)
 language sql stable security definer set search_path to '' as $$ select * from public.plan_metrics_split_one(p_plan, p_from, p_to, null) $$;
revoke all on function public.plan_metrics_split_one(uuid, date, date, uuid) from public, anon, authenticated;

create or replace function public.cert_ach(p_student uuid, p_plan uuid, p_start_day int, p_start date) returns numeric
 language sql stable security definer set search_path to '' as $$
  with p as (select recitation_mode <> 'none' rec from public.program_plans where id = p_plan),
  tk as (select c.id a, c.pair_column_id b, c.weight, c.value_type vt, c.is_progress ip, c.range_role = 'start' rg from public.plan_columns c, p
    where c.plan_id = p_plan and c.counts and c.detail_of is null and c.range_role in ('start', 'single') and c.executor in (case when p.rec then 'teacher' else 'student' end, 'both')),
  days as (select d.id, d.vals from public.plan_days d where d.plan_id = p_plan and d.day_number >= greatest(1, coalesce(p_start_day, 1))),
  src as (select 0 k, vals, null::numeric mf, null::numeric mt from days
    union all select 1, coalesce(r.vals, '{}'), r.memo_from, r.memo_to from public.plan_recitations r, p where p.rec and r.student_id = p_student and r.superseded_by is null and r.status in ('present', 'makeup', 'review_only')
      and (r.plan_id is null or r.plan_id = p_plan) and r.rec_date >= p_start
    union all select 1, (select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each(d.vals) e where exists (select 1 from public.plan_progress pp where pp.student_id = p_student and pp.plan_day_id = d.id and pp.column_id::text in (e.key))), null, null
      from days d, p where not p.rec),
  v as (select s.k, tk.*, case when s.k = 1 and tk.ip and tk.rg and not (s.vals ? tk.a::text) then s.mf::text else s.vals->>(tk.a::text) end x,
      case when s.k = 1 and tk.ip and tk.rg and not (s.vals ? tk.a::text) then s.mt::text else s.vals->>(tk.b::text) end y from src s cross join tk),
  q as (select a, weight, k, sum(case when coalesce(x, '') in ('', 'false') then 0
      when rg and x ~ '^-?[0-9.]+$' and y ~ '^-?[0-9.]+$' then greatest(0, y::numeric - x::numeric + 1)
      when not rg and vt = 'number' and x ~ '^[0-9.]+$' then x::numeric else 1 end) n from v group by a, weight, k),
  t as (select a, max(weight) weight, coalesce(sum(n) filter (where k = 0), 0) need, coalesce(sum(n) filter (where k = 1), 0) done from q group by a),
  w as (select *, coalesce(weight, greatest(0, 100 - (select coalesce(sum(weight), 0) from t)) / nullif((select count(*) from t where weight is null), 0), 0) wt from t where need > 0)
  select round(sum(wt * least(1, done / need)) / nullif(sum(wt), 0) * 100, 1) from w
 $$;

create or replace function public.cert_eval(p_student uuid, p_crit jsonb default null, p_mode text default 'full') returns jsonb
 language plpgsql stable security definer set search_path to '' as $$
declare a record; cr jsonb; tl jsonb; m jsonb; tot numeric; lft numeric; pct numeric; ci numeric; thr numeric; dn date; side boolean; it jsonb := '[]'; ok boolean := true; b boolean;
  s record; bd record; nn int := 0; np int := 0; sc numeric := 0; lastok boolean := null; d date; av numeric; dab numeric; il numeric; ilt numeric; ils numeric; ach numeric; st int; mc uuid; mp uuid; lv text; full_ boolean := p_mode = 'full'; miss text[] := '{}';
begin
  select pa.id, pa.plan_id, pa.start_date, greatest(1, coalesce(pa.start_day, 1)) sday, p.name pname, p.recitation_mode rm, p.student_execution sx,
      (p.pointer_mode = 'separate' and p.measure_by = 'recitation') byrec into a
    from public.students x join public.plan_assignments pa on pa.student_id = x.id and pa.ended_at is null join public.program_plans p on p.id = pa.plan_id
    where x.id = p_student and x.status = 'active' and not x.is_archived limit 1;
  if not found then return null; end if;
  cr := coalesce(p_crit, (select criteria from public.plan_cert where plan_id = a.plan_id), '{"khatm":{"on":true,"v":100},"exams":{"on":true,"v":"all"}}');
  select c.tl, c.metrics into tl, m from public.student_cache c where c.student_id = p_student;
  tl := coalesce(tl, '[]'); m := coalesce(m, '{}'); tot := (m->>'ach_total')::numeric; lft := (m->>'ach_left')::numeric; side := a.byrec;
  if tot > 0 then
    pct := floor((tot - lft) / tot * 1000) / 10;
    select case when side then (e->>'t_cov0')::numeric else (e->>'cov0')::numeric end into ci from jsonb_array_elements(tl) with ordinality z(e, o) order by o limit 1;
    thr := coalesce(ci, 0) + tot * case when (cr->'khatm'->>'on')::boolean then coalesce((cr->'khatm'->>'v')::numeric, 100) else 100 end / 100;
    select min((e->>'dt')::date) into dn from jsonb_array_elements(tl) e where (case when side then (e->>'t_cov1')::numeric else (e->>'cov1')::numeric end) >= thr - 0.001;
  end if;
  if (cr->'khatm'->>'on')::boolean then
    b := coalesce(pct >= (cr->'khatm'->>'v')::numeric, false); ok := ok and b;
    it := it || jsonb_build_object('k', 'khatm', 'ok', b, 'have', pct, 'need', (cr->'khatm'->>'v')::numeric);
    if not b and p_mode = 'quick' then return jsonb_build_object('ok', false); end if;
  end if;
  -- الاختبارات: المطلوب ما مرّ عليه الطالب من مراحل خطته (لا مرحلة قبل بدايته، ولا مرحلة تجاوزها قبل بدء العمل بالاختبارات)
  select c.id, c.pair_column_id into mc, mp from public.plan_columns c where c.plan_id = a.plan_id and c.is_progress and c.detail_of is null and c.range_role in ('start', 'single') order by c.seq limit 1;
  for s in select st1.*, e.id eid, (select max(x.score) from public.exam_attempts x where x.exam_id = e.id and x.student_id = p_student and x.passed) best,
        exists (select 1 from public.exam_attempts x where x.exam_id = e.id and x.student_id = p_student and x.passed) pass,
        exists (select 1 from public.stage_holds h where h.stage_id = st1.id and h.student_id = p_student) held
      from public.plan_stages st1 join public.exams e on e.stage_id = st1.id and e.active where st1.plan_id = a.plan_id order by st1.seq loop
    if not s.pass then
      if not s.hold_enabled then continue; end if;
      select * into bd from public.stage_bounds(s.id);
      if bd.end_day is null or bd.end_day < a.sday then continue; end if;
      if not s.held and s.end_column_id in (mc, mp) then
        select min((e->>'dt')::date) into d from jsonb_array_elements(tl) e where e->>'kind' = 'work' and (case when side then (e->>'t_cov0')::numeric else (e->>'cov0')::numeric end) >= s.end_value;
        if d < coalesce(s.active_from, (s.created_at at time zone 'Asia/Riyadh')::date) then continue; end if;
      end if;
      miss := array_append(miss, s.name::text);
    else np := np + 1; sc := sc + coalesce(s.best, 0); end if;
    nn := nn + 1; lastok := s.pass;
  end loop;
  av := case when np > 0 then round(sc / np, 1) end;
  if (cr->'exams'->>'on')::boolean then
    if cr->'exams'->>'v' = 'last' then b := coalesce(lastok, (cr->'khatm'->>'on')::boolean, false); else b := np = nn and (nn > 0 or coalesce((cr->'khatm'->>'on')::boolean, false)); end if;
    ok := ok and b;
    it := it || jsonb_build_object('k', 'exams', 'ok', b, 'have', np, 'need', nn, 'v', cr->'exams'->>'v', 'miss', to_jsonb(miss));
    if not b and p_mode = 'quick' then return jsonb_build_object('ok', false); end if;
  end if;
  if (cr->'exam_avg'->>'on')::boolean then
    b := coalesce(av >= (cr->'exam_avg'->>'v')::numeric, false); ok := ok and b;
    it := it || jsonb_build_object('k', 'exam_avg', 'ok', b, 'have', av, 'need', (cr->'exam_avg'->>'v')::numeric);
  end if;
  -- بعد الختم تُثبَّت الأرقام على يوم الختم، فلا تنقصها أيام الانتظار
  if dn is not null then select to_jsonb(z) into m from public.plan_metrics_compute(a.plan_id, null, dn, p_student) z; m := coalesce(m, '{}'); end if;
  dab := (m->>'dabt')::numeric; st := coalesce((m->>'stumbles')::int, 0); il := (m->>'iltizam')::numeric;
  if (full_ and dn is not null) or (cr->'il_t'->>'on')::boolean or (cr->'il_s'->>'on')::boolean then
    select z.iltizam_t, z.iltizam_s into ilt, ils from public.plan_metrics_split_one(a.plan_id, null, dn, p_student) z;
  end if;
  if (full_ and dn is not null) or (cr->'ach'->>'on')::boolean then ach := public.cert_ach(p_student, a.plan_id, a.sday, a.start_date); end if;
  if (cr->'dabt'->>'on')::boolean and a.rm <> 'none' then b := coalesce(dab >= (cr->'dabt'->>'v')::numeric, false); ok := ok and b; it := it || jsonb_build_object('k', 'dabt', 'ok', b, 'have', dab, 'need', (cr->'dabt'->>'v')::numeric); end if;
  if (cr->'il_t'->>'on')::boolean and a.rm <> 'none' then b := coalesce(ilt >= (cr->'il_t'->>'v')::numeric, false); ok := ok and b; it := it || jsonb_build_object('k', 'il_t', 'ok', b, 'have', ilt, 'need', (cr->'il_t'->>'v')::numeric); end if;
  if (cr->'il_s'->>'on')::boolean and a.sx <> 'none' then b := coalesce(ils >= (cr->'il_s'->>'v')::numeric, false); ok := ok and b; it := it || jsonb_build_object('k', 'il_s', 'ok', b, 'have', ils, 'need', (cr->'il_s'->>'v')::numeric); end if;
  if (cr->'ach'->>'on')::boolean then b := coalesce(ach >= (cr->'ach'->>'v')::numeric, false); ok := ok and b; it := it || jsonb_build_object('k', 'ach', 'ok', b, 'have', ach, 'need', (cr->'ach'->>'v')::numeric); end if;
  if (cr->'stumbles'->>'on')::boolean then b := st <= (cr->'stumbles'->>'v')::int; ok := ok and b; it := it || jsonb_build_object('k', 'stumbles', 'ok', b, 'have', st, 'need', (cr->'stumbles'->>'v')::int); end if;
  if (cr->'level'->>'on')::boolean then
    select v.label into lv from public.discipline_events v where v.student_id = p_student and v.status = 'active' and (v.plan_id is null or v.plan_id = a.plan_id) and v.event_date >= a.start_date and v.event_date <= coalesce(dn, 'infinity'::date)
      and v.track = split_part(cr->'level'->>'v', ':', 1) and v.level >= split_part(cr->'level'->>'v', ':', 2)::int order by v.level desc, v.event_date desc limit 1;
    b := lv is null; ok := ok and b; it := it || jsonb_build_object('k', 'level', 'ok', b, 'have', lv, 'need', cr->'level'->>'v');
  end if;
  if jsonb_array_length(it) = 0 then ok := false; end if;
  return jsonb_build_object('student_id', p_student, 'plan_id', a.plan_id, 'ok', ok, 'pct', pct, 'left', lft, 'done_on', dn, 'items', it,
    'vals', jsonb_build_object('dabt', dab, 'il', il, 'il_t', ilt, 'il_s', ils, 'ach', ach, 'ex_avg', av, 'exams', np, 'stumbles', st));
end $$;

create or replace function public.cert_post(p_user uuid, p_title text, p_body text, p_key text, p_push boolean default true, p_link text default null) returns void
 language sql security definer set search_path to '' as $$
  insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, dedupe_key)
  select p_user, c, 'cert', p_title, p_body, p_link, case when c = 'inbox' then 'sent' else 'queued' end, case when c = 'inbox' then now() end, p_key || ':' || p_user || ':' || c
    from unnest(case when p_push then array['inbox', 'push'] else array['inbox'] end) c where p_user is not null
  on conflict (dedupe_key) do nothing $$;

create or replace function public.congrat_add(p_student uuid, p_plan uuid, p_occ text, p_ref text, p_label text, p_data jsonb default '{}') returns boolean
 language plpgsql security definer set search_path to '' as $$
declare u record; pc public.plan_cert; t text; pn text; n int;
begin
  select * into pc from public.plan_cert where plan_id = p_plan;
  if not coalesce((pc.congrats->p_occ->>'on')::boolean, false) then return false; end if;
  select x.id, x.name into u from public.students s join public.users x on x.id = s.user_id where s.id = p_student;
  pn := coalesce(nullif(btrim(pc.title), ''), (select name from public.program_plans where id = p_plan));
  t := coalesce(nullif(btrim(pc.congrats->p_occ->>'text'), ''), case p_occ
    when 'graduate' then 'أتممت خطتك بعزيمة وصبر، فشكرًا لك على ما بذلت، ونفع الله بك وبما حفظت.'
    when 'stage' then 'اجتزت {المناسبة}، فزادك الله توفيقًا وثباتًا.'
    when 'half' then 'بلغت نصف خطتك، فواصل المسير، بارك الله في همتك.'
    else 'كنت الأول في لوحة الشرف {المناسبة}، فهنيئًا لك هذا التميز.' end);
  t := replace(replace(replace(t, '{الاسم}', coalesce(p_data->>'name', u.name)), '{الخطة}', pn), '{المناسبة}', coalesce(p_label, ''));
  insert into public.congrats (student_id, plan_id, occasion, ref, label, msg, name, title, data)
    values (p_student, p_plan, p_occ, coalesce(p_ref, ''), p_label, t, coalesce(p_data->>'name', u.name), pn, p_data - 'name') on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 and p_occ <> 'graduate' then perform public.cert_post(u.id, 'تهنئة لك', t, 'cong:' || p_student || ':' || p_plan || ':' || p_occ || ':' || coalesce(p_ref, ''), true, 'student.html#certs'); end if;
  return n > 0;
end $$;
create or replace function public.cert_admins(p_plan uuid) returns setof uuid
 language sql stable security definer set search_path to '' as $$
  select u.id from public.users u left join public.staff_access sa on sa.user_id = u.id left join public.access_roles r on r.id = sa.role_id
  where u.is_active is not false and (u.role = 'admin' or (u.role = 'staff' and (sa.expires_on is null or sa.expires_on >= (now() at time zone 'Asia/Riyadh')::date)
    and public.staff_eff_perms(r.perms, sa.perms_extra)->>'certs' = 'edit' and (sa.plan_ids is null or p_plan = any (sa.plan_ids)))) $$;
revoke all on function public.cert_ach(uuid, uuid, int, date), public.cert_eval(uuid, jsonb, text), public.cert_post(uuid, text, text, text, boolean, text), public.congrat_add(uuid, uuid, text, text, text, jsonb), public.cert_admins(uuid) from public, anon, authenticated;

create or replace function public.cert_issue_core(p_student uuid, p_name text, p_exception text, p_by uuid, p_auto boolean) returns uuid
 language plpgsql security definer set search_path to '' as $$
declare ev jsonb; pa record; s record; pc public.plan_cert; hy int; n int; v_no text; v_code text; cid uuid; t date := (now() at time zone 'Asia/Riyadh')::date; dn date; vals jsonb; rm uuid; gr text; nm text; ttl text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  perform pg_advisory_xact_lock(hashtextextended('cert-issue', 0));
  ev := public.cert_eval(p_student, null, 'full');
  if ev is null then raise exception 'ليس للطالب خطة سارية'; end if;
  if not (ev->>'ok')::boolean and nullif(btrim(coalesce(p_exception, '')), '') is null then raise exception 'لم يستوفِ الطالب كل المعايير. اكتب سبب الاستثناء لإصدار الشهادة'; end if;
  select * into pa from public.plan_assignments where student_id = p_student and ended_at is null limit 1;
  select x.*, u.name uname, tu.name tname into s from public.students x join public.users u on u.id = x.user_id left join public.teachers te on te.id = x.teacher_id left join public.users tu on tu.id = te.user_id where x.id = p_student;
  select * into pc from public.plan_cert where plan_id = pa.plan_id;
  nm := coalesce(nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), ''), s.uname);
  if length(nm) > 120 then raise exception 'الاسم طويل'; end if;
  ttl := coalesce(nullif(btrim(pc.title), ''), (select name from public.program_plans where id = pa.plan_id));
  dn := coalesce((ev->>'done_on')::date, t); vals := ev->'vals';
  hy := floor((30 * (t - date '0622-07-19') + 10646) / 10631.0);
  select coalesce(max(split_part(c.no, '-', 2)::int), 0) + 1 into n from public.certificates c where c.no like hy || '-%';
  v_no := hy || '-' || lpad(n::text, 4, '0');
  loop
    select string_agg(substr(alphabet, 1 + get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet), 1), '') into v_code from generate_series(1, 12);
    exit when not exists (select 1 from public.certificates where code = v_code);
  end loop;
  select g->>'name' into gr from jsonb_array_elements(coalesce(pc.grades, '[{"min":90,"name":"ممتاز"},{"min":80,"name":"جيد جدًا"},{"min":70,"name":"جيد"},{"min":0,"name":"مقبول"}]')) g
    where (vals->>'dabt')::numeric >= (g->>'min')::numeric order by (g->>'min')::numeric desc limit 1;
  select room_id into rm from public.room_assignments where assignee_type = 'student' and assignee_id = p_student limit 1;
  insert into public.certificates (no, code, student_id, plan_id, assignment_id, teacher_id, name, title, done_on, issued_by, auto, exception, data, tpl)
  values (v_no, v_code, p_student, pa.plan_id, pa.id, s.teacher_id, nm, ttl, dn, p_by, p_auto, case when not (ev->>'ok')::boolean then btrim(p_exception) end,
    vals || jsonb_build_object('grade', gr, 'teacher', s.tname, 'room_id', rm, 'items', ev->'items', 'start_date', pa.start_date),
    (select jsonb_build_object('mode', c.mode, 'img_url', c.img_url, 'ratio', c.ratio, 'fields', c.fields) from public.cert_templates c where c.kind = 'cert' and (c.plan_id = pa.plan_id or c.plan_id is null) order by c.plan_id nulls last limit 1))
  returning id into cid;
  -- يصير الطالب «خاتمًا»: تنتهي خطته ويبقى سجله، ويبقى حسابه مفتوحًا
  update public.plan_assignments set ended_at = now(), end_date = t, end_reason = 'graduated' where id = pa.id;
  update public.students set status = 'graduated', notes = concat_ws(E'\n', notes, 'ختم «' || ttl || '» في ' || to_char(dn, 'YYYY-MM-DD') || '، وشهادته رقم ' || v_no) where id = p_student;
  if coalesce(pc.free_room, true) then delete from public.room_assignments where assignee_type = 'student' and assignee_id = p_student; end if;
  update public.follow_up_actions set status = 'أُغلق الإجراء', close_reason = 'ختم الخطة', closed_at = greatest(created_at, now()) where student_id = p_student and closed_at is null;
  perform public.congrat_add(p_student, pa.plan_id, 'graduate', cid::text, 'ختم الخطة', jsonb_build_object('name', nm, 'cert', cid));
  perform public.cert_post(s.user_id, 'مبارك، ختمت خطتك', 'صدرت شهادتك في «' || ttl || '». افتح «إنجازاتي» في صفحتك لعرضها وتحميلها.', 'cert:' || cid, true, 'student.html#certs');
  return cid;
end $$;

create or replace function public.cert_issue(p_student uuid, p_name text default null, p_exception text default null) returns uuid
 language plpgsql security definer set search_path to '' as $$
begin
  if not public.can_edit('certs', p_student) then raise exception 'ليست لديك صلاحية إصدار الشهادات'; end if;
  return public.cert_issue_core(p_student, p_name, p_exception, auth.uid(), false);
end $$;

create or replace function public.cert_update(p_id uuid, p_name text default null, p_retemplate boolean default false) returns void
 language plpgsql security definer set search_path to '' as $$
declare c public.certificates;
begin
  select * into c from public.certificates where id = p_id; if c.id is null then raise exception 'الشهادة غير موجودة'; end if;
  if not public.can_edit('certs', c.student_id) then raise exception 'ليست لديك صلاحية تعديل الشهادات'; end if;
  if p_name is not null and length(btrim(p_name)) not between 2 and 120 then raise exception 'اكتب الاسم'; end if;
  update public.certificates set name = coalesce(btrim(p_name), name),
    tpl = case when p_retemplate then (select jsonb_build_object('mode', t.mode, 'img_url', t.img_url, 'ratio', t.ratio, 'fields', t.fields) from public.cert_templates t where t.kind = 'cert' and (t.plan_id = c.plan_id or t.plan_id is null) order by t.plan_id nulls last limit 1) else tpl end where id = p_id;
  if p_name is not null then update public.congrats set name = btrim(p_name) where occasion = 'graduate' and ref = p_id::text; end if;
end $$;

create or replace function public.cert_revoke(p_id uuid, p_reason text, p_back boolean default false) returns void
 language plpgsql security definer set search_path to '' as $$
declare c public.certificates; t date := (now() at time zone 'Asia/Riyadh')::date; pa record; rm uuid;
begin
  select * into c from public.certificates where id = p_id for update; if c.id is null then raise exception 'الشهادة غير موجودة'; end if;
  if not public.can_edit('certs', c.student_id) then raise exception 'ليست لديك صلاحية إلغاء الشهادات'; end if;
  if c.status <> 'valid' then raise exception 'الشهادة ملغاة من قبل'; end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'اكتب سبب الإلغاء'; end if;
  if p_back then
    select * into pa from public.plan_assignments where id = c.assignment_id;
    if pa.id is null or (select status from public.students where id = c.student_id) <> 'graduated' or exists (select 1 from public.plan_assignments where student_id = c.student_id and ended_at is null) then
      raise exception 'لا يمكن إعادته إلى الخطة: الطالب لم يعد خاتمًا أو التحق بخطة أخرى'; end if;
  end if;
  update public.certificates set status = 'revoked', revoke_reason = btrim(p_reason), revoked_at = now(), revoked_by = auth.uid() where id = p_id;
  update public.congrats set hidden = true where occasion = 'graduate' and ref = p_id::text;
  if p_back then
    update public.students set status = 'active', notes = concat_ws(E'\n', notes, 'أُلغيت شهادته رقم ' || c.no || ' وأُعيد إلى خطته في ' || to_char(t, 'YYYY-MM-DD')) where id = c.student_id;
    if pa.end_date < t - 1 then insert into public.holidays (name, date_from, date_to, student_ids, kind, created_by) values ('ما بين الختم والعودة إلى الخطة', pa.end_date + 1, t - 1, array[c.student_id], 'pause', auth.uid()); end if;
    update public.plan_assignments set ended_at = null, end_date = null, end_reason = null, summary = null where id = pa.id;
    rm := (c.data->>'room_id')::uuid;
    if rm is not null and not exists (select 1 from public.room_assignments where assignee_type = 'student' and assignee_id = c.student_id)
      and exists (select 1 from public.audio_rooms r where r.id = rm and (r.capacity is null or public.room_seats_left(rm, null) > 0)) then
      insert into public.room_assignments (room_id, assignee_type, assignee_id) values (rm, 'student', c.student_id);
    end if;
  end if;
end $$;

create or replace function public.cert_queue() returns jsonb
 language plpgsql stable security definer set search_path to '' as $$
declare r record; e jsonb; o jsonb := '[]'; kh boolean;
begin
  if not public.has_perm('certs') then raise exception 'ليست لديك صلاحية'; end if;
  for r in select a.student_id, c.criteria, k.metrics m from public.plan_cert c join public.plan_assignments a on a.plan_id = c.plan_id and a.ended_at is null
      join public.students s on s.id = a.student_id and s.status = 'active' and not s.is_archived left join public.student_cache k on k.student_id = a.student_id
      where c.enabled and (public.get_current_user_role() = 'admin' or public.staff_scope_all() or a.student_id = any (public.staff_scope_students())) loop
    kh := coalesce((r.criteria->'khatm'->>'on')::boolean, false);
    if kh and not coalesce((r.m->>'ach_total')::numeric > 0 and ((r.m->>'ach_total')::numeric - (r.m->>'ach_left')::numeric) / nullif((r.m->>'ach_total')::numeric, 0) * 100 >= (r.criteria->'khatm'->>'v')::numeric, false) then continue; end if;
    e := public.cert_eval(r.student_id, null, case when kh then 'full' else 'quick' end);
    if e is null or not (e ? 'items') then continue; end if;
    o := o || e;
  end loop;
  return o;
end $$;

create or replace function public.cert_preview(p_plan uuid, p_crit jsonb) returns jsonb
 language plpgsql stable security definer set search_path to '' as $$
begin
  if not (public.has_perm('certs', 'view', p_plan) or public.has_perm('plans', 'view', p_plan)) then raise exception 'ليست لديك صلاحية'; end if;
  return (select coalesce(jsonb_agg(public.cert_eval(q.student_id, p_crit, 'preview') || jsonb_build_object('name', q.name) order by q.l), '[]') from (
    select a.student_id, u.name, (k.metrics->>'ach_left')::numeric l from public.plan_assignments a join public.students s on s.id = a.student_id and s.status = 'active' and not s.is_archived
      join public.users u on u.id = s.user_id join public.student_cache k on k.student_id = a.student_id where a.plan_id = p_plan and a.ended_at is null and k.metrics is not null
      order by 3 nulls last limit 8) q);
end $$;

create or replace function public.my_cert_progress() returns jsonb
 language plpgsql stable security definer set search_path to '' as $$
declare sid uuid := public.get_student_id_for_current_user();
begin
  if sid is null or not exists (select 1 from public.plan_assignments a join public.plan_cert c on c.plan_id = a.plan_id and c.enabled and c.show_student where a.student_id = sid and a.ended_at is null) then return null; end if;
  return public.cert_eval(sid, null, 'preview');
end $$;

create or replace function public.my_next_plan() returns jsonb
 language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name) from public.certificates c join public.plan_cert k on k.plan_id = c.plan_id join public.program_plans p on p.id = k.next_plan and p.status = 'active'
    join public.plan_admission a on a.plan_id = p.id and a.listed and public.admission_reg_state(a.reg_mode, a.opens_on, a.closes_on) = 'open'
    where c.student_id = public.get_student_id_for_current_user() and c.status = 'valid' order by c.issued_at desc limit 1 $$;

create or replace function public.congrat_seen(p_id uuid) returns void
 language sql security definer set search_path to '' as $$ update public.congrats set seen_at = now() where id = p_id and seen_at is null and student_id = public.get_student_id_for_current_user() $$;

create or replace function public.cert_verify(p_code text) returns jsonb
 language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('no', no, 'name', name, 'title', title, 'done_on', done_on, 'status', status) from public.certificates where code = upper(btrim(p_code)) and length(p_code) between 8 and 20 $$;

create or replace function public.plan_cert_guard() returns trigger
 language plpgsql security definer set search_path to '' as $$
declare k text; was boolean;
begin
  if new.enabled and not (coalesce((new.criteria->'khatm'->>'on')::boolean, false) or coalesce((new.criteria->'exams'->>'on')::boolean, false)) then
    raise exception 'فعّل «ختم مقرر الخطة» أو «اجتياز الاختبارات»، وإلا استحق الطالب الشهادة من أول يوم'; end if;
  foreach k in array array['graduate', 'stage', 'half', 'top'] loop
    if not coalesce((new.congrats->k->>'on')::boolean, false) then continue; end if;
    was := false;
    if tg_op = 'UPDATE' then was := coalesce((old.congrats->k->>'on')::boolean, false) and old.congrats->k ? 'since'; end if;
    new.congrats := jsonb_set(new.congrats, array[k, 'since'], case when was then old.congrats->k->'since' else to_jsonb(now()) end);
    if k = 'half' and not was then
      insert into public.congrats (student_id, plan_id, occasion, ref, hidden) select a.student_id, a.plan_id, 'half', a.id::text, true from public.plan_assignments a join public.student_cache c on c.student_id = a.student_id
        where a.plan_id = new.plan_id and a.ended_at is null and (c.metrics->>'ach_total')::numeric > 0 and (c.metrics->>'ach_left')::numeric <= (c.metrics->>'ach_total')::numeric / 2 on conflict do nothing;
    end if;
  end loop;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
create trigger plan_cert_guard before insert or update on public.plan_cert for each row execute function public.plan_cert_guard();

create or replace function public.graduated_back_active() returns trigger
 language plpgsql security definer set search_path to '' as $$
begin
  if new.ended_at is null then update public.students set status = 'active' where id = new.student_id and status = 'graduated'; end if;
  return new;
end $$;
create trigger aa_graduated_back before insert on public.plan_assignments for each row execute function public.graduated_back_active();

create or replace function public.run_certificates() returns integer
 language plpgsql security definer set search_path to '' as $$
declare r record; e jsonb; n int := 0; t date := (now() at time zone 'Asia/Riyadh')::date; h record; f date; l date;
begin
  for r in select a.student_id, a.id aid, a.plan_id, c.mode, c.criteria, k.metrics m, u.name, p.name pname from public.plan_cert c join public.program_plans p on p.id = c.plan_id
      join public.plan_assignments a on a.plan_id = c.plan_id and a.ended_at is null join public.students s on s.id = a.student_id and s.status = 'active' and not s.is_archived
      join public.users u on u.id = s.user_id left join public.student_cache k on k.student_id = a.student_id where c.enabled loop
    begin
      if coalesce((r.criteria->'khatm'->>'on')::boolean, false) and not coalesce((r.m->>'ach_total')::numeric > 0 and ((r.m->>'ach_total')::numeric - (r.m->>'ach_left')::numeric) / nullif((r.m->>'ach_total')::numeric, 0) * 100 >= (r.criteria->'khatm'->>'v')::numeric, false) then continue; end if;
      e := public.cert_eval(r.student_id, null, 'quick');
      if not coalesce((e->>'ok')::boolean, false) then continue; end if;
      if r.mode = 'auto' then perform public.cert_issue_core(r.student_id, null, null, null, true); n := n + 1;
        perform public.cert_post(u.id, 'صدرت شهادة تلقائيًا', 'استوفى ' || r.name || ' معايير «' || r.pname || '»، فصدرت شهادته وصار خاتمًا.', 'certauto:' || r.aid, false, 'admin.html#certs') from public.cert_admins(r.plan_id) u(id);
      else perform public.cert_post(u.id, 'شهادة بانتظار موافقتك', 'استوفى ' || r.name || ' معايير «' || r.pname || '».', 'certwait:' || r.aid, false, 'admin.html#certs') from public.cert_admins(r.plan_id) u(id);
      end if;
    exception when others then raise warning 'certificate %: %', r.student_id, sqlerrm; end;
  end loop;
  for r in select a.student_id, a.plan_id, a.id aid from public.plan_cert c join public.plan_assignments a on a.plan_id = c.plan_id and a.ended_at is null join public.student_cache k on k.student_id = a.student_id
      where (c.congrats->'half'->>'on')::boolean and (k.metrics->>'ach_total')::numeric > 0 and (k.metrics->>'ach_left')::numeric <= (k.metrics->>'ach_total')::numeric / 2
        and not exists (select 1 from public.congrats g where g.student_id = a.student_id and g.plan_id = a.plan_id and g.occasion = 'half' and g.ref = a.id::text) loop
    if public.congrat_add(r.student_id, r.plan_id, 'half', r.aid::text, 'نصف الخطة') then n := n + 1; end if;
  end loop;
  for r in select x.student_id, st.plan_id, st.id sid, st.name, x.score from public.plan_cert c join public.plan_stages st on st.plan_id = c.plan_id join public.exams ex on ex.stage_id = st.id
      join public.exam_attempts x on x.exam_id = ex.id and x.passed and x.student_id is not null and coalesce(x.graded_at, x.submitted_at) >= (c.congrats->'stage'->>'since')::timestamptz
      join public.plan_assignments a on a.student_id = x.student_id and a.plan_id = st.plan_id and a.ended_at is null
      where (c.congrats->'stage'->>'on')::boolean and not exists (select 1 from public.congrats g where g.student_id = x.student_id and g.plan_id = st.plan_id and g.occasion = 'stage' and g.ref = st.id::text) loop
    if public.congrat_add(r.student_id, r.plan_id, 'stage', r.sid::text, 'اختبار ' || r.name, jsonb_build_object('ex_avg', r.score)) then n := n + 1; end if;
  end loop;
  -- الأول في لوحة الشرف: في أول ثلاثة أيام من الشهر عن الشهر الذي قبله
  if extract(day from t) <= 3 then
    l := date_trunc('month', t)::date - 1; f := date_trunc('month', l)::date;
    for r in select c.plan_id from public.plan_cert c where (c.congrats->'top'->>'on')::boolean and ((c.congrats->'top'->>'since')::timestamptz at time zone 'Asia/Riyadh')::date <= l
        and not exists (select 1 from public.congrats g where g.plan_id = c.plan_id and g.occasion = 'top' and g.ref = to_char(l, 'YYYY-MM')) loop
      select * into h from public.honor_board_base(r.plan_id, f, l) z where z.iltizam > 0 limit 1;
      if found and public.congrat_add(h.student_id, r.plan_id, 'top', to_char(l, 'YYYY-MM'), 'لشهر ' || (array['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'])[extract(month from l)::int], jsonb_build_object('il', h.iltizam, 'dabt', h.dabt)) then n := n + 1; end if;
    end loop;
  end if;
  return n;
end $$;

revoke all on function public.cert_issue_core(uuid, text, text, uuid, boolean), public.run_certificates(), public.plan_cert_guard(), public.graduated_back_active() from public, anon, authenticated;
revoke all on function public.cert_issue(uuid, text, text), public.cert_update(uuid, text, boolean), public.cert_revoke(uuid, text, boolean), public.cert_queue(), public.cert_preview(uuid, jsonb), public.my_cert_progress(), public.my_next_plan(), public.congrat_seen(uuid) from public, anon;
grant execute on function public.cert_issue(uuid, text, text), public.cert_update(uuid, text, boolean), public.cert_revoke(uuid, text, boolean), public.cert_queue(), public.cert_preview(uuid, jsonb), public.my_cert_progress(), public.my_next_plan(), public.congrat_seen(uuid) to authenticated;
revoke all on function public.cert_verify(text) from public; grant execute on function public.cert_verify(text) to anon, authenticated;

-- جولة كل ساعة
select cron.schedule('certificates', '23 * * * *', 'select public.run_certificates()');
