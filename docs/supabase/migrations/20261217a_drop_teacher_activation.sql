-- حذف رابط تفعيل المعلمين المؤقت (أُنشئ في 20261216a) بطلب صاحب المنصة بعد انتهاء الحاجة إليه.
-- يُحذف: الدوال التي يصل إليها الزائر بلا دخول، والجدولان المؤقتان (نافذة الرابط ومحاولات التحقق). حسابات المعلمين لا تتأثر.
drop function if exists public.ta_activate(uuid, text, text, text);
drop function if exists public.ta_list();
drop function if exists public.ta_open();
drop table if exists public.teacher_activation_tries;
drop table if exists public.teacher_activation_window;
