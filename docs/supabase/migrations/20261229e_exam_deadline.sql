-- مهلة الاختبار: إعداداتها في كل اختبار (exams.deadline)، والتحكم في كل طالب من «درجات الاختبارات»
-- deadline = {on, days, hour, list, stumble, since, stumble_since, alerts:[{id, w: open|after|before|late, n, who:[s,t,a], ch:[inbox,push,email], tx, on}]}
-- اليوم الأخير = يوم الفتح + (المدة − 1). before n: قبل اليوم الأخير بـn، late n: بعده بـn
alter table public.exams add column if not exists deadline jsonb;

create table if not exists public.exam_deadline_students (
  student_id uuid not null references public.students(id) on delete cascade,
  stage_id uuid not null references public.plan_stages(id) on delete cascade,
  ext int not null default 0, mute boolean not null default false, cancelled boolean not null default false,
  updated_at timestamptz not null default now(), updated_by uuid,
  primary key (student_id, stage_id));
create table if not exists public.exam_deadline_log (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  stage_id uuid not null references public.plan_stages(id) on delete cascade,
  at timestamptz not null default now(), by_name text, kind text not null, detail jsonb not null default '{}');
create index if not exists exam_deadline_log_stu on public.exam_deadline_log (student_id, stage_id, at desc);
-- أيام تأخر احتُسبت تعثرًا (تُسجَّل يومًا بيوم إذا شُغّل الاحتساب في الاختبار)
create table if not exists public.exam_late_days (
  student_id uuid not null references public.students(id) on delete cascade,
  stage_id uuid not null references public.plan_stages(id) on delete cascade,
  dt date not null, created_at timestamptz not null default now(),
  primary key (student_id, dt));

