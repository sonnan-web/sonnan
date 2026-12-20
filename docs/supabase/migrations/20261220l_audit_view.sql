-- المرحلة الخامسة: عرض سجل النشاط، ونطاق عضو الإدارة فيه، والتراجع للمشرف (إضافات فقط)

-- 1) القراءة: المشرف يرى كل السجل؛ عضو الإدارة بصلاحية «سجل النشاط» يرى حركات طلاب خططه فقط
--    (لا حركات الحسابات والصلاحيات ولا غيرها)، ومن أُخفيت عنه البيانات الشخصية لا يرى تعديلاتها
alter policy activity_log_read on public.activity_log using (
  coalesce(public.get_current_user_role() = 'admin', false)
  or ((select public.has_perm('audit')) and (select public.staff_active())
      and student_id is not null
      and ((select public.staff_scope_all()) or student_id = any ((select public.staff_scope_students())::uuid[]))
      and (not (select public.staff_hide()) or tbl is null or tbl not in ('student_private', 'users', 'user_profiles')))
);

-- 2) علامة التراجع على الحركة
alter table public.activity_log add column if not exists undone_at timestamptz;
alter table public.activity_log add column if not exists undone_by uuid;
create index if not exists activity_log_kind_idx on public.activity_log (kind, at desc);

-- 3) حركة التراجع نفسها تُسجَّل ومعها رقم الحركة الأصلية
do $$ declare d text; begin
  d := pg_get_functiondef('public.log_change()'::regprocedure);
  if position('student_id, plan_id, before, after)' in d) = 0 then raise exception 'anchor 1 missing in log_change'; end if;
  if position('case when tg_op = ''UPDATE'' then a when tg_op = ''INSERT'' then n end);' in d) = 0 then raise exception 'anchor 2 missing in log_change'; end if;
  if position('app.undo_of' in d) = 0 then
    d := replace(d, 'student_id, plan_id, before, after)', 'student_id, plan_id, before, after, summary)');
    d := replace(d, 'case when tg_op = ''UPDATE'' then a when tg_op = ''INSERT'' then n end);',
      'case when tg_op = ''UPDATE'' then a when tg_op = ''INSERT'' then n end,' || E'\n      ' ||
      'case when nullif(current_setting(''app.undo_of'', true), '''') is not null then ''تراجع عن الحركة #'' || current_setting(''app.undo_of'', true) end);');
    execute d;
  end if;
end $$;

-- 4) التراجع (للمشرف فقط): الحذف يُعاد، والتعديل ترجع قيمه القديمة، والإضافة تُحذف
create or replace function public.activity_undo(p_id bigint) returns text
language plpgsql security definer set search_path to '' as $$
declare l public.activity_log; pk text; key text; cur jsonb; k text; sets text := ''; n int;
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'التراجع للمشرف فقط'; end if;
  select * into l from public.activity_log where id = p_id for update;
  if l.id is null then raise exception 'الحركة غير موجودة'; end if;
  if l.kind not in ('insert', 'update', 'delete') then raise exception 'هذه الحركة لا تعديل فيها'; end if;
  if l.undone_at is not null then raise exception 'تم التراجع عن هذه الحركة من قبل'; end if;
  if l.tbl is null or to_regclass('public.' || l.tbl) is null then raise exception 'الجدول غير موجود'; end if;
  if l.tbl in ('users') then raise exception 'لا يمكن التراجع عن تعديلات الحسابات من هنا؛ عدّلها من قسمها'; end if;
  if l.kind = 'insert' and l.tbl in ('students', 'teachers', 'program_plans', 'access_roles', 'audio_rooms', 'exams', 'applications', 'plan_columns', 'plan_stages') then
    raise exception 'لا يمكن التراجع عن إضافة هذا النوع لأنه مرتبط بسجلات أخرى؛ احذفه من قسمه إن أردت';
  end if;
  select a.attname into pk from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
   where i.indrelid = ('public.' || l.tbl)::regclass and i.indisprimary limit 1;
  -- حركة التعديل تحفظ الحقول المتغيرة فقط، فالمفتاح من row_id (رقم السجل أو الطالب أو الخطة)
  key := coalesce(l.before ->> pk, l.after ->> pk, case when pk in ('id', 'student_id', 'plan_id') then l.row_id end);
  if key is null then raise exception 'تعذّر تحديد السجل'; end if;
  execute format('select to_jsonb(t) from public.%I t where %I::text = $1', l.tbl, pk) into cur using key;
  perform set_config('app.undo_of', p_id::text, true);

  if l.kind = 'delete' then
    if cur is not null then raise exception 'السجل موجود بالفعل'; end if;
    execute format('insert into public.%I overriding system value select * from jsonb_populate_record(null::public.%I, $1)', l.tbl, l.tbl) using l.before;
  elsif l.kind = 'update' then
    if cur is null then raise exception 'السجل حُذف بعد هذه الحركة'; end if;
    for k in select jsonb_object_keys(l.after) loop
      if (cur -> k) is distinct from (l.after -> k) then raise exception 'تغيّر السجل بعد هذه الحركة، فلا يمكن التراجع عنها مباشرة'; end if;
    end loop;
    for k in select jsonb_object_keys(l.before) loop
      sets := sets || case when sets = '' then '' else ', ' end || format('%I = (jsonb_populate_record(null::public.%I, $1)).%I', k, l.tbl, k);
    end loop;
    if sets = '' then raise exception 'لا تغيير للتراجع عنه'; end if;
    execute format('update public.%I set %s where %I::text = $2', l.tbl, sets, pk) using l.before, key;
  else
    if cur is null then raise exception 'السجل حُذف من قبل'; end if;
    -- تعديل الرصد يُضاف سجلًا جديدًا ويُعلَّم القديم؛ حذف الجديد يعيد القديم كما كان
    if l.tbl = 'plan_recitations' then
      update public.plan_recitations set superseded_by = null, edit_reason = null where superseded_by = key::uuid;
    end if;
    execute format('delete from public.%I where %I::text = $1', l.tbl, pk) using key;
  end if;
  get diagnostics n = row_count;
  perform set_config('app.undo_of', '', true);
  update public.activity_log set undone_at = now(), undone_by = auth.uid() where id = p_id;
  return case l.kind when 'delete' then 'أُعيد السجل المحذوف' when 'update' then 'رجعت القيم السابقة' else 'حُذف السجل المضاف' end;
end $$;
revoke all on function public.activity_undo(bigint) from public, anon;
grant execute on function public.activity_undo(bigint) to authenticated, service_role;
