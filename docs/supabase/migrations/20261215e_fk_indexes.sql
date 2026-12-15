-- أداء: فهارس للمفاتيح الأجنبية المستعملة في الاستعلامات (إضافة فقط)
create index if not exists plan_progress_plan_day_id_idx on public.plan_progress(plan_day_id);
create index if not exists plan_progress_column_id_idx on public.plan_progress(column_id);
create index if not exists plan_recitations_teacher_id_idx on public.plan_recitations(teacher_id);
create index if not exists plan_recitations_plan_id_idx on public.plan_recitations(plan_id);
create index if not exists plan_recitations_plan_day_id_idx on public.plan_recitations(plan_day_id);
create index if not exists plan_recitations_superseded_by_idx on public.plan_recitations(superseded_by);
create index if not exists plan_assignments_plan_id_idx on public.plan_assignments(plan_id);
create index if not exists exam_questions_exam_id_idx on public.exam_questions(exam_id);
create index if not exists exam_attempts_exam_id_idx on public.exam_attempts(exam_id);
create index if not exists students_program_id_idx on public.students(program_id);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);
create index if not exists stage_holds_stage_id_idx on public.stage_holds(stage_id);
create index if not exists plan_stages_plan_id_idx on public.plan_stages(plan_id);
create index if not exists follow_up_actions_student_id_idx on public.follow_up_actions(student_id);
create index if not exists follow_up_contacts_action_id_idx on public.follow_up_contacts(action_id);
