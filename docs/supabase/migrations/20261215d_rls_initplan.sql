-- أداء: دوال هوية المستخدم في سياسات RLS تُحسب مرة واحدة لكل طلب بدل كل صف.
-- لا تتغير أي صلاحية: الدوال المغلفة لا تعتمد إلا على auth.uid()، فقيمتها ثابتة طوال الطلب.
-- تعديل السياسات بـ ALTER POLICY (بلا حذف)، وفهرسان على user_id تقرأ منهما هذه الدوال.

create index if not exists students_user_id_idx on public.students(user_id);
create index if not exists teachers_user_id_idx on public.teachers(user_id);

do $$
declare r record; q text; c text; re constant text := '(?<!SELECT )\m(get_current_user_role|get_student_id_for_current_user|get_teacher_id_for_current_user|is_teacher|my_teacher_user_id|auth\.uid)\(\)';
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := case when r.qual is null then null else regexp_replace(r.qual, re, '(select \1())', 'g') end;
    c := case when r.with_check is null then null else regexp_replace(r.with_check, re, '(select \1())', 'g') end;
    if q is distinct from r.qual then execute format('alter policy %I on %I.%I using (%s)', r.policyname, r.schemaname, r.tablename, q); end if;
    if c is distinct from r.with_check then execute format('alter policy %I on %I.%I with check (%s)', r.policyname, r.schemaname, r.tablename, c); end if;
  end loop;
end $$;
