-- استئذان الطالب عن التنفيذ (منفصل عن استئذان المعلم عن التسميع)
-- • يظهر في الخطط التي «التنفيذ يُحسب» فيها، وله حد في كل مدة من نظام الانضباط: discipline_rules.exec_leave_max
-- • يرفعه الطالب لليوم نفسه فقط من صفحته، بلا اعتماد، ويلغيه في اليوم نفسه
-- • ما علّمه في يوم الاستئذان لا يُحسب: يُنقل إلى السجل (voided) ويرجع إن ألغى الاستئذان في اليوم نفسه
-- • «مستأذن» من المعلم يعفي من التسميع فقط، والتنفيذ يعفى باستئذان الطالب
-- • يوم استئذان التنفيذ لا يدخل في نسبة التنفيذ (لا له ولا عليه)
-- إضافة فقط: الدوال القائمة تُعدَّل بمواضع محددة، ويتوقف الترحيل إن غاب أي موضع

create table if not exists public.exec_leaves (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  plan_id uuid not null references public.program_plans(id) on delete cascade,
  leave_date date not null,
  voided jsonb not null default '[]',
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  cancelled_at timestamptz,
  cancelled_by uuid);
create unique index if not exists exec_leaves_one_per_day on public.exec_leaves (student_id, leave_date) where cancelled_at is null;
create index if not exists exec_leaves_student_date on public.exec_leaves (student_id, leave_date);
alter table public.exec_leaves enable row level security;
revoke all on public.exec_leaves from anon;
create policy exec_leaves_admin on public.exec_leaves for select to authenticated using ((select public.get_current_user_role()) = 'admin');
create policy exec_leaves_student on public.exec_leaves for select to authenticated using (student_id = (select public.get_student_id_for_current_user()));
create policy exec_leaves_teacher on public.exec_leaves for select to authenticated using ((select public.is_teacher()));
create policy exec_leaves_staff on public.exec_leaves for select to authenticated using ((select public.staff_active()) and ((select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[])));

