-- تسجيل الطالب السابق (المنسحب والمفصول) بنفسه بحسابه القديم، ومعرفة سبب تعذّر الدخول الحقيقي
alter table public.plan_admission
  add column if not exists dismissed_wait_days int not null default 30 check (dismissed_wait_days between 0 and 730),
  add column if not exists withdrawn_wait_days int not null default 0 check (withdrawn_wait_days between 0 and 730),
  add column if not exists dismissed_auto boolean not null default false,
  add column if not exists withdrawn_auto boolean not null default true;
-- لقطة عن اشتراكه السابق وقت إرسال الطلب: الحالة والخطة والتاريخ والسبب
alter table public.applications add column if not exists prior jsonb;

-- محاولات التحقق الخاطئة (لمنع التخمين)، وإذن مؤقت لإرسال الطلب بعد صحة كلمة المرور
create table if not exists public.account_checks (id bigint generated always as identity primary key, email text not null, ok boolean not null, at timestamptz not null default now());
create index if not exists account_checks_at on public.account_checks (at);
create table if not exists public.apply_tickets (token uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade, at timestamptz not null default now());
alter table public.account_checks enable row level security;
alter table public.apply_tickets enable row level security;
revoke all on public.account_checks, public.apply_tickets from anon, authenticated;

create or replace function public.student_prior(p_user uuid) returns jsonb language sql stable security definer set search_path to '' as $f$
  select jsonb_build_object('status', s.status, 'plan_id', pa.plan_id, 'plan', pp.name,
    'ended_on', coalesce(pa.end_date, (pa.ended_at at time zone 'Asia/Riyadh')::date),
    'reason', (select nullif(btrim(m[1]), '') from regexp_matches(coalesce(s.notes, ''), '(?:انسحب|فُصل) في \d{4}-\d\d-\d\d: ([^\n]*)', 'g') with ordinality r(m, n) order by n desc limit 1))
  from public.students s
  left join lateral (select * from public.plan_assignments x where x.student_id = s.id order by x.ended_at desc nulls first limit 1) pa on true
  left join public.program_plans pp on pp.id = pa.plan_id
  where s.user_id = p_user and s.status in ('withdrawn', 'dismissed')
$f$;
revoke all on function public.student_prior(uuid) from public, anon, authenticated;

-- أول يوم يستطيع فيه التسجيل في هذا البرنامج (null = الآن)
create or replace function public.reapply_from(p_prior jsonb, p_plan uuid) returns date language sql stable security definer set search_path to '' as $f$
  select d from (select (p_prior->>'ended_on')::date + case p_prior->>'status' when 'dismissed' then a.dismissed_wait_days else a.withdrawn_wait_days end d
    from public.plan_admission a where a.plan_id = p_plan) x where d > (now() at time zone 'Asia/Riyadh')::date
$f$;
revoke all on function public.reapply_from(jsonb, uuid) from public, anon, authenticated;

