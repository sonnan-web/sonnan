-- أيام مهمة ما قبل الاختبار: يوم الاستئذان أو الإجازة لا يُحسب منها، فتُمدَّد يومًا
-- (قبلها كان كل يوم دراسة داخل التوقف يُحسب، حتى يوم الاستئذان)
do $mig$
declare f text; src text; def text;
begin
  foreach f in array array['plan_timeline_compute(uuid,uuid)', 'plan_timeline_compute_t(uuid,uuid)', 'plan_timeline_compute_u(uuid,uuid)'] loop
    def := pg_get_functiondef(f::regprocedure);
    if position('hn := hn + 1;' in def) = 0 then raise exception 'anchor missing in %', f; end if;
    if (length(def) - length(replace(def, 'hn := hn + 1;', ''))) / 13 <> 1 then raise exception 'anchor not unique in %', f; end if;
    def := replace(def, 'hn := hn + 1;',
      'if hn >= coalesce(hp, 0) or not (exists (select 1 from unnest(lv) z where z @> d) or (d = any(exc) and dayrecs is null)) then hn := hn + 1; end if;');
    execute def;
  end loop;

  def := pg_get_functiondef('exam_open_date(uuid,uuid)'::regprocedure);
  src := 'and (x.student_ids is null or p_student = any(x.student_ids))) then n := n + 1; end if;';
  if position(src in def) = 0 then raise exception 'anchor missing in exam_open_date'; end if;
  def := replace(def, src,
    'and (x.student_ids is null or p_student = any(x.student_ids)))'
    || ' and not exists (select 1 from public.leave_requests l where l.student_id = p_student and l.status = ''approved'' and d between l.date_from and l.date_to)'
    || ' and not (exists (select 1 from public.plan_recitations r where r.student_id = p_student and r.superseded_by is null and r.rec_date = d and r.status = ''excused'')'
    || ' and not exists (select 1 from public.plan_recitations r where r.student_id = p_student and r.superseded_by is null and r.rec_date = d and r.status in (''present'', ''makeup'', ''review_only'')))'
    || ' then n := n + 1; end if;');
  execute def;
end $mig$;