-- حالة استئذان التنفيذ للطالب اليوم: الرصيد والمستهلك وهل عليه تنفيذ اليوم
create or replace function public.exec_leave_info(p_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare rl text := public.get_current_user_role(); sid uuid; a record; today date := (now() at time zone 'Asia/Riyadh')::date;
  mx int; k text; used int; tid uuid; why text;
begin
  if rl = 'student' then sid := public.get_student_id_for_current_user();
  elsif rl in ('admin', 'teacher') or (rl = 'staff' and public.staff_active()) then sid := p_student;
  else return null; end if;
  if sid is null then return null; end if;
  select pa.plan_id, pa.start_date, p.student_execution, p.discipline_rules r, p.workdays into a
    from public.plan_assignments pa join public.program_plans p on p.id = pa.plan_id
    where pa.student_id = sid and pa.ended_at is null order by pa.start_date desc limit 1;
  if a.plan_id is null or a.student_execution <> 'counts' then return jsonb_build_object('enabled', false); end if;
  mx := case when coalesce(a.r->>'exec_leave_max', '') ~ '^[0-9]+$' then (a.r->>'exec_leave_max')::int end;
  if coalesce(mx, 0) <= 0 then return jsonb_build_object('enabled', false); end if;
  k := public.disc_period_key(a.r, a.start_date, today);
  select count(*) into used from public.exec_leaves e where e.student_id = sid and e.plan_id = a.plan_id and e.cancelled_at is null
    and e.leave_date >= a.start_date and public.disc_period_key(a.r, a.start_date, e.leave_date) = k;
  select e.id into tid from public.exec_leaves e where e.student_id = sid and e.leave_date = today and e.cancelled_at is null;
  why := case
    when today < a.start_date then 'not_started'
    when not (extract(dow from today)::int = any (a.workdays)) then 'not_workday'
    when exists (select 1 from public.holidays h where (h.plan_id is null or h.plan_id = a.plan_id) and (h.student_ids is null or sid = any (h.student_ids)) and today between h.date_from and h.date_to) then 'holiday'
    when exists (select 1 from public.leave_requests l where l.student_id = sid and l.status = 'approved' and today between l.date_from and l.date_to) then 'vacation'
    when exists (select 1 from public.stage_holds h where h.student_id = sid and today >= h.hold_from and (h.hold_to is null or today < h.hold_to)) then 'hold'
    end;
  return jsonb_build_object('enabled', true, 'max', mx, 'used', used, 'remaining', greatest(0, mx - used), 'today', tid is not null,
    'duty', why is null, 'why', why, 'period', coalesce(a.r->>'period', 'month'));
end $$;

-- الطالب يستأذن عن تنفيذ اليوم
create or replace function public.exec_leave_take()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare sid uuid := public.get_student_id_for_current_user(); info jsonb; today date := (now() at time zone 'Asia/Riyadh')::date; pid uuid; v jsonb;
begin
  if public.get_current_user_role() is distinct from 'student' or sid is null then raise exception 'الاستئذان عن التنفيذ من صفحة الطالب فقط'; end if;
  perform pg_advisory_xact_lock(hashtext('exec_leave:' || sid::text));
  info := public.exec_leave_info(null);
  if not coalesce((info->>'enabled')::boolean, false) then raise exception 'لا يوجد استئذان عن التنفيذ في خطتك'; end if;
  if (info->>'today')::boolean then return info; end if;
  if not (info->>'duty')::boolean then raise exception 'ليس عليك تنفيذ اليوم'; end if;
  if (info->>'remaining')::int <= 0 then raise exception 'نفد رصيدك من الاستئذان خلال الفترة المحددة في الخطة'; end if;
  select pa.plan_id into pid from public.plan_assignments pa where pa.student_id = sid and pa.ended_at is null order by pa.start_date desc limit 1;
  -- ما علّمه اليوم لا يُحسب: يُحفظ في سجل الاستئذان ليرجع إن ألغاه اليوم
  select coalesce(jsonb_agg(to_jsonb(pp)), '[]') into v from public.plan_progress pp where pp.student_id = sid and (pp.done_at at time zone 'Asia/Riyadh')::date = today;
  delete from public.plan_progress pp where pp.student_id = sid and (pp.done_at at time zone 'Asia/Riyadh')::date = today;
  insert into public.exec_leaves (student_id, plan_id, leave_date, voided) values (sid, pid, today, v);
  perform public.refresh_student_cache(sid);
  return public.exec_leave_info(null);
end $$;

-- الطالب يلغي استئذان اليوم فيرجع ما كان علّمه
create or replace function public.exec_leave_cancel()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare sid uuid := public.get_student_id_for_current_user(); today date := (now() at time zone 'Asia/Riyadh')::date; e record;
begin
  if public.get_current_user_role() is distinct from 'student' or sid is null then raise exception 'إلغاء الاستئذان من صفحة الطالب فقط'; end if;
  perform pg_advisory_xact_lock(hashtext('exec_leave:' || sid::text));
  select * into e from public.exec_leaves x where x.student_id = sid and x.leave_date = today and x.cancelled_at is null for update;
  if e.id is null then raise exception 'لا يوجد استئذان اليوم لإلغائه'; end if;
  update public.exec_leaves set cancelled_at = now(), cancelled_by = auth.uid() where id = e.id;
  insert into public.plan_progress select * from jsonb_populate_recordset(null::public.plan_progress, e.voided) on conflict do nothing;
  perform public.refresh_student_cache(sid);
  return public.exec_leave_info(null);
end $$;

-- لا يُسجَّل إنجاز في يوم استئذان التنفيذ
create or replace function public.exec_leave_block()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from public.exec_leaves e where e.student_id = new.student_id and e.cancelled_at is null
      and e.leave_date = (coalesce(new.done_at, now()) at time zone 'Asia/Riyadh')::date) then
    raise exception 'الطالب مستأذن اليوم عن التنفيذ. يُلغى الاستئذان أولًا ثم يُسجَّل الإنجاز';
  end if;
  return new;
end $$;
drop trigger if exists exec_leave_block on public.plan_progress;
create trigger exec_leave_block before insert or update on public.plan_progress for each row execute function public.exec_leave_block();

revoke all on function public.exec_leave_info(uuid), public.exec_leave_take(), public.exec_leave_cancel() from public, anon;
grant execute on function public.exec_leave_info(uuid), public.exec_leave_take(), public.exec_leave_cancel() to authenticated;
revoke all on function public.exec_leave_block() from public, anon, authenticated;

-- تعديل الدوال القائمة بمواضع محددة
do $mig$
declare d text;
  procedure_rep text[];
