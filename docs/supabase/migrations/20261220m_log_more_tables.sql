-- سجل النشاط: جداول لم تكن مسجّلة (درجات الاختبارات المرحلية، البرامج، أسماء الجنسيات). الإشعارات لها سجلها الخاص
do $$ declare t text; s text; begin
  for t, s in select * from (values ('periodic_exams', 'examScores'), ('programs', 'plans'), ('nationality_names', 'students')) v(t, s) loop
    if to_regclass('public.' || t) is not null and not exists (select 1 from pg_trigger where tgname = 'zz_activity_log' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger zz_activity_log after insert or update or delete on public.%I for each row execute function public.log_change(%L)', t, s);
    end if;
  end loop;
end $$;
