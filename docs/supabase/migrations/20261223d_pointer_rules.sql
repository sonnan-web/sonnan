-- قواعد مؤشر الخطة (مؤشر المعلم، والمؤشر المشترك في الخطط التي يقودها المعلم)
-- 1) آخر الخطة: بعد آخر يوم لا يُحسب تعثر في يوم فيه تسميع، ولا بعد إكمال المهمة الأساسية كلها
-- 2) الاستعجال: لا يتخطى المؤشر يومًا حُفظ مقرره مسبقًا إلا إذا غطّى رصد اليوم مهام ذلك اليوم الأخرى (الربط والمراجعة…)
--    ويتقدم المؤشر بجلسة ليس فيها المهمة الأساسية إن كان مقرر اليوم منها محفوظًا مسبقًا
-- 3) التقصير: يبقى التقدم يومًا بيوم مع ترحيل الباقي (حصر الربط والمراجعة فيما حُفظ في الواجهة)

-- هل غطّى رصد اليوم كل مهام النطاق الأخرى (غير الأساسية) في يوم الخطة؟
create or replace function public.tl_cover_ok(p_day jsonb, p_recs jsonb, p_tsk jsonb)
returns boolean language sql immutable set search_path to '' as $f$
  select coalesce(bool_and(coalesce(q.rec_to, -1e18) >= q.plan_to), true) from (
    select (p_day->>(t->>1))::numeric plan_to,
      (select max((x->>(t->>1))::numeric) from jsonb_array_elements(coalesce(p_recs, '[]'::jsonb)) x where (x->>(t->>1)) ~ '^-?[0-9.]+$') rec_to
    from jsonb_array_elements(coalesce(p_tsk, '[]'::jsonb)) t
    where (p_day->>(t->>1)) ~ '^-?[0-9.]+$') q
$f$;
revoke all on function public.tl_cover_ok(jsonb, jsonb, jsonb) from public, anon, authenticated;

do $mig$
declare s text; n int;
begin
  s := pg_get_functiondef('public.plan_timeline_compute_u(uuid,uuid)'::regprocedure);

  -- متغيرات: مهام النطاق الأخرى، وقيم أيام الخطة
  if position('hz date; hp int; hcur date; hn int;' in s) = 0 then raise exception 'anchor 1 missing'; end if;
  s := replace(s, 'hz date; hp int; hcur date; hn int;', 'hz date; hp int; hcur date; hn int; tsk jsonb; vl jsonb[];');

  if position('    select coalesce(max(day_number), 0) into nd from public.plan_days where plan_days.plan_id = a.pid;' in s) = 0 then raise exception 'anchor 2 missing'; end if;
  s := replace(s, '    select coalesce(max(day_number), 0) into nd from public.plan_days where plan_days.plan_id = a.pid;',
    '    select coalesce(max(day_number), 0) into nd from public.plan_days where plan_days.plan_id = a.pid;
    select coalesce(jsonb_agg(jsonb_build_array(c3.id, c3.pair_column_id)), ''[]'') into tsk from public.plan_columns c3
      where c3.plan_id = a.pid and c3.range_role = ''start'' and c3.pair_column_id is not null and not c3.is_progress and c3.detail_of is null and c3.counts and c3.executor in (''teacher'', ''both'');');

  if position('did := array_fill(null::uuid, array[nd]);' in s) = 0 then raise exception 'anchor 3 missing'; end if;
  s := replace(s, 'did := array_fill(null::uuid, array[nd]);', 'did := array_fill(null::uuid, array[nd]); vl := array_fill(null::jsonb, array[nd]);');
  if position('      did[r.dn] := r.id;' in s) = 0 then raise exception 'anchor 4 missing'; end if;
  s := replace(s, '      did[r.dn] := r.id;', '      did[r.dn] := r.id; vl[r.dn] := r.vals;');

  -- جلسة بلا المهمة الأساسية تقدّم المؤشر إن كان مقرر اليوم منها محفوظًا مسبقًا
  if position('elsif k <= nd and not hm[k] then k := k + 1;' in s) = 0 then raise exception 'anchor 5 missing'; end if;
  s := replace(s, 'elsif k <= nd and not hm[k] then k := k + 1;', 'elsif k <= nd and (not hm[k] or (isrange and tg[k] <= c)) then k := k + 1;');
  if position('elsif kt <= nd and not hm[kt] then kt := kt + 1;' in s) = 0 then raise exception 'anchor 6 missing'; end if;
  s := replace(s, 'elsif kt <= nd and not hm[kt] then kt := kt + 1;', 'elsif kt <= nd and (not hm[kt] or (isrange and tg[kt] <= ct)) then kt := kt + 1;');

  -- لا تخطّي لأيام الحفظ المسبق إلا إن غطّى الرصد مهامها الأخرى
  if position('if isrange then while kt <= nd and hm[kt] and tg[kt] <= ct loop kt := kt + 1; end loop; end if;' in s) = 0 then raise exception 'anchor 7 missing'; end if;
  s := replace(s, 'if isrange then while kt <= nd and hm[kt] and tg[kt] <= ct loop kt := kt + 1; end loop; end if;',
    'if isrange then while kt <= nd and hm[kt] and tg[kt] <= ct and public.tl_cover_ok(vl[kt], dayrecs, tsk) loop kt := kt + 1; end loop; end if;');
  if position('if isrange then while k <= nd and hm[k] and tg[k] <= c loop k := k + 1; end loop; end if;' in s) = 0 then raise exception 'anchor 8 missing'; end if;
  s := replace(s, 'if isrange then while k <= nd and hm[k] and tg[k] <= c loop k := k + 1; end loop; end if;',
    'if isrange then while k <= nd and hm[k] and tg[k] <= c and (a.pb not in (''teacher'', ''either'', ''both'') or public.tl_cover_ok(vl[k], dayrecs, tsk)) loop k := k + 1; end loop; end if;');

  -- جلسة استدراك غطّت مقرر اليوم من المهمة الأساسية تُعدّ جلسة اليوم (مرة في اليوم)
  if position(E'if v is not null then ct := greatest(ct, v); end if;\n                end if;\n                continue;' in s) = 0 then raise exception 'anchor 10 missing'; end if;
  s := replace(s, E'if v is not null then ct := greatest(ct, v); end if;\n                end if;\n                continue;',
    E'if v is not null then ct := greatest(ct, v); end if;\n                end if;\n                if kt = kt0 and kt <= nd and hm[kt] and tg[kt] <= ct then kt := kt + 1; end if;\n                continue;');
  if position(E'if v is not null then c := greatest(c, v); end if;\n                end if;\n                continue;' in s) = 0 then raise exception 'anchor 11 missing'; end if;
  s := replace(s, E'if v is not null then c := greatest(c, v); end if;\n                end if;\n                continue;',
    E'if v is not null then c := greatest(c, v); end if;\n                end if;\n                if k = k0 and k <= nd and hm[k] and tg[k] <= c then k := k + 1; end if;\n                continue;');

  -- التعثر: لا تعثر بعد آخر يوم إن سمّع، ولا بعد إكمال المهمة الأساسية
  if position('stumble := d < today and k = k0 and kt = kt0 and not (d = any(mk));' in s) = 0 then raise exception 'anchor 9 missing'; end if;
  s := replace(s, 'stumble := d < today and k = k0 and kt = kt0 and not (d = any(mk));',
    'stumble := d < today and not (d = any(mk)) and k = k0 and not (kt > kt0 or (kt0 > nd and (dayrecs is not null or ct >= tg[nd])));');

  execute s;
end $mig$;
