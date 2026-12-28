-- حماية المالك: حساب واحد لا يعدّله ولا يوقفه ولا يحذفه ولا يغيّر كلمة مروره إلا صاحبه، ولو كان الطالب مديرًا.
-- المالك نفسه لا يستطيع من المنصة إيقاف حسابه أو حذفه أو تغيير دوره، حتى لا تبقى المنصة بلا مالك.
-- التقييد على طلبات المنصة فقط (anon / authenticated)؛ خدمة الدخول وصيانة القاعدة المباشرة لا تتأثران.

create table if not exists public.platform_owner (
  one boolean primary key default true check (one),
  user_id uuid not null references public.users(id) on delete restrict,
  since timestamptz not null default now()
);
alter table public.platform_owner enable row level security;
revoke all on public.platform_owner from public, anon, authenticated;

create or replace function public.trg_owner_guard()
returns trigger language plpgsql security definer set search_path to '' as $$
declare c jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if coalesce(c->>'role', '') in ('anon', 'authenticated')
     and exists (select 1 from public.platform_owner o where o.user_id = old.id) then
    if (c->>'sub') is distinct from old.id::text then raise exception 'هذا حساب مالك المنصة، ولا يعدّله إلا صاحبه'; end if;
    if tg_op = 'DELETE' then raise exception 'لا يمكن حذف حساب مالك المنصة'; end if;
    if tg_table_schema = 'public' and (to_jsonb(new)->>'role' is distinct from to_jsonb(old)->>'role' or to_jsonb(new)->>'is_active' is distinct from to_jsonb(old)->>'is_active'
       or new.id is distinct from old.id) then raise exception 'لا يمكن إيقاف حساب مالك المنصة أو تغيير دوره'; end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.trg_owner_guard() from public, anon, authenticated;

drop trigger if exists a0_owner_guard on public.users;
create trigger a0_owner_guard before update or delete on public.users for each row execute function public.trg_owner_guard();
drop trigger if exists a0_owner_guard on auth.users;
create trigger a0_owner_guard before update or delete on auth.users for each row execute function public.trg_owner_guard();

-- المالك: أول مدير حقيقي (كل ما عداه حسابات تجريبية)
insert into public.platform_owner (user_id)
select 'f57c0707-be6d-447e-aac1-6cc7691f5ea7' where exists (select 1 from public.users where id = 'f57c0707-be6d-447e-aac1-6cc7691f5ea7')
on conflict (one) do nothing;
