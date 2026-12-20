-- قبول طلب تسجيل لبريد طالب سابق: يُقبل في حسابه القديم إن لم تكن له خطة نشطة
-- (تُحدَّث بياناته من الطلب، ويعود منتظمًا، وتبقى كلمة مروره وسجل خططه السابقة)
-- وإن كانت له خطة نشطة يُمنع القبول برسالة تذكر خطته
do $mig$
declare d text := pg_get_functiondef('public.admission_accept_core(uuid,uuid,uuid,date,uuid)'::regprocedure);
  a1 text := $a$    if exists (select 1 from public.students where user_id = v_uid) then raise exception 'هذا البريد مسجل لطالب موجود'; end if;
  end if;
  v_uid := public.admin_create_account_core(ap.email, ap.name, 'student', md5(random()::text || clock_timestamp()::text));$a$;
  b1 text := $b$    -- طالب سابق: يُقبل في حسابه القديم إن لم تكن له خطة نشطة
    select id into v_sid from public.students where user_id = v_uid;
    if v_sid is not null then
      select pp.name into v_room from public.plan_assignments pa join public.program_plans pp on pp.id = pa.plan_id where pa.student_id = v_sid and pa.ended_at is null limit 1;
      if v_room is not null then raise exception 'هذا البريد لطالب مسجّل حاليًا في خطة «%»، فأنهِ خطته من ملفه أولًا ثم اقبل الطلب', v_room; end if;
    end if;
  end if;
  if v_sid is null then
    v_uid := public.admin_create_account_core(ap.email, ap.name, 'student', md5(random()::text || clock_timestamp()::text));
  end if;$b$;
  a2 text := $a$  insert into public.students (user_id, phone, gender, nationality, residence, birth_date, education, quran_parts, app_status, notes, program_id, status, teacher_id)
  values (v_uid, ap.phone, ap.gender, ap.nationality, ap.residence, ap.birth_date, ap.education, ap.quran_parts, 'مقبول', null, v_prog, 'active', p_teacher)
  returning id into v_sid;$a$;
  b2 text := $b$  if v_sid is null then
  insert into public.students (user_id, phone, gender, nationality, residence, birth_date, education, quran_parts, app_status, notes, program_id, status, teacher_id)
  values (v_uid, ap.phone, ap.gender, ap.nationality, ap.residence, ap.birth_date, ap.education, ap.quran_parts, 'مقبول', null, v_prog, 'active', p_teacher)
  returning id into v_sid;
  else
    -- حسابه القديم: تُحدَّث بياناته من الطلب، ويعود منتظمًا، وتبقى كلمة مروره وسجل خططه السابقة
    update public.students set phone = ap.phone, gender = coalesce(ap.gender, gender), nationality = coalesce(ap.nationality, nationality),
      residence = coalesce(ap.residence, residence), birth_date = coalesce(ap.birth_date, birth_date), education = coalesce(ap.education, education),
      quran_parts = coalesce(ap.quran_parts, quran_parts), app_status = 'مقبول', program_id = v_prog, status = 'active', teacher_id = p_teacher, join_date = v_start,
      notes = concat_ws(E'\n', notes, 'اشتراك جديد من ' || to_char(v_start, 'YYYY-MM-DD') || ' بقبول طلب التسجيل ' || coalesce(ap.code::text, ''))
    where id = v_sid;
    update public.users set name = ap.name, is_active = true where id = v_uid;
    update auth.users set banned_until = null where id = v_uid;
    delete from public.application_secrets where app_id = ap.id;
    v_room := null;
  end if;$b$;
begin
  if position(a1 in d) = 0 then raise exception 'anchor1 missing'; end if;
  if position(a2 in d) = 0 then raise exception 'anchor2 missing'; end if;
  d := replace(replace(d, a1, b1), a2, b2);
  execute d;
end $mig$;
