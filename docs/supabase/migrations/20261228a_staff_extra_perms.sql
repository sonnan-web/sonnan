-- صلاحيات خاصة بالشخص فوق مجموعته: لكل قسم «مشاهدة» أو «تعديل» أو «none» (ممنوع)، وما لم يُذكر يتبع المجموعة
-- تعديل المجموعة لا يمسّ ما خُصِّص للشخص
alter table public.staff_access add column if not exists perms_extra jsonb not null default '{}'::jsonb;

-- الصلاحيات الفعلية = المجموعة، ثم يُطبَّق ما خُصِّص للشخص، ويُحذف ما كان «none»
create or replace function public.staff_eff_perms(p_role jsonb, p_extra jsonb)
returns jsonb language sql immutable set search_path to '' as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(coalesce(p_role, '{}'::jsonb) || coalesce(p_extra, '{}'::jsonb)) e
  where e.value in ('"view"'::jsonb, '"edit"'::jsonb)
$$;

create or replace function public.staff_extra_list()
returns table(user_id uuid, perms_extra jsonb) language plpgsql stable security definer set search_path to '' as $$
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  return query select s.user_id, s.perms_extra from public.staff_access s;
end $$;
revoke all on function public.staff_extra_list() from public, anon;
grant execute on function public.staff_extra_list() to authenticated;

create or replace function public.staff_set_extra(p_user uuid, p_extra jsonb)
returns void language plpgsql security definer set search_path to '' as $$
declare bad text;
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  if jsonb_typeof(coalesce(p_extra, '{}'::jsonb)) <> 'object' then raise exception 'صيغة غير صحيحة'; end if;
  select string_agg(key, '، ') into bad from jsonb_each(coalesce(p_extra, '{}'::jsonb)) where value not in ('"view"'::jsonb, '"edit"'::jsonb, '"none"'::jsonb);
  if bad is not null then raise exception 'قيمة غير صحيحة في: %', bad; end if;
  update public.staff_access set perms_extra = coalesce(p_extra, '{}'::jsonb), updated_at = now() where user_id = p_user;
  if not found then raise exception 'احفظ الحساب أولًا'; end if;
end $$;
revoke all on function public.staff_set_extra(uuid, jsonb) from public, anon;
grant execute on function public.staff_set_extra(uuid, jsonb) to authenticated;

do $mig$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.has_perm(text,text,uuid)'::regprocedure);
  a := 'r.perms->>p_section';
  b := 'public.staff_eff_perms(r.perms, s.perms_extra)->>p_section';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 2 then raise exception 'has_perm anchor'; end if;
  execute replace(d, a, b);

  d := pg_get_functiondef('public.my_access()'::regprocedure);
  a := '''perms'', coalesce(r.perms, ''{}'')';
  b := '''perms'', public.staff_eff_perms(r.perms, s.perms_extra), ''extra'', coalesce(s.perms_extra, ''{}'')';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'my_access anchor'; end if;
  execute replace(d, a, b);
end $mig$;
