-- تفعيل حسابات المعلمين برابط مؤقت واحد (مرة واحدة لكل معلم)
-- المعلم يختار اسمه، ويكتب آخر 4 أرقام من جواله، ثم بريده الحقيقي وكلمة مرور جديدة.
-- يظهر في القائمة فقط المعلم الذي بريده ما زال وهميًا (@sonnan.invalid).
-- 5 محاولات خاطئة تقفل اسم المعلم، والرابط كله يتوقف بعد انتهاء النافذة.

create table if not exists public.teacher_activation_window (
  id boolean primary key default true check (id),
  expires_at timestamptz not null
);
alter table public.teacher_activation_window enable row level security;

create table if not exists public.teacher_activation_tries (
  user_id uuid primary key references public.users(id) on delete cascade,
  fails int not null default 0,
  done_at timestamptz
);
alter table public.teacher_activation_tries enable row level security;
-- لا سياسات: الوصول فقط عبر الدوال أدناه

create or replace function public.ta_open() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.teacher_activation_window where expires_at > now());
$$;

-- قائمة المعلمين الذين لم يفعّلوا حساباتهم بعد
create or replace function public.ta_list() returns table (id uuid, name text)
language sql stable security definer set search_path to '' as $$
  select u.id, u.name from public.users u join public.teachers t on t.user_id = u.id
  left join public.teacher_activation_tries x on x.user_id = u.id
  where public.ta_open() and u.role = 'teacher' and lower(u.email) like '%@sonnan.invalid'
    and coalesce(x.fails, 0) < 5 and x.done_at is null
  order by u.name;
$$;

create or replace function public.ta_activate(p_user uuid, p_digits text, p_email text, p_password text)
returns text language plpgsql security definer set search_path to '' as $$
declare u record; ph text; em text := lower(btrim(p_email)); f int;
begin
  if not public.ta_open() then raise exception 'انتهت صلاحية هذا الرابط. تواصل مع المشرف.'; end if;
  select us.id, us.email, coalesce(t.phone, us.phone) phone into u
    from public.users us join public.teachers t on t.user_id = us.id
    where us.id = p_user and us.role = 'teacher' and lower(us.email) like '%@sonnan.invalid';
  if u.id is null then raise exception 'هذا الحساب مفعّل من قبل أو غير موجود.'; end if;
  insert into public.teacher_activation_tries (user_id) values (p_user) on conflict (user_id) do nothing;
  select fails into f from public.teacher_activation_tries where user_id = p_user for update;
  if f >= 5 then raise exception 'تجاوزت عدد المحاولات. تواصل مع المشرف.'; end if;
  ph := regexp_replace(coalesce(u.phone, ''), '\D', '', 'g');
  if length(ph) < 4 or right(ph, 4) <> regexp_replace(coalesce(p_digits, ''), '\D', '', 'g') then
    update public.teacher_activation_tries set fails = fails + 1 where user_id = p_user;
    return 'wrong:' || (5 - f - 1);
  end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or em like '%@sonnan.invalid' then raise exception 'اكتب بريدًا إلكترونيًا صحيحًا.'; end if;
  if exists (select 1 from public.users where lower(email) = em and id <> p_user)
     or exists (select 1 from auth.users where lower(email) = em and id <> p_user) then
    raise exception 'هذا البريد مستخدم لحساب آخر.'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'كلمة المرور يجب ألا تقل عن 6 أحرف.'; end if;
  update public.users set email = em where id = p_user;
  update auth.users set email = em, encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', em) where user_id = p_user and provider = 'email';
  update public.teacher_activation_tries set done_at = now() where user_id = p_user;
  return 'ok';
end $$;

revoke all on function public.ta_open() from public;
revoke all on function public.ta_list() from public;
revoke all on function public.ta_activate(uuid, text, text, text) from public;
grant execute on function public.ta_list() to anon, authenticated;
grant execute on function public.ta_activate(uuid, text, text, text) to anon, authenticated;

-- النافذة: 7 أيام من الآن
insert into public.teacher_activation_window (id, expires_at) values (true, now() + interval '7 days')
on conflict (id) do update set expires_at = excluded.expires_at;
