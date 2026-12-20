-- المرحلة الثانية: إدارة حسابات أعضاء الإدارة (للمشرف فقط)

-- قائمة الحسابات مع مجموعتها وخططها وآخر دخول
create or replace function public.staff_list()
returns table(user_id uuid, name text, email text, phone text, is_active boolean, role_id uuid, group_name text,
  plan_ids uuid[], expires_on date, note text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path to '' as $$
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  return query select u.id, u.name, u.email, u.phone, u.is_active is not false, s.role_id, r.name, s.plan_ids, s.expires_on, s.note, u.created_at, au.last_sign_in_at
    from public.users u left join public.staff_access s on s.user_id = u.id left join public.access_roles r on r.id = s.role_id
    left join auth.users au on au.id = u.id
    where u.role = 'staff' order by u.name;
end $$;
revoke all on function public.staff_list() from public, anon;
grant execute on function public.staff_list() to authenticated;

-- إنشاء حساب أو تعديله في خطوة واحدة (p_user فارغ = جديد). كلمة المرور إلزامية للجديد واختيارية في التعديل
create or replace function public.staff_save(p_user uuid, p_name text, p_email text, p_phone text, p_password text,
  p_role_id uuid, p_plan_ids uuid[], p_expires date, p_note text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare uid uuid := p_user; em text := lower(btrim(coalesce(p_email, ''))); nm text := btrim(coalesce(p_name, ''));
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  if nm = '' then raise exception 'اكتب الاسم'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'بريد غير صالح: %', p_email; end if;
  if not exists (select 1 from public.access_roles where id = p_role_id) then raise exception 'اختر مجموعة الصلاحيات'; end if;
  if p_plan_ids is not null and cardinality(p_plan_ids) = 0 then raise exception 'اختر خطة واحدة على الأقل، أو «كل الخطط»'; end if;
  if p_password is not null and p_password <> '' and length(p_password) < 6 then raise exception 'كلمة المرور يجب ألا تقل عن 6 أحرف'; end if;
  if uid is null then
    if coalesce(p_password, '') = '' then raise exception 'اكتب كلمة المرور'; end if;
    if exists (select 1 from public.users where lower(email) = em) or exists (select 1 from auth.users where lower(email) = em) then
      raise exception 'هذا البريد مستخدم لحساب آخر في المنصة (طالب أو معلم أو عضو)'; end if;
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
      extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', nm), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
    insert into public.users (id, name, email, role, phone, is_active) values (uid, nm, em, 'staff', nullif(btrim(coalesce(p_phone, '')), ''), true);
  else
    if not exists (select 1 from public.users where id = uid and role = 'staff') then raise exception 'الحساب ليس حساب عضو إدارة'; end if;
    if exists (select 1 from public.users where lower(email) = em and id <> uid) or exists (select 1 from auth.users where lower(email) = em and id <> uid) then
      raise exception 'هذا البريد مستخدم لحساب آخر في المنصة'; end if;
    update public.users set name = nm, email = em, phone = nullif(btrim(coalesce(p_phone, '')), '') where id = uid;
    update auth.users set email = em, updated_at = now() where id = uid;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', em) where user_id = uid and provider = 'email';
    if coalesce(p_password, '') <> '' then
      update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = uid;
    end if;
  end if;
  insert into public.staff_access (user_id, role_id, plan_ids, expires_on, note, created_by)
  values (uid, p_role_id, p_plan_ids, p_expires, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  on conflict (user_id) do update set role_id = excluded.role_id, plan_ids = excluded.plan_ids, expires_on = excluded.expires_on,
    note = excluded.note, updated_at = now();
  return uid;
end $$;
revoke all on function public.staff_save(uuid, text, text, text, text, uuid, uuid[], date, text) from public, anon;
grant execute on function public.staff_save(uuid, text, text, text, text, uuid, uuid[], date, text) to authenticated;

-- إيقاف الحساب أو تفعيله: الموقوف لا يستطيع الدخول (ويُخرج عند انتهاء جلسته)
create or replace function public.staff_set_active(p_user uuid, p_active boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  if not exists (select 1 from public.users where id = p_user and role = 'staff') then raise exception 'الحساب ليس حساب عضو إدارة'; end if;
  update public.users set is_active = p_active where id = p_user;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end, updated_at = now() where id = p_user;
end $$;
revoke all on function public.staff_set_active(uuid, boolean) from public, anon;
grant execute on function public.staff_set_active(uuid, boolean) to authenticated;
