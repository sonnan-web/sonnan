-- عدّ المقاعد بقاعدة واحدة في التسجيل وصفحة الطالب:
-- السعة − الطلاب المسندون (غير المؤرشفين، ومنهم المتوقفون مؤقتًا) − طلبات الفترة المعلّقة − طلبات التسجيل قيد المراجعة
create or replace function public.room_seats_left(p_room uuid, p_except uuid default null)
returns integer language sql stable security definer set search_path = '' as $$
  select case when r.capacity is null then null else
    r.capacity
    - (select count(*) from public.room_assignments ra join public.students s on s.id = ra.assignee_id
        where ra.room_id = r.id and ra.assignee_type = 'student' and not coalesce(s.is_archived, false))::int
    - (select count(*) from public.room_requests q where q.to_room_id = r.id and q.status = 'pending' and q.id is distinct from p_except)::int
    - (select count(*) from public.applications ap where ap.room_id = r.id and ap.status = 'new' and ap.id is distinct from p_except)::int
  end
  from public.audio_rooms r where r.id = p_room
$$;

create or replace function public.admission_room_left(p_room uuid, p_except uuid default null)
returns integer language sql stable security definer set search_path = '' as $$
  select public.room_seats_left(p_room, p_except)
$$;

-- القبول يتحقق من المقعد بالقاعدة نفسها (يُستثنى الطلب نفسه لأنه يحجز مقعده)
do $$
declare d text := pg_get_functiondef('public.admission_accept(uuid, uuid, uuid, date)'::regprocedure);
  o text := $o$    select count(*) into v_used from public.room_assignments where room_id = p_room and assignee_type = 'student';
    if v_cap is not null and v_used >= v_cap then raise exception 'اكتملت سعة الفترة «%»', v_room; end if;$o$;
  n text := $n$    if v_cap is not null and public.room_seats_left(p_room, ap.id) <= 0 then raise exception 'اكتملت سعة الفترة «%»', v_room; end if;$n$;
begin
  if position(o in d) = 0 then raise exception 'admission_accept: النص المتوقع غير موجود'; end if;
  execute replace(d, o, n);
end $$;
