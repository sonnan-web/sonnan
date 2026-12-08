/* منصة سنن — قسم «القبول والتسجيل» في لوحة المشرف (ملف مستقل يُحمَّل في admin.html)
   المرحلة 1: الصفحة التعريفية (المحتوى والأرقام والرحلة) والبرامج المتاحة للتسجيل. */
(function () {
  'use strict';
  const A = window.App, { db, $, $$, esc, fmtNum, toast } = A;

  // المؤشرات التي يمكن عرضها في الصفحة التعريفية (تحسبها قاعدة البيانات مجمّعة بلا أسماء)
  const STATS = {
    students_active: 'طالب منتظم',
    hadiths: 'حديث محفوظ',
    nationalities: 'جنسية',
    sessions: 'جلسة تسميع',
    sessions_month: 'جلسة تسميع هذا الشهر',
    teachers: 'معلم',
    students_graduated: 'طالب خاتم',
    plans_open: 'برنامج مفتوح للتسجيل',
    custom: 'رقم تكتبه بنفسك'
  };
  const TEST = { none: 'بلا اختبار', session: 'جلسة تسميع مع معلم', questions: 'أسئلة إلكترونية' };
  const MODE = { open: 'مفتوح الآن', scheduled: 'يفتح في تاريخ محدد', closed: 'مغلق' };
  const STATE = { open: ['مفتوح', 'ok'], soon: ['يفتح قريبًا', 'warn'], closed: ['مغلق', 'plain'] };

  const secHead = (title, sub, color, acts) => `<div class="sec-h" style="--c:var(--${color || 'gold'})"><b>${esc(title)}</b>${sub ? `<span>${sub}</span>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
  const arMsg = e => { const m = String(e?.message || e || ''); if (/permission|policy|42501/i.test(m)) return 'ليس لديك صلاحية لهذا الإجراء'; if (/fetch|network/i.test(m)) return 'تعذّر الاتصال، تحقق من الإنترنت وأعد المحاولة'; return m || 'حدث خطأ غير متوقع'; };
  const clean = s => String(s ?? '').trim();
  // مقارنة محتوى بغض النظر عن ترتيب المفاتيح
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v ?? null);
  const stateOf = (a, today) => !a || a.reg_mode === 'closed' ? 'closed' : a.closes_on && today > a.closes_on ? 'closed' : a.reg_mode === 'scheduled' && a.opens_on && today < a.opens_on ? 'soon' : 'open';

  // محرر قائمة عناصر قابلة للإضافة والحذف والترتيب
  function listEditor(host, items, fields, addLabel, onChange) {
    const draw = () => {
      host.innerHTML = `${items.map((it, i) => `<div class="adm-row" data-i="${i}">
          <div class="adm-fields">${fields.map(f => f.type === 'select'
            ? `<label class="f">${f.label}<select data-k="${f.k}">${Object.entries(f.options).map(([v, l]) => `<option value="${v}"${it[f.k] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
            : f.type === 'textarea' ? `<label class="f">${f.label}<textarea data-k="${f.k}" rows="2">${esc(it[f.k] || '')}</textarea></label>`
            : (f.show && !f.show(it)) ? '' : `<label class="f">${f.label}<input type="text" data-k="${f.k}" value="${esc(it[f.k] ?? '')}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}></label>`).join('')}</div>
          <div class="adm-acts"><button class="pillbtn" type="button" data-up title="أعلى" aria-label="نقل لأعلى"${i ? '' : ' disabled'}>▲</button><button class="pillbtn" type="button" data-down title="أسفل" aria-label="نقل لأسفل"${i < items.length - 1 ? '' : ' disabled'}>▼</button><button class="pillbtn" type="button" data-del title="حذف" aria-label="حذف">✕</button></div>
        </div>`).join('') || '<p class="hint" style="padding:6px 0">لا عناصر بعد.</p>'}
        <button class="btn ghost sm" type="button" data-add>+ ${esc(addLabel)}</button>`;
      $$('.adm-row', host).forEach(r => {
        const i = +r.dataset.i;
        $$('[data-k]', r).forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { items[i][inp.dataset.k] = inp.value; onChange && onChange(); if (inp.tagName === 'SELECT') draw(); }));
        $('[data-up]', r).onclick = () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; draw(); onChange && onChange(); };
        $('[data-down]', r).onclick = () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; draw(); onChange && onChange(); };
        $('[data-del]', r).onclick = () => { items.splice(i, 1); draw(); onChange && onChange(); };
      });
      $('[data-add]', host).onclick = () => { items.push(Object.fromEntries(fields.map(f => [f.k, f.def || '']))); draw(); onChange && onChange(); };
    };
    draw();
  }

  const STYLE = `<style>
    .adm-row{display:flex;gap:8px;align-items:flex-start;padding:8px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;background:#FBFCFC}
    .adm-fields{flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;min-width:0}
    .adm-acts{display:flex;flex-direction:column;gap:4px}
    .adm-acts .pillbtn{width:30px;height:26px;padding:0;display:grid;place-items:center;background:#fff;color:var(--primary);border:1px solid var(--line);border-radius:7px}
    .adm-acts .pillbtn[disabled]{opacity:.35}
    .adm-bar{position:sticky;bottom:0;z-index:5;display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-top:10px;box-shadow:0 -6px 18px rgba(15,47,51,.06)}
    .adm-bar .grow{flex:1;min-width:160px;font-size:12.5px;color:var(--muted);font-weight:700}
    .adm-val{font-size:12px;color:var(--muted);font-weight:700;align-self:center}
  </style>`;

  // ===== الصفحة التعريفية =====
  async function landing(el, ctx) {
    const [{ data: row, error }, { data: pub }] = await Promise.all([
      db.from('landing_page').select('*').eq('id', 1).maybeSingle(),
      db.rpc('landing_public', { p_preview: true })]);
    if (error) throw new Error(arMsg(error));
    const D = JSON.parse(JSON.stringify((row && row.draft && Object.keys(row.draft).length ? row.draft : row?.content) || {}));
    ['sections', 'stats', 'journey'].forEach(k => D[k] = Array.isArray(D[k]) ? D[k] : []);
    const vals = pub?.stats || {};
    let dirty = false, published = canon(row?.content || {});
    const pageUrl = location.href.replace(/admin\.html.*$/, 'welcome.html');

    el.innerHTML = STYLE + secHead('الصفحة التعريفية', 'ما يراه الزائر قبل التسجيل', 'gold', `<a class="btn ghost sm" href="${esc(pageUrl)}" target="_blank" rel="noopener">فتح الصفحة المنشورة</a>`) + `
      <div class="hintbox" style="margin-bottom:10px">تعدّل هنا ثم تضغط «حفظ المسودة»، وتراها بزر «معاينة» قبل أن يراها الزوار، ثم «نشر» لتظهر للجميع. بطاقات البرامج تُبنى تلقائيًا من قسم «برامج التسجيل».<br>رابط الصفحة للمشاركة: <b dir="ltr">${esc(pageUrl)}</b></div>
      <div class="grid">
        <div class="card span12"><div class="head"><h3>الواجهة</h3></div><div class="g2" style="margin-top:8px">
          <label class="f">العنوان الرئيسي<input type="text" id="lgTitle" value="${esc(D.hero_title || '')}"></label>
          <label class="f">رابط المقطع التعريفي <span class="hint">يوتيوب أو ملف فيديو، اختياري</span><input type="url" id="lgVideo" dir="ltr" value="${esc(D.video_url || '')}" placeholder="https://youtu.be/..."></label>
        </div>
        <label class="f" style="margin-top:8px">العبارة تحت العنوان<textarea id="lgSub" rows="2">${esc(D.hero_sub || '')}</textarea></label>
        <label class="f" style="margin-top:8px">التعريف بالبرامج <span class="hint">يظهر في قسم «عن البرامج»</span><textarea id="lgIntro" rows="4">${esc(D.intro || '')}</textarea></label>
        <label class="f" style="margin-top:8px">نص التذييل<input type="text" id="lgFoot" value="${esc(D.footer || '')}"></label></div>
        <div class="card span12 c-teal"><div class="head"><h3>الأرقام</h3><span class="hint">اضغط «إضافة رقم» واختر من المؤشرات، أو اكتب رقمًا بنفسك</span></div><div id="lgStats" style="margin-top:8px"></div></div>
        <div class="card span12 c-blue"><div class="head"><h3>مزايا البرامج</h3><span class="hint">بطاقات قصيرة تحت التعريف</span></div><div id="lgSecs" style="margin-top:8px"></div></div>
        <div class="card span12 c-violet"><div class="head"><h3>رحلة الطالب</h3><span class="hint">الخطوات المرقّمة كما تظهر للزائر</span></div><div id="lgJourney" style="margin-top:8px"></div></div>
      </div>
      <div class="adm-bar"><span class="grow" id="lgState"></span>
        <button class="btn ghost" type="button" id="lgSave">حفظ المسودة</button>
        <button class="btn ghost" type="button" id="lgPrev">معاينة</button>
        <button class="btn gold" type="button" id="lgPub">نشر</button></div>`;

    const tidy = () => {
      const out = { ...D };
      ['hero_title', 'hero_sub', 'intro', 'video_url', 'footer'].forEach(k => out[k] = clean(out[k]));
      out.sections = D.sections.map(s => ({ title: clean(s.title), body: clean(s.body) })).filter(s => s.title);
      out.journey = D.journey.map(s => ({ title: clean(s.title), body: clean(s.body) })).filter(s => s.title);
      out.stats = D.stats.map(s => s.key === 'custom' ? { key: 'custom', label: clean(s.label), value: clean(s.value) } : { key: s.key, label: clean(s.label) || STATS[s.key] }).filter(s => STATS[s.key] && s.label && (s.key !== 'custom' || s.value));
      return out;
    };
    const setState = () => {
      const changed = canon(tidy()) !== published;
      $('#lgState', el).textContent = dirty ? 'تعديلات لم تُحفظ بعد' : changed ? 'المسودة محفوظة ولم تُنشر بعد' : (row?.published_at ? 'المنشور مطابق للمسودة · آخر نشر ' + A.greg(row.published_at.slice(0, 10)) : '');
    };
    const touch = () => { dirty = true; setState(); };
    [['lgTitle', 'hero_title'], ['lgVideo', 'video_url'], ['lgSub', 'hero_sub'], ['lgIntro', 'intro'], ['lgFoot', 'footer']].forEach(([id, k]) => $('#' + id, el).addEventListener('input', e => { D[k] = e.target.value; touch(); }));

    const statFields = [
      { k: 'key', label: 'المؤشر', type: 'select', options: STATS, def: 'students_active' },
      { k: 'label', label: 'النص تحت الرقم', def: '' },
      { k: 'value', label: 'الرقم', show: it => it.key === 'custom', ph: 'مثال: 1200' }];
    const drawStats = () => listEditor($('#lgStats', el), D.stats, statFields, 'إضافة رقم', () => {
      D.stats.forEach(s => { if (!s.label && STATS[s.key]) s.label = s.key === 'custom' ? '' : STATS[s.key]; });
      touch(); showVals();
    });
    const showVals = () => $$('#lgStats .adm-row', el).forEach(r => { const s = D.stats[+r.dataset.i]; if (!s || s.key === 'custom') return; let v = $('.adm-val', r); if (!v) { v = document.createElement('span'); v.className = 'adm-val'; $('.adm-fields', r).appendChild(v); } v.textContent = 'القيمة الآن: ' + (vals[s.key] == null ? '—' : fmtNum(vals[s.key])); });
    drawStats(); showVals();
    // إعادة إظهار القيم بعد أي إعادة رسم للقائمة
    new MutationObserver(showVals).observe($('#lgStats', el), { childList: true });
    listEditor($('#lgSecs', el), D.sections, [{ k: 'title', label: 'العنوان' }, { k: 'body', label: 'الوصف', type: 'textarea' }], 'إضافة ميزة', touch);
    listEditor($('#lgJourney', el), D.journey, [{ k: 'title', label: 'الخطوة' }, { k: 'body', label: 'الشرح', type: 'textarea' }], 'إضافة خطوة', touch);
    setState();

    const save = async () => {
      if (!clean(D.hero_title)) throw new Error('اكتب العنوان الرئيسي');
      const draft = tidy();
      const { error } = await db.from('landing_page').update({ draft, updated_at: new Date().toISOString(), updated_by: ctx.me.id }).eq('id', 1);
      if (error) throw new Error(arMsg(error));
      dirty = false; setState();
    };
    const run = (btn, fn) => async () => { btn.disabled = true; try { await fn(); } catch (e) { toast(arMsg(e), true); } btn.disabled = false; };
    $('#lgSave', el).onclick = run($('#lgSave', el), async () => { await save(); toast('حُفظت المسودة'); });
    $('#lgPrev', el).onclick = () => { const w = window.open('about:blank', '_blank'); save().then(() => { if (w) w.location.href = pageUrl + '?preview=1'; }).catch(e => { if (w) w.close(); toast(arMsg(e), true); }); };
    $('#lgPub', el).onclick = run($('#lgPub', el), async () => {
      await save();
      const { error } = await db.rpc('landing_publish'); if (error) throw new Error(arMsg(error));
      published = canon(tidy()); if (row) row.published_at = new Date().toISOString(); setState();
      toast('نُشرت الصفحة التعريفية');
    });
  }

  // ===== برامج التسجيل: أي خطة تظهر في الصفحة التعريفية وحالة تسجيلها =====
  async function admPlans(el, ctx) {
    const today = A.todayMakkah();
    const [{ data: adm, error }, { data: cnt }] = await Promise.all([
      db.from('plan_admission').select('*'),
      db.rpc('landing_public', { p_preview: true })]);
    if (error) throw new Error(arMsg(error));
    const byPlan = Object.fromEntries((adm || []).map(a => [a.plan_id, a]));
    const daysOf = Object.fromEntries(((cnt && cnt.plans) || []).map(p => [p.id, p.days]));
    const plans = (ctx.D.plans || []).slice().sort((a, b) => (byPlan[a.id]?.sort ?? 999) - (byPlan[b.id]?.sort ?? 999) || a.name.localeCompare(b.name, 'ar'));
    const pageUrl = location.href.replace(/admin\.html.*$/, 'welcome.html');
    const dt = d => d ? `${A.hijri(d)} · ${A.greg(d)}` : '—';

    el.innerHTML = STYLE + secHead('برامج التسجيل', 'الخطط التي تظهر في الصفحة التعريفية وحالة التسجيل فيها', 'gold', `<a class="btn ghost sm" href="${esc(pageUrl)}" target="_blank" rel="noopener">فتح الصفحة التعريفية</a>`) + `
      <div class="hintbox" style="margin-bottom:10px">اختر الخطة واضغط «إعداد التسجيل». الخطة التي تُفعّل لها «تظهر في الصفحة التعريفية» تصبح بطاقة يراها الزوار، وعليها حالة التسجيل: مفتوح، أو يفتح في تاريخ، أو مغلق. والخطط الموقوفة لا تظهر للزوار.</div>
      <div class="card"><div id="apTbl"></div></div>`;
    const rows = plans.map(p => { const a = byPlan[p.id]; const st = a?.listed && p.status === 'active' ? stateOf(a, today) : null; return { p, a, st }; });
    A.dataTable($('#apTbl', el), {
      rows, noTools: rows.length < 8,
      cols: [
        { key: 'name', label: 'الخطة', val: r => r.p.name, html: r => `<b>${esc(r.p.name)}</b>${r.a?.title ? `<div class="hint">يظهر باسم: ${esc(r.a.title)}</div>` : ''}` },
        { key: 'shown', label: 'في الصفحة التعريفية', val: r => r.a?.listed ? 'تظهر' : 'لا تظهر', html: r => r.p.status !== 'active' ? '<span class="pill plain">الخطة موقوفة</span>' : r.a?.listed ? '<span class="pill ok">تظهر</span>' : '<span class="pill plain">لا تظهر</span>' },
        { key: 'state', label: 'التسجيل', val: r => r.st ? STATE[r.st][0] : '—', html: r => r.st ? `<span class="pill ${STATE[r.st][1]}">${STATE[r.st][0]}</span>${r.st === 'soon' ? `<div class="hint">${dt(r.a.opens_on)}</div>` : r.st === 'open' && r.a.closes_on ? `<div class="hint">حتى ${dt(r.a.closes_on)}</div>` : ''}` : '—' },
        { key: 'test', label: 'الاختبار', val: r => TEST[r.a?.test_type || 'none'] },
        { key: 'start', label: 'يبدأ المقبول بعد', num: true, val: r => r.a ? r.a.start_after_days : null, html: r => r.a ? (r.a.start_after_days ? `${r.a.start_after_days} يوم` : 'يوم القبول') : '—' },
        { key: 'days', label: 'أيام الخطة', num: true, val: r => daysOf[r.p.id] ?? null, html: r => daysOf[r.p.id] ? fmtNum(daysOf[r.p.id]) : '—' },
        { key: 'act', label: '', html: () => '<button class="btn sm" type="button" data-edit>إعداد التسجيل</button>' }
      ],
      after: host => $$('tbody tr[data-i]', host).forEach(tr => { const b = $('[data-edit]', tr); if (b) b.onclick = () => editPlan(rows[+tr.dataset.i]); })
    });

    function editPlan({ p, a }) {
      const v = a || { listed: false, reg_mode: 'closed', test_type: 'none', start_after_days: 1, sort: 0 };
      A.drawer('إعداد التسجيل: ' + p.name, `
        ${p.status !== 'active' ? '<div class="error">هذه الخطة موقوفة في «خطط البرامج»، فلن تظهر للزوار حتى تُفعَّل هناك.</div>' : ''}
        <div class="card"><h3>الظهور</h3>
          <label class="row" style="justify-content:flex-start;gap:8px;margin-top:8px;font-weight:700"><input type="checkbox" id="apListed"${v.listed ? ' checked' : ''} style="width:auto"> تظهر في الصفحة التعريفية</label>
          <div class="g2" style="margin-top:8px">
            <label class="f">الاسم الظاهر للزوار <span class="hint">اتركه فارغًا ليظهر اسم الخطة</span><input type="text" id="apTitle" value="${esc(v.title || '')}" placeholder="${esc(p.name)}"></label>
            <label class="f">الترتيب <span class="hint">الأصغر أولًا</span><input type="number" id="apSort" value="${v.sort ?? 0}"></label>
          </div>
          <label class="f" style="margin-top:8px">وصف مختصر في البطاقة <span class="hint">اتركه فارغًا ليظهر وصف الخطة</span><textarea id="apSum" rows="3" placeholder="${esc(p.description || '')}">${esc(v.summary || '')}</textarea></label></div>
        <div class="card c-teal"><h3>حالة التسجيل</h3><div class="g2" style="margin-top:8px">
          <label class="f">التسجيل<select id="apMode">${Object.entries(MODE).map(([k, l]) => `<option value="${k}"${v.reg_mode === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <span></span>
          <label class="f" id="apOpensW">يفتح يوم<input type="date" id="apOpens" value="${esc(v.opens_on || '')}"></label>
          <label class="f">يُغلق بعد يوم <span class="hint">اختياري؛ يُغلق تلقائيًا بعده</span><input type="date" id="apCloses" value="${esc(v.closes_on || '')}"></label>
        </div></div>
        <div class="card c-blue"><h3>القبول</h3><div class="g2" style="margin-top:8px">
          <label class="f">اختبار القبول<select id="apTest">${Object.entries(TEST).map(([k, l]) => `<option value="${k}"${v.test_type === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="f">يبدأ الطالب بعد قبوله بـ <span class="hint">0 = يوم القبول نفسه</span><input type="number" id="apStart" min="0" max="60" value="${v.start_after_days ?? 1}"></label>
        </div><p class="hint" style="margin-top:6px">تفاصيل الاختبار ومواعيده تُضبط في المرحلة القادمة.</p></div>
        <button class="btn" id="apSave">حفظ</button>`, root => {
        const syncMode = () => { $('#apOpensW', root).style.visibility = $('#apMode', root).value === 'scheduled' ? 'visible' : 'hidden'; };
        $('#apMode', root).onchange = syncMode; syncMode();
        $('#apSave', root).onclick = async () => {
          const b = $('#apSave', root); b.disabled = true;
          try {
            const mode = $('#apMode', root).value, opens = $('#apOpens', root).value || null, closes = $('#apCloses', root).value || null;
            if (mode === 'scheduled' && !opens) throw new Error('حدد يوم فتح التسجيل');
            if (opens && closes && closes < opens && mode === 'scheduled') throw new Error('يوم الإغلاق قبل يوم الفتح');
            const start = Math.round(+$('#apStart', root).value);
            if (!(start >= 0 && start <= 60)) throw new Error('مدة البدء بين 0 و60 يومًا');
            const rec = { plan_id: p.id, listed: $('#apListed', root).checked, reg_mode: mode, opens_on: mode === 'scheduled' ? opens : null, closes_on: closes,
              title: clean($('#apTitle', root).value) || null, summary: clean($('#apSum', root).value) || null, test_type: $('#apTest', root).value,
              start_after_days: start, sort: Math.round(+$('#apSort', root).value || 0), updated_at: new Date().toISOString(), updated_by: ctx.me.id };
            const { error } = await db.from('plan_admission').upsert(rec); if (error) throw new Error(arMsg(error));
            toast('حُفظ إعداد التسجيل'); A.closeDrawer(); admPlans(el, ctx);
          } catch (e) { toast(arMsg(e), true); b.disabled = false; }
        };
      });
    }
  }

  window.Admissions = { landing, admPlans };
})();
