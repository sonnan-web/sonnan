-- مُطبَّقة 28 ديسمبر 2026
-- الملتقى: الإشارة إلى «الكل» (للمشرف، وللمعلم إن سمح الإعداد)، والتفاعل بأي رمز تعبيري
alter table public.forums add column if not exists teachers_all boolean not null default false;
do $mig$
declare d text;
  procedure_missing text := 'anchor';
begin
  -- 1) الصلاحية
  d := pg_get_functiondef('public.forum_caps(uuid)'::regprocedure);
  if (length(d) - length(replace(d, $a$'closed', closed);$a$, ''))) <> length($a$'closed', closed);$a$) then raise exception '% caps', procedure_missing; end if;
  execute replace(d, $a$'closed', closed);$a$, $b$'closed', closed,
    'all', r = 'mod' or (r = 'teacher' and f.teachers_all), 'teachers_all', f.teachers_all);$b$);
  -- 2) الإرسال: الخادم هو من يتحقق ويجمع الأعضاء
  d := pg_get_functiondef('public.forum_send(uuid,jsonb)'::regprocedure);
  if (length(d) - length(replace(d, $a$  select name into nm from public.users where id = auth.uid();$a$, ''))) <> length($a$  select name into nm from public.users where id = auth.uid();$a$) then raise exception '% send', procedure_missing; end if;
  execute replace(d, $a$  select name into nm from public.users where id = auth.uid();$a$, $b$  if coalesce((p->>'all')::boolean, false) and coalesce((c->>'all')::boolean, false) and position('@الكل' in b) > 0 then
    ments := array(select distinct pp.user_id from public.forum_people(p_forum) pp where pp.user_id <> auth.uid());
    meta := meta || jsonb_build_object('all', true);
  end if;
  select name into nm from public.users where id = auth.uid();$b$);
  -- 3) الإعدادات: من لا يرسل المفتاح لا يغيّره
  d := pg_get_functiondef('public.forum_save2(jsonb)'::regprocedure);
  if (length(d) - length(replace(d, $a$coalesce((p->>'max_file_mb')::int, 10)))$a$, ''))) <> length($a$coalesce((p->>'max_file_mb')::int, 10)))$a$) then raise exception '% save', procedure_missing; end if;
  execute replace(d, $a$coalesce((p->>'max_file_mb')::int, 10)))$a$, $b$coalesce((p->>'max_file_mb')::int, 10))),
    teachers_all = coalesce((p->>'teachers_all')::boolean, teachers_all)$b$);
  -- 4) التفاعل: رموز تعبيرية فقط (لا حروف ولا وسوم)، و12 نوعًا على الأكثر في الرسالة
  d := pg_get_functiondef('public.forum_react(uuid,text)'::regprocedure);
  if (length(d) - length(replace(d, $a$p_emoji not in ('👍', '❤️', '🤲')$a$, ''))) <> length($a$p_emoji not in ('👍', '❤️', '🤲')$a$) then raise exception '% react', procedure_missing; end if;
  if (length(d) - length(replace(d, $a$  arr := coalesce(p.reacts->p_emoji, '[]');$a$, ''))) <> length($a$  arr := coalesce(p.reacts->p_emoji, '[]');$a$) then raise exception '% react2', procedure_missing; end if;
  d := replace(d, $a$p_emoji not in ('👍', '❤️', '🤲')$a$, $b$p_emoji is null or char_length(p_emoji) > 10 or p_emoji !~ '^[\u200D\u2190-\u2BFF\uFE0F\U0001F000-\U0001FAFF]+$' or p_emoji !~ '[\u2190-\u2BFF\U0001F000-\U0001FAFF]'$b$);
  execute replace(d, $a$  arr := coalesce(p.reacts->p_emoji, '[]');$a$, $b$  if not p.reacts ? p_emoji and (select count(*) from jsonb_object_keys(p.reacts)) >= 12 then raise exception 'بلغت أنواع التفاعل على هذه الرسالة حدها'; end if;
  arr := coalesce(p.reacts->p_emoji, '[]');$b$);
end $mig$;
