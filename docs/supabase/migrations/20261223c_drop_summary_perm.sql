-- حذف قسم «التقرير الإجمالي»: إزالة مفتاح صلاحيته من الأدوار (حلّت محله لوحة التقارير)
update public.access_roles set perms = perms - 'summary' where perms ? 'summary';
