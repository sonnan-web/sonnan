-- توحيد الجنسيات: كل الصيغ (سوري/سورية/سوريا/السوري، أثيوبي/إثيوبية، مصرى…) تُحفظ باسم واحد
-- المفتاح: بلا تشكيل، الهمزات ألف، ى=ي، ة=ه، بلا «ال» في أوله، بلا تاء التأنيث، «يا» في آخره = «ي»
create or replace function public.nat_key(v text) returns text language plpgsql immutable as $$
declare t text;
begin
  if v is null then return null; end if;
  t := lower(btrim(v));
  t := regexp_replace(t, '[ًٌٍَُِّْـ]', '', 'g');
  t := translate(t, 'أإآٱىة', 'اااايه');
  t := regexp_replace(t, '[،,.\-_/():]', ' ', 'g');
  t := regexp_replace(t, '(ال)?جنسيه', ' ', 'g');
  t := btrim(regexp_replace(t, '\s+', ' ', 'g'));
  t := regexp_replace(t, '^ال', '');
  t := regexp_replace(t, 'ه$', '');
  t := regexp_replace(t, 'يا$', 'ي');
  return t;
end $$;

create table if not exists public.nationality_names (
  canonical text not null,
  alias text not null,
  key text generated always as (public.nat_key(alias)) stored,
  primary key (alias)
);
alter table public.nationality_names enable row level security;
drop policy if exists read_all on public.nationality_names;
create policy read_all on public.nationality_names for select to authenticated using (true);
drop policy if exists admin_write on public.nationality_names;
create policy admin_write on public.nationality_names for all to authenticated using ((select public.get_current_user_role()) = 'admin') with check ((select public.get_current_user_role()) = 'admin');

