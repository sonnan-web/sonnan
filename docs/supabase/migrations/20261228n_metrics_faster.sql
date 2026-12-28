-- تخفيف حساب الالتزام والإنجاز: تجميع الدرجات والتعثر مرة واحدة بدل إعادة المرور عليها لكل طالب،
-- وجلب يوم الخطة بالفهرس مباشرة. النتائج مطابقة صفًا بصف.
do $mig$
declare d text; k int; ps text[]; f text;
begin
  foreach f in array array['plan_metrics_split_core', 'plan_metrics_compute'] loop
    d := pg_get_functiondef(('public.' || f)::regproc);
    if f = 'plan_metrics_split_core' then
      ps := array[
        'sc as (select sid, sd, dt, sum(wt * dn::int) s from w3 group by sid, sd, dt),',
        E'sc as (select sid, sd, dt, sum(wt * dn::int) s from w3 group by sid, sd, dt),\nsca as materialized (select sid, sd, round(avg(s) * 100, 1) v from sc group by sid, sd),',
        '(select round(avg(sc.s) * 100, 1) from sc where sc.sid = st.sid and sc.sd = ''t'')', '(select sca.v from sca where sca.sid = st.sid and sca.sd = ''t'')',
        '(select round(avg(sc.s) * 100, 1) from sc where sc.sid = st.sid and sc.sd = ''s'')', '(select sca.v from sca where sca.sid = st.sid and sca.sd = ''s'')',
        'join public.plan_days d on d.plan_id = st.pid and d.day_number = win.day_n)', 'cross join lateral (select x.id, x.vals from public.plan_days x where x.plan_id = st.pid and x.day_number = win.day_n offset 0) d)'];
    else
      ps := array[
        's from w3 group by sid, dt),',
        E's from w3 group by sid, dt),\nsca as materialized (select sid, round(avg(s) * 100, 1) v, count(*)::int n from sc group by sid),\ntsa as materialized (select ts.student_id sid, count(distinct ts.dt)::int n, array_agg(distinct ts.dt order by ts.dt desc) dts from ts group by ts.student_id),',
        '(select round(avg(sc.s) * 100, 1) from sc where sc.sid = par.sid)', '(select sca.v from sca where sca.sid = par.sid)',
        '(select count(*)::int from sc where sc.sid = par.sid)', 'coalesce((select sca.n from sca where sca.sid = par.sid), 0)',
        '(select count(distinct ts.dt)::int from ts where ts.student_id = par.sid)', 'coalesce((select tsa.n from tsa where tsa.sid = par.sid), 0)',
        '(select coalesce(array_agg(distinct ts.dt order by ts.dt desc), ''{}'') from ts where ts.student_id = par.sid)', 'coalesce((select tsa.dts from tsa where tsa.sid = par.sid), ''{}'')',
        'join public.plan_days d on d.plan_id = par.pid and d.day_number = win.day_n)', 'cross join lateral (select x.id, x.vals from public.plan_days x where x.plan_id = par.pid and x.day_number = win.day_n offset 0) d)'];
    end if;
    for k in 1..array_length(ps, 1) / 2 loop
      if (length(d) - length(replace(d, ps[2*k-1], ''))) / length(ps[2*k-1]) <> 1 then raise exception 'anchor % %', f, k; end if;
      d := replace(d, ps[2*k-1], ps[2*k]);
    end loop;
    execute d;
  end loop;
end $mig$;
