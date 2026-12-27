// «الحسابات والصلاحيات»: حسابات أعضاء الإدارة ومجموعات صلاحياتهم (للمشرف فقط)
(() => {
'use strict';
const A = App, { db, $, $$, esc, toast, drawer, closeDrawer, confirmBox, dataTable } = A;
const ST = { tab: 'users' };
const LV = [['', 'لا يرى'], ['view', 'مشاهدة'], ['edit', 'تعديل']];
// أقسام تُشاهَد فقط (لا تعديل فيها)
const VIEW_ONLY = new Set(['home', 'honor', 'tsess', 'reports', 'activity', 'audit', 'ntlog']);
// أقسام لا تدخل في الصلاحيات: ملف المشرف، وإدارة الحسابات نفسها (للمشرف وحده)
const SKIP = new Set(['profile', 'accounts']);
const arMsg = e => { const m = String(e?.message || e || ''); return /[؀-ۿ]/.test(m) ? m.replace(/^.*?ERROR:\s*/, '') : /foreign key|violates/i.test(m) ? 'لا يمكن الحذف: المجموعة مسندة إلى حسابات' : /duplicate|unique/i.test(m) ? 'يوجد اسم مجموعة مطابق' : 'تعذّر الحفظ، أعد المحاولة'; };
const dateAr = d => d ? `${A.hijri(String(d).slice(0, 10))} (${A.greg(String(d).slice(0, 10))})` : '—';
const today = () => A.todayMakkah();

// أقسام الصلاحيات من قائمة اللوحة نفسها، مع «سجل النشاط»
function sectionGroups(NAV) {
  const g = NAV.map(([name, items]) => [name, items.filter(([k]) => !SKIP.has(k)).map(([k, l]) => [k, l])]).filter(([, it]) => it.length);
  const rep = g.find(([n]) => n === 'التقارير'); const audit = ['audit', 'سجل النشاط (التعديلات والدخول)'];
  if (!g.some(([, it]) => it.some(([k]) => k === 'audit'))) rep ? rep[1].push(audit) : g.push(['التقارير', [audit]]);
  return g;
}
const permSummary = perms => { const v = Object.values(perms || {}); const e = v.filter(x => x === 'edit').length; return `يرى ${v.length} قسمًا${e ? `، ويعدّل ${e}` : '، مشاهدة فقط'}`; };

async function section(el, ctx) {
  const [lst, grp, ext] = await Promise.all([db.rpc('staff_list'), db.from('access_roles').select('*').order('sort').order('name'), db.rpc('staff_extra_list')]);
  if (lst.error || grp.error) throw (lst.error || grp.error);
  const EXTRA = Object.fromEntries((ext.data || []).map(x => [x.user_id, x.perms_extra || {}]));
  const users = (lst.data || []).map(u => ({ ...u, extra: EXTRA[u.user_id] || {} })), groups = grp.data || [];
  const SG = sectionGroups(ctx.NAV), secLabel = Object.fromEntries(SG.flatMap(([, it]) => it));
  const plans = (ctx.D.plans || []).filter(p => p.status !== 'archived');
  const planName = id => plans.find(p => p.id === id)?.name || (ctx.D.plans || []).find(p => p.id === id)?.name || 'خطة محذوفة';
  const useCount = id => users.filter(u => u.role_id === id).length;
  const LVN = { view: 'مشاهدة', edit: 'تعديل', none: 'ممنوع' };
  const extraText = x => Object.entries(x || {}).map(([k, v]) => `${secLabel[k] || k}: ${LVN[v] || v}`).join('، ');
  const reload = () => section(el, ctx);
  const tabs = `<div class="seg" style="margin-bottom:12px">${[['users', `الحسابات (${users.length})`], ['groups', `مجموعات الصلاحيات (${groups.length})`]].map(([k, l]) => `<button type="button" data-acct="${k}" aria-pressed="${ST.tab === k}">${l}</button>`).join('')}</div>`;
  const head = `<div class="sec-h" style="--c:var(--blue)"><b>الحسابات والصلاحيات</b><span>حسابات الإدارة والمصححين والداعمين، وما يراه ويعدّله كل حساب</span>
    <div class="acts">${ST.tab === 'users' ? '<button class="btn gold sm" id="acNew">+ حساب جديد</button>' : '<button class="btn gold sm" id="grNew">+ مجموعة جديدة</button>'}</div></div>`;

  if (ST.tab === 'users') {
    const stOf = u => !u.is_active ? ['موقوف', 'bad'] : u.expires_on && u.expires_on < today() ? ['منتهي', 'plain'] : !u.role_id ? ['بلا مجموعة', 'warn'] : ['نشط', 'ok'];
    el.innerHTML = `${head}${tabs}
      <div class="hintbox">كل حساب يأخذ صلاحياته من <b>مجموعة</b> تحددها له، ويمكنك أن تزيده أو تنقصه في أقسام محددة من «صلاحيات خاصة بهذا الشخص»، وأن تقصره على <b>خطط محددة</b>. التعديلات التي يقوم بها تظهر في «سجل النشاط».
      <br><b>ملاحظة:</b> صاحب الحساب يدخل من صفحة الدخول نفسها، فيرى أقسام مجموعته داخل خططه فقط، ويعدّل فيما له فيه «تعديل». وكل ما يعدّله يظهر في «سجل النشاط».</div>
      <div class="card c-blue" id="acCard"><div class="head"><h3>الحسابات</h3></div><div id="acTbl"></div></div>`;
    const rows = users.map(u => ({ u, name: u.name, email: u.email, group: u.group_name || '—', plans: u.plan_ids ? u.plan_ids.map(planName).join('، ') : 'كل الخطط',
      st: stOf(u)[0], last: u.last_sign_in_at || '', exp: u.expires_on || '' }));
    if (!rows.length) $('#acTbl', el).innerHTML = '<p class="hint" style="padding:12px">لا توجد حسابات بعد. اضغط «+ حساب جديد».</p>';
    else dataTable($('#acTbl', el), { rows, sortKey: 'name', cols: [
      { key: 'name', label: 'الاسم' }, { key: 'email', label: 'البريد', html: r => `<span dir="ltr">${esc(r.email)}</span>` },
      { key: 'group', label: 'المجموعة', html: r => esc(r.group) + (Object.keys(r.u.extra).length ? ` <span class="pill gold" title="${esc(extraText(r.u.extra))}">+ صلاحيات خاصة</span>` : '') }, { key: 'plans', label: 'الخطط' },
      { key: 'exp', label: 'ينتهي', html: r => r.exp ? esc(A.greg(r.exp)) : '<span class="hint">بلا مدة</span>' },
      { key: 'last', label: 'آخر دخول', html: r => r.last ? esc(A.greg(r.last.slice(0, 10))) : '<span class="hint">لم يدخل</span>' },
      { key: 'st', label: 'الحالة', html: r => { const [l, c] = stOf(r.u); return `<span class="pill ${c}">${l}</span>`; } },
      { key: 'act', label: 'خيارات', html: r => `<span class="opts"><button class="btn sm" data-ua="edit" data-id="${r.u.user_id}">تعديل</button>
        <button class="btn ${r.u.is_active ? 'danger' : 'ok'} sm" data-ua="active" data-id="${r.u.user_id}">${r.u.is_active ? 'إيقاف' : 'تفعيل'}</button></span>` }],
      after: root => $$('[data-ua]', root).forEach(b => b.onclick = () => { const u = users.find(x => x.user_id === b.dataset.id); b.dataset.ua === 'edit' ? userForm(u) : setActive(u); }) });
    A.fullscreenBtn && $('#acCard .head', el).appendChild(A.fullscreenBtn($('#acCard', el)));
    $('#acNew', el).onclick = () => userForm(null);
  } else {
    el.innerHTML = `${head}${tabs}
      <div class="hintbox">المجموعة تحدد لكل قسم: <b>لا يرى</b> أو <b>مشاهدة</b> أو <b>تعديل</b>. تغيير المجموعة يسري على كل الحسابات المسندة إليها، إلا ما خُصّص لشخص في «صلاحيات خاصة بهذا الشخص» فيبقى له.</div>
      <div class="g3" id="grList" style="align-items:stretch">${groups.map(g => `<div class="card c-blue" style="display:flex;flex-direction:column;gap:6px">
        <div class="row"><b style="font-size:15px">${esc(g.name)}</b>${g.hide_personal ? '<span class="pill gold">بلا بيانات شخصية</span>' : ''}</div>
        ${g.description ? `<div class="small" style="color:var(--muted)">${esc(g.description)}</div>` : ''}
        <div class="small">${permSummary(g.perms)} · ${useCount(g.id) ? `مسندة إلى ${useCount(g.id)} حساب` : 'غير مسندة'}</div>
        <div class="row" style="justify-content:flex-start;gap:6px;margin-top:auto"><button class="btn sm" data-ga="edit" data-id="${g.id}">تعديل</button>
          <button class="btn ghost sm" data-ga="copy" data-id="${g.id}">نسخ</button>
          <button class="btn danger sm" data-ga="del" data-id="${g.id}"${useCount(g.id) ? ' disabled title="مسندة إلى حسابات"' : ''}>حذف</button></div></div>`).join('')}</div>`;
    $$('[data-ga]', el).forEach(b => b.onclick = () => { const g = groups.find(x => x.id === b.dataset.id);
      ({ edit: () => groupForm(g), copy: () => groupForm({ ...g, id: null, name: g.name + ' (نسخة)' }), del: () => delGroup(g) })[b.dataset.ga](); });
    $('#grNew', el).onclick = () => groupForm(null);
  }
  $$('[data-acct]', el).forEach(b => b.onclick = () => { ST.tab = b.dataset.acct; reload(); });

  // ===== نموذج الحساب =====
  function userForm(u) {
    const isNew = !u, g0 = u?.role_id || '', all = !u || !u.plan_ids, sel = new Set(u?.plan_ids || []);
    const f = (id, label, val, type = 'text', more = '') => `<label class="f" for="${id}">${label}<input id="${id}" type="${type}" value="${esc(val ?? '')}" ${more}></label>`;
    drawer(isNew ? 'حساب جديد' : 'تعديل الحساب: ' + u.name, `
      <div class="card"><div class="g2">
        ${f('uName', 'الاسم *', u?.name)}${f('uEmail', 'البريد الإلكتروني (للدخول) *', u?.email, 'email', 'dir="ltr" autocomplete="off"')}
        ${f('uPhone', 'الجوال', u?.phone, 'tel', 'dir="ltr"')}
        <label class="f" for="uPw">${isNew ? 'كلمة المرور *' : 'كلمة مرور جديدة'} <span class="hint">${isNew ? '6 أحرف على الأقل' : 'اتركها فارغة لتبقى القديمة'}</span><input id="uPw" type="text" dir="ltr" autocomplete="new-password"></label>
      </div></div>
      <div class="card"><label class="f" for="uGroup">مجموعة الصلاحيات *<select id="uGroup"><option value="">— اختر —</option>${groups.map(g => `<option value="${g.id}"${g.id === g0 ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
        <div class="small" id="uGInfo" style="margin-top:6px;color:var(--muted)"></div></div>
      <div class="card"><details id="uXDet"${Object.keys(u?.extra || {}).length ? ' open' : ''}><summary style="cursor:pointer;font-weight:800">صلاحيات خاصة بهذا الشخص <span class="pill gold" id="uXCount"></span></summary>
        <p class="hint" style="margin:6px 0">زِده أو أنقصه عن مجموعته في أقسام محددة. ما تتركه على «كالمجموعة» يتبع المجموعة ويتغيّر معها، وما تخصّصه هنا يبقى له ولو عدّلت المجموعة.</p>
        <div id="uXList">${SG.map(([name, items]) => `<div class="pg"><div class="pg-h">${esc(name)}</div>${items.map(([k, l]) => `<div class="pr" data-xrow="${k}"><span>${esc(l)} <small class="hint" data-xg="${k}"></small></span>
          <div class="seg sm">${[['', 'كالمجموعة'], ['none', 'ممنوع'], ['view', 'مشاهدة'], ['edit', 'تعديل']].filter(([v]) => !(v === 'edit' && VIEW_ONLY.has(k))).map(([v, t]) => `<button type="button" data-xk="${k}" data-xv="${v}">${t}</button>`).join('')}</div></div>`).join('')}</div>`).join('')}</div></details></div>
      <style>.pg{border:1px solid var(--line);border-radius:10px;margin-bottom:8px;overflow:hidden}.pg-h{background:#F4F7F7;padding:6px 10px;font-weight:800;font-size:13px}
        .pr{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid var(--line);font-size:13px;flex-wrap:wrap}.pr.x{background:#FFF8E6}
        .seg.sm button{padding:4px 10px;font-size:12px;min-height:0}</style>
      <div class="card"><b>الخطط التي يراها</b>
        <div class="seg" style="margin:8px 0"><button type="button" data-all="1" aria-pressed="${all}">كل الخطط</button><button type="button" data-all="0" aria-pressed="${!all}">خطط محددة</button></div>
        <div id="uPlans"${all ? ' hidden' : ''} style="display:grid;gap:6px">${plans.map(p => `<label class="opt"><input type="checkbox" data-plan="${p.id}"${sel.has(p.id) ? ' checked' : ''}> ${esc(p.name)}</label>`).join('')}</div>
        <p class="hint" style="margin-top:6px">في «خطط محددة» لا يرى إلا طلاب هذه الخطط وما يخصها.</p></div>
      <div class="card"><div class="g2">${f('uExp', 'ينتهي الحساب في (اختياري)', u?.expires_on, 'date')}
        <label class="f" for="uNote">ملاحظة داخلية<input id="uNote" type="text" value="${esc(u?.note || '')}" placeholder="مثل: مندوب الجهة الداعمة"></label></div>
        <p class="hint">بعد تاريخ الانتهاء يُمنع من الأقسام تلقائيًا.</p></div>
      <p class="error" id="uErr" hidden></p>
      <button class="btn" id="uSave">${isNew ? 'إنشاء الحساب' : 'حفظ التعديلات'}</button>`, root => {
      const extra = { ...(u?.extra || {}) };
      const paintX = () => {
        const g = groups.find(x => x.id === $('#uGroup', root).value), gp = g?.perms || {};
        $$('[data-xk]', root).forEach(b => b.setAttribute('aria-pressed', (extra[b.dataset.xk] || '') === b.dataset.xv));
        $$('[data-xg]', root).forEach(x => { const v = gp[x.dataset.xg]; x.textContent = '· في المجموعة: ' + (v ? LVN[v] : 'لا يرى'); });
        $$('[data-xrow]', root).forEach(r => r.classList.toggle('x', !!extra[r.dataset.xrow]));
        const n = Object.keys(extra).length; $('#uXCount', root).textContent = n ? n + ' قسم' : ''; $('#uXCount', root).hidden = !n;
      };
      $$('[data-xk]', root).forEach(b => b.onclick = () => { b.dataset.xv ? extra[b.dataset.xk] = b.dataset.xv : delete extra[b.dataset.xk]; paintX(); });
      const info = () => { const g = groups.find(x => x.id === $('#uGroup', root).value); $('#uGInfo', root).textContent = g ? `${g.description ? g.description + ' · ' : ''}${permSummary(g.perms)}${g.hide_personal ? ' · بلا بيانات شخصية' : ''}` : ''; paintX(); };
      $('#uGroup', root).onchange = info; info();
      let allP = all;
      $$('[data-all]', root).forEach(b => b.onclick = () => { allP = b.dataset.all === '1'; $$('[data-all]', root).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#uPlans', root).hidden = allP; });
      $('#uSave', root).onclick = async () => {
        const err = m => { $('#uErr', root).textContent = m; $('#uErr', root).hidden = false; };
        const pids = allP ? null : $$('[data-plan]:checked', root).map(c => c.dataset.plan);
        const pw = $('#uPw', root).value.trim();
        if (!$('#uName', root).value.trim() || !$('#uEmail', root).value.trim()) return err('اكتب الاسم والبريد الإلكتروني');
        if (isNew && !pw) return err('اكتب كلمة المرور');
        if (pw && pw.length < 6) return err('كلمة المرور يجب ألا تقل عن 6 أحرف');
        if (!$('#uGroup', root).value) return err('اختر مجموعة الصلاحيات');
        if (pids && !pids.length) return err('اختر خطة واحدة على الأقل، أو «كل الخطط»');
        const b = $('#uSave', root); b.disabled = true;
        const { data: uid, error } = await db.rpc('staff_save', { p_user: u?.user_id || null, p_name: $('#uName', root).value, p_email: App.cleanEmail($('#uEmail', root).value), p_phone: $('#uPhone', root).value,
          p_password: pw || null, p_role_id: $('#uGroup', root).value, p_plan_ids: pids, p_expires: $('#uExp', root).value || null, p_note: $('#uNote', root).value });
        if (!error) { const r2 = await db.rpc('staff_set_extra', { p_user: uid || u?.user_id, p_extra: extra }); if (r2.error) { b.disabled = false; return err('حُفظ الحساب، وتعذّر حفظ الصلاحيات الخاصة: ' + arMsg(r2.error)); } }
        b.disabled = false;
        if (error) return err(arMsg(error));
        closeDrawer(); toast(isNew ? 'أُنشئ الحساب' : 'حُفظت التعديلات');
        if (isNew) credBox(App.cleanEmail($('#uEmail', root).value), pw);
        reload();
      };
    });
  }
  // بيانات الدخول بعد الإنشاء لنسخها وإرسالها لصاحب الحساب
  function credBox(email, pw) {
    const url = new URL('index.html', location.href).href, txt = `رابط الدخول: ${url}\nالبريد: ${email}\nكلمة المرور: ${pw}`;
    drawer('بيانات الدخول', `<p class="small">أرسلها لصاحب الحساب. كلمة المرور لا تظهر مرة أخرى بعد إغلاق هذه النافذة.</p>
      <pre style="white-space:pre-wrap;direction:rtl;background:#F4F7F7;border:1px solid var(--line);border-radius:10px;padding:10px;font:inherit">${esc(txt)}</pre>
      <button class="btn" id="cbCopy">نسخ</button>`, root => { $('#cbCopy', root).onclick = () => navigator.clipboard.writeText(txt).then(() => toast('نُسخت'), () => toast('انسخها يدويًا', true)); });
  }
  async function setActive(u) {
    const to = !u.is_active;
    if (!await confirmBox(to ? `تفعيل حساب «${u.name}»؟` : `إيقاف حساب «${u.name}»؟ لا يستطيع الدخول حتى تعيد تفعيله، ويبقى سجل نشاطه محفوظًا.`, to ? 'تفعيل' : 'إيقاف', !to)) return;
    const { error } = await db.rpc('staff_set_active', { p_user: u.user_id, p_active: to });
    if (error) return toast(arMsg(error), true);
    toast(to ? 'فُعّل الحساب' : 'أُوقف الحساب'); reload();
  }

  // ===== محرر المجموعة =====
  function groupForm(g) {
    const isNew = !g?.id, perms = { ...(g?.perms || {}) };
    drawer(isNew ? 'مجموعة صلاحيات جديدة' : 'تعديل المجموعة: ' + g.name, `
      <div class="card"><div class="g2"><label class="f" for="gName">اسم المجموعة *<input id="gName" type="text" maxlength="60" value="${esc(g?.name || '')}"></label>
        <label class="f" for="gDesc">وصف مختصر<input id="gDesc" type="text" maxlength="140" value="${esc(g?.description || '')}"></label></div>
        <label class="opt" style="margin-top:8px"><input type="checkbox" id="gHide"${g?.hide_personal ? ' checked' : ''}> إخفاء البيانات الشخصية (الجوال، البريد، الهوية، الجواز، تاريخ الميلاد)</label></div>
      <div class="card"><div class="row"><b>الأقسام</b><span class="opts"><button class="btn ghost sm" type="button" id="gAllV">الكل مشاهدة</button><button class="btn ghost sm" type="button" id="gNone">مسح الكل</button></span></div>
        <div id="gPerms" style="margin-top:8px">${SG.map(([name, items]) => `<div class="pg"><div class="pg-h">${esc(name)}</div>${items.map(([k, l]) => `<div class="pr"><span>${esc(l)}</span>
          <div class="seg sm">${LV.filter(([v]) => !(v === 'edit' && VIEW_ONLY.has(k))).map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${(perms[k] || '') === v}">${t}</button>`).join('')}</div></div>`).join('')}</div>`).join('')}</div></div>
      <style>.pg{border:1px solid var(--line);border-radius:10px;margin-bottom:8px;overflow:hidden}.pg-h{background:#F4F7F7;padding:6px 10px;font-weight:800;font-size:13px}
        .pr{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid var(--line);font-size:13px;flex-wrap:wrap}
        .seg.sm button{padding:4px 10px;font-size:12px;min-height:0}</style>
      ${(() => { const xs = users.filter(x => x.role_id === g?.id && Object.keys(x.extra).length); return xs.length ? `<div class="hintbox">لهؤلاء صلاحيات خاصة تبقى كما هي مهما عدّلت المجموعة: ${xs.map(x => `<b>${esc(x.name)}</b> (${esc(extraText(x.extra))})`).join('؛ ')}</div>` : ''; })()}
      <p class="error" id="gErr" hidden></p>
      <button class="btn" id="gSave">${isNew ? 'إنشاء المجموعة' : 'حفظ'}</button>`, root => {
      const paint = () => $$('[data-k]', root).forEach(b => b.setAttribute('aria-pressed', (perms[b.dataset.k] || '') === b.dataset.v));
      $$('[data-k]', root).forEach(b => b.onclick = () => { b.dataset.v ? perms[b.dataset.k] = b.dataset.v : delete perms[b.dataset.k]; paint(); });
      $('#gAllV', root).onclick = () => { SG.forEach(([, it]) => it.forEach(([k]) => { if (perms[k] !== 'edit') perms[k] = 'view'; })); paint(); };
      $('#gNone', root).onclick = () => { Object.keys(perms).forEach(k => delete perms[k]); paint(); };
      $('#gSave', root).onclick = async () => {
        const err = m => { $('#gErr', root).textContent = m; $('#gErr', root).hidden = false; };
        const name = $('#gName', root).value.trim(); if (!name) return err('اكتب اسم المجموعة');
        if (!Object.keys(perms).length) return err('حدّد قسمًا واحدًا على الأقل');
        const row = { name, description: $('#gDesc', root).value.trim() || null, perms, hide_personal: $('#gHide', root).checked, updated_at: new Date().toISOString(), updated_by: ctx.me.id };
        const b = $('#gSave', root); b.disabled = true;
        const { error } = isNew ? await db.from('access_roles').insert({ ...row, sort: 100 }) : await db.from('access_roles').update(row).eq('id', g.id);
        b.disabled = false;
        if (error) return err(arMsg(error));
        closeDrawer(); toast(isNew ? 'أُنشئت المجموعة' : 'حُفظت المجموعة'); reload();
      };
    });
  }
  async function delGroup(g) {
    if (useCount(g.id)) return toast('المجموعة مسندة إلى حسابات، غيّر مجموعتهم أولًا', true);
    if (!await confirmBox(`حذف مجموعة «${g.name}»؟`, 'حذف')) return;
    const { error } = await db.from('access_roles').delete().eq('id', g.id);
    if (error) return toast(arMsg(error), true);
    toast('حُذفت المجموعة'); reload();
  }
}

window.Accounts = { section };
})();
