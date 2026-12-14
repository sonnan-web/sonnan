-- الصفحة التعريفية: أيام التسميع تُرسَل فقط إن كان التسميع في أيام محددة، ويُرسَل نوع التسميع
-- (كانت تُرسل أيامًا افتراضية قديمة حتى لو كان التسميع يوميًا). تعديل سطر واحد في landing_public.
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.landing_public(boolean)'::regprocedure) into d;
  if position('''recitation_mode'', p.recitation_mode' in d) = 0 then
    d := replace(d, '''recitation_days'', p.recitation_days,',
      '''recitation_mode'', p.recitation_mode,
      ''recitation_days'', case when p.recitation_mode = ''days'' then p.recitation_days end,');
    execute d;
  end if;
end $mig$;