-- لا تكشف حالة الحساب إلا لمن كتب كلمة مروره الصحيحة
create or replace function public.account_check(p_email text, p_password text, p_plan uuid default null) returns jsonb
language plpgsql volatile security definer set search_path to '' as $f$
declare v_email text := lower(btrim(coalesce(p_email, ''))); u public.users; h text; bu timestamptz; s public.students; pr jsonb; d date; tk uuid; ap public.applications; banned boolean;
begin
  if length(v_email) > 120 or length(coalesce(p_password, '')) > 72 then return jsonb_build_object('state', 'wrong'); end if;
  delete from public.account_checks where at < now() - interval '1 day';
  if (select count(*) from public.account_checks where at > now() - interval '1 minute') >= 60
     or (select count(*) from public.account_checks where email = v_email and not ok and at > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('state', 'many'); end if;
  select * into u from public.users where lower(email) = v_email limit 1;
  select encrypted_password, banned_until into h, bu from auth.users where id = u.id;
  if coalesce(h, '') = '' or coalesce(p_password, '') = '' or extensions.crypt(p_password, h) <> h then
    insert into public.account_checks (email, ok) values (v_email, false);
    return jsonb_build_object('state', 'wrong');
  end if;
  insert into public.account_checks (email, ok) values (v_email, true);
  banned := coalesce(bu > now(), false);
  if u.role <> 'student' then return jsonb_build_object('state', case when banned then 'inactive' else 'ok' end); end if;
  select * into s from public.students where user_id = u.id;
  pr := public.student_prior(u.id);
  if banned and pr is null and s.status is distinct from 'graduated' then return jsonb_build_object('state', 'inactive'); end if;

  if p_plan is null then
    if not banned then return jsonb_build_object('state', 'ok'); end if;
    -- أقرب موعد في البرامج المعروضة: إن كان أحدها متاحًا له الآن فلا تاريخ
    select case when bool_or(x.f is null) then null else min(x.f) end into d
      from (select public.reapply_from(pr, a.plan_id) f from public.plan_admission a join public.program_plans p on p.id = a.plan_id and p.status = 'active' where a.listed) x;
    return jsonb_build_object('state', 'ended', 'status', coalesce(pr->>'status', s.status), 'plan', pr->>'plan', 'ended_on', pr->>'ended_on', 'from', d);
  end if;

  d := public.reapply_from(pr, p_plan);
  if d is not null then return jsonb_build_object('state', 'wait', 'status', pr->>'status', 'plan', pr->>'plan', 'ended_on', pr->>'ended_on', 'from', d); end if;
  delete from public.apply_tickets where user_id = u.id or at < now() - interval '2 hours';
  insert into public.apply_tickets (user_id) values (u.id) returning token into tk;
  select * into ap from public.applications where existing_user_id = u.id or lower(email) = v_email order by created_at desc limit 1;
  return jsonb_build_object('state', 'ok', 'ticket', tk, 'me', jsonb_build_object('name', u.name, 'email', u.email,
    'gender', coalesce(s.gender, ap.gender), 'birth_date', coalesce(s.birth_date, ap.birth_date), 'nationality', coalesce(s.nationality, ap.nationality),
    'residence', coalesce(s.residence, ap.residence), 'phone', coalesce(nullif(s.phone, ''), nullif(u.phone, ''), ap.phone),
    'education', coalesce(s.education, ap.education), 'quran_parts', coalesce(s.quran_parts, ap.quran_parts), 'arabic', ap.arabic));
end $f$;
revoke all on function public.account_check(text, text, uuid) from public;
grant execute on function public.account_check(text, text, uuid) to anon, authenticated, service_role;

-- العودة إلى الخطة نفسها من بدايتها: علامات المهام وتوقفات المراحل واختباراتها القديمة تُنقل إلى الأرشيف كي تبدأ الخطة نظيفة
create table if not exists public.plan_run_archive (id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id) on delete cascade,
  plan_id uuid not null references public.program_plans(id) on delete cascade, kind text not null, rows jsonb not null, archived_at timestamptz not null default now());
create index if not exists plan_run_archive_student on public.plan_run_archive (student_id);
alter table public.plan_run_archive enable row level security;
revoke all on public.plan_run_archive from anon, authenticated;

create or replace function public.archive_plan_run(p_student uuid, p_plan uuid) returns void language plpgsql volatile security definer set search_path to '' as $f$
declare claims text := current_setting('request.jwt.claims', true);
begin
  if exists (select 1 from public.plan_assignments where student_id = p_student and plan_id = p_plan and ended_at is null) then raise exception 'الخطة ما زالت سارية'; end if;
  if not exists (select 1 from public.plan_assignments where student_id = p_student and plan_id = p_plan) then return; end if;
  insert into public.plan_run_archive (student_id, plan_id, kind, rows)
    select p_student, p_plan, z.kind, z.j from (
      select 'progress' kind, jsonb_agg(to_jsonb(x)) j from public.plan_progress x join public.plan_days d on d.id = x.plan_day_id where x.student_id = p_student and d.plan_id = p_plan
      union all select 'holds', jsonb_agg(to_jsonb(x)) from public.stage_holds x join public.plan_stages st on st.id = x.stage_id where x.student_id = p_student and st.plan_id = p_plan
      union all select 'exams', jsonb_agg(to_jsonb(x)) from public.exam_attempts x join public.exams e on e.id = x.exam_id join public.plan_stages st on st.id = e.stage_id where x.student_id = p_student and st.plan_id = p_plan) z
    where z.j is not null;
  perform set_config('request.jwt.claims', '', true); -- نقل جماعي: لا يُكتب مئات الأسطر في سجل الحركات، والأرشيف نفسه هو السجل
  delete from public.exam_attempts x using public.exams e, public.plan_stages st where e.id = x.exam_id and st.id = e.stage_id and x.student_id = p_student and st.plan_id = p_plan;
  delete from public.stage_holds x using public.plan_stages st where st.id = x.stage_id and x.student_id = p_student and st.plan_id = p_plan;
  delete from public.stage_holds_released x using public.plan_stages st where st.id = x.stage_id and x.student_id = p_student and st.plan_id = p_plan;
  delete from public.plan_progress x using public.plan_days d where d.id = x.plan_day_id and x.student_id = p_student and d.plan_id = p_plan;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
