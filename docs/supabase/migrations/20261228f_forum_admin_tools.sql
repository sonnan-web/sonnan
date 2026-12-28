-- أدوات إدارة الملتقى: تصدير المحادثة (Excel)، تصفير المحتوى، حذف الملتقى نهائيًا.
-- الصلاحية: المدير، أو من له تعديل الملتقيات لكل الخطط (مثل إنشاء الملتقى وإعداده).
-- ملفات المرفقات تحذفها الواجهة من التخزين أولًا (forum_files يعطي قائمتها)، ثم تُستدعى الدالة.

create or replace function public.forum_can_manage()
returns boolean language sql stable security definer set search_path to '' as $$
  select public.get_current_user_role() = 'admin' or (public.has_perm('forums', 'edit') and public.staff_scope_all())
$$;

-- قائمة ملفات مرفقات الملتقى في التخزين
create or replace function public.forum_files(p_forum uuid)
returns table(path text, size bigint)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.forum_can_manage() then raise exception 'ليس لك صلاحية إدارة الملتقيات'; end if;
  return query select o.name, coalesce((o.metadata->>'size')::bigint, 0) from storage.objects o
    where o.bucket_id = 'forum' and split_part(o.name, '/', 1) = p_forum::text;
end $$;

-- المحادثة كاملة للتصدير، ومعها نص الرسائل المحذوفة
create or replace function public.forum_export(p_forum uuid)
returns table(at timestamptz, author text, author_kind text, kind text, body text, state text, reply_to text,
  attachments text, reactions text, pinned boolean, details text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.forum_can_manage() then raise exception 'ليس لك صلاحية إدارة الملتقيات'; end if;
  return query
  select p.created_at, p.author_name,
    case p.author_kind when 'mod' then 'مشرف' when 'teacher' then 'معلم' else 'طالب' end,
    case p.kind when 'announce' then 'إعلان' when 'congrats' then 'تهنئة' when 'meeting' then 'اجتماع' when 'poll' then 'استبيان' else 'رسالة' end,
    case when p.deleted_at is null then p.body else coalesce(d.body, '') end,
    case when p.deleted_at is null then (case when p.edited_at is not null then 'عُدّلت' else '' end)
         when d.by_owner then 'حذفها صاحبها' else 'حذفها المشرف' end,
    case when p.reply_snip is not null then (p.reply_snip->>'a') || ': ' || coalesce(p.reply_snip->>'b', '') end,
    (select string_agg(a->>'name', '، ') from jsonb_array_elements(coalesce(nullif(p.attachments, '[]'), d.attachments, '[]')) a),
    (select string_agg(e.key || ' ' || jsonb_array_length(e.value), '  ') from jsonb_each(coalesce(p.reacts, '{}')) e where jsonb_array_length(e.value) > 0),
    p.pinned,
    case p.kind
      when 'meeting' then concat_ws(' · ', p.meta->>'title', to_char((p.meta->>'at')::timestamptz at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || ' بتوقيت مكة', p.meta->>'url')
      when 'poll' then (p.meta->>'q') || ' — ' || (select string_agg(o.v || ': ' || (select count(*) from public.forum_poll_votes v where v.post_id = p.id and (o.i - 1)::int = any (v.choice)), '، ' order by o.i)
                                                   from jsonb_array_elements_text(p.meta->'options') with ordinality o(v, i))
      when 'congrats' then 'إلى ' || (p.meta->>'to_name')
    end
  from public.forum_posts p left join public.forum_deleted d on d.post_id = p.id
  where p.forum_id = p_forum
  order by p.created_at;
end $$;

-- تصفير المحتوى: تُحذف الرسائل والتصويت والبلاغات وسجل المحذوفات، وتبقى الإعدادات والكتم وموافقة القواعد
create or replace function public.forum_clear(p_forum uuid, p_confirm text)
returns int language plpgsql security definer set search_path to '' as $$
declare f public.forums; n int;
begin
  if not public.forum_can_manage() then raise exception 'ليس لك صلاحية إدارة الملتقيات'; end if;
  select * into f from public.forums where id = p_forum;
  if f.id is null then raise exception 'الملتقى غير موجود'; end if;
  if btrim(coalesce(p_confirm, '')) <> btrim(f.name) then raise exception 'اكتب اسم الملتقى كما هو للتأكيد'; end if;
  delete from public.forum_reports where forum_id = p_forum;
  delete from public.forum_deleted where forum_id = p_forum;
  update public.forum_posts set reply_to = null where forum_id = p_forum and reply_to is not null;
  delete from public.forum_posts where forum_id = p_forum;
  get diagnostics n = row_count;
  update public.forum_reads set last_read_at = now() where forum_id = p_forum;
  return n;
end $$;

-- حذف الملتقى نهائيًا بكل ما فيه
create or replace function public.forum_drop(p_forum uuid, p_confirm text)
returns void language plpgsql security definer set search_path to '' as $$
declare f public.forums;
begin
  if not public.forum_can_manage() then raise exception 'ليس لك صلاحية إدارة الملتقيات'; end if;
  select * into f from public.forums where id = p_forum;
  if f.id is null then raise exception 'الملتقى غير موجود'; end if;
  if btrim(coalesce(p_confirm, '')) <> btrim(f.name) then raise exception 'اكتب اسم الملتقى كما هو للتأكيد'; end if;
  delete from public.forum_reports where forum_id = p_forum;
  delete from public.forum_deleted where forum_id = p_forum;
  update public.forum_posts set reply_to = null where forum_id = p_forum and reply_to is not null;
  delete from public.forum_posts where forum_id = p_forum;
  delete from public.forums where id = p_forum;
end $$;

do $g$
declare fn text;
begin
  foreach fn in array array['forum_can_manage()', 'forum_files(uuid)', 'forum_export(uuid)', 'forum_clear(uuid,text)', 'forum_drop(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end $g$;
