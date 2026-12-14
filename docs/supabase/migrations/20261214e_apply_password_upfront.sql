-- كلمة المرور من البداية: يكتبها المتقدم في نموذج التسجيل، وتُحفظ مشفّرة حتى القبول
create table if not exists public.application_secrets (
  app_id uuid primary key references public.applications(id) on delete cascade,
  pw_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.application_secrets enable row level security;
revoke all on public.application_secrets from anon, authenticated;

-- حذف كلمة المرور المحفوظة عند رفض الطلب أو سحبه أو عدم استيفائه
create or replace function public.app_secret_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('rejected', 'ineligible', 'withdrawn') then
    delete from public.application_secrets where app_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_app_secret_cleanup on public.applications;
create trigger trg_app_secret_cleanup after update of status on public.applications
  for each row when (new.status is distinct from old.status) execute function public.app_secret_cleanup();

do $$
declare d text; o text; n text;
begin
  -- apply_submit: كلمة المرور مطلوبة لمن ليس له حساب، وتُحفظ مشفّرة للطلب قيد المراجعة
  d := pg_get_functiondef('public.apply_submit(jsonb)'::regprocedure);
  o := $o$  select id into v_uid from public.users where lower(email) = v_email limit 1;
$o$;
  n := $n$  select id into v_uid from public.users where lower(email) = v_email limit 1;
  if v_uid is null and length(coalesce(p->>'password', '')) < 4 then raise exception 'اكتب كلمة مرور من 4 أحرف على الأقل'; end if;
  if length(coalesce(p->>'password', '')) > 72 then raise exception 'كلمة المرور طويلة جدًا'; end if;
$n$;
  if position(o in d) = 0 then raise exception 'apply_submit: النص المتوقع (1) غير موجود'; end if;
  d := replace(d, o, n);
  o := $o$  return jsonb_build_object('code', v_code, 'status', v_status$o$;
  n := $n$  if v_uid is null and v_status = 'new' then
    insert into public.application_secrets (app_id, pw_hash)
    select id, extensions.crypt(p->>'password', extensions.gen_salt('bf')) from public.applications where code = v_code;
  end if;
  return jsonb_build_object('code', v_code, 'status', v_status$n$;
  if position(o in d) = 0 then raise exception 'apply_submit: النص المتوقع (2) غير موجود'; end if;
  execute replace(d, o, n);

  -- admission_accept: الحساب الجديد يأخذ كلمة المرور التي اختارها المتقدم
  d := pg_get_functiondef('public.admission_accept(uuid, uuid, uuid, date)'::regprocedure);
  o := $o$  v_uid := public.admin_create_account(ap.email, ap.name, 'student', md5(random()::text || clock_timestamp()::text));
$o$;
  n := $n$  v_uid := public.admin_create_account(ap.email, ap.name, 'student', md5(random()::text || clock_timestamp()::text));
  if v_new and exists (select 1 from public.application_secrets where app_id = ap.id) then
    update auth.users set encrypted_password = (select pw_hash from public.application_secrets where app_id = ap.id), updated_at = now() where id = v_uid;
    update public.applications set password_set_at = now() where id = ap.id;
    delete from public.application_secrets where app_id = ap.id;
  end if;
$n$;
  if position(o in d) = 0 then raise exception 'admission_accept: النص المتوقع غير موجود'; end if;
  execute replace(d, o, n);
end $$;