insert into public.nationality_names (canonical, alias)
select c, a from (values
  ('سعودي','سعودي|السعودية|المملكة العربية السعودية|saudi|saudi arabia|ksa'),
  ('مصري','مصري|مصر|egypt|egyptian'),
  ('يمني','يمني|اليمن|yemen|yemeni'),
  ('سوري','سوري|سوريا|سورية|syria|syrian'),
  ('عراقي','عراقي|العراق|iraq|iraqi'),
  ('أردني','أردني|الأردن|jordan|jordanian'),
  ('فلسطيني','فلسطيني|فلسطين|palestine|palestinian'),
  ('لبناني','لبناني|لبنان|lebanon|lebanese'),
  ('كويتي','كويتي|الكويت|kuwait|kuwaiti'),
  ('قطري','قطري|قطر|qatar|qatari'),
  ('بحريني','بحريني|البحرين|bahrain|bahraini'),
  ('إماراتي','إماراتي|الإمارات|الامارات العربية المتحدة|uae|emirati'),
  ('عماني','عماني|عمان|سلطنة عمان|oman|omani'),
  ('سوداني','سوداني|السودان|sudan|sudanese'),
  ('ليبي','ليبي|ليبيا|libya|libyan'),
  ('تونسي','تونسي|تونس|tunisia|tunisian'),
  ('جزائري','جزائري|الجزائر|algeria|algerian'),
  ('مغربي','مغربي|المغرب|morocco|moroccan'),
  ('موريتاني','موريتاني|موريتانيا|mauritania|mauritanian'),
  ('صومالي','صومالي|الصومال|somalia|somali'),
  ('جيبوتي','جيبوتي|djibouti'),
  ('جزر القمر','قمري|جزر القمر|comoros'),
  ('إثيوبي','إثيوبي|إثيوبيا|اثيوبيا|أثيوبيا|ethiopia|ethiopian'),
  ('إريتري','إريتري|إريتريا|eritrea|eritrean'),
  ('كيني','كيني|كينيا|kenya|kenyan'),
  ('تنزاني','تنزاني|تنزانيا|tanzania|tanzanian'),
  ('أوغندي','أوغندي|أوغندا|uganda|ugandan'),
  ('نيجيري','نيجيري|نيجيريا|nigeria|nigerian'),
  ('نيجري','نيجري|النيجر|niger|nigerien'),
  ('تشادي','تشادي|تشاد|chad|chadian'),
  ('مالي','مالي|mali|malian'),
  ('سنغالي','سنغالي|السنغال|senegal|senegalese'),
  ('غامبي','غامبي|غامبيا|gambia|gambian'),
  ('غيني','غيني|غينيا|guinea|guinean'),
  ('غاني','غاني|غانا|ghana|ghanaian'),
  ('بنيني','بنيني|بنين|benin|beninese'),
  ('توغولي','توغولي|توغو|togo|togolese'),
  ('بوركيني','بوركيني|بوركينا فاسو|burkina faso'),
  ('إيفواري','إيفواري|ساحل العاج|كوت ديفوار|ivory coast'),
  ('كاميروني','كاميروني|الكاميرون|cameroon|cameroonian'),
  ('جنوب أفريقي','جنوب أفريقي|جنوب أفريقيا|south africa|south african'),
  ('تركي','تركي|تركيا|turkey|türkiye|turkish'),
  ('إيراني','إيراني|إيران|iran|iranian'),
  ('أفغاني','أفغاني|أفغانستان|afghanistan|afghan'),
  ('باكستاني','باكستاني|باكستان|pakistan|pakistani'),
  ('هندي','هندي|الهند|india|indian'),
  ('بنغلاديشي','بنغلاديشي|بنغلاديش|بنجلاديش|بنجلاديشي|بنغلادش|bangladesh|bangladeshi'),
  ('سريلانكي','سريلانكي|سريلانكا|sri lanka|sri lankan'),
  ('نيبالي','نيبالي|نيبال|nepal|nepali'),
  ('إندونيسي','إندونيسي|إندونيسيا|indonesia|indonesian'),
  ('ماليزي','ماليزي|ماليزيا|malaysia|malaysian'),
  ('فلبيني','فلبيني|الفلبين|philippines|filipino'),
  ('تايلندي','تايلندي|تايلاند|thailand|thai'),
  ('صيني','صيني|الصين|china|chinese'),
  ('أوزبكي','أوزبكي|أوزبكستان|uzbekistan|uzbek'),
  ('طاجيكي','طاجيكي|طاجيكستان|طاجكستان|tajikistan|tajik'),
  ('قرغيزي','قرغيزي|قيرغيزستان|kyrgyzstan|kyrgyz'),
  ('كازاخي','كازاخي|كازاخستان|kazakhstan|kazakh'),
  ('تركمانستاني','تركمانستاني|تركمانستان|turkmenistan'),
  ('أذربيجاني','أذربيجاني|أذربيجان|azerbaijan|azerbaijani'),
  ('روسي','روسي|روسيا|russia|russian'),
  ('شيشاني','شيشاني|الشيشان|chechen'),
  ('ألباني','ألباني|ألبانيا|albania|albanian'),
  ('بوسني','بوسني|البوسنة|البوسنة والهرسك|bosnia|bosnian'),
  ('صربي','صربي|صربيا|serbia|serbian'),
  ('كوسوفي','كوسوفي|كوسوفو|kosovo'),
  ('مقدوني','مقدوني|مقدونيا|macedonia|macedonian'),
  ('بريطاني','بريطاني|بريطانيا|المملكة المتحدة|uk|united kingdom|british'),
  ('فرنسي','فرنسي|فرنسا|france|french'),
  ('ألماني','ألماني|ألمانيا|germany|german'),
  ('هولندي','هولندي|هولندا|netherlands|dutch'),
  ('بلجيكي','بلجيكي|بلجيكا|belgium|belgian'),
  ('سويدي','سويدي|السويد|sweden|swedish'),
  ('أمريكي','أمريكي|أمريكا|امريكي|الولايات المتحدة|usa|us|american'),
  ('كندي','كندي|كندا|canada|canadian'),
  ('أسترالي','أسترالي|أستراليا|australia|australian')
) v(c, list), unnest(string_to_array(list, '|')) a
on conflict (alias) do update set canonical = excluded.canonical;

create or replace function public.canon_nationality(v text) returns text language plpgsql stable set search_path = public as $$
declare k text; r text; w text; s text;
begin
  if v is null or btrim(v) = '' then return null; end if;
  k := public.nat_key(v);
  select canonical into r from nationality_names where key = k limit 1;
  if r is not null then return r; end if;
  -- صيغة بكلمتين مثل «كيني kenyan»: تُجرّب كل كلمة
  foreach w in array string_to_array(k, ' ') loop
    select canonical into r from nationality_names where key = public.nat_key(w) limit 1;
    if r is not null then return r; end if;
  end loop;
  -- غير موجودة في القائمة: إن كانت صفة نسبة (تنتهي بياء النسبة) توحَّد بلا «ال» ولا تأنيث، وإلا تبقى كما كُتبت
  if v ~ '^[؀-ۿ]+$' then
    s := regexp_replace(regexp_replace(regexp_replace(translate(btrim(v), 'ىة', 'يه'), '^ال', ''), 'ه$', ''), 'يا$', 'ي');
    if s ~ 'ي$' then return s; end if;
  end if;
  return btrim(v);