end $f$;
revoke all on function public.archive_plan_run(uuid, uuid) from public, anon, authenticated;

do $mig$
declare d text; k int; ps text[]; f text;
begin
  foreach f in array array['apply_submit', 'app_try_accept', 'admission_accept_core', 'restore_student_v2', 'apply_track'] loop
    d := pg_get_functiondef(('public.' || f)::regproc);
    if f = 'apply_submit' then
      ps := array[
        'v_code text; v_uid uuid;', 'v_code text; v_uid uuid; v_prior jsonb;',
        'if auth.uid() is distinct from v_uid then raise exception ''لهذا البريد حساب في المنصة، ادخل بكلمة مرورك أولًا''; end if;',
        E'if auth.uid() is distinct from v_uid and not exists (select 1 from public.apply_tickets k where k.token::text = p->>''ticket'' and k.user_id = v_uid and k.at > now() - interval ''2 hours'') then\n      raise exception ''لهذا البريد حساب في المنصة، فاكتب كلمة مرورك السابقة واضغط «متابعة» من جديد''; end if;\n    -- المنسحب والمفصول: مدة الانتظار من إعداد التسجيل\n    v_prior := public.student_prior(v_uid);\n    if public.reapply_from(v_prior, a.plan_id) is not null then\n      raise exception ''يمكنك التسجيل من جديد ابتداءً من %'', to_char(public.reapply_from(v_prior, a.plan_id), ''YYYY-MM-DD''); end if;',
        'status, status_note, existing_user_id)', 'status, status_note, existing_user_id, prior)',
        'v_status, v_note, v_uid);', E'v_status, v_note, v_uid, v_prior);\n  if v_uid is not null then delete from public.apply_tickets where user_id = v_uid; end if;'];
    elsif f = 'app_try_accept' then
      ps := array[
        E'or ap.room_id is null then return false; end if;\n',
        E'or ap.room_id is null then return false; end if;\n  -- المفصول أو المنسحب سابقًا: لا يُقبل تلقائيًا إن اختار المشرف أن يكون قبوله بموافقته\n  if ap.prior is not null and not coalesce((select case ap.prior->>''status'' when ''dismissed'' then a.dismissed_auto else a.withdrawn_auto end from public.plan_admission a where a.plan_id = ap.plan_id), false) then\n    update public.applications set auto_note = ''نجح في اختبار القبول واختار فترته، ولم يُقبل تلقائيًا لأنه '' || case ap.prior->>''status'' when ''dismissed'' then ''مفصول'' else ''منسحب'' end || '' سابقًا. القرار لك'', updated_at = now() where id = ap.id;\n    return false;\n  end if;\n'];
    elsif f = 'admission_accept_core' then
      ps := array[
        E'    delete from public.application_secrets where app_id = ap.id;\n    v_room := null;',
        E'    delete from public.application_secrets where app_id = ap.id;\n    -- إيقاف قديم مفتوح لا يمتد إلى الخطة الجديدة\n    update public.holidays set date_to = greatest(date_from, v_start - 1) where kind = ''pause'' and student_ids = array[v_sid] and date_to >= v_start;\n    perform public.archive_plan_run(v_sid, ap.plan_id);\n    v_room := null;'];
    elsif f = 'restore_student_v2' then
      ps := array['  insert into public.plan_assignments (plan_id, student_id, start_date, start_day, assigned_by) values (p_plan, p_student, sd,',
        E'  if coalesce(p_start_day, 1) <= 1 then perform public.archive_plan_run(p_student, p_plan); end if;\n  insert into public.plan_assignments (plan_id, student_id, start_date, start_day, assigned_by) values (p_plan, p_student, sd,'];
    else
      ps := array['''can_choose'', ap.status = ''new''', E'''by_review'', ap.prior is not null and not coalesce(case ap.prior->>''status'' when ''dismissed'' then a.dismissed_auto else a.withdrawn_auto end, false),\n    ''can_choose'', ap.status = ''new'''];
    end if;
    for k in 1..array_length(ps, 1) / 2 loop
      if (length(d) - length(replace(d, ps[2*k-1], ''))) / length(ps[2*k-1]) <> 1 then raise exception 'anchor % %', f, k; end if;
      d := replace(d, ps[2*k-1], ps[2*k]);
    end loop;
    execute d;
  end loop;
end $mig$;