begin
  -- 1) مسار الأيام: يوم استئذان التنفيذ بلا واجب تسميع يتوقف فيه المؤشر (xleave)
  d := pg_get_functiondef('public.plan_timeline_compute_u(uuid,uuid)'::regprocedure);
  foreach procedure_rep slice 1 in array array[
    array[E'case when p.pointer_mode = ''separate'' then ''separate'' else p.progress_by end pb\n      from public.students s',
          E'case when p.pointer_mode = ''separate'' then ''separate'' else p.progress_by end pb, p.recitation_mode rm, coalesce(p.recitation_days, ''{}'') rdays, p.student_execution sx\n      from public.students s'],
    array['hz date; hp int; hcur date; hn int; tsk jsonb; vl jsonb[];', 'hz date; hp int; hcur date; hn int; tsk jsonb; vl jsonb[]; xl date[];'],
    array['into lv from public.leave_requests l where l.student_id = a.sid and l.status = ''approved'';',
          E'into lv from public.leave_requests l where l.student_id = a.sid and l.status = ''approved'';\n    select coalesce(array_agg(e.leave_date), ''{}'') into xl from public.exec_leaves e where e.student_id = a.sid and e.plan_id = a.pid and e.cancelled_at is null and a.sx = ''counts''\n      and not (a.rm = ''daily'' or (a.rm = ''days'' and extract(dow from e.leave_date)::int = any (a.rdays)));'],
    array['or (d = any(exc) and dayrecs is null)) then hn := hn + 1; end if;', 'or (d = any(exc) and dayrecs is null) or d = any(xl)) then hn := hn + 1; end if;'],
    array[E'        elsif hz is not null then\n          student_id := a.sid; plan_id := a.pid; dt := d; day_n := least(k0, nd); adv := 0; cov0 := c0; cov1 := c; kind := ''pretask'';',
          E'        elsif d = any(xl) then\n          student_id := a.sid; plan_id := a.pid; dt := d; day_n := least(k0, nd); adv := 0; cov0 := c0; cov1 := c; kind := ''xleave''; stumble := false; has_main := k0 <= nd and hm[k0];\n          t_day_n := least(kt0, nd); t_adv := kt - kt0; t_cov0 := ct0; t_cov1 := ct; return next;\n        elsif hz is not null then\n          student_id := a.sid; plan_id := a.pid; dt := d; day_n := least(k0, nd); adv := 0; cov0 := c0; cov1 := c; kind := ''pretask'';']
  ] loop
    if (length(d) - length(replace(d, procedure_rep[1], ''))) / length(procedure_rep[1]) <> 1 then raise exception 'timeline anchor: %', left(procedure_rep[1], 60); end if;
    d := replace(d, procedure_rep[1], procedure_rep[2]);
  end loop;
  execute d;

  -- 2) التعثر: استئذان المعلم للتسميع فقط، والتنفيذ يعفى باستئذان الطالب ضمن حده
  d := pg_get_functiondef('public.track_stumbles_core(uuid,uuid)'::regprocedure);
  foreach procedure_rep slice 1 in array array[
    array['lmax from public.program_plans p),',
          E'lmax,\n           case when coalesce(p.discipline_rules->>''exec_leave_max'', '''') ~ ''^[0-9]+$'' then (p.discipline_rules->>''exec_leave_max'')::int end xmax from public.program_plans p),'],
    array['pl.lmax, st.start_date', 'pl.lmax, pl.xmax, st.start_date'],
    array['  over as (select * from lv where lv.lmax is not null and lv.rn > lv.lmax),',
          E'  over as (select * from lv where lv.lmax is not null and lv.rn > lv.lmax),\n  xl as (select e.student_id, e.leave_date dt from public.exec_leaves e where e.cancelled_at is null),\n  xlv as (select w.student_id, w.dt, w.xmax, row_number() over (partition by w.student_id, public.disc_period_key(w.r, w.start_date, w.dt) order by w.dt) rn\n          from w join xl on xl.student_id = w.student_id and xl.dt = w.dt),\n  xover as (select * from xlv where xlv.xmax is not null and xlv.rn > xlv.xmax),'],
    array[E'    (w.kind = ''work'' and not exists (select 1 from public.plan_progress pp where pp.student_id = w.student_id and (pp.done_at at time zone ''Asia/Riyadh'')::date = w.dt))\n    or exists (select 1 from over o where o.student_id = w.student_id and o.dt = w.dt))',
          E'    (w.kind in (''work'', ''leave'') and not exists (select 1 from public.plan_progress pp where pp.student_id = w.student_id and (pp.done_at at time zone ''Asia/Riyadh'')::date = w.dt)\n       and not exists (select 1 from xl where xl.student_id = w.student_id and xl.dt = w.dt))\n    or exists (select 1 from xover o where o.student_id = w.student_id and o.dt = w.dt))']
  ] loop
    if (length(d) - length(replace(d, procedure_rep[1], ''))) / length(procedure_rep[1]) <> 1 then raise exception 'stumbles anchor: %', left(procedure_rep[1], 60); end if;
    d := replace(d, procedure_rep[1], procedure_rep[2]);
  end loop;
  execute d;

  -- 3) حالة اليوم: يوم استئذان التنفيذ «مستأذن»
  d := pg_get_functiondef('public.day_states_core(uuid,uuid)'::regprocedure);
  procedure_rep := array[E'         when x.kind = ''leave'' then case',
    E'         when x.kind = ''xleave'' then case when exists (select 1 from ts where ts.student_id = x.student_id and ts.dt = x.dt) then ''stumble'' else ''leave'' end\n         when x.kind = ''leave'' then case'];
  if (length(d) - length(replace(d, procedure_rep[1], ''))) / length(procedure_rep[1]) <> 1 then raise exception 'day_states anchor'; end if;
  execute replace(d, procedure_rep[1], procedure_rep[2]);

  -- 4) الالتزام: يوم استئذان المعلم يُحسب فيه نصيب الطالب، ويوم استئذان الطالب يُحسب فيه نصيب المعلم (للخطط التي التنفيذ فيها يُحسب)
  d := pg_get_functiondef('public.plan_metrics_compute(uuid,date,date,uuid)'::regprocedure);
  foreach procedure_rep slice 1 in array array[
    array['win as (select tl.* from tl, today where tl.kind = ''work'' and tl.dt < today.t',
          'win as (select tl.* from tl, today where (tl.kind = ''work'' or (tl.kind = ''leave'' and exists (select 1 from public.program_plans p2 where p2.id = tl.plan_id and p2.student_execution = ''counts'') and not exists (select 1 from public.exec_leaves e where e.student_id = tl.student_id and e.leave_date = tl.dt and e.cancelled_at is null))) and tl.dt < today.t'],
    array['pd as (select win.student_id sid, win.dt, d.id day_id, d.vals, par.pid, par.sw, par.tw',
          E'pd as (select win.student_id sid, win.dt, d.id day_id, d.vals, par.pid,\n    case when win.kind = ''leave'' then 1 when exists (select 1 from public.exec_leaves e where e.student_id = win.student_id and e.leave_date = win.dt and e.cancelled_at is null) then 0 else par.sw end sw,\n    case when win.kind = ''leave'' then 0 when exists (select 1 from public.exec_leaves e where e.student_id = win.student_id and e.leave_date = win.dt and e.cancelled_at is null) then 1 else par.tw end tw']
  ] loop
    if (length(d) - length(replace(d, procedure_rep[1], ''))) / length(procedure_rep[1]) <> 1 then raise exception 'metrics anchor: %', left(procedure_rep[1], 60); end if;
    d := replace(d, procedure_rep[1], procedure_rep[2]);
  end loop;
  execute d;

  d := pg_get_functiondef('public.plan_metrics_split_core(uuid,date,date)'::regprocedure);
  foreach procedure_rep slice 1 in array array[
    array['win as (select tl.* from tl, today where tl.kind = ''work'' and tl.dt < today.t',
          'win as (select tl.* from tl, today where (tl.kind = ''work'' or (tl.kind = ''leave'' and exists (select 1 from public.program_plans p2 where p2.id = tl.plan_id and p2.student_execution = ''counts'') and not exists (select 1 from public.exec_leaves e where e.student_id = tl.student_id and e.leave_date = tl.dt and e.cancelled_at is null))) and tl.dt < today.t'],
    array['pd as (select win.student_id sid, win.dt, d.id day_id, d.vals, st.pid',
          'pd as (select win.student_id sid, win.dt, d.id day_id, d.vals, st.pid, win.kind, exists (select 1 from public.exec_leaves e where e.student_id = win.student_id and e.leave_date = win.dt and e.cancelled_at is null) xl'],
    array['req as (select pd.sid, pd.dt, tk.weight, tk.executor,', 'req as (select pd.sid, pd.dt, pd.kind, pd.xl, tk.weight, tk.executor,'],
    array['tdone dn from req where executor in (''teacher'', ''both'')', 'tdone dn from req where executor in (''teacher'', ''both'') and kind <> ''leave'''],
    array['sdone from req where executor in (''student'', ''both''))', 'sdone from req where executor in (''student'', ''both'') and not xl)']
  ] loop
    if (length(d) - length(replace(d, procedure_rep[1], ''))) / length(procedure_rep[1]) <> 1 then raise exception 'split anchor: %', left(procedure_rep[1], 60); end if;
    d := replace(d, procedure_rep[1], procedure_rep[2]);
  end loop;
  execute d;
end $mig$;
