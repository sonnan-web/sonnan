-- البريد الإلكتروني: حذف الرموز الخفية (رموز الاتجاه والمسافات غير المرئية) التي تُنسخ من الجوال، فلا يتعذر الدخول
create or replace function public.clean_email(p text) returns text language sql immutable set search_path to '' as $$
  select nullif(lower(regexp_replace(coalesce(p, ''), '[[:space:]\u00A0\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]', '', 'g')), '')
$$;
grant execute on function public.clean_email(text) to anon, authenticated, service_role;

create or replace function public.trg_clean_email() returns trigger language plpgsql set search_path to '' as $$
begin
  if new.email is not null then new.email := public.clean_email(new.email); end if;
  return new;
end $$;
create or replace function public.trg_clean_identity_email() returns trigger language plpgsql set search_path to '' as $$
begin
  if new.identity_data ? 'email' and new.identity_data->>'email' is not null then
    new.identity_data := jsonb_set(new.identity_data, '{email}', to_jsonb(public.clean_email(new.identity_data->>'email')));
  end if;
  return new;
end $$;

drop trigger if exists aa_clean_email on public.users;
create trigger aa_clean_email before insert or update of email on public.users for each row execute function public.trg_clean_email();
drop trigger if exists aa_clean_email on public.applications;
create trigger aa_clean_email before insert or update of email on public.applications for each row execute function public.trg_clean_email();
drop trigger if exists aa_clean_email on auth.users;
create trigger aa_clean_email before insert or update of email on auth.users for each row execute function public.trg_clean_email();
drop trigger if exists aa_clean_email on auth.identities;
create trigger aa_clean_email before insert or update of identity_data on auth.identities for each row execute function public.trg_clean_identity_email();

-- تنظيف الموجود (حسابان وقت الكتابة)؛ يتوقف إن كان البريد النظيف مستعملًا لحساب آخر
do $$
declare r record;
begin
  for r in select id, email from auth.users where email is distinct from public.clean_email(email) loop
    if exists (select 1 from auth.users x where x.email = public.clean_email(r.email) and x.id <> r.id) then raise exception 'clean email clash for %', r.id; end if;
  end loop;
end $$;
update auth.users set email = email where email is distinct from public.clean_email(email);
update auth.identities set identity_data = identity_data where identity_data->>'email' is distinct from public.clean_email(identity_data->>'email');
update public.users set email = email where email is distinct from public.clean_email(email);
update public.applications set email = email where email is distinct from public.clean_email(email);
