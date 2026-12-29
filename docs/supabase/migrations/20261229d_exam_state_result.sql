-- حالة اختبار القبول للمتقدم: هل اجتاز، وهل آخر محاولة صُحّحت ولم يجتزها، وهل خرج قبل التسليم
-- إضافة حقول فقط؛ الحقول السابقة كما هي
do $m$
declare d text; a text := $a$    'waiting_grade', last.status = 'submitted',$a$; n int;
begin
  d := pg_get_functiondef('public.app_exam_state(uuid)'::regprocedure);
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'anchor count %', n; end if;
  execute replace(d, a, a || $b$
    'passed', passed, 'failed', not passed and cur.id is null and coalesce(last.status = 'graded', false),
    'left', cur.id is null and coalesce(last.notes like 'خرج من صفحة الاختبار%', false),$b$);
end $m$;
