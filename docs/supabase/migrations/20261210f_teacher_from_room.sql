-- معلم الطالب يُحدَّد تلقائيًا من جلسته (الفترة/الغرفة الصوتية)
-- بلا جلسة: يبقى ما في ملفه. جلسة بلا معلم: لا معلم. معلم واحد: هو. أكثر من معلم: الحالي إن كان منهم وإلا أقدمهم إسنادًا.
create or replace function public.room_teacher_for(p_student uuid, p_current uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_room uuid; v_ts uuid[];
begin
  select room_id into v_room from room_assignments where assignee_type = 'student' and assignee_id = p_student order by created_at desc limit 1;
  if v_room is null then return p_current; end if;
  select array_agg(assignee_id order by created_at, id) into v_ts from room_assignments where assignee_type = 'teacher' and room_id = v_room;
  if v_ts is null then return null; end if;
  if p_current = any(v_ts) then return p_current; end if;
  return v_ts[1];
end $$;

create or replace function public.students_teacher_from_room()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.teacher_id := public.room_teacher_for(new.id, new.teacher_id);
  return new;
end $$;

create or replace trigger trg_students_teacher_from_room before insert or update on public.students
  for each row execute function public.students_teacher_from_room();

create or replace function public.room_assign_sync_teacher()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select * from (select new.assignee_type t, new.assignee_id a, new.room_id rm where tg_op <> 'DELETE'
                          union all select old.assignee_type, old.assignee_id, old.room_id where tg_op <> 'INSERT') x loop
    if r.t = 'student' then
      update students set teacher_id = teacher_id where id = r.a;
    elsif r.t = 'teacher' then
      update students set teacher_id = teacher_id where id in (select assignee_id from room_assignments where assignee_type = 'student' and room_id = r.rm);
    end if;
  end loop;
  return null;
end $$;

create or replace trigger trg_room_assign_sync_teacher after insert or update or delete on public.room_assignments
  for each row execute function public.room_assign_sync_teacher();

-- مزامنة لمرة واحدة
update public.students set teacher_id = teacher_id;
