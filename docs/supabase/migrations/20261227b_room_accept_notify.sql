-- إشعارات تغيير فترة التسميع وقبول التسجيل
-- • notify_room_move: عند انتقال طالب بين الفترات يصل إشعار في الحساب (وعلى الجوال) للمعلم الجديد والمعلم السابق، وللطالب إذا كان التغيير مباشرًا من الإدارة
-- • move_students_room: نقل الطلاب من نافذة «طلاب الفترة» في خطوة واحدة مع الإشعارات (بدل الحذف والإضافة المنفصلين)
-- • admission_notify: إشعار القبول للطالب بما يختاره المشرف (في حسابه، و/أو بالبريد)
-- • قبول التسجيل واعتماد طلب الفترة يبلّغان المعلمين أيضًا
-- إضافة فقط: الدوال القائمة تُعدَّل بمواضع محددة ويتوقف الترحيل إن غاب أي موضع

create or replace function public.notify_room_move(p_student uuid, p_from uuid, p_to uuid, p_notify_student boolean, p_by uuid default null)
returns void language plpgsql security definer set search_path to '' as $$
declare nm text; su uuid; fr public.audio_rooms; tr public.audio_rooms; t record; ch text; k text := txid_current()::text; tm text; ttl text; bdy text;
begin
  if p_from is not distinct from p_to then return; end if;
  select u.name, u.id into nm, su from public.students s join public.users u on u.id = s.user_id where s.id = p_student;
  if su is null then return; end if;
  if p_from is not null then select * into fr from public.audio_rooms where id = p_from; end if;
  if p_to is not null then select * into tr from public.audio_rooms where id = p_to; end if;
  tm := case when tr.id is not null then coalesce(' من ' || to_char(tr.start_time, 'HH24:MI') || ' إلى ' || to_char(tr.end_time, 'HH24:MI') || ' بتوقيت مكة', '') end;
  -- المعلم الجديد
  if tr.id is not null then
    for t in select distinct te.user_id from public.room_assignments ra join public.teachers te on te.id = ra.assignee_id
        where ra.room_id = tr.id and ra.assignee_type = 'teacher' and te.user_id is not null and not coalesce(te.is_archived, false) loop
      foreach ch in array array['inbox', 'push'] loop
        insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, created_by, dedupe_key)
        values (t.user_id, ch, 'room_change', 'طالب جديد في فترتك',
          'انضم إلى فترة «' || tr.name || '» الطالب: ' || nm || case when fr.id is not null then ' (منتقلًا من «' || fr.name || '»)' else '' end || '.',
          'teacher.html#rooms', case when ch = 'inbox' then 'sent' else 'queued' end, case when ch = 'inbox' then now() end, p_by,
          'rmv:' || k || ':' || p_student || ':in:' || t.user_id || ':' || ch) on conflict (dedupe_key) do nothing;
      end loop;
    end loop;
  end if;
  -- المعلم السابق (إن لم يكن معلمًا في الفترة الجديدة أيضًا)
  if fr.id is not null then
    for t in select distinct te.user_id from public.room_assignments ra join public.teachers te on te.id = ra.assignee_id
        where ra.room_id = fr.id and ra.assignee_type = 'teacher' and te.user_id is not null and not coalesce(te.is_archived, false)
          and not exists (select 1 from public.room_assignments r2 where r2.room_id = tr.id and r2.assignee_type = 'teacher' and r2.assignee_id = ra.assignee_id) loop
      foreach ch in array array['inbox', 'push'] loop
        insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, created_by, dedupe_key)
        values (t.user_id, ch, 'room_change', 'انتقل طالب من فترتك',
          case when tr.id is not null then 'انتقل الطالب ' || nm || ' من فترة «' || fr.name || '» إلى فترة «' || tr.name || '».'
               else 'لم يعد الطالب ' || nm || ' في فترة «' || fr.name || '».' end,
          'teacher.html#rooms', case when ch = 'inbox' then 'sent' else 'queued' end, case when ch = 'inbox' then now() end, p_by,
          'rmv:' || k || ':' || p_student || ':out:' || t.user_id || ':' || ch) on conflict (dedupe_key) do nothing;
      end loop;
    end loop;
  end if;
  -- الطالب (التغيير المباشر من الإدارة)
  if p_notify_student then
    ttl := case when tr.id is not null then 'تغيّرت فترة التسميع' else 'أُلغي إسنادك لفترة التسميع' end;
    bdy := case when tr.id is not null then 'فترتك الآن: «' || tr.name || '»' || coalesce(tm, '') || '.' || case when fr.id is not null then ' (كانت «' || fr.name || '»)' else '' end
                else 'لم تعد مسندًا إلى فترة «' || fr.name || '». تتواصل معك الإدارة لتحديد فترتك.' end;
    foreach ch in array array['inbox', 'push'] loop
      insert into public.notifications (recipient_user_id, channel, kind, title, body, status, sent_at, created_by, dedupe_key)
      values (su, ch, 'room_change', ttl, bdy, case when ch = 'inbox' then 'sent' else 'queued' end, case when ch = 'inbox' then now() end, p_by,
        'rmv:' || k || ':' || p_student || ':stu:' || ch) on conflict (dedupe_key) do nothing;
    end loop;
  end if;
