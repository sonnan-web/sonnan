-- بند «الواجبات اليومية» في شريحة «لمحة»: ملخص واجبات الخطة محسوب من أعمدتها وأيامها (بلا أسماء واجبات ثابتة).
-- إضافات فقط: دالة جديدة plan_duties، وإضافة 'duties' إلى admission_form بنمط الاستبدال مع التحقق.

create or replace function public.plan_duties(p_plan uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with cols as (select * from public.plan_columns where plan_id = p_plan and executor <> 'info'),
  dd as (select vals from public.plan_days where plan_id = p_plan),
  grp as (select task, coalesce(task_label, '') lbl, min(seq) seq, array_agg(id::text) ids from cols group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object(
    'task', g.task, 'label', nullif(g.lbl, ''), 'days', (select count(*) from dd),
    'filled', (select count(*) from dd where exists (select 1 from unnest(g.ids) k where coalesce(dd.vals->>k, '') not in ('', 'false'))),
    'unit', r.header, 'avg', r.avg_n, 'num', n.avg_n) order by g.seq), '[]'::jsonb)
  from grp g
  left join lateral (
    select s.header, (select round(avg(abs((d.vals->>e.id::text)::numeric - (d.vals->>s.id::text)::numeric) + 1), 1) from dd d
      where d.vals->>s.id::text ~ '^\d+(\.\d+)?$' and d.vals->>e.id::text ~ '^\d+(\.\d+)?$') avg_n
    from cols s join cols e on e.id = s.pair_column_id
    where s.range_role = 'start' and s.task = g.task and coalesce(s.task_label, '') = g.lbl order by s.seq limit 1) r on true
  left join lateral (
    select (select round(avg((d.vals->>c.id::text)::numeric), 1) from dd d where d.vals->>c.id::text ~ '^\d+(\.\d+)?$') avg_n
    from cols c where c.range_role = 'single' and c.value_type = 'number' and c.task = g.task and coalesce(c.task_label, '') = g.lbl order by c.seq limit 1) n on true
$$;
revoke all on function public.plan_duties(uuid) from public, anon;
grant execute on function public.plan_duties(uuid) to authenticated;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admission_form(uuid)'::regprocedure);
  if position($a$'duties', public.plan_duties(p.id),$a$ in d) > 0 then return; end if;
  if position($a$'intro_opts', a.intro_opts,$a$ in d) = 0 then raise exception 'admission_form anchor missing'; end if;
  n := replace(d, $a$'intro_opts', a.intro_opts,$a$, $a$'intro_opts', a.intro_opts,
      'duties', public.plan_duties(p.id),$a$);
  execute n;
end $$;