end $$;

create or replace function public.nationality_guard() returns trigger language plpgsql set search_path = public as $$
begin new.nationality := public.canon_nationality(new.nationality); return new; end $$;
drop trigger if exists nationality_canon on public.students;
create trigger nationality_canon before insert or update of nationality on public.students for each row execute function public.nationality_guard();
drop trigger if exists nationality_canon on public.user_profiles;
create trigger nationality_canon before insert or update of nationality on public.user_profiles for each row execute function public.nationality_guard();

update public.students set nationality = nationality where nationality is not null;
update public.user_profiles set nationality = nationality where nationality is not null;

-- ما يظهر للمعلم في «رصد جلسة التسميع»: كل الطلاب، أو طلاب فتراته المسندة إليه فقط
alter table public.teachers add column if not exists record_scope text not null default 'all' check (record_scope in ('all', 'assigned'));

-- روابط إضافية للخطة، وعمود نعم/لا يعرض مقدار نطاق (مثل مقدار الحفظ)
alter table public.program_plans add column if not exists extra_links jsonb not null default '[]'::jsonb;
alter table public.plan_columns add column if not exists shows_column_id uuid references public.plan_columns(id) on delete set null;

-- «لمن تظهر»: إضافة «لا أحد» (عمود للحساب فقط)
alter table public.plan_columns drop constraint if exists plan_columns_executor_check;
alter table public.plan_columns add constraint plan_columns_executor_check check (executor in ('student', 'teacher', 'both', 'info', 'none'));

-- عمود «تفاصيل لمهمة»: يظهر داخل بطاقة مهمة أخرى بلا علامة إنجاز مستقلة
alter table public.plan_columns add column if not exists detail_of uuid references public.plan_columns(id) on delete set null;

-- «تقييم الضبط» منفصل عن «عليها درجة» (الالتزام)، ودالة الالتزام والضبط، ولوحة الشرف بالالتزام
-- (النص الكامل لدالتي plan_commitment و honor_board كما طُبّق في المشروع)
alter table public.plan_columns add column if not exists graded boolean not null default false;
alter table public.plan_columns add column if not exists grade_weight numeric;
update public.plan_columns set graded = counts where graded = false and counts;
-- انظر migration «commitment_and_precision» في Supabase للنص الكامل لـ plan_commitment و honor_board

-- المراحل والاختبارات: الجداول plan_stages, exams, exam_questions, exam_attempts, stage_holds
-- والدوال stage_bounds, sync_stage_holds, close_stage_hold, start_exam, exam_paper, grade_attempt_auto, submit_exam, grade_attempt, oral_result
-- وتحديث plan_commitment لاستبعاد أيام التوقف — انظر migration «stages_and_exams» في Supabase للنص الكامل
-- وجدولة: select cron.schedule('sync-stage-holds', '7 * * * *', 'select public.sync_stage_holds()');

-- إجراءات المشرف: حالة «مفصول»، وخاتمة الحالة، وسجل تواصل متعدد، وإنهاء التحاق الطالب وإعادته
-- انظر migration «supervisor_actions» في Supabase (follow_up_contacts, end_student, reactivate_student)

-- خيارات المرحلة: basis (plan/recitation/execution) و hold_enabled و stop_value، وتحديث stage_bounds — انظر migration «stage_options»

-- الإنجاز والتعثر الموحّدان: plan_columns.is_progress (مهمة الإنجاز) و program_plans.progress_by (من ينفّذ الإنجاز: teacher/student/either/both)
-- والدالة plan_metrics(p_plan, p_from, p_to, p_student) ← iltizam, dabt, ach, ach_days, ach_due, ach_total, ach_left, elapsed, stumbles, stumble_dates
-- و plan_commitment صارت غلافًا لها — انظر migration «plan_metrics» في Supabase للنص الكامل

