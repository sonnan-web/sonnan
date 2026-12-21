-- إخفاء الفترة من اختيار الطالب (أول اختيار وطلب التغيير). لا يؤثر على استمارة التسجيل.
alter table public.audio_rooms add column if not exists student_hidden boolean not null default false;

do $mig$
declare d text; n text;
begin
  -- قائمة الفترات للطالب: تُستبعد المخفية، وتبقى فترته الحالية ظاهرة له
  d := pg_get_functiondef('public.my_room_options()'::regprocedure);
  n := replace(d, 'where pid is not null and r.active and pid = any(coalesce(r.plan_ids, ''{}''))',
                  'where pid is not null and r.active and pid = any(coalesce(r.plan_ids, ''{}'')) and (not r.student_hidden or r.id = cur)');
  if n = d then raise exception 'anchor missing: my_room_options'; end if;
  execute n;

  -- رفض طلب فترة مخفية
  d := pg_get_functiondef('public.request_room(uuid, text)'::regprocedure);
  n := replace(d, 'where r.id = p_room and r.active and pid = any(coalesce(r.plan_ids, ''{}''))) then',
                  'where r.id = p_room and r.active and not r.student_hidden and pid = any(coalesce(r.plan_ids, ''{}''))) then');
  if n = d then raise exception 'anchor missing: request_room'; end if;
  execute n;
end $mig$;
