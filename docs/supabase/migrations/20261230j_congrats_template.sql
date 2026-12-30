-- نموذج التهنئة المعتمد: التاريخ وصيغة النص مع كل بطاقة، وإصدار بطاقة يدوية للمشرف المخوّل
do $m$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.congrat_add'::regproc);
  a := 'coalesce(p_data->>''name'', u.name), pn, p_data - ''name'') on conflict do nothing;';
  b := 'coalesce(p_data->>''name'', u.name), pn, (p_data - ''name'') || jsonb_build_object(''gender'', public.cert_gender(p_student), ''custom'', nullif(btrim(pc.congrats->p_occ->>''text''), '''') is not null,
      ''date'', coalesce((select c.done_on from public.certificates c where c.id::text = p_data->>''cert''), (now() at time zone ''Asia/Riyadh'')::date))) on conflict do nothing;';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor congrat_add'; end if;
  execute replace(d, a, b);
end $m$;

-- «other»: بطاقة أصدرها المشرف بيده
alter table public.congrats drop constraint if exists congrats_occasion_check;
alter table public.congrats add constraint congrats_occasion_check check (occasion in ('graduate', 'stage', 'half', 'top', 'other'));

-- إصدار بطاقة يدوية (p_id فارغ) أو تعديل بطاقة صدرت. لا تتغير حال الطالب ولا خطته
create or replace function public.congrat_save(p_id uuid, p_student uuid, p_name text, p_data jsonb)
returns uuid language plpgsql security definer set search_path to '' as $f$
declare g public.congrats; v_plan uuid; v_title text; v_id uuid; v_uid uuid; nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); v jsonb;
begin
  if p_id is not null then select * into g from public.congrats where id = p_id; if g.id is null then raise exception 'البطاقة غير موجودة'; end if; p_student := g.student_id; end if;
  if p_student is null or not public.can_edit('certs', p_student) then raise exception 'ليست لديك صلاحية لهذا الإجراء'; end if;
  if nm = '' or length(nm) > 120 then raise exception 'اكتب اسم الطالب'; end if;
  if btrim(coalesce(p_data->>'ach', '')) = '' or length(p_data->>'ach') > 120 or length(coalesce(p_data->>'lead', '')) > 80 or length(coalesce(p_data->>'msg', '')) > 400 then raise exception 'راجع سطر الإنجاز والنص'; end if;
  v := jsonb_build_object('ach', btrim(p_data->>'ach'), 'lead', btrim(coalesce(p_data->>'lead', '')), 'gender', case when p_data->>'gender' = 'f' then 'f' else 'm' end,
    'date', coalesce(nullif(p_data->>'date', '')::date, (now() at time zone 'Asia/Riyadh')::date), 'custom', nullif(btrim(p_data->>'msg'), '') is not null, 'by', auth.uid());
  if p_id is not null then
    update public.congrats set name = nm, data = data || v, msg = case when (v->>'custom')::boolean then btrim(p_data->>'msg') else msg end where id = p_id;
    return p_id;
  end if;
  select plan_id into v_plan from public.plan_assignments where student_id = p_student order by (ended_at is null) desc, start_date desc limit 1;
  if v_plan is null then raise exception 'لم تُسند لهذا الطالب خطة من قبل'; end if;
  select name into v_title from public.program_plans where id = v_plan;
  insert into public.congrats (student_id, plan_id, occasion, ref, label, msg, name, title, data)
    values (p_student, v_plan, 'other', gen_random_uuid()::text, btrim(p_data->>'ach'), nullif(btrim(coalesce(p_data->>'msg', '')), ''), nm, v_title, v) returning id into v_id;
  select user_id into v_uid from public.students where id = p_student;
  perform public.cert_post(v_uid, 'تهنئة لك', 'أصدرت لك الإدارة بطاقة تهنئة. افتح «إنجازاتي» في صفحتك لعرضها وتحميلها.', 'cong:' || v_id, true, 'student.html#certs');
  return v_id;
end $f$;
-- سحب بطاقة من صفحة الطالب: تُخفى ولا تُحذف
create or replace function public.congrat_hide(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $f$
declare s uuid := (select student_id from public.congrats where id = p_id);
begin
  if s is null or not public.can_edit('certs', s) then raise exception 'ليست لديك صلاحية لهذا الإجراء'; end if;
  update public.congrats set hidden = true where id = p_id;
end $f$;
revoke all on function public.congrat_save(uuid, uuid, text, jsonb), public.congrat_hide(uuid) from public, anon;
grant execute on function public.congrat_save(uuid, uuid, text, jsonb), public.congrat_hide(uuid) to authenticated;