-- التقدّم بالتنفيذ الفعلي: plan_timeline(p_student, p_plan) يبني مسار كل طالب يومًا بيوم (يوم الخطة، التقدّم، ما بلغه في المهمة الأساسية، التعثر)
-- يتقدّم يوم الخطة بكل جلسة رُصدت فيها المهمة الأساسية (أو تعليم الطالب حسب «لمن تظهر» وتنفيذ الطالب)، ولا يتقدّم في الغياب،
-- وإذا سبق رصدُه أيامًا قادمة تُعدّ منجزة. plan_metrics و sync_stage_holds صارتا مبنيّتين عليه — انظر migrations:
-- plan_timeline_execution, plan_timeline_access, plan_timeline_content_jump, plan_metrics_on_timeline, sync_stage_holds_on_timeline

-- plan_timeline_core: الحساب الداخلي بلا قيود (لا يُستدعى من المتصفح)، و plan_timeline للعرض مع قيد الطالب على نفسه.
-- plan_metrics و sync_stage_holds تستخدمان النسخة الداخلية حتى تظهر لوحة الشرف كاملة للطالب.
-- نسخة أسرع تحمّل سجلات كل طالب مرة واحدة — انظر migrations: plan_timeline_core_split, plan_timeline_core_fast

-- نظام التنبيهات والإنذارات: discipline_events.track (recitation/execution) و seq و plan_id، وفهرس فريد (student_id, kind, track, event_date)
-- track_stumbles_core / track_stumbles: أيام التعثر لكل مسار (يوم لم يُرصد فيه شيء نهائيًا)، والاستئذان الزائد على الحد في كل مدة يُحسب تعثرًا
-- disc_period_key: مفتاح مدة العدّ. plan_metrics.stumbles = أيام التعثر في أي مسار — انظر migrations: discipline_tracks, track_stumbles_leave_over_limit

-- نظام الإشعارات: notifications.scheduled_at/batch_id/template_id/action_id وحالات scheduled/sending/cancelled،
-- notification_templates و notification_rule_log، والدوال release_scheduled_notifications (كل دقيقة) و run_notification_rules (كل ساعة)
-- و fill_template و rule_matches و cancel_scheduled_notifications، والبريد عبر Google Apps Script: email_secret_create و email_status و email_claim و email_done
-- انظر migrations: notifications_system, notifications_cancel_scheduled

-- حالات اليوم الموحّدة: day_states_core / day_states (done ناقص partial، stumble، stumble_madeup، leave، leave_madeup، leave_over، hold، pending)
-- «استدراك نقص» = تعويض بلا يوم (makes_up_date فارغ): يسدّ النقص ولا يُقدّم يوم الخطة (تعديل plan_timeline_core)
-- exams.open_after_days/open_after_kind و exam_open_date وبوابة في start_exam، و plan_progress.vals و program_plans.student_input
-- انظر migrations: day_states_catchup_exam_delay, day_states_align_tracks

-- السرعة: student_cache (مسار كل طالب tl ومقاييسه metrics في سطر واحد يُحدَّث مكانه، بلا حذف)
-- plan_timeline_compute / plan_metrics_compute = الحساب الفعلي؛ plan_timeline_core و plan_metrics (بلا مدة) تقرأ من student_cache
-- refresh_student_cache يُستدعى بمشغّلات tl_touch_students / tl_touch_plan على الرصد والتعليم والإجازات والتوقفات والإسناد والطلاب والخطط وأعمدتها وأيامها،
-- و refresh_stale_timelines كل ساعة (cron refresh-timelines). day_state_counts للأعداد في مدة. فهارس perf_indexes.
-- sync_stage_holds: المرحلة المضافة لخطة جارية لا توقف من تجاوزها قبل إضافتها (stage_holds_only_after_stage_added)
-- timeline_cache / timeline_meta / metrics_cache: جداول من محاولة سابقة لم تعد مستخدمة

-- حالات اليوم الأربع في day_states_core: done (يشمل الناقص)، stumble (يشمل الاستئذان فوق الحد)، leave، madeup، ومعها hold و pending (day_states_four)

-- نظام الانضباط بمستويات تسميها: discipline_rules.levels = { recitation: [{name, every}], execution: [...] }
-- المستوى الأول من أيام التعثر وكل مستوى من الذي قبله. discipline_events.level و label، و kind = L0, L1… (discipline_levels)