end $$;
revoke all on function public.notify_room_move(uuid, uuid, uuid, boolean, uuid) from public, anon, authenticated;

-- نقل الطلاب من نافذة «طلاب الفترة»: p_add يُنقلون إلى الفترة، p_remove يُزالون منها
create or replace function public.move_students_room(p_room uuid, p_add uuid[], p_remove uuid[])
returns jsonb language plpgsql security definer set search_path to '' as $$
declare sid uuid; old uuid; na int := 0; nr int := 0;
begin
  foreach sid in array coalesce(p_add, '{}') || coalesce(p_remove, '{}') loop
    if not (public.can_edit('students', sid) or public.can_edit('rooms', sid)) then raise exception 'ليس لك صلاحية تعديل فترات الطلاب'; end if;
  end loop;
  foreach sid in array coalesce(p_add, '{}') loop
    select ra.room_id into old from public.room_assignments ra where ra.assignee_type = 'student' and ra.assignee_id = sid limit 1;
    if old is not distinct from p_room then continue; end if;
    delete from public.room_assignments where assignee_type = 'student' and assignee_id = sid;
    insert into public.room_assignments (room_id, assignee_type, assignee_id) values (p_room, 'student', sid);
    perform public.notify_room_move(sid, old, p_room, true, auth.uid()); na := na + 1;
  end loop;
  foreach sid in array coalesce(p_remove, '{}') loop
    if not exists (select 1 from public.room_assignments where assignee_type = 'student' and assignee_id = sid and room_id = p_room) then continue; end if;
    delete from public.room_assignments where assignee_type = 'student' and assignee_id = sid and room_id = p_room;
    perform public.notify_room_move(sid, p_room, null, true, auth.uid()); nr := nr + 1;
  end loop;
  return jsonb_build_object('added', na, 'removed', nr);
end $$;
revoke all on function public.move_students_room(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.move_students_room(uuid, uuid[], uuid[]) to authenticated;

-- إشعار القبول للطالب: في حسابه (وعلى جواله إن فعّل الإشعارات) و/أو بالبريد
create or replace function public.admission_notify(p_app uuid, p_inbox boolean, p_email boolean, p_title text, p_body text, p_link text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare ap public.applications; ch text; n int := 0; chans text[] := '{}';
begin
  select * into ap from public.applications where id = p_app;
  if ap.id is null then raise exception 'الطلب غير موجود'; end if;
  if not public.can_edit('apps', null, ap.plan_id) then raise exception 'للمشرف فقط'; end if;
  if ap.status <> 'accepted' or ap.user_id is null then raise exception 'الطلب لم يُقبل بعد'; end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null or nullif(btrim(coalesce(p_body, '')), '') is null then raise exception 'نص الإشعار فارغ'; end if;
  if p_inbox then chans := chans || array['inbox', 'push']; end if;
  if p_email then chans := chans || array['email']; end if;
  foreach ch in array chans loop
    insert into public.notifications (recipient_user_id, channel, kind, title, body, link, status, sent_at, created_by, dedupe_key)
    values (ap.user_id, ch, 'admission', left(p_title, 200), left(p_body, 2000), p_link, case when ch = 'inbox' then 'sent' else 'queued' end,
      case when ch = 'inbox' then now() end, auth.uid(), 'accept:' || ap.id || ':' || ch) on conflict (dedupe_key) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('sent', n);
end $$;
revoke all on function public.admission_notify(uuid, boolean, boolean, text, text, text) from public, anon;
grant execute on function public.admission_notify(uuid, boolean, boolean, text, text, text) to authenticated;

do $mig$
declare d text; a text; b text;
begin
  -- قبول التسجيل: يُبلَّغ معلم الفترة بالطالب الجديد
  d := pg_get_functiondef('public.admission_accept_core(uuid,uuid,uuid,date,uuid)'::regprocedure);
  a := 'insert into public.room_assignments (room_id, assignee_type, assignee_id) values (p_room, ''student'', v_sid);';
  b := a || E'\n    perform public.notify_room_move(v_sid, null, p_room, false, p_by);';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'accept anchor'; end if;
  execute replace(d, a, b);

  -- اعتماد طلب الفترة: يُبلَّغ المعلم الجديد والسابق (الطالب يصله إشعار الاعتماد أصلًا)
  d := pg_get_functiondef('public.decide_room_request(uuid,boolean,text)'::regprocedure);
  a := 'delete from public.room_assignments where assignee_type = ''student'' and assignee_id = q.student_id;';
  b := 'perform public.notify_room_move(q.student_id, (select ra.room_id from public.room_assignments ra where ra.assignee_type = ''student'' and ra.assignee_id = q.student_id limit 1), q.to_room_id, false, auth.uid());'
       || E'\n    ' || a;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'decide anchor'; end if;
  execute replace(d, a, b);
end $mig$;
