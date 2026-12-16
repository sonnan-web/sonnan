-- الإجازة للفترات الطويلة فقط: طلب الطالب يجب أن تزيد أيام الدراسة فيه عن حد الاستئذان في خطته
-- (ما دون ذلك استئذان عند المعلم). المشرف لا يخضع للقيد، والخطة بلا حد لا قيد عليها.
create or replace function public.leave_min_days_check() returns trigger
language plpgsql security definer set search_path to '' as $$
declare lmax numeric; wd smallint[]; n int;
begin
  if public.get_current_user_role() = 'admin' then return new; end if;
  select nullif(coalesce(p.discipline_rules->>'leave_max', p.discipline_rules->>'leave_max_month'), '')::numeric, coalesce(p.workdays, '{0,1,2,3,4}')
    into lmax, wd
    from public.plan_assignments a join public.program_plans p on p.id = a.plan_id
    where a.student_id = new.student_id and a.ended_at is null
    order by a.assigned_at desc limit 1;
  if lmax is null then return new; end if;
  select count(*) into n from generate_series(new.date_from, new.date_to, interval '1 day') d
    where extract(dow from d)::smallint = any(wd);
  if n <= lmax then
    raise exception 'الغياب % من أيام الدراسة يكون استئذانًا عن طريق معلمك (حد الاستئذان في خطتك % أيام). الإجازة لما زاد على ذلك.', n, lmax::int;
  end if;
  return new;
end $$;

create or replace trigger leave_min_days before insert on public.leave_requests
  for each row execute function public.leave_min_days_check();