alter table public.exam_deadline_students enable row level security;
alter table public.exam_deadline_log enable row level security;
alter table public.exam_late_days enable row level security;
do $$ declare t text; begin
  foreach t in array array['exam_deadline_students', 'exam_deadline_log', 'exam_late_days'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists admin_read on public.%I', t);
    execute format('create policy admin_read on public.%I for select using ((select public.get_current_user_role()) = ''admin'')', t);
    execute format('drop policy if exists staff_read on public.%I', t);
    execute format('create policy staff_read on public.%I for select using ((select public.staff_active()) and ((select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[])))', t);
  end loop;
end $$;
drop trigger if exists tl_ins on public.exam_late_days;
create trigger tl_ins after insert on public.exam_late_days referencing new table as new_rows for each statement execute function public.tl_touch_students('student_id');
drop trigger if exists tl_del on public.exam_late_days;
create trigger tl_del after delete on public.exam_late_days referencing old table as old_rows for each statement execute function public.tl_touch_students('student_id');

-- يوم التشغيل يُحفظ من الخادم: المهلة تُحسب منه لمن فُتح اختباره قبله
create or replace function public.exam_deadline_guard() returns trigger language plpgsql set search_path to '' as $f$
declare today text := (now() at time zone 'Asia/Riyadh')::date::text; o jsonb; n jsonb := new.deadline;
begin
  if n is null then return new; end if;
  if new.kind = 'admission' then new.deadline := null; return new; end if;
  o := case when tg_op = 'UPDATE' then old.deadline end;
  n := n || jsonb_build_object('days', least(365, greatest(1, coalesce((n->>'days')::int, 5))), 'hour', least(23, greatest(0, coalesce((n->>'hour')::int, 9))));
  n := (n - 'since') - 'stumble_since';
  if coalesce((n->>'on')::boolean, false) then
    n := n || jsonb_build_object('since', case when coalesce((o->>'on')::boolean, false) then coalesce(o->>'since', today) else today end);
    if coalesce((n->>'stumble')::boolean, false) then
      n := n || jsonb_build_object('stumble_since', case when coalesce((o->>'on')::boolean, false) and coalesce((o->>'stumble')::boolean, false) then coalesce(o->>'stumble_since', today) else today end);
    end if;
  end if;
  new.deadline := n; return new;
end $f$;
drop trigger if exists exam_deadline_guard on public.exams;
create trigger exam_deadline_guard before insert or update on public.exams for each row execute function public.exam_deadline_guard();

-- آخر يوم في المهلة: لا تُعد الإجازات العامة ولا إجازات الطالب المقبولة
create or replace function public.exam_deadline_last(p_student uuid, p_plan uuid, p_start date, p_days int) returns date
language plpgsql stable security definer set search_path to '' as $f$
declare d date := p_start; n int := 0; i int := 0; last date := p_start;
begin
  while n < greatest(1, p_days) and i < 800 loop
    if not exists (select 1 from public.holidays x where daterange(x.date_from, x.date_to, '[]') @> d and (x.plan_id is null or x.plan_id = p_plan) and (x.student_ids is null or p_student = any(x.student_ids)))
      and not exists (select 1 from public.leave_requests l where l.student_id = p_student and l.status = 'approved' and d between l.date_from and l.date_to) then n := n + 1; last := d; end if;
    d := d + 1; i := i + 1;
  end loop;
  return last;
end $f$;

-- حالة كل طالب متوقف عند اختبار: wait لم يُفتح، off بلا مهلة، cancel أُلغيت له، in داخلها، late تجاوزها، grade بانتظار التصحيح، ref محال
create or replace function public.exam_deadline_core(p_student uuid default null)
returns table(student_id uuid, stage_id uuid, exam_id uuid, hold_id uuid, plan_id uuid, mode text, title text, state text, start_on date, last_on date, ext int, mute boolean, cfg jsonb)
language plpgsql stable security definer set search_path to '' as $f$
declare r record; today date := (now() at time zone 'Asia/Riyadh')::date; a record; lst record; is_on boolean; canc boolean;
begin
  for r in select h.id hid, h.student_id sid, h.stage_id tid, st.plan_id pid, e.id eid, e.mode emode, e.title etitle, e.max_attempts mx, e.retry_wait_days rw, e.active eact, e.deadline dl, d.ext dext, d.mute dmute, d.cancelled dcan
      from public.stage_holds h join public.students s on s.id = h.student_id and s.status = 'active' and not s.is_archived
      join public.plan_stages st on st.id = h.stage_id
      join public.plan_assignments pa on pa.student_id = h.student_id and pa.plan_id = st.plan_id and pa.ended_at is null
      join public.exams e on e.stage_id = h.stage_id
      left join public.exam_deadline_students d on d.student_id = h.student_id and d.stage_id = h.stage_id
      where h.hold_to is null and (p_student is null or h.student_id = p_student) loop
    select count(*) n, count(*) filter (where x.status = 'submitted') sub, count(*) filter (where x.status = 'in_progress') prog, coalesce(bool_or(x.passed), false) ok into a
      from public.exam_attempts x where x.exam_id = r.eid and x.student_id = r.sid;
    if a.ok then continue; end if;
    is_on := r.eact and coalesce((r.dl->>'on')::boolean, false); canc := coalesce(r.dcan, false);
    student_id := r.sid; stage_id := r.tid; exam_id := r.eid; hold_id := r.hid; plan_id := r.pid; mode := r.emode; title := r.etitle;
    ext := coalesce(r.dext, 0); mute := coalesce(r.dmute, false); cfg := r.dl;
    start_on := public.exam_open_date(r.sid, r.eid); last_on := null;
    -- من لم يجتز الإلكتروني: مهلة جديدة من اليوم الذي يُسمح له فيه بالإعادة
    if r.emode = 'online' and a.n > 0 and a.prog = 0 then
      select (coalesce(x.submitted_at, x.started_at) at time zone 'Asia/Riyadh')::date dd into lst from public.exam_attempts x where x.exam_id = r.eid and x.student_id = r.sid order by x.started_at desc limit 1;
      start_on := greatest(start_on, lst.dd + coalesce(r.rw, 0));
    end if;
    if is_on then
      start_on := greatest(start_on, (r.dl->>'since')::date);
      last_on := public.exam_deadline_last(r.sid, r.pid, start_on, (r.dl->>'days')::int + ext);
    end if;
    state := case when a.sub > 0 then 'grade' when a.n >= r.mx and a.prog = 0 then 'ref' when not is_on then 'off' when canc then 'cancel'
      when start_on > today then 'wait' when today <= last_on then 'in' else 'late' end;
    return next;
  end loop;
end $f$;

create or replace function public.exam_deadline_states(p_student uuid default null)
returns table(student_id uuid, stage_id uuid, exam_id uuid, state text, start_on date, last_on date, left_days int, late_days int, ext int, mute boolean, in_list boolean, stumble boolean)
language plpgsql stable security definer set search_path to '' as $f$
declare role text := public.get_current_user_role(); today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if role = 'student' then p_student := public.get_student_id_for_current_user(); if p_student is null then return; end if;
  elsif role is null or role not in ('admin', 'teacher', 'staff') or (role = 'staff' and not public.staff_active()) then return; end if;
  return query select c.student_id, c.stage_id, c.exam_id, c.state, c.start_on, c.last_on,
      case when c.state = 'in' then c.last_on - today + 1 end, case when c.state = 'late' then today - c.last_on end,
      c.ext, c.mute, coalesce((c.cfg->>'list')::boolean, false), coalesce((c.cfg->>'stumble')::boolean, false) and c.mode = 'online'
    from public.exam_deadline_core(p_student) c
    where role <> 'staff' or (select public.staff_scope_all()) or c.student_id = any ((select public.staff_scope_students())::uuid[]);
end $f$;

create or replace function public.exam_days_txt(n int) returns text language sql immutable set search_path to '' as $f$
  select case when n = 1 then 'يوم واحد' when n = 2 then 'يومان' when n between 3 and 10 then n || ' أيام' else n || ' يومًا' end $f$;

-- تعبئة كلمات الرسالة. للطالب اسمه الأول، ولغيره اسمه الكامل
create or replace function public.exam_deadline_fill(p_text text, p_who text, p_student uuid, p_title text, p_state text, p_last date) returns text
language plpgsql stable security definer set search_path to '' as $f$
declare r record; today date := (now() at time zone 'Asia/Riyadh')::date; t text := coalesce(p_text, ''); dl text; lf text;
begin
  select u.name nm, p.name pn, tu.name tn into r from public.students s join public.users u on u.id = s.user_id
    left join public.plan_assignments a on a.student_id = s.id and a.ended_at is null left join public.program_plans p on p.id = a.plan_id
    left join public.teachers te on te.id = s.teacher_id left join public.users tu on tu.id = te.user_id where s.id = p_student limit 1;
  dl := case when p_state in ('in', 'late', 'wait') and p_last is not null then extract(day from p_last)::int || ' ' || (array['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'])[extract(month from p_last)::int] else 'غير محدد' end;
  lf := case when p_state = 'in' and p_last = today then 'اليوم آخر يوم في المهلة' when p_state = 'in' then 'باقٍ على نهاية المهلة ' || public.exam_days_txt(p_last - today + 1)
             when p_state = 'late' then 'مضى على نهاية المهلة ' || public.exam_days_txt(today - p_last) else 'الاختبار مفتوح الآن' end;
  t := replace(t, '{الاسم}', case when p_who = 's' then split_part(coalesce(r.nm, ''), ' ', 1) else coalesce(r.nm, '') end);
  t := replace(t, '{الاختبار}', coalesce(p_title, 'الاختبار')); t := replace(t, '{الموعد}', dl); t := replace(t, '{المتبقي}', lf);
  t := replace(t, '{الخطة}', coalesce(r.pn, '')); return replace(t, '{المعلم}', coalesce(r.tn, ''));
end $f$;

-- مستلمو التنبيه: s الطالب، t معلمه، a المشرف (المشرفون وأعضاء الإدارة الذين يرون «درجات الاختبارات» في خطته)
create or replace function public.exam_deadline_users(p_who text, p_student uuid, p_plan uuid) returns setof uuid
language sql stable security definer set search_path to '' as $f$
  select s.user_id from public.students s where p_who = 's' and s.id = p_student and s.user_id is not null
  union select t.user_id from public.students s join public.teachers t on t.id = s.teacher_id where p_who = 't' and s.id = p_student and t.user_id is not null
  union select u.id from public.users u left join public.staff_access sa on sa.user_id = u.id left join public.access_roles r on r.id = sa.role_id
    where p_who = 'a' and u.is_active is not false and (u.role = 'admin' or (u.role = 'staff' and (sa.expires_on is null or sa.expires_on >= (now() at time zone 'Asia/Riyadh')::date)
      and public.staff_eff_perms(r.perms, sa.perms_extra)->>'examScores' in ('view', 'edit') and (sa.plan_ids is null or p_plan = any (sa.plan_ids))))
$f$;

create or replace function public.exam_deadline_post(p_student uuid, p_plan uuid, p_title text, p_state text, p_last date, p_who text[], p_ch text[], p_text text, p_key text, p_by uuid) returns int
language plpgsql security definer set search_path to '' as $f$
declare w text; u uuid; c text; b uuid := gen_random_uuid(); n int := 0; k int; got boolean;
begin
  foreach w in array p_who loop
    for u in select * from public.exam_deadline_users(w, p_student, p_plan) loop
      got := false;
      foreach c in array p_ch loop
        if c not in ('inbox', 'push', 'email') then continue; end if;
        insert into public.notifications (recipient_user_id, channel, kind, title, body, status, sent_at, batch_id, created_by, dedupe_key)
        values (u, c, 'exam', case when w = 's' then p_title else 'متابعة: ' || p_title end, public.exam_deadline_fill(p_text, w, p_student, p_title, p_state, p_last),
          case when c = 'inbox' then 'sent' else 'queued' end, case when c = 'inbox' then now() end, b, p_by, case when p_key is not null then p_key || ':' || u || ':' || c end)
        on conflict (dedupe_key) do nothing;
        get diagnostics k = row_count; if k > 0 then got := true; end if;
      end loop;
      if got then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $f$;

-- التحكم في طالب أو أكثر: ext (زيادة أو إنقاص أيام)، until (آخر يوم)، mute، cancel
create or replace function public.exam_deadline_set(p_items jsonb, p_action text, p_value text) returns jsonb
language plpgsql security definer set search_path to '' as $f$
declare it jsonb; sid uuid; tid uuid; c record; ne int; ok int := 0; skip int := 0; v date; base int; nm text; tgt date; i int;
begin
  if p_action not in ('ext', 'until', 'mute', 'cancel') then raise exception 'إجراء غير معروف'; end if;
  select name into nm from public.users where id = auth.uid();
  for it in select * from jsonb_array_elements(p_items) loop
    sid := (it->>'s')::uuid; tid := (it->>'t')::uuid;
    if not public.can_edit('examScores', sid) then raise exception 'ليست لديك صلاحية التعديل في «درجات الاختبارات» لهذا الطالب'; end if;
    select * into c from public.exam_deadline_core(sid) x where x.stage_id = tid;
    if not found or c.state in ('off', 'grade', 'ref') or (c.state = 'cancel' and p_action <> 'cancel') then skip := skip + 1; continue; end if;
    insert into public.exam_deadline_students (student_id, stage_id) values (sid, tid) on conflict do nothing;
    if p_action in ('ext', 'until') then
      base := (c.cfg->>'days')::int; ne := c.ext;
      if p_action = 'ext' then ne := ne + p_value::int;
      else tgt := p_value::date; if tgt < c.start_on then raise exception 'التاريخ قبل فتح الاختبار'; end if;
        if tgt > c.start_on + 365 then raise exception 'التاريخ بعيد جدًا'; end if;
        ne := 1 - base; i := 0; while public.exam_deadline_last(sid, c.plan_id, c.start_on, base + ne) < tgt and i < 370 loop ne := ne + 1; i := i + 1; end loop;
      end if;
      if base + ne < 1 then raise exception 'لا يمكن أن تقل المهلة عن يوم واحد'; end if;
      if base + ne > 400 then raise exception 'المهلة أطول من المسموح'; end if;
      update public.exam_deadline_students set ext = ne, updated_at = now(), updated_by = auth.uid() where student_id = sid and stage_id = tid;
      v := public.exam_deadline_last(sid, c.plan_id, c.start_on, base + ne);
      -- أيام التأخر التي صارت داخل المهلة لا تبقى تعثرًا
      delete from public.exam_late_days where student_id = sid and stage_id = tid and dt between c.start_on and v;
      insert into public.exam_deadline_log (student_id, stage_id, by_name, kind, detail) values (sid, tid, nm, p_action, jsonb_build_object('n', ne - c.ext, 'last', v));
    elsif p_action = 'mute' then
      update public.exam_deadline_students set mute = p_value::boolean, updated_at = now(), updated_by = auth.uid() where student_id = sid and stage_id = tid;
      insert into public.exam_deadline_log (student_id, stage_id, by_name, kind, detail) values (sid, tid, nm, 'mute', jsonb_build_object('on', p_value::boolean));
    else
      update public.exam_deadline_students set cancelled = p_value::boolean, updated_at = now(), updated_by = auth.uid() where student_id = sid and stage_id = tid;
      if p_value::boolean then delete from public.exam_late_days where student_id = sid and stage_id = tid; end if;
      insert into public.exam_deadline_log (student_id, stage_id, by_name, kind, detail) values (sid, tid, nm, 'cancel', jsonb_build_object('on', p_value::boolean));
    end if;
    ok := ok + 1;
  end loop;
  return jsonb_build_object('ok', ok, 'skip', skip);
end $f$;

-- إرسال تنبيه الآن بنص المشرف
create or replace function public.exam_deadline_send(p_items jsonb, p_text text, p_who text[], p_ch text[]) returns int
language plpgsql security definer set search_path to '' as $f$
declare it jsonb; sid uuid; tid uuid; c record; n int := 0; k int; nm text;
begin
  if coalesce(trim(p_text), '') = '' then raise exception 'اكتب نص الرسالة'; end if;
  if coalesce(cardinality(p_who), 0) = 0 or not (p_who <@ array['s', 't', 'a']) then raise exception 'اختر المستلم'; end if;
  if coalesce(cardinality(p_ch), 0) = 0 or not (p_ch <@ array['inbox', 'push', 'email']) then raise exception 'اختر طريقة الإرسال'; end if;
  select name into nm from public.users where id = auth.uid();
  for it in select * from jsonb_array_elements(p_items) loop
    sid := (it->>'s')::uuid; tid := (it->>'t')::uuid;
    if not public.can_edit('examScores', sid) then raise exception 'ليست لديك صلاحية التعديل في «درجات الاختبارات» لهذا الطالب'; end if;
    select * into c from public.exam_deadline_core(sid) x where x.stage_id = tid; if not found then continue; end if;
    k := public.exam_deadline_post(sid, c.plan_id, c.title, c.state, c.last_on, p_who, p_ch, p_text, null, auth.uid());
    if k > 0 then n := n + k; insert into public.exam_deadline_log (student_id, stage_id, by_name, kind, detail) values (sid, tid, nm, 'send', jsonb_build_object('who', p_who, 'ch', p_ch, 'tx', p_text)); end if;
  end loop;
  return n;
end $f$;

-- كل ساعة: التنبيهات المستحقة اليوم (من ساعة الإرسال)، وأيام التأخر التي تُحسب تعثرًا
create or replace function public.run_exam_deadlines(p_hour int default null) returns int
language plpgsql security definer set search_path to '' as $f$
declare c record; al jsonb; today date := (now() at time zone 'Asia/Riyadh')::date; hr int := coalesce(p_hour, extract(hour from now() at time zone 'Asia/Riyadh')::int); due date; w text; k int; n int := 0; an int;
begin
  for c in select * from public.exam_deadline_core(null) x where x.state in ('in', 'late') loop
    begin
      if c.state = 'late' and c.mode = 'online' and coalesce((c.cfg->>'stumble')::boolean, false) and today - 1 > c.last_on and today - 1 >= (c.cfg->>'stumble_since')::date
        and exists (select 1 from public.plan_timeline_core(c.student_id, c.plan_id) t where t.dt = today - 1 and t.kind = 'hold') then
        insert into public.exam_late_days (student_id, stage_id, dt) values (c.student_id, c.stage_id, today - 1) on conflict do nothing;
      end if;
      if c.mute or hr < coalesce((c.cfg->>'hour')::int, 9) then continue; end if;
      for al in select * from jsonb_array_elements(coalesce(c.cfg->'alerts', '[]')) loop
        if not coalesce((al->>'on')::boolean, false) then continue; end if;
        w := al->>'w'; an := coalesce((al->>'n')::int, 0);
        due := case w when 'open' then c.start_on when 'after' then c.start_on + an when 'before' then c.last_on - an when 'late' then c.last_on + an end;
        if due is distinct from today or due < c.start_on or (w <> 'late' and today > c.last_on) then continue; end if;
        k := public.exam_deadline_post(c.student_id, c.plan_id, c.title, c.state, c.last_on, array(select jsonb_array_elements_text(al->'who')), array(select jsonb_array_elements_text(al->'ch')), al->>'tx',
          'exdl:' || c.hold_id || ':' || (al->>'id') || ':' || due, null);
        if k > 0 then n := n + k; insert into public.exam_deadline_log (student_id, stage_id, kind, detail) values (c.student_id, c.stage_id, 'auto', jsonb_build_object('who', al->'who', 'ch', al->'ch', 'w', w, 'n', an)); end if;
      end loop;
    exception when others then raise warning 'exam_deadline %: %', c.student_id, sqlerrm;
    end;
  end loop;
  return n;
end $f$;

do $$ declare f text; begin
  foreach f in array array['exam_deadline_guard()', 'exam_deadline_last(uuid,uuid,date,int)', 'exam_deadline_core(uuid)', 'exam_deadline_fill(text,text,uuid,text,text,date)', 'exam_deadline_users(text,uuid,uuid)',
    'exam_deadline_post(uuid,uuid,text,text,date,text[],text[],text,text,uuid)', 'run_exam_deadlines(int)', 'exam_days_txt(int)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['exam_deadline_states(uuid)', 'exam_deadline_set(jsonb,text,text)', 'exam_deadline_send(jsonb,text,text[],text[])'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop;
end $$;