-- الإجازات العامة: holidays(name, date_from, date_to, plan_id, student_ids) — plan_id و student_ids فارغان = كل الخطط (holidays_a_table)
-- plan_timeline_compute يتخطى أيام الإجازة العامة كأنها ليست أيام خطة، وأيام طلب الإجازة المقبول kind = 'vacation' (holidays_b_compute)
-- day_states_core: vacation → 'vacation' أو 'madeup' إن عُوّض. حد الاستئذان يعدّ kind = 'leave' (استئذان المعلم) فقط
-- tl_touch_all على holidays يحدّث ذاكرة كل الطلاب عند أي تغيير (holidays_c_trigger)

-- الاختبارات (exams_forms_a…f):
-- plan_stages: pre_mode ('stop' | 'task')، pre_task (أول عمود في المهمة)، pre_from، pre_to، pre_days — مهمة محددة قبل الاختبار
-- exams: dist ('bank' | 'forms')، opt_shuffle، points_mode ('auto' | 'manual'). exam_questions.form = رقم النموذج (1 = أ)
-- exam_attempts: form، opt_order { qid: [ترتيب الخيارات الأصلي كما ظهر] }، taken_by (المعلم في الاختبار عنده)
-- exam_make_attempt: نموذج لم يختبره الطالب والأقل استعمالًا، وخلط الأسئلة والخيارات. start_exam للطالب، start_oral_exam للمعلم والمشرف
-- exam_paper يعرض الخيارات بترتيب المحاولة، والإجابات للمعلم والمشرف فقط. grade_attempt_auto يرد رقم الخيار لأصله قبل التصحيح
-- plan_timeline_compute: أول pre_days يوم من التوقف kind = 'pretask' (تُحسب حضورًا وتعثرًا ولا تُقدّم يوم الخطة)، وtrack_stumbles_core يعدّها في التسميع
-- exam_open_date: يُفتح الاختبار بعد أيام المهمة المحددة

-- حالة الطالب (student_status_a…e):
-- plan_assignments.summary: ملخص الخطة يُحفظ تلقائيًا عند إنهائها (trigger pa_end_summary → plan_summary)
-- holidays.kind: 'holiday' أو 'pause' (إيقاف طالب) أو 'pause_void' (إيقاف أُلغي أثره)
-- plan_columns.counter: عمود رقمي يظهر عدّادًا (+ و −) — نوع «تكرار»
-- pause_student: الحالة paused وإيقاف بلا نهاية، فأيامه ليست أيام خطة. restore_student: يُغلق الإيقاف، أو يعيد المنسحب/المفصول وخطته ودخوله وتُحسب فترة غيابه إيقافًا

-- إجراءات المشرف (actions_a_contact_columns): follow_up_contacts.status و reason و tracks — كل إجراء صف مستقل بحالته وسببه ومساره
-- اتخاذ إجراء يسجّل المستوى المستحق في discipline_events كي لا يُستحق مرة ثانية في المدة نفسها

-- توقيت الاختبار من المرحلة فقط (exams_g_open_from_stage_only): exam_open_date = بداية التوقف، أو بعد أيام المهمة المحددة قبل الاختبار. open_after_days لم يعد يُستعمل

-- المؤشران المستقلان (plan_pointer_mode_cols): program_plans.pointer_mode ('auto' | 'separate') و measure_by ('recitation' | 'execution')
-- plan_timeline_compute_u / plan_timeline_core_u / plan_timeline_u: في «مستقلان» مؤشر للطالب (day_n/adv/cov*) يتقدم بتعليمه وحده،
--   ومؤشر للمعلم (t_day_n/t_adv/t_cov*) يتقدم برصد التسميع وحده؛ وفي غيره t_* = نفس قيم المؤشر الواحد. refresh_student_cache يستعملها.
-- plan_metrics_compute و sync_stage_holds: الإنجاز والختم وتوقف المرحلة على مؤشر المعلم إذا measure_by = 'recitation'، وعلى مؤشر الطالب إذا 'execution'.
-- دوال plan_timeline_*_t نسخة سابقة غير مستعملة (لم تُحذف لأن الحذف يحتاج موافقة لم تصل)، ويمكن حذفها يدويًا.
-- نشاط المستخدمين (app_visits): صف لكل مستخدم في كل يوم (بتوقيت مكة): first_at/last_at/opens، standalone (ثبّت التطبيق)، push، platform، tz.
--   القراءة للمشرف فقط (RLS)، والكتابة عبر log_visit(p_standalone, p_push, p_platform, p_tz) فقط (security definer، auth.uid()).
--   user_last_sign_in(): للمشرف فقط، last_sign_in_at من auth.users لعرض آخر دخول قبل بدء التسجيل.
