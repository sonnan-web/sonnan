-- صيغة الشهادة: نسبتا الانضباط والاختبارات في النص، والتقدير خيار مطفأ لكل خطة يُبنى على ما يختاره المشرف
alter table public.plan_cert add column if not exists grade_on boolean not null default false;
alter table public.plan_cert add column if not exists grade_basis text not null default 'ex_avg' check (grade_basis in ('ex_avg', 'il', 'dabt'));
do $m$
declare d text; a text; b text;
begin
  -- هل اجتاز كل الاختبارات المطلوبة منه؟
  d := pg_get_functiondef('public.cert_eval(uuid,jsonb,text)'::regprocedure);
  a := '''last_ok'', lastok,'; b := '''last_ok'', lastok, ''ex_all'', nn > 0 and np = nn,';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor eval'; end if;
  execute replace(d, a, b);
  d := pg_get_functiondef('public.cert_issue_core'::regproc);
  a := 'where (vals->>''dabt'')::numeric >= (g->>''min'')::numeric order by'; b := 'where pc.grade_on and (vals->>pc.grade_basis)::numeric >= (g->>''min'')::numeric order by';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor issue'; end if;
  execute replace(d, a, b);
end $m$;
