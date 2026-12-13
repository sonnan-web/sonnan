-- كلمات المرور: الحد الأدنى 4 أحرف لكل الحسابات (بطلب الإدارة)، وتغيير المستخدم كلمة مروره بنفسه
-- create or replace بالتواقيع نفسها؛ لم يتغير في الدوال إلا شرط الطول.

create or replace function public.admin_create_account(p_email text, p_name text, p_role text, p_password text)
 returns uuid language plpgsql security definer set search_path to '' as $function$
declare uid uuid; em text := lower(btrim(p_email));
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  if p_role not in ('admin','teacher','student') then raise exception 'دور غير صالح'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'بريد غير صالح: %', p_email; end if;
  if length(coalesce(p_password,'')) < 4 then raise exception 'كلمة المرور يجب ألا تقل عن 4 أحرف'; end if;
  select id into uid from public.users where lower(email) = em;
  if uid is not null then return uid; end if;
  select id into uid from auth.users where lower(email) = em;
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
      extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', p_name), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  end if;
  insert into public.users (id, name, email, role) values (uid, p_name, em, p_role);
  return uid;
end $function$;

create or replace function public.admin_set_password(p_user uuid, p_password text)
 returns void language plpgsql security definer set search_path to '' as $function$
begin
  if public.get_current_user_role() is distinct from 'admin' then raise exception 'للمشرف فقط'; end if;
  if length(coalesce(p_password,'')) < 4 then raise exception 'كلمة المرور يجب ألا تقل عن 4 أحرف'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $function$;

create or replace function public.apply_set_password(p_code text, p_phone text, p_password text)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare ap public.applications;
begin
  ap := public.app_by_code(p_code, p_phone);
  if ap.id is null then raise exception 'لم نجد الطلب'; end if;
  if ap.status <> 'accepted' or ap.user_id is null then raise exception 'لم يُقبل الطلب بعد'; end if;
  if not coalesce(ap.account_new, false) then raise exception 'لك حساب سابق؛ ادخل بكلمة مرورك المعتادة'; end if;
  if ap.password_set_at is not null then raise exception 'وُضعت كلمة المرور من قبل. إن نسيتها تواصل مع الإدارة'; end if;
  if length(coalesce(p_password, '')) < 4 then raise exception 'كلمة المرور 4 أحرف على الأقل'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = ap.user_id;
  update public.applications set password_set_at = now(), updated_at = now() where id = ap.id;
  return jsonb_build_object('email', ap.email);
end $function$;

-- يغيّر المستخدم كلمة مروره بنفسه (خدمة الدخول ترفض أقل من 6، فنحفظها هنا)
create or replace function public.set_my_password(p_password text)
 returns void language plpgsql security definer set search_path to '' as $function$
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولًا'; end if;
  if length(coalesce(p_password, '')) < 4 then raise exception 'كلمة المرور 4 أحرف على الأقل'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = auth.uid();
end $function$;
revoke all on function public.set_my_password(text) from public, anon;
grant execute on function public.set_my_password(text) to authenticated;
