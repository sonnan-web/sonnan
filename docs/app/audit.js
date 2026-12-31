// «سجل النشاط»: من أضاف وعدّل وحذف، ومن دخل وفتح الأقسام وملفات الطلاب. يُعرض في قسمه وفي ملف كل طالب
// القراءة محمية في الخادم: المشرف يرى الكل، وعضو الإدارة يرى حركات طلاب خططه فقط. التراجع للمشرف وحده
(() => {
'use strict';
const A = App, { db, $, $$, esc, toast, confirmBox } = A;

const TBL = {
  plan_recitations: 'رصد تسميع', plan_progress: 'تنفيذ واجب', leave_requests: 'إجازة', discipline_events: 'إجراء انضباط',
  follow_up_actions: 'حالة متابعة', follow_up_contacts: 'تواصل متابعة', students: 'بيانات الطالب', student_private: 'البيانات الشخصية',
  user_profiles: 'ملف مستخدم', users: 'حساب', plan_assignments: 'إسناد خطة', stage_holds: 'إيقاف مرحلة', applications: 'طلب تسجيل',
  plan_admission: 'إعداد التسجيل', program_sections: 'قسم برامج', landing_page: 'الصفحة التعريفية', site_brand: 'هوية المنصة', program_plans: 'خطة', plan_columns: 'مهمة في خطة',
  plan_days: 'يوم في خطة', plan_stages: 'مرحلة خطة', holidays: 'إجازة عامة', exams: 'نموذج اختبار', exam_questions: 'سؤال اختبار',
  exam_attempts: 'محاولة اختبار', teachers: 'معلم', audio_rooms: 'فترة/غرفة صوتية', room_assignments: 'إسناد فترة', room_requests: 'طلب فترة',
  room_reminder_settings: 'تذكير الفترات', usage_settings: 'إعدادات حساب الدقائق', notification_templates: 'قالب إشعار', access_roles: 'مجموعة صلاحيات', staff_access: 'صلاحية عضو إدارة',
  plan_cert: 'إعدادات شهادة أو تهنئة', certificates: 'شهادة', cert_templates: 'تصميم شهادة أو تهنئة'
};
const VERB = { insert: 'أضاف', update: 'عدّل', delete: 'حذف' };
const ROLE = { admin: 'مشرف', staff: 'عضو إدارة', teacher: 'معلم' };
const PAGE = { admin: 'لوحة المشرف', teacher: 'لوحة المعلم', 'student-file': 'ملف طالب', 'teacher-file': 'ملف معلم', plans: 'محرر الخطط', exam: 'محرر الاختبار' };
const FIELD = {
  status: 'الحالة', rec_date: 'تاريخ الرصد', notes: 'ملاحظات', score: 'الدرجة', vals: 'القيم', deductions: 'الخصومات', memo_from: 'من', memo_to: 'إلى',
  errors_total: 'الأخطاء', makes_up_date: 'يعوّض يوم', edit_reason: 'سبب التعديل', superseded_by: 'استُبدل بسجل', teacher_id: 'المعلم', room_id: 'الفترة',
  plan_id: 'الخطة', student_id: 'الطالب', plan_day_id: 'يوم الخطة', date_from: 'من تاريخ', date_to: 'إلى تاريخ', reason: 'السبب', details: 'التفاصيل',
  decided_by: 'صاحب القرار', decided_at: 'وقت القرار', decision_note: 'ملاحظة القرار', kind: 'النوع', event_date: 'التاريخ', level: 'المستوى', label: 'الوصف',
  track: 'المسار', name: 'الاسم', email: 'البريد', phone: 'الجوال', role: 'الدور', nationality: 'الجنسية', residence: 'الإقامة', gender: 'الجنس',
  birth_date: 'تاريخ الميلاد', education: 'التعليم', quran_parts: 'حفظ القرآن', join_date: 'تاريخ الالتحاق', start_date: 'تاريخ البداية',
  start_day: 'يوم البداية', end_date: 'تاريخ النهاية', end_reason: 'سبب النهاية', ended_at: 'انتهى في', is_archived: 'مؤرشف', title: 'العنوان',
  date: 'التاريخ', case_date: 'تاريخ الحالة', action: 'الإجراء', response: 'الرد', result: 'النتيجة', id_type: 'نوع الإثبات', id_number: 'رقم الإثبات',
  attempt_no: 'رقم المحاولة', passed: 'اجتاز', current_plan_id: 'الخطة الحالية', memorized_hadiths: 'المحفوظ', app_status: 'حالة الطلب', closed_at: 'أُغلقت في', reply: 'الرد', channel: 'وسيلة التواصل', contacted_at: 'وقت التواصل', note: 'ملاحظة', due_date: 'الموعد', is_active: 'مفعّل', expires_on: 'ينتهي في', role_id: 'المجموعة', plan_ids: 'الخطط', perms: 'الصلاحيات',
  close_reason: 'سبب الإغلاق', outcome: 'النتيجة النهائية', summary: 'الملخص', action_summary: 'ملخص الإجراء', action_id: 'الإجراء', status_note: 'ملاحظة الحالة',
  student_reply: 'رد الطالب', contact_date: 'تاريخ التواصل', contact_method: 'وسيلة التواصل', method: 'الطريقة', deadline_at: 'المهلة حتى',
  accepted_at: 'وقت القبول', accepted_by: 'قبِله', account_new: 'حساب جديد', answers: 'الإجابات', application_id: 'طلب التسجيل', assignee_id: 'المسند إليه',
  assignee_type: 'نوع المسند إليه', capacity: 'السعة', exam_id: 'الاختبار', exam_name: 'اسم الاختبار', form: 'النموذج', graded_at: 'وقت التصحيح', graded_by: 'المصحّح',
  hold_from: 'الإيقاف من', hold_to: 'الإيقاف إلى', marks: 'الدرجات', meet_url: 'رابط الغرفة', opt_order: 'ترتيب الخيارات', password_set_at: 'تعيين كلمة المرور',
  program_id: 'البرنامج', questions: 'الأسئلة', room_ids: 'الفترات', seq: 'الترتيب', stage: 'المرحلة', started_at: 'وقت البدء', student_hidden: 'مخفي عن الطالب',
  student_ids: 'الطلاب', submitted_at: 'وقت التسليم', taken_by: 'أجراه', tracks: 'المسارات', user_id: 'المستخدم', username: 'اسم المستخدم', volume: 'المجلد',
  prior: 'اشتراك سابق', phone_match: 'جواله يطابق مفصولًا', dismissed_wait_days: 'مدة عودة المفصول (يوم)', withdrawn_wait_days: 'مدة عودة المنسحب (يوم)', dismissed_auto: 'قبول المفصول كأي طالب', withdrawn_auto: 'قبول المنسحب كأي طالب'
};
const fld = k => FIELD[k] || 'حقل آخر';
const NOISE = new Set(['id', 'created_at', 'updated_at', 'created_by', 'updated_by', 'origin_at', 'legacy', 'legacy_ref', 'assigned_at', 'assigned_by']);
const VAL = { approved: 'مقبولة', rejected: 'مرفوضة', pending: 'بانتظار القرار', active: 'نشط', paused: 'موقوف', withdrawn: 'منسحب', dismissed: 'مفصول',
  graduated: 'خاتم', alert: 'تنبيه', warning: 'إنذار', dismissal: 'إحالة للفصل', student: 'طالب', teacher: 'معلم', admin: 'مشرف', staff: 'عضو إدارة' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dt = iso => { const d = new Date(iso); const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(d);
  const t = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh', hour: 'numeric', minute: '2-digit' }).format(d); return { day, t }; };

function fmtVal(k, v, nameOf) {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'نعم' : 'لا';
  if (typeof v === 'object') { const e = Object.entries(v); if (!e.length) return '—'; return e.slice(0, 8).map(([a, b]) => `${a}: ${typeof b === 'object' ? JSON.stringify(b) : b}`).join('، ') + (e.length > 8 ? ' …' : ''); }
  const s = String(v);
  if (UUID.test(s)) return nameOf(s) || '…' + s.slice(-4);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return A.greg(s);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) { const x = dt(s); return A.greg(x.day) + ' ' + x.t; }
  if (k === 'status' && A.STATUS[s]) return A.STATUS[s].label;
  return VAL[s] || s;
}

// الحركة بجملة واحدة مقروءة
function describe(r, ctx, noVerb) {
  if (r.kind === 'login') return 'دخل المنصة';
  if (r.kind === 'page') return 'فتح ' + (PAGE[r.section] || 'صفحة ' + (r.section || ''));
  if (r.kind === 'section') return 'فتح قسم «' + (r.summary || ctx.titles?.[r.section] || r.section || '') + '»';
  if (r.kind === 'student_file') return r.section === 'student_file_print' ? 'فتح الملف الكامل للطالب' : 'فتح ملف الطالب';
  const x = r.after || r.before || {};
  let s = (noVerb ? '' : (VERB[r.kind] || r.kind) + ' ') + (TBL[r.tbl] || r.tbl || '');
  if (r.tbl === 'plan_recitations' && r.kind === 'update' && r.after?.superseded_by) s = (noVerb ? '' : 'عدّل ') + 'رصد تسميع (حُفظت نسخة جديدة)';
  const when = x.rec_date || x.event_date || x.date_from || x.case_date || x.date;
  if (when) s += ' · ' + A.greg(when) + (x.date_to && x.date_to !== x.date_from ? ' إلى ' + A.greg(x.date_to) : '');
  if (r.kind === 'update' && !(r.tbl === 'plan_recitations' && r.after?.superseded_by)) {
    const ks = Object.keys(r.after || {}).filter(k => !NOISE.has(k)).map(k => fld(k));
    if (ks.length) s += ' (' + ks.slice(0, 4).join('، ') + (ks.length > 4 ? '…' : '') + ')';
  }
  return s;
}

function detailHtml(r, ctx) {
  const nameOf = ctx.nameOf;
  const keys = r.kind === 'update' ? Object.keys(r.after || {}) : Object.keys(r.after || r.before || {});
  const rows = keys.filter(k => !NOISE.has(k) && (r.kind === 'update' || (r.after || r.before)[k] != null && (r.after || r.before)[k] !== ''));
  if (!rows.length) return '<p class="muted small">لا تفاصيل.</p>';
  if (r.kind === 'update') return `<div class="tbl-wrap"><table><thead><tr><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${rows.map(k => `<tr><td>${esc(fld(k))}</td><td>${esc(fmtVal(k, r.before?.[k], nameOf))}</td><td><b>${esc(fmtVal(k, r.after?.[k], nameOf))}</b></td></tr>`).join('')}</tbody></table></div>`;
  const src = r.after || r.before;
  return `<div class="tbl-wrap"><table><thead><tr><th>الحقل</th><th>${r.kind === 'delete' ? 'القيمة المحذوفة' : 'القيمة'}</th></tr></thead><tbody>${rows.map(k => `<tr><td>${esc(fld(k))}</td><td>${esc(fmtVal(k, src[k], nameOf))}</td></tr>`).join('')}</tbody></table></div>`;
}

// ctx: { nameOf(uuid), personOf(userId)→{name, role}, studentName(id), titles, isAdmin, student (اختياري), compact, state, people: [{id,name,role}], sections: [[key,label]], onOpenFull(studentId) }
async function mount(el, ctx) {
  const S = ctx.state || (ctx.state = {});
  const T = A.todayMakkah();
  S.from ||= A.addDays(T, -6); S.to ||= T; S.kind ||= 'all'; S.user ||= ''; S.section ||= ''; S.studentQ ||= '';
  if (ctx.student) S.kind = S.kindS || 'all';
  const PAGE_N = ctx.compact ? 30 : 200;
  let rows = [], done = false, busy = false;

  const tools = ctx.compact ? `<div class="seg" style="margin-bottom:8px">${[['all', 'الكل'], ['changes', 'التعديلات'], ['views', 'من فتح ملفه']].map(([k, l]) => `<button type="button" data-ak="${k}" aria-pressed="${S.kind === k}">${l}</button>`).join('')}</div>`
    : `<div class="card" style="--a:var(--blue);margin-bottom:10px"><div class="tbl-tools" style="margin:0;flex-wrap:wrap;gap:8px;align-items:flex-end">
      <div class="seg">${[['all', 'الكل'], ['changes', 'التعديلات'], ['views', 'الدخول والمشاهدة']].map(([k, l]) => `<button type="button" data-ak="${k}" aria-pressed="${S.kind === k}">${l}</button>`).join('')}</div>
      <label class="f" style="margin:0">من<input type="date" id="auFrom" value="${S.from}"></label>
      <label class="f" style="margin:0">إلى<input type="date" id="auTo" value="${S.to}"></label>
      <label class="f" style="margin:0">الشخص<select id="auUser"><option value="">الكل</option>${(ctx.people || []).map(p => `<option value="${p.id}"${S.user === p.id ? ' selected' : ''}>${esc(p.name)} (${esc(ROLE[p.role] || p.role)})</option>`).join('')}</select></label>
      <label class="f" style="margin:0">القسم<select id="auSec"><option value="">الكل</option>${(ctx.sections || []).map(([k, l]) => `<option value="${k}"${S.section === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="f" style="margin:0">الطالب<input id="auStu" placeholder="اسم الطالب" value="${esc(S.studentQ)}"></label>
      <button class="btn ghost sm" id="auClr" type="button">مسح التصفية</button>
    </div></div>`;
  el.innerHTML = `${tools}<div id="auList"><div class="loading">جارٍ التحميل…</div></div><div style="text-align:center;margin-top:8px"><button class="btn ghost sm" id="auMore" type="button" hidden>تحميل المزيد</button></div>
    ${ctx.compact && ctx.onOpenFull ? '<div style="margin-top:6px"><button class="btn ghost sm" id="auFull" type="button">فتح في «سجل النشاط»</button></div>' : ''}`;

  const studentIds = () => {
    if (ctx.student) return [ctx.student];
    const q = A.norm(S.studentQ || ''); if (!q) return null;
    return (ctx.students || []).filter(s => A.norm(s.name || '').includes(q)).slice(0, 150).map(s => s.id);
  };
  async function load(more) {
    if (busy) return; busy = true;
    let q = db.from('activity_log').select('*').order('id', { ascending: false }).limit(PAGE_N);
    if (!ctx.student) q = q.gte('at', S.from + 'T00:00:00+03:00').lt('at', A.addDays(S.to, 1) + 'T00:00:00+03:00');
    if (S.kind === 'changes') q = q.in('kind', ['insert', 'update', 'delete']);
    if (S.kind === 'views') q = q.in('kind', ctx.student ? ['student_file'] : ['login', 'page', 'section', 'student_file']);
    if (S.user) q = q.eq('user_id', S.user);
    if (S.section) q = q.eq('section', S.section);
    const ids = studentIds();
    if (ids) { if (!ids.length) { rows = []; done = true; busy = false; return draw(); } q = q.in('student_id', ids); }
    if (more && rows.length) q = q.lt('id', rows[rows.length - 1].id);
    const { data, error } = await q; busy = false;
    if (error) { $('#auList', el).innerHTML = `<div class="error">${esc(error.message)}</div>`; return; }
    rows = more ? rows.concat(data || []) : (data || []); done = (data || []).length < PAGE_N;
    draw();
  }
  function draw() {
    const box = $('#auList', el); $('#auMore', el).hidden = done;
    if (!rows.length) { box.innerHTML = '<div class="empty">لا حركات في هذه الفترة.</div>'; return; }
    let lastDay = '';
    box.innerHTML = `<div class="tbl-wrap"${ctx.compact ? ' style="max-height:420px"' : ''}><table class="au-tbl"><thead><tr><th>الوقت</th><th>من</th><th>الحركة</th>${ctx.student ? '' : '<th>الطالب</th>'}<th></th></tr></thead><tbody>${rows.map(r => {
      const { day, t } = dt(r.at), p = ctx.personOf(r.user_id) || {};
      const head = day !== lastDay ? (lastDay = day, `<tr class="au-day"><td colspan="${ctx.student ? 4 : 5}">${esc(A.dayName(day) + ' ' + A.hijri(day) + ' · ' + A.greg(day))}</td></tr>`) : '';
      const chg = ['insert', 'update', 'delete'].includes(r.kind);
      const cls = r.kind === 'delete' ? 'bad' : r.kind === 'insert' ? 'ok' : r.kind === 'update' ? 'gold' : 'plain';
      return `${head}<tr data-id="${r.id}"><td class="num" style="white-space:nowrap">${esc(t)}</td>
        <td>${esc(p.name || ROLE[r.role] || 'مستخدم')}<br><span class="hint">${esc(ROLE[r.role] || r.role || '')}</span></td>
        <td>${chg ? `<span class="pill ${cls}">${esc(VERB[r.kind])}</span> ` : ''}${esc(describe(r, ctx, chg))}${r.summary && chg ? `<br><span class="hint">↩ ${esc(r.summary)}</span>` : ''}${r.undone_at ? `<br><span class="pill plain">تم التراجع عنها ${esc(A.greg(dt(r.undone_at).day))}</span>` : ''}</td>
        ${ctx.student ? '' : `<td>${r.student_id ? esc(ctx.studentName(r.student_id) || '—') : '<span class="muted">—</span>'}</td>`}
        <td>${chg ? `<button class="btn ghost sm" type="button" data-det="${r.id}">التفاصيل</button>` : ''}</td></tr>`;
    }).join('')}</tbody></table></div>`;
    $$('[data-det]', box).forEach(b => b.onclick = () => {
      const tr = b.closest('tr'), nx = tr.nextElementSibling;
      if (nx?.classList.contains('au-det')) { nx.remove(); b.textContent = 'التفاصيل'; return; }
      const r = rows.find(x => String(x.id) === b.dataset.det);
      const canUndo = ctx.isAdmin && !ctx.compact && !r.undone_at;
      const d = document.createElement('tr'); d.className = 'au-det';
      d.innerHTML = `<td colspan="${ctx.student ? 4 : 5}" style="background:var(--soft,#f6f8f8)">${detailHtml(r, ctx)}
        ${canUndo ? `<div style="margin-top:8px"><button class="btn danger sm" type="button" data-undo="${r.id}">تراجع عن هذه الحركة</button> <span class="hint">${r.kind === 'delete' ? 'يعيد السجل المحذوف' : r.kind === 'update' ? 'يرجع القيم السابقة' : 'يحذف ما أُضيف'}</span></div>` : ''}
        ${ctx.isAdmin && ctx.compact && !r.undone_at ? '<div class="hint" style="margin-top:6px">التراجع من قسم «سجل النشاط».</div>' : ''}</td>`;
      tr.after(d); b.textContent = 'إخفاء';
      const u = $('[data-undo]', d);
      if (u) u.onclick = async () => {
        if (!(await confirmBox(`التراجع عن: «${describe(r, ctx)}»؟ ${r.kind === 'delete' ? 'سيُعاد السجل المحذوف.' : r.kind === 'update' ? 'سترجع القيم السابقة.' : 'سيُحذف ما أُضيف.'}`, 'تراجع'))) return;
        const { data: msg, error } = await db.rpc('activity_undo', { p_id: r.id });
        if (error) return toast(error.message, true);
        toast(msg || 'تم التراجع'); load(false);
      };
    });
  }
  $$('[data-ak]', el).forEach(b => b.onclick = () => { S.kind = b.dataset.ak; if (ctx.student) S.kindS = S.kind; $$('[data-ak]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); load(false); });
  if (!ctx.compact) {
    const set = (id, k) => $(id, el).onchange = () => { S[k] = $(id, el).value; load(false); };
    set('#auFrom', 'from'); set('#auTo', 'to'); set('#auUser', 'user'); set('#auSec', 'section');
    let tm; $('#auStu', el).oninput = () => { clearTimeout(tm); tm = setTimeout(() => { S.studentQ = $('#auStu', el).value.trim(); load(false); }, 400); };
    $('#auClr', el).onclick = () => { Object.assign(S, { from: A.addDays(T, -6), to: T, kind: 'all', user: '', section: '', studentQ: '' }); mount(el, ctx); };
  }
  $('#auMore', el).onclick = () => load(true);
  if ($('#auFull', el)) $('#auFull', el).onclick = () => ctx.onOpenFull(ctx.student);
  await load(false);
}

window.Audit = { mount, describe, TBL };
})();
