-- تنبيه: جوال المتقدم يطابق جوال طالب مفصول ببريد آخر (المقارنة بآخر 9 أرقام لاختلاف كتابة مفتاح الدولة)
alter table public.applications add column if not exists phone_match jsonb;

create or replace function public.dismissed_by_phone(p_phone text, p_email text) returns jsonb language sql stable security definer set search_path to '' as $f$
  select public.student_prior(u.id) || jsonb_build_object('student_id', s.id, 'name', u.name)
  from public.students s join public.users u on u.id = s.user_id
  where s.status = 'dismissed' and lower(u.email) <> lower(coalesce(p_email, ''))
    and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 9
    and right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9) in (right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 9), right(regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'), 9))
  order by public.student_prior(u.id)->>'ended_on' desc nulls last limit 1
$f$;
revoke all on function public.dismissed_by_phone(text, text) from public, anon, authenticated;

create or replace function public.app_phone_match() returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  begin new.phone_match := public.dismissed_by_phone(new.phone, new.email); exception when others then new.phone_match := null; end;
  return new;
end $f$;
revoke all on function public.app_phone_match() from public, anon, authenticated;
drop trigger if exists bb_phone_match on public.applications;
create trigger bb_phone_match before insert on public.applications for each row execute function public.app_phone_match();
update public.applications set phone_match = public.dismissed_by_phone(phone, email) where (public.dismissed_by_phone(phone, email)->>'ended_on')::date <= created_at::date;

do $mig$
declare d text; k int; ps text[]; f text;
begin
  foreach f in array array['app_try_accept', 'apply_track'] loop
    d := pg_get_functiondef(('public.' || f)::regproc);
    if f = 'app_try_accept' then
      ps := array[E'    return false;\n  end if;\n  begin\n', E'    return false;\n  end if;\n  -- جواله لطالب مفصول ببريد آخر: يخضع لقاعدة المفصول نفسها\n  if ap.phone_match is not null and not coalesce((select a.dismissed_auto from public.plan_admission a where a.plan_id = ap.plan_id), false) then\n    update public.applications set auto_note = ''نجح في اختبار القبول واختار فترته، ولم يُقبل تلقائيًا لأن جواله يطابق جوال طالب مفصول. القرار لك'', updated_at = now() where id = ap.id;\n    return false;\n  end if;\n  begin\n'];
    else
      ps := array['''by_review'', ap.prior', '''by_review'', (ap.phone_match is not null and not coalesce(a.dismissed_auto, false)) or ap.prior'];
    end if;
    for k in 1..array_length(ps, 1) / 2 loop
      if (length(d) - length(replace(d, ps[2*k-1], ''))) / length(ps[2*k-1]) <> 1 then raise exception 'anchor % %', f, k; end if;
      d := replace(d, ps[2*k-1], ps[2*k]);
    end loop;
    execute d;
  end loop;
end $mig$;
