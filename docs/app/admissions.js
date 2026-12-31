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
  const TEST = { none: 'بلا اختبار', questions: 'اختبار قبول من «نماذج الاختبارات»', session: 'يُنسَّق خارج المنصة' };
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
            : f.type === 'textarea' ? `<label class="f"${f.wide ? ' style="grid-column:1/-1"' : ''}>${f.label}<textarea data-k="${f.k}" rows="${f.rows || 2}">${esc(it[f.k] || '')}</textarea></label>`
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
    .ar-g{border:1px solid var(--line);border-radius:10px;margin-top:8px;overflow:hidden;background:#fff}.ar-h{padding:6px 10px;background:#F4F7F7;border-bottom:1px solid var(--line)}.ar-row{display:grid;grid-template-columns:auto minmax(0,1.3fr) minmax(0,1.2fr) auto;gap:10px;align-items:center;padding:7px 10px;border-top:1px solid var(--line);font-size:13px;cursor:pointer}.ar-h+.ar-row{border-top:0}.ar-row:hover{background:#F8FAFA}.ar-row input{width:auto;margin:0}.ar-n{font-weight:700}.ar-t small{display:block;color:var(--muted);font-size:11.5px}.ar-s{font-size:12px;color:var(--muted);white-space:nowrap}.ar-more{margin-top:8px}.ar-more summary{cursor:pointer;padding:4px 0}.ar-more .ar-g{margin-top:4px}@media(max-width:600px){.ar-row{grid-template-columns:auto 1fr;row-gap:2px}.ar-t,.ar-s{grid-column:2}}
    .adm-row3{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;align-items:end}.adm-row3 [hidden]{display:none}
    .adm-fields{flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;min-width:0}
    .adm-acts{display:flex;flex-direction:column;gap:4px}
    .adm-acts .pillbtn{width:30px;height:26px;padding:0;display:grid;place-items:center;background:#fff;color:var(--primary);border:1px solid var(--line);border-radius:7px}
    .adm-acts .pillbtn[disabled]{opacity:.35}
    .adm-bar{position:sticky;bottom:0;z-index:5;display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-top:10px;box-shadow:0 -6px 18px rgba(15,47,51,.06)}
    .adm-bar .grow{flex:1;min-width:160px;font-size:12.5px;color:var(--muted);font-weight:700}
    .adm-val{font-size:12px;color:var(--muted);font-weight:700;align-self:center}
.tabs.adm-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-block:10px 12px;padding:6px;border-radius:12px;background:linear-gradient(110deg,var(--primary),var(--secondary))}
    .adm-tabs button{background:transparent;border:1px solid rgba(255,255,255,.22);border-radius:20px;padding:3px 14px;font-weight:700;font-size:12px;color:#DCE8E8;cursor:pointer}
    .adm-tabs button:hover{background:rgba(255,255,255,.12)}
    .adm-tabs button[aria-selected="true"]{background:var(--gold);border-color:var(--gold);color:var(--primary)}
    .adm-facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px;margin-top:8px}.adm-facts.dim{opacity:.45;pointer-events:none}
    .adm-fact{display:grid;grid-template-columns:auto 26px 1fr;gap:8px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:#fff;cursor:pointer}
    .adm-fact input{width:auto}.adm-fact i{font-style:normal;font-size:20px;text-align:center}.adm-fact span{display:grid;gap:1px;min-width:0}.adm-fact b{font-size:13px;color:var(--primary)}
    .adm-fact small{font-size:11.5px;color:var(--muted);font-weight:700;line-height:1.6}.adm-fact.off small{color:#a08a5a}.adm-fact em{font-style:normal;font-size:10.5px;padding:0 6px}
    .seg-mini{display:flex;gap:4px}
    .adm-logo{min-width:76px;height:76px;border-radius:16px;border:2px solid var(--gold);color:var(--gold);background:var(--primary);display:grid;place-items:center;font-weight:800;font-size:22px;flex:none}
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
        <div class="card span12 c-gold"><div class="head"><h3>هوية المنصة</h3><span class="hint">الشعار والاسمان يُحفظون فورًا بلا «نشر»، لأنهم يخصون المنصة كلها</span></div>
          <div class="row" style="justify-content:flex-start;gap:14px;margin-top:8px;flex-wrap:wrap">
            <span class="mark adm-logo" id="lgLogo">سنن</span>
            <div style="flex:1;min-width:200px"><p class="hint" style="margin:0 0 8px;line-height:1.9">يظهر الشعار في أعلى كل الصفحات: لوحة المشرف، وصفحة المعلم، ولوحة الطالب، وصفحة الدخول، والصفحة التعريفية، وملفات الطلاب والمعلمين المطبوعة، على خلفية بيضاء صغيرة.<br><b>المقاسات المناسبة:</b> صورة أفقية أو مربعة، ارتفاعها 200 بكسل على الأقل (المقترح 800×400 بكسل)، والعرض لا يزيد على 3 أضعاف الارتفاع. بخلفية شفافة، بصيغة PNG أو SVG، وحجمها أقل من 1 ميغابايت. يُقص الفراغ حول الشعار تلقائيًا عند الرفع، والأوضح في الشريط العلوي الشعار بلا سطور صغيرة.</p>
              <input type="file" id="lgLogoF" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>
              <div class="row" style="justify-content:flex-start;gap:8px"><button class="btn sm" type="button" id="lgLogoUp">رفع شعار</button><button class="btn ghost sm" type="button" id="lgLogoDel">حذف الشعار</button></div></div></div>
          <div class="g2" style="margin-top:12px">
            <label class="f">اسم المنصة <span class="hint">في صفحة الدخول، وعناوين تبويبات المتصفح، وتذييل الملفات المطبوعة</span><input type="text" id="lgPName" maxlength="60" value="${esc(A.brandNames().platform)}"></label>
            <label class="f">اسم الجهة <span class="hint">تحت اسم المنصة في صفحة الدخول، وفي ترويسة الملفات المطبوعة</span><input type="text" id="lgOName" maxlength="60" value="${esc(A.brandNames().org)}"></label>
            <label class="f">اسم التطبيق <span class="hint">اسم مختصر في عبارات «ثبّت التطبيق» في المنصة وصفحة متابعة الطلب. الاسم تحت أيقونة التطبيق في الجوال يُحدَّث في ملف التطبيق، فإذا غيّرته فاطلب تحديثه</span><input type="text" id="lgAName" maxlength="30" value="${esc(A.brandNames().app)}"></label></div>
          <div class="row" style="justify-content:flex-start;margin-top:8px"><button class="btn sm" type="button" id="lgNamesSave">حفظ الأسماء</button></div></div>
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

    // ===== الشعار =====
    // يقص الهوامش الشفافة أو البيضاء حول الشعار حتى يملأ مكانه، ويعيد PNG
    const trimImage = f => new Promise(res => {
      const im = new Image(), u = URL.createObjectURL(f);
      im.onload = () => {
        try {
          const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H;
          const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, W, H).data;
          const blank = i => d[i + 3] < 16 || (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245);
          let x0 = W, y0 = H, x1 = -1, y1 = -1;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!blank((y * W + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          if (x1 < 0) { URL.revokeObjectURL(u); return res(f); }
          const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03), X = Math.max(0, x0 - m), Y = Math.max(0, y0 - m), w = Math.min(W, x1 + m + 1) - X, h = Math.min(H, y1 + m + 1) - Y;
          if (w >= W * 0.97 && h >= H * 0.97) { URL.revokeObjectURL(u); return res(f); }
          const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(c, X, Y, w, h, 0, 0, w, h);
          o.toBlob(b => { URL.revokeObjectURL(u); res(b && b.size <= 1048576 ? new File([b], 'logo.png', { type: 'image/png' }) : f); }, 'image/png');
        } catch (e) { URL.revokeObjectURL(u); res(f); }
      };
      im.onerror = () => { URL.revokeObjectURL(u); res(f); };
      im.src = u;
    });
    let logoUrl = null;
    const logoBtns = () => { $('#lgLogoDel', el).hidden = !logoUrl; $('#lgLogoUp', el).textContent = logoUrl ? 'تغيير الشعار' : 'رفع شعار'; };
    const pathOf = u => { const i = String(u || '').indexOf('/branding/'); return i < 0 ? null : decodeURIComponent(u.slice(i + 10).split('?')[0]); };
    const saveLogo = async url => {
      const { error } = await db.from('site_brand').update({ logo_url: url, updated_at: new Date().toISOString(), updated_by: ctx.me.id }).eq('id', 1);
      if (error) throw new Error(arMsg(error));
      const old = pathOf(logoUrl); logoUrl = url; A.setBrand(url); logoBtns();
      if (old && old !== pathOf(url)) await db.storage.from('branding').remove([old]);
    };
    db.from('site_brand').select('logo_url').eq('id', 1).maybeSingle().then(({ data }) => { logoUrl = data?.logo_url || null; A.setBrand(logoUrl); logoBtns(); });
    logoBtns();
    $('#lgLogoUp', el).onclick = () => $('#lgLogoF', el).click();
    db.from('site_brand').select('platform_name,org_name,app_name').eq('id', 1).maybeSingle().then(({ data }) => { if (!data) return; $('#lgPName', el).value = data.platform_name || ''; $('#lgOName', el).value = data.org_name || ''; $('#lgAName', el).value = data.app_name || ''; });
    $('#lgNamesSave', el).onclick = async () => {
      const pn = clean($('#lgPName', el).value), on = clean($('#lgOName', el).value), an = clean($('#lgAName', el).value);
      if (!pn || !on || !an) return toast('اكتب اسم المنصة واسم الجهة واسم التطبيق', true);
      const btn = $('#lgNamesSave', el); btn.disabled = true;
      const { error } = await db.from('site_brand').update({ platform_name: pn, org_name: on, app_name: an, updated_at: new Date().toISOString(), updated_by: ctx.me.id }).eq('id', 1);
      btn.disabled = false;
      if (error) return toast(arMsg(error), true);
      A.setBrandNames(pn, on, an); toast('حُفظت الأسماء، وظهرت في كل المنصة');
    };
    $('#lgLogoF', el).onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return toast('اختر صورة PNG أو JPG أو WEBP أو SVG', true);
      if (f.size > 1048576) return toast('حجم الصورة أكبر من 1 ميغابايت', true);
      const btn = $('#lgLogoUp', el); btn.disabled = true;
      try {
        const up = f.type === 'image/svg+xml' ? f : await trimImage(f);
        const ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' })[up.type];
        const path = `logo-${Date.now()}.${ext}`;
        const { error } = await db.storage.from('branding').upload(path, up, { contentType: up.type, cacheControl: '31536000', upsert: false });
        if (error) throw new Error(arMsg(error));
        await saveLogo(db.storage.from('branding').getPublicUrl(path).data.publicUrl);
        toast('حُفظ الشعار، وظهر في كل المنصة');
      } catch (err) { toast(arMsg(err), true); }
      btn.disabled = false;
    };
    $('#lgLogoDel', el).onclick = async () => {
      if (!await A.confirmBox('حذف الشعار؟ يعود مربع «سنن» مكانه في كل الصفحات.', 'حذف')) return;
      try { await saveLogo(null); toast('حُذف الشعار'); } catch (err) { toast(arMsg(err), true); }
    };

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

  // ===== أقسام البرامج: تجميع الخطط وترتيبها أمام الزائر (عرض فقط، لا يمس الخطط ولا الطلاب) =====
  let AP_TAB = 'sections';
  const apTabs = () => `<div class="tabs adm-tabs" role="tablist" id="apTabs">${[['sections', 'أقسام البرامج'], ['plans', 'إعداد تسجيل الخطط']].map(([k, l]) => `<button type="button" role="tab" data-ap="${k}" aria-selected="${AP_TAB === k}">${l}</button>`).join('')}</div>`;
  const bindApTabs = (el, ctx) => $$('#apTabs [data-ap]', el).forEach(b => b.onclick = () => { if (AP_TAB === b.dataset.ap) return; AP_TAB = b.dataset.ap; el.innerHTML = '<div class="loading">جارٍ التحميل…</div>'; admPlans(el, ctx).catch(e => { el.innerHTML = `<div class="error">تعذّر تحميل القسم: ${esc(arMsg(e))}</div>`; }); });
  const SEC_STYLE = `<style>
    .psl{display:grid;gap:10px}.psr{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px;display:grid;grid-template-columns:auto 120px minmax(0,1fr) auto;gap:14px;align-items:center}
    .psr.off{background:#F6F9F9}.psr.off .ps-cover{filter:grayscale(1);opacity:.6}.psr .ps-cover{height:74px;border-radius:10px}.psr .ps-logos{gap:6px}.psr .ps-logos img{width:32px;height:32px;border-radius:9px;padding:3px}
    .psr h3{font-size:15.5px;overflow-wrap:anywhere}.psr .acts,.psr .meta{display:flex;gap:6px;flex-wrap:wrap}.psr .meta{margin-top:5px}
    .pse{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;align-items:start}.pse>div{display:grid;gap:10px}.pse .pv{position:sticky;top:56px}
    .psw{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.psw button{width:32px;height:32px;padding:0;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px var(--line);background:var(--k)}.psw button[aria-pressed="true"]{box-shadow:0 0 0 3px var(--ink)}
    .psp{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:6px}.psp select{width:auto;font-size:12px;padding:3px 8px}
    .psc{display:flex;gap:9px;align-items:flex-start;margin-top:10px;font-weight:700}.psc input{width:17px;height:17px;margin-top:2px;flex:none}.psc .hint{display:block;font-weight:500}
    @media (max-width:900px){.pse{grid-template-columns:minmax(0,1fr)}.pse .pv{position:static}.psr{grid-template-columns:auto 84px minmax(0,1fr)}.psr .acts{grid-column:1/-1}.psr .ps-logos img:nth-child(n+3){display:none}}
    @media (max-width:560px){.psp{grid-template-columns:auto minmax(0,1fr) auto}.psp select,.psp>.pill{grid-column:2/-1;grid-row:2;justify-self:start}}
  </style>`;
  const mvBtns = (i, n, at) => `<span class="mvw"><button class="mvb" type="button" data-${at}="${i}|-1"${i ? '' : ' disabled'} aria-label="تحريك لأعلى" title="لأعلى">▲</button><b>${i + 1}</b><button class="mvb" type="button" data-${at}="${i}|1"${i < n - 1 ? '' : ' disabled'} aria-label="تحريك لأسفل" title="لأسفل">▼</button></span>`;
  // تصغير صورة القسم في الجهاز قبل رفعها حتى تفتح الصفحة سريعًا على الجوال
  const shrinkImage = f => new Promise((ok, no) => {
    const im = new Image(), u = URL.createObjectURL(f), fail = () => { URL.revokeObjectURL(u); no(new Error('تعذّر فتح الصورة. اختر صورة بصيغة JPG أو PNG أو WEBP.')); };
    im.onerror = fail;
    im.onload = () => {
      const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      const go = q => c.toBlob(b => !b ? fail() : b.size > 1000000 && q > .4 ? go(q - .15) : b.size > 1048576 ? no(new Error('الصورة كبيرة جدًا، اختر صورة أصغر.')) : ok(b), 'image/jpeg', q); go(.85);
    };
    im.src = u;
  });

  async function admSections(el, ctx) {
    const can = ctx.canSections !== false, today = A.todayMakkah();
    const [{ data: secs, error }, { data: adm, error: e2 }] = await Promise.all([
      db.from('program_sections').select('*').order('sort').order('created_at'), db.from('plan_admission').select('plan_id, title, listed, reg_mode, opens_on, closes_on')]);
    if (error || e2) throw new Error(arMsg(error || e2));
    const LIST = secs || [], byPlan = Object.fromEntries((adm || []).map(a => [a.plan_id, a])), PL = Object.fromEntries((ctx.D.plans || []).map(p => [p.id, p]));
    // حالة الخطة كما يراها الزائر: معروضة بحالتها، أو «later» إن لم تُعرض بعد
    const stOf = id => { const p = PL[id], a = byPlan[id]; return p && p.status === 'active' && a?.listed ? stateOf(a, today) : 'later'; };
    const nameOf = id => clean(byPlan[id]?.title) || PL[id]?.name || 'خطة خارج صلاحيتك';
    const visible = s => (s.plans || []).filter(x => PL[x.id] && PL[x.id].status !== 'archived' && (stOf(x.id) !== 'later' || x.mode === 'soon')).map(x => ({ id: x.id, logo: PL[x.id].logo_url, state: stOf(x.id) }));
    const view = s => ({ ...s, image: s.image_url });
    const base = location.href.replace(/admin\.html.*$/, 'welcome.html');
    const reload = () => admSections(el, ctx);

    function drawList() {
      const used = new Set(LIST.filter(s => s.visible).flatMap(s => (s.plans || []).map(x => x.id))), out = Object.values(PL).filter(p => stOf(p.id) !== 'later' && !used.has(p.id));
      el.innerHTML = STYLE + SEC_STYLE + secHead('برامج التسجيل', 'الأقسام التي يراها الزائر، وفي كل قسم خططه', 'gold', `${can ? '<button class="btn gold sm" type="button" id="psNew">إنشاء قسم</button>' : ''}<a class="btn ghost sm" href="${esc(base)}#programs" target="_blank" rel="noopener">فتح الصفحة التعريفية</a>`) + apTabs() + `
        <div class="hintbox" style="margin-bottom:10px">القسم يجمع الخطط ويرتبها أمام الزائر، ويمكن وضع الخطة في أكثر من قسم. تعديل القسم أو حذفه لا يغيّر الخطط ولا الطلاب. شروط كل خطة واختبارها وفتراتها في «إعداد تسجيل الخطط».</div>
        ${LIST.length ? `<div class="psl">${LIST.map((s, i) => { const v = visible(s); return `<div class="psr${s.visible ? '' : ' off'}">${can ? mvBtns(i, LIST.length, 'smv') : `<b>${i + 1}</b>`}${Sections.cover(view(s), v)}<div><h3>${esc(s.name)}</h3>${s.description ? `<p class="hint">${esc(s.description)}</p>` : ''}<div class="meta"><span class="pill ${s.visible ? 'ok' : 'plain'}">${s.visible ? 'يظهر للزوار' : 'مخفي'}</span><span class="pill plain">${Sections.count((s.plans || []).length)}</span>${s.badge ? `<span class="pill gold">شارة: ${esc(s.badge)}</span>` : ''}${s.visible && !v.length ? '<span class="pill warn">لن يظهر حتى تكون فيه خطة معروضة أو «قريبًا»</span>' : ''}</div></div><div class="acts">${can ? `<button class="btn sm" type="button" data-sed="${i}">تعديل</button><button class="btn ghost sm" type="button" data-stg="${i}">${s.visible ? 'إخفاء' : 'إظهار'}</button>` : ''}<button class="btn ghost sm" type="button" data-slk="${i}">نسخ الرابط</button>${can ? `<button class="btn danger sm" type="button" data-srm="${i}">حذف</button>` : ''}</div></div>`; }).join('')}</div>`
          : `<div class="card"><h3>لا توجد أقسام بعد</h3><p class="hint" style="margin-top:4px">الزائر يرى الخطط المعروضة مباشرة كما هي الآن. عند إنشاء أول قسم وإظهاره يرى الأقسام أولًا، ثم خطط كل قسم.</p>${can ? '<div style="margin-top:10px"><button class="btn" type="button" id="psNew2">إنشاء أول قسم</button></div>' : ''}</div>`}
        ${LIST.some(s => s.visible && visible(s).length) && out.length ? `<div class="card c-amber" style="margin-top:10px"><h3>خطط معروضة ليست في قسم ظاهر</h3><p class="hint">تظهر للزائر تحت «برامج أخرى»: ${out.map(p => esc(nameOf(p.id))).join('، ')}</p></div>` : ''}`;
      bindApTabs(el, ctx);
      const nw = () => edit({ name: '', description: '', badge: '', color: Sections.COLORS[LIST.length % Sections.COLORS.length], image_url: null, visible: true, numbered: false, plans: [], sort: Math.max(0, ...LIST.map(s => s.sort)) + 1 });
      ['#psNew', '#psNew2'].forEach(q => { const b = $(q, el); if (b) b.onclick = nw; });
      $$('[data-sed]', el).forEach(b => b.onclick = () => edit(LIST[+b.dataset.sed]));
      $$('[data-smv]', el).forEach(b => b.onclick = async () => {
        const [i, d] = b.dataset.smv.split('|').map(Number), L = LIST.slice(); [L[i], L[i + d]] = [L[i + d], L[i]]; $$('[data-smv]', el).forEach(x => x.disabled = true);
        const res = await Promise.all(L.map((s, k) => ({ s, k: k + 1 })).filter(x => x.s.sort !== x.k).map(x => db.from('program_sections').update({ sort: x.k }).eq('id', x.s.id)));
        const err = res.find(x => x.error); if (err) toast(arMsg(err.error), true); reload(); });
      $$('[data-stg]', el).forEach(b => b.onclick = async () => { const s = LIST[+b.dataset.stg]; b.disabled = true;
        const { error } = await db.from('program_sections').update({ visible: !s.visible, updated_at: new Date().toISOString(), updated_by: ctx.me.id }).eq('id', s.id);
        if (error) { b.disabled = false; return toast(arMsg(error), true); } toast(s.visible ? 'أُخفي القسم عن الزوار' : 'صار القسم ظاهرًا للزوار'); reload(); });
      $$('[data-slk]', el).forEach(b => b.onclick = async () => { const s = LIST[+b.dataset.slk], link = base + '?section=' + s.id; try { await navigator.clipboard.writeText(link); } catch (e) { return prompt('انسخ رابط القسم:', link); } toast(s.visible ? 'نُسخ رابط القسم' : 'نُسخ الرابط، لكن القسم مخفي الآن، فأظهره قبل نشر الرابط', !s.visible); });
      $$('[data-srm]', el).forEach(b => b.onclick = async () => { const s = LIST[+b.dataset.srm];
        if (!await A.confirmBox(`حذف قسم «${s.name}»؟ تبقى خططه وطلابها كما هي، ويمكنك التراجع من «سجل النشاط».`, 'حذف القسم')) return;
        const { error } = await db.from('program_sections').delete().eq('id', s.id); if (error) return toast(arMsg(error), true); toast('حُذف القسم، وبقيت خططه كما هي'); reload(); });
    }

    function edit(s0) {
      const E = JSON.parse(JSON.stringify(s0)); E.plans = (E.plans || []).filter(x => PL[x.id]); let file = null, prev = null, dirty = false;
      el.innerHTML = STYLE + SEC_STYLE + secHead(E.id ? 'تعديل القسم: ' + s0.name : 'قسم جديد', '', 'gold', '<button class="btn ghost sm" type="button" id="peBack">رجوع للأقسام</button><button class="btn gold sm" type="button" id="peSave">حفظ القسم</button>') + `
        <div class="pse"><div>
          <section class="card"><h3>التعريف</h3>
            <label class="f" style="margin-top:8px">اسم القسم<input id="peName" type="text" maxlength="80" value="${esc(E.name)}" placeholder="مثل: برامج الشروح"></label>
            <label class="f">الوصف<textarea id="peDesc" rows="3" maxlength="600">${esc(E.description || '')}</textarea></label>
            <label class="f">شارة على البطاقة (اختياري)<input id="peBadge" type="text" maxlength="20" value="${esc(E.badge || '')}" placeholder="مثل: مميز، جديد، عن بُعد"></label></section>
          <section class="card c-teal"><h3>الصورة واللون</h3><div id="peImg" class="row" style="justify-content:flex-start;gap:6px;margin-top:8px"></div><input type="file" id="peFile" accept="image/png,image/jpeg,image/webp" hidden>
            <p class="hint" style="margin-top:6px">الأفضل صورة عرضية. من دون صورة يظهر اللون مع شعارات الخطط.</p>
            <div class="psw" role="group" aria-label="لون القسم">${Sections.COLORS.map((c, i) => `<button type="button" style="--k:${c}" data-clr="${c}" aria-label="لون ${i + 1}"></button>`).join('')}</div></section>
          <section class="card c-violet"><h3>خطط القسم وترتيبها</h3><div id="pePlans" style="margin-top:8px"></div>
            <label class="psc"><input type="checkbox" id="peNum"${E.numbered ? ' checked' : ''}><span>ترقيم الخطط للزائر (1، 2، 3)<span class="hint">للخطط المتتابعة مثل المجلدات. أطفئه إذا كان الطالب يختار واحدة منها.</span></span></label>
            <label class="psc"><input type="checkbox" id="peVis"${E.visible ? ' checked' : ''}><span>يظهر للزوار</span></label></section>
        </div><div class="pv"><b class="hint">هكذا تظهر البطاقة للزائر</b><div id="pePv"></div></div></div>`;
      const mark = () => { dirty = true; pv(); };
      const pv = () => { $('#pePv', el).innerHTML = Sections.card({ ...E, image: E.image_url, preview: prev }, visible(E), ''); };
      const drawImg = () => { const has = prev || E.image_url; $('#peImg', el).innerHTML = `<button class="btn ghost sm" type="button" id="peUp">${has ? 'تغيير الصورة' : 'رفع صورة'}</button>${has ? '<button class="btn danger sm" type="button" id="peDel">إزالة الصورة</button>' : ''}`;
        $('#peUp', el).onclick = () => $('#peFile', el).click(); if (has) $('#peDel', el).onclick = () => { dropPrev(); file = null; E.image_url = null; drawImg(); mark(); }; };
      const dropPrev = () => { if (prev) URL.revokeObjectURL(prev); prev = null; };
      const drawClr = () => $$('[data-clr]', el).forEach(b => { b.setAttribute('aria-pressed', b.dataset.clr.toLowerCase() === String(E.color).toLowerCase()); b.onclick = () => { E.color = b.dataset.clr; drawClr(); mark(); }; });
      const drawPlans = () => {
        const left = Object.values(PL).filter(p => p.status !== 'archived' && !E.plans.some(x => x.id === p.id)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        const also = id => LIST.filter(s => s.id !== E.id && (s.plans || []).some(x => x.id === id)).map(s => s.name);
        $('#pePlans', el).innerHTML = (E.plans.map((x, i) => { const st = stOf(x.id), o = also(x.id), arch = PL[x.id].status === 'archived';
          return `<div class="psp">${mvBtns(i, E.plans.length, 'pmv')}<div><b>${esc(nameOf(x.id))}</b>${o.length ? `<div class="hint">موجودة أيضًا في: ${o.map(esc).join('، ')}</div>` : ''}</div>${arch ? '<span class="pill plain">مؤرشفة، لا تظهر</span>' : st !== 'later' ? `<span class="pill ${STATE[st][1]}">التسجيل ${STATE[st][0]}</span>` : `<select data-pmode="${i}" aria-label="ظهور الخطة قبل عرضها"><option value="soon"${x.mode === 'soon' ? ' selected' : ''}>تظهر: قريبًا</option><option value="hide"${x.mode === 'soon' ? '' : ' selected'}>لا تظهر حتى تُعرض</option></select>`}<button class="btn danger sm" type="button" data-prm="${i}">إزالة</button></div>`; }).join('') || '<p class="hint">لم تضف خطة بعد.</p>')
          + (left.length ? `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:nowrap"><select id="peAdd" aria-label="الخطة المراد إضافتها" style="flex:1;min-width:0">${left.map(p => `<option value="${p.id}">${esc(nameOf(p.id))}</option>`).join('')}</select><button class="btn" type="button" id="peAddGo" style="white-space:nowrap">إضافة خطة</button></div>` : '')
          + (E.plans.some(x => stOf(x.id) === 'later' && PL[x.id].status !== 'archived') ? '<p class="hint" style="margin-top:8px">الخطة غير المعروضة تُفتح من «إعداد تسجيل الخطط»، ثم تظهر هنا بحالتها تلقائيًا.</p>' : '');
        $$('[data-pmv]', el).forEach(b => b.onclick = () => { const [i, d] = b.dataset.pmv.split('|').map(Number), L = E.plans; [L[i], L[i + d]] = [L[i + d], L[i]]; drawPlans(); mark(); });
        $$('[data-prm]', el).forEach(b => b.onclick = () => { E.plans.splice(+b.dataset.prm, 1); drawPlans(); mark(); });
        $$('[data-pmode]', el).forEach(b => b.onchange = () => { E.plans[+b.dataset.pmode].mode = b.value; mark(); });
        // المعروضة الآن: إن أُوقف عرضها لاحقًا تختفي، ولا تتحول إلى «قريبًا»
        if (left.length) $('#peAddGo', el).onclick = () => { const id = $('#peAdd', el).value; E.plans.push({ id, mode: stOf(id) === 'later' ? 'soon' : 'hide' }); drawPlans(); mark(); };
      };
      drawImg(); drawClr(); drawPlans(); pv();
      [['#peName', 'name'], ['#peDesc', 'description'], ['#peBadge', 'badge']].forEach(([q, k]) => $(q, el).oninput = e => { E[k] = e.target.value; mark(); });
      $('#peNum', el).onchange = e => { E.numbered = e.target.checked; mark(); }; $('#peVis', el).onchange = e => { E.visible = e.target.checked; mark(); };
      $('#peFile', el).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const b = await shrinkImage(f); dropPrev(); file = b; prev = URL.createObjectURL(b); drawImg(); mark(); } catch (err) { toast(arMsg(err), true); } };

      const onUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', onUnload);
      const done = () => { dirty = false; dropPrev(); window.removeEventListener('beforeunload', onUnload); if (window.adminLeaveGuard === leave) window.adminLeaveGuard = null; };
      const leave = async () => { if (dirty && !(await A.confirmBox('لديك تغييرات غير محفوظة في القسم. تخرج بدون حفظ؟', 'خروج بدون حفظ'))) return false; done(); return true; };
      window.adminLeaveGuard = leave;
      $('#peBack', el).onclick = async () => { if (await leave()) { drawList(); scrollTo(0, 0); } };
      $('#peSave', el).onclick = async () => {
        const name = clean(E.name); if (!name) { toast('اكتب اسم القسم', true); return $('#peName', el).focus(); }
        const btn = $('#peSave', el); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
        try {
          // الصور القديمة لا تُحذف حتى يبقى «التراجع» من سجل النشاط سليمًا
          if (file) { const path = `section-${Date.now()}.jpg`, up = await db.storage.from('branding').upload(path, file, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }); if (up.error) throw up.error; E.image_url = db.storage.from('branding').getPublicUrl(path).data.publicUrl; file = null; }
          const rec = { name, description: clean(E.description) || null, badge: clean(E.badge) || null, color: E.color, image_url: E.image_url || null, visible: !!E.visible, numbered: !!E.numbered, plans: E.plans.map(x => ({ id: x.id, mode: x.mode === 'soon' ? 'soon' : 'hide' })), updated_at: new Date().toISOString(), updated_by: ctx.me.id };
          const q = E.id ? db.from('program_sections').update(rec).eq('id', E.id) : db.from('program_sections').insert({ ...rec, sort: E.sort });
          const { data, error } = await q.select('id'); if (error) throw error; if (!data?.length) throw new Error('لم يُحفظ: القسم غير موجود أو ليست لديك صلاحية تعديله');
          done(); toast(!rec.visible ? 'حُفظ القسم، وهو مخفي عن الزوار' : visible(E).length ? 'حُفظ القسم، ويراه الزوار الآن' : 'حُفظ القسم، ولن يظهر حتى تضيف إليه خطة'); await reload(); scrollTo(0, 0);
        } catch (err) { toast(arMsg(err), true); btn.disabled = false; btn.textContent = 'حفظ القسم'; }
      };
      scrollTo(0, 0);
    }
    drawList();
  }

  // ===== برامج التسجيل: أي خطة تظهر في الصفحة التعريفية وحالة تسجيلها =====
  async function admPlans(el, ctx) {
    if (AP_TAB === 'sections') return admSections(el, ctx);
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

    el.innerHTML = STYLE + secHead('برامج التسجيل', 'الخطط التي تظهر في الصفحة التعريفية وحالة التسجيل فيها', 'gold', `<a class="btn ghost sm" href="${esc(pageUrl)}" target="_blank" rel="noopener">فتح الصفحة التعريفية</a>`) + apTabs() + `
      <div class="hintbox" style="margin-bottom:10px">اختر الخطة واضغط «إعداد التسجيل». الخطة التي تُفعّل لها «تظهر في الصفحة التعريفية» تصبح بطاقة يراها الزوار، وعليها حالة التسجيل: مفتوح، أو يفتح في تاريخ، أو مغلق. والخطط الموقوفة لا تظهر للزوار.</div>
      <div class="card"><div id="apTbl"></div></div>`;
    bindApTabs(el, ctx);
    const rows = plans.map(p => { const a = byPlan[p.id]; const st = a?.listed && p.status === 'active' ? stateOf(a, today) : null; return { p, a, st }; });
    // الترتيب: الخطط التي لها إعداد تسجيل تُرقَّم 1..N حسب ترتيبها الحالي، وتُحرَّك بالأسهم
    const RO = rows.filter(x => x.a); RO.forEach((x, k) => x.ord = k + 1);
    A.dataTable($('#apTbl', el), {
      rows, noTools: rows.length < 8,
      cols: [
        { key: 'ord', label: 'الترتيب', num: true, val: r => r.ord ?? null, html: r => r.ord ? `<span class="mvw"><button class="mvb" type="button" data-mv="${r.ord - 1}|-1"${r.ord === 1 ? ' disabled' : ''} aria-label="تحريك لأعلى" title="لأعلى">▲</button><b>${r.ord}</b><button class="mvb" type="button" data-mv="${r.ord - 1}|1"${r.ord === RO.length ? ' disabled' : ''} aria-label="تحريك لأسفل" title="لأسفل">▼</button></span>` : '<span class="hint">—</span>' },
        { key: 'name', label: 'الخطة', val: r => r.p.name, html: r => `<b>${esc(r.p.name)}</b>${r.a?.title ? `<div class="hint">يظهر باسم: ${esc(r.a.title)}</div>` : ''}` },
        { key: 'shown', label: 'في الصفحة التعريفية', val: r => r.a?.listed ? 'تظهر' : 'لا تظهر', html: r => r.p.status !== 'active' ? '<span class="pill plain">الخطة موقوفة</span>' : r.a?.listed ? '<span class="pill ok">تظهر</span>' : '<span class="pill plain">لا تظهر</span>' },
        { key: 'state', label: 'التسجيل', val: r => r.st ? STATE[r.st][0] : '—', html: r => r.st ? `<span class="pill ${STATE[r.st][1]}">${STATE[r.st][0]}</span>${r.st === 'soon' ? `<div class="hint">${dt(r.a.opens_on)}</div>` : r.st === 'open' && r.a.closes_on ? `<div class="hint">حتى ${dt(r.a.closes_on)}</div>` : ''}` : '—' },
        { key: 'test', label: 'الاختبار', val: r => TEST[r.a?.test_type || 'none'] },
        { key: 'start', label: 'يبدأ المقبول بعد', num: true, val: r => r.a ? r.a.start_after_days : null, html: r => r.a ? (r.a.start_after_days ? `${r.a.start_after_days} يوم` : 'يوم القبول') : '—' },
        { key: 'days', label: 'أيام الخطة', num: true, val: r => daysOf[r.p.id] ?? null, html: r => daysOf[r.p.id] ? fmtNum(daysOf[r.p.id]) : '—' },
        { key: 'act', label: '', html: () => '<button class="btn sm" type="button" data-edit>إعداد التسجيل</button>' }
      ],
      after: host => { $$('tbody tr[data-i]', host).forEach(tr => { const r = rows[+tr.dataset.i], b = $('[data-edit]', tr); if (b) b.onclick = () => editPlan(r); });
        $$('[data-mv]', host).forEach(b => b.onclick = async () => {
          const [i, d] = b.dataset.mv.split('|').map(Number), j = i + d; if (j < 0 || j >= RO.length) return;
          const L = RO.slice(); [L[i], L[j]] = [L[j], L[i]]; $$('[data-mv]', host).forEach(x => x.disabled = true);
          const ch = L.map((x, k) => ({ x, k: k + 1 })).filter(y => y.x.a.sort !== y.k);
          const res = await Promise.all(ch.map(y => db.from('plan_admission').update({ sort: y.k }).eq('plan_id', y.x.p.id)));
          const err = res.find(y => y.error); if (err) toast(arMsg(err.error), true);
          admPlans(el, ctx); }); }
    });

    // إعداد التسجيل: صفحة كاملة بتبويبات مثل محرر الخطة (كل التبويبات في الصفحة وتُخفى، فلا يضيع ما كُتب عند التنقل)
    async function editPlan({ p, a }, tab0) {
      const v = a || { listed: false, reg_mode: 'closed', test_type: 'none', start_after_days: 1, sort: 0 };
      const roomsAct = (ctx.D.rooms || []).filter(r => r.active);
      const [{ data: admEx }, { data: stg }, seatsArr, { data: duties }] = await Promise.all([
        db.from('exams').select('id, title, active, mode, duration_min').eq('kind', 'admission').order('created_at'),
        db.from('plan_stages').select('id').eq('plan_id', p.id),
        Promise.all(roomsAct.map(r => db.rpc('room_seats_left', { p_room: r.id }).then(x => [r.id, x.error ? null : x.data]))),
        db.rpc('plan_duties', { p_plan: p.id })]);
      const stageIds = (stg || []).map(s => s.id);
      const { data: stEx } = stageIds.length ? await db.from('exams').select('pass_score').in('stage_id', stageIds) : { data: [] };
      const seatsLeft = Object.fromEntries(seatsArr);
      // قائمة الفترات: فترات خطة هذا البرنامج أولًا، ثم العامة، ثم فترات الخطط الأخرى مطوية؛ لكل فترة معلمها ومقاعدها
      const roomsHtml = () => {
        const sel = new Set(v.room_ids || []), D = ctx.D;
        const tchOf = r => (D.ra || []).filter(x => x.room_id === r.id && x.assignee_type === 'teacher').map(x => D.teacherById?.[x.assignee_id]?.name).filter(Boolean).join('، ');
        const plOf = r => (r.plan_ids || []).map(id => (D.plans || []).find(x => x.id === id)?.name).filter(Boolean).join('، ');
        const ord = L => L.slice().sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')) || String(a.name).localeCompare(String(b.name), 'ar'));
        const row = (r, withPlan) => { const left = seatsLeft[r.id];
          return `<label class="ar-row"><input type="checkbox" value="${esc(r.id)}"${sel.has(r.id) ? ' checked' : ''}><span class="ar-n">${esc(r.name)}</span><span class="ar-t">${esc(tchOf(r) || 'بلا معلم')}${withPlan ? `<small>${esc(plOf(r) || 'عامة')}</small>` : ''}</span><span class="ar-s"${left != null && left <= 0 ? ' style="color:var(--red)"' : ''}>${r.capacity ? (left != null ? `متبقٍ ${Math.max(0, left)} من ${r.capacity}` : `السعة ${r.capacity}`) : '—'}</span></label>`; };
        const grp = (key, title, L, withPlan) => L.length ? `<div class="ar-g" data-g="${key}"><div class="row ar-h"><b class="small">${title} <span class="hint">(${L.length})</span></b><span class="row" style="gap:4px"><button type="button" class="btn ghost sm" data-ga="1">تحديد الكل</button><button type="button" class="btn ghost sm" data-ga="0">إلغاء</button></span></div>${ord(L).map(r => row(r, withPlan)).join('')}</div>` : '';
        const mine = roomsAct.filter(r => (r.plan_ids || []).includes(p.id)), gen = roomsAct.filter(r => !(r.plan_ids || []).length), oth = roomsAct.filter(r => (r.plan_ids || []).length && !(r.plan_ids || []).includes(p.id));
        if (!roomsAct.length) return '<span class="hint">لا توجد فترات نشطة</span>';
        return `<div class="hint ar-cnt" style="margin:6px 0"></div>${grp('mine', `فترات خطة «${esc(p.name)}»`, mine, false) || `<p class="hint">لا توجد فترات مرتبطة بخطة «${esc(p.name)}».</p>`}${grp('gen', 'فترات عامة (لكل الخطط)', gen, false)}
          ${oth.length ? `<details class="ar-more"${oth.some(r => sel.has(r.id)) ? ' open' : ''}><summary class="small"><b>فترات خطط أخرى (${oth.length})</b></summary>${grp('oth', 'فترات خطط أخرى', oth, true)}</details>` : ''}`;
      };
      const others = plans.filter(x => x.id !== p.id && byPlan[x.id] && ((byPlan[x.id].intro || []).length || (byPlan[x.id].faq || []).length));
      const INTRO = (Array.isArray(v.intro) ? v.intro : []).map(x => ({ icon: x.icon ?? '⭐', title: x.title || '', body: x.body || '', image: x.image || '' }));
      const FAQ = (Array.isArray(v.faq) ? v.faq : []).map(x => ({ q: x.q || '', a: x.a || '' }));
      const io = v.intro_opts && typeof v.intro_opts === 'object' ? v.intro_opts : {};
      const TABS = [['show', '١. الظهور والحالة'], ['test', '٢. القبول والاختبار'], ['conds', '٣. الشروط والفترات'], ['intro', '٤. تعريف البرنامج'], ['preview', '٥. المعاينة']];
      let tab = tab0 || 'show', dirty = false;

      el.innerHTML = STYLE + secHead('إعداد التسجيل: ' + p.name, 'التعديلات لا تؤثر على الطلبات المرسلة سابقًا', 'gold', '<button class="btn ghost sm" type="button" id="apBack">رجوع لبرامج التسجيل</button>') + `
        <section class="card" id="apEd">
          <div class="row" style="flex-wrap:wrap;gap:8px">
            <div style="flex:1;min-width:200px"><h2 style="font-size:18px">${esc(v.title || p.name)}</h2><p class="muted small" id="apMeta"></p></div>
            <div class="row" style="gap:6px"><span id="apDirty"></span><button class="btn" type="button" id="apSave">حفظ الإعداد</button></div>
          </div>
          ${p.status !== 'active' ? '<div class="error" style="margin-top:8px">هذه الخطة موقوفة في «خطط البرامج»، فلن تظهر للزوار حتى تُفعَّل هناك.</div>' : ''}
          <div class="tabs adm-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${l}</button>`).join('')}</div>

          <div data-pane="show">
            <div class="card"><h3>الظهور</h3>
              <label class="row" style="justify-content:flex-start;gap:8px;margin-top:8px;font-weight:700"><input type="checkbox" id="apListed"${v.listed ? ' checked' : ''} style="width:auto"> تظهر في الصفحة التعريفية</label>
              <label class="f" style="margin-top:8px">الاسم الظاهر للزوار <span class="hint">اتركه فارغًا ليظهر اسم الخطة</span><input type="text" id="apTitle" value="${esc(v.title || '')}" placeholder="${esc(p.name)}"></label>
              <label class="f" style="margin-top:8px">وصف مختصر في البطاقة وفي شريحة «لمحة» <span class="hint">اتركه فارغًا ليظهر وصف الخطة</span><textarea id="apSum" rows="3" placeholder="${esc(p.description || '')}">${esc(v.summary || '')}</textarea></label></div>
            <div class="card c-teal" style="margin-top:10px"><h3>حالة التسجيل</h3><div class="adm-row3" style="margin-top:8px">
              <label class="f">التسجيل<select id="apMode">${Object.entries(MODE).map(([k, l]) => `<option value="${k}"${v.reg_mode === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
              <label class="f" id="apOpensW">يفتح يوم<input type="date" id="apOpens" value="${esc(v.opens_on || '')}"></label>
              <label class="f">يُغلق بعد يوم <span class="hint">اختياري؛ يُغلق تلقائيًا بعده</span><input type="date" id="apCloses" value="${esc(v.closes_on || '')}"></label>
            </div></div>
          </div>

          <div data-pane="test">
            <div class="card c-blue"><h3>القبول</h3><div class="g2" style="margin-top:8px">
              <label class="f">اختبار القبول<select id="apTest">${Object.entries(TEST).filter(([k]) => k !== 'session' || v.test_type === 'session').map(([k, l]) => `<option value="${k}"${v.test_type === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
              <label class="f">يبدأ الطالب بعد قبوله بـ <span class="hint">0 = يوم القبول نفسه</span><input type="number" id="apStart" min="0" max="60" value="${v.start_after_days ?? 1}"></label>
            </div>
            <div class="g2" id="apQW" style="margin-top:8px">
              <label class="f">نموذج الاختبار <span class="hint">من «نماذج الاختبارات» ← «اختبارات القبول»</span><select id="apExam"><option value="">اختر النموذج</option>${(admEx || []).map(e => `<option value="${e.id}"${v.test_exam_id === e.id ? ' selected' : ''}>${esc(e.title)} · ${e.mode === 'online' ? 'عند المتقدم' : 'عند المعلم'}${e.active ? '' : ' (موقوف)'}</option>`).join('')}</select></label>
              <label class="f">عدد المحاولات المسموحة <span class="hint">1 = محاولة واحدة بلا إعادة</span><input type="number" id="apTries" min="1" max="5" value="${v.test_attempts ?? 1}"></label>
              <label class="f" id="apTesterW">المختبِر <span class="hint">في الاختبار «عند المعلم»</span><select id="apTester"><option value="">معلم الفترة التي يختارها المتقدم</option>${(ctx.D.teachers || []).filter(t => !t.is_archived).map(t => `<option value="${t.id}"${v.test_teacher_id === t.id ? ' selected' : ''}>${esc(t.name)} (مختبِر ثابت)</option>`).join('')}</select></label>
            </div><p class="hint" id="apTestH" style="margin-top:6px"></p></div>
          </div>

          <div data-pane="conds">
            <div class="card c-amber"><h3>شروط التسجيل (فرز تلقائي)</h3><div class="g2" style="margin-top:8px">
              <label class="f">البرنامج مخصص لـ<select id="apGender">${[['all', 'الذكور والإناث'], ['ذكر', 'الذكور فقط'], ['أنثى', 'الإناث فقط']].map(([k, l]) => `<option value="${k}"${(v.gender_rule || 'all') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
              <label class="f">أقل حفظ من القرآن <span class="hint">بالأجزاء، 0 = لا يُشترط</span><input type="number" id="apMinParts" min="0" max="30" step="0.5" value="${v.min_parts ?? 0}"></label>
              <label class="f">نوع الإثبات ورقمه <span class="hint">في صفحة التسجيل، ويُكتبان في الشهادة</span><select id="apIdRule">${[['required', 'إلزامي'], ['optional', 'اختياري'], ['hidden', 'لا يظهر']].map(([k, l]) => `<option value="${k}"${(v.id_rule || 'required') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            </div><p class="hint" style="margin-top:6px">من لا يستوفي الشرط يُحفظ طلبه بحالة «غير مستوفٍ» (للإحصاء)، وتظهر له رسالة لطيفة بالسبب.</p>
              <label class="f" style="margin-top:8px">رابط قروب المرشحين <span class="hint">اختياري؛ يظهر للمتقدم المستوفي بعد إرسال طلبه</span><input type="url" id="apCand" dir="ltr" value="${esc(v.candidates_url || '')}" placeholder="https://chat.whatsapp.com/..."></label></div>
            <div class="card c-violet" style="margin-top:10px"><h3>عودة الطالب السابق</h3>
              <p class="hint" style="margin-top:4px">المنسحب والمفصول يسجلان بأنفسهما من صفحة التسجيل ببريدهما وكلمة مرورهما السابقة. يبقى دخولهما موقوفًا حتى يُقبل الطلب، ثم يعود الحساب نفسه بخطة جديدة وتبقى سجلاته السابقة.</p>
              ${[['Wd', 'المنسحب', v.withdrawn_wait_days ?? 0, v.withdrawn_auto ?? true, 'الانسحاب'], ['Ds', 'المفصول', v.dismissed_wait_days ?? 30, v.dismissed_auto ?? false, 'الفصل']].map(([k, l, w, au, ev]) => `<div class="g2" style="margin-top:8px">
                <label class="f">${l}: يسجل بعد <span class="hint">بالأيام من تاريخ ${ev}، 0 = فورًا</span><input type="number" id="ap${k}Wait" min="0" max="730" value="${w}"></label>
                <label class="f">${l}: القبول <span class="hint">بعد إرسال طلبه</span><select id="ap${k}Auto"><option value="1"${au ? ' selected' : ''}>مثل أي طالب جديد</option><option value="0"${au ? '' : ' selected'}>بموافقة المشرف دائمًا</option></select></label></div>`).join('')}
              <p class="hint" style="margin-top:6px">«مثل أي طالب جديد»: يُقبل تلقائيًا إن اجتاز اختبار القبول واختار فترته، وإن لم يكن في البرنامج اختبار فقبوله بموافقة المشرف كغيره.</p></div>
            <div class="card c-green" style="margin-top:10px"><h3>فترات التسميع المتاحة للمتقدمين</h3>
              <p class="hint" style="margin-top:4px">اختر الفترات التي تظهر للمتقدم ليختار منها. إن لم تختر شيئًا تظهر كل الفترات النشطة. المقاعد المتبقية تُحسب من سعة الفترة.</p>
              <div id="apRooms">${roomsHtml()}</div>
            </div>
          </div>

          <div data-pane="intro">
            <p class="hint" style="margin-bottom:10px">يمر المتقدم على هذه الشرائح شريحةً شريحةً قبل نموذج التسجيل: «لمحة» ← شرائحك ← «أسئلة شائعة» ← «جاهز؟» (فيها الشروط وزر التسجيل).</p>
            <div class="card c-violet"><h3>شريحة «لمحة عن البرنامج»</h3>
              <label class="row" style="justify-content:flex-start;gap:8px;margin-top:8px;font-weight:700"><input type="checkbox" id="apOv"${io.hide_overview ? '' : ' checked'} style="width:auto"> إظهار شريحة «لمحة»</label>
              <p class="hint" style="margin-top:4px">بنودها تُؤخذ تلقائيًا من الخطة وإعداد التسجيل، فتتحدث وحدها. اختر ما يظهر منها:</p>
              <div class="adm-facts" id="apFacts"></div></div>
            <div class="card" style="margin-top:10px"><div class="row" style="flex-wrap:wrap;gap:6px"><h3 style="flex:1">الشرائح</h3>${others.length ? '<button class="btn ghost sm" type="button" id="apCopy">نسخ الشرائح من برنامج آخر</button>' : ''}</div>
              <p class="hint" style="margin-top:4px">للتغميق اكتب <b>**الكلمة**</b>، وللقائمة ابدأ السطر بـ • أو - أو رقم (1. 2.).</p>
              <div id="apIntro" style="margin-top:8px"></div></div>
            <div class="card" style="margin-top:10px"><h3>أسئلة شائعة</h3>
              <p class="hint" style="margin-top:4px">تظهر في شريحة واحدة قبل «جاهز؟»، والمتقدم يفتح السؤال ليقرأ جوابه. اتركها فارغة إن لم تحتجها.</p>
              <div id="apFaq" style="margin-top:8px"></div></div>
          </div>

          <div data-pane="preview">
            <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px"><p class="hint" style="flex:1;min-width:200px">معاينة بما كتبته الآن، حتى قبل الحفظ ولو كان البرنامج غير ظاهر للزوار.</p>
              <div class="seg-mini" role="group" aria-label="مقاس المعاينة"><button type="button" class="btn sm" data-pv="phone">جوال</button><button type="button" class="btn sm ghost" data-pv="wide">حاسوب</button></div>
              <span id="apLive"></span></div>
            <div id="apPv" style="background:#EEF3F3;border-radius:14px;padding:14px"></div>
          </div>
        </section>`;
      const root = el;

      // ===== الحالة غير المحفوظة =====
      const paintDirty = () => { $('#apDirty', root).innerHTML = dirty ? '<span class="pill warn">تغييرات غير محفوظة</span>' : a ? '<span class="pill ok">محفوظة</span>' : '<span class="pill plain">لم يُحفظ بعد</span>'; };
      const markDirty = () => { if (!dirty) { dirty = true; paintDirty(); } };
      const onUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
      window.addEventListener('beforeunload', onUnload);
      const leave = async () => { if (dirty && !(await A.confirmBox('لديك تغييرات غير محفوظة في إعداد التسجيل. تخرج بدون حفظ؟', 'خروج بدون حفظ'))) return false;
        dirty = false; window.removeEventListener('beforeunload', onUnload); if (window.adminLeaveGuard === leave) window.adminLeaveGuard = null; return true; };
      window.adminLeaveGuard = leave;
      $('#apBack', root).onclick = async () => { if (await leave()) admPlans(el, ctx); };
      $('#apEd', root).addEventListener('input', e => { if (!e.target.closest('[data-pane=preview]')) markDirty(); });
      $('#apEd', root).addEventListener('change', e => { if (!e.target.closest('[data-pane=preview]')) markDirty(); });

      // ===== التبويبات =====
      const showTab = k => { tab = k; $$('[data-tab]', root).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === k)); $$('[data-pane]', root).forEach(x => x.hidden = x.dataset.pane !== k);
        if (k === 'intro') drawFacts(); if (k === 'preview') drawPreview(); };
      $$('[data-tab]', root).forEach(b => b.onclick = () => showTab(b.dataset.tab));

      // ===== القبول =====
      const TH = { none: 'بلا اختبار: يختار المتقدم فترته من صفحة «طلبي»، ثم تعتمد القبول.',
        session: 'الاختبار يُجرى خارج المنصة: تتواصل مع المتقدم وتختبره، ثم تقبل الناجح من «طلبات التسجيل» وتختار فترته، أو ترفض طلبه. ولا يختار المتقدم فترته بنفسه حين يكون للخطة اختبار.',
        online: 'الاختبار عند المتقدم: يحله من صفحة «طلبي» فور تسجيله، ويُصحَّح تلقائيًا (والمقالي تصححه أنت من «طلبات التسجيل»)، ولا يرى درجته. من نجح يختار فترته فيُقبل تلقائيًا ويُنشأ حسابه، ومن استنفد محاولاته يُرفض تلقائيًا.',
        oral: 'الاختبار عند المعلم: يختار المتقدم فترته بعد التسجيل، فيصل للمختبِر إشعار ويظهر له المتقدم في صفحته (اختبارات القبول) مع جواله، فيتواصل معه ويختبره ويرصد درجة كل سؤال. من نجح يُقبل تلقائيًا في فترته، ومن استنفد محاولاته يُرفض تلقائيًا.',
        questions: 'اختر نموذجًا لترى كيف يُجرى.' };
      const curExam = () => (admEx || []).find(e => e.id === $('#apExam', root).value);
      const syncTest = () => { const t = $('#apTest', root).value, m = curExam()?.mode; $('#apQW', root).hidden = t !== 'questions'; $('#apTesterW', root).hidden = !m || m === 'online';
        $('#apTestH', root).textContent = t === 'questions' ? TH[m ? (m === 'online' ? 'online' : 'oral') : 'questions'] : TH[t] || '';
        if (t === 'questions' && !(admEx || []).length) $('#apTestH', root).textContent += ' لا توجد نماذج قبول بعد: أنشئ واحدًا من «نماذج الاختبارات» ← «اختبارات القبول».'; };
      $('#apTest', root).addEventListener('change', syncTest); $('#apExam', root).addEventListener('change', syncTest); syncTest();
      const syncMode = () => { $('#apOpensW', root).hidden = $('#apMode', root).value !== 'scheduled'; };
      $('#apMode', root).addEventListener('change', syncMode); syncMode();

      // ===== بيانات العرض من المدخلات الحالية (للمعاينة ولقيم بنود «لمحة») =====
      const optsNow = () => { const hide = [], extra = [];
        $$('#apFacts input[data-fk]', root).forEach(i => { const f = Intro.FACTS.find(x => x.k === i.dataset.fk); if (f.extra ? i.checked : !i.checked) (f.extra ? extra : hide).push(f.k); });
        return $$('#apFacts input[data-fk]', root).length ? { hide_overview: !$('#apOv', root).checked, hide, extra } : { hide_overview: !$('#apOv', root).checked, hide: io.hide || [], extra: io.extra || [] }; };
      const roomSel = () => $$('#apRooms input:checked', root).map(i => i.value);
      const roomCnt = () => { const n = roomSel().length, c = $('#apRooms .ar-cnt', root); if (c) c.textContent = n ? `المختار: ${n} ${n > 2 && n < 11 ? 'فترات' : 'فترة'}` : 'لم تختر شيئًا، فتظهر للمتقدم كل الفترات النشطة.'; };
      $('#apRooms', root).addEventListener('change', roomCnt); roomCnt();
      $$('#apRooms [data-ga]', root).forEach(b => b.onclick = () => { $$('input[type=checkbox]', b.closest('.ar-g')).forEach(i => i.checked = b.dataset.ga === '1'); roomCnt(); markDirty(); });
      const seatsNow = () => { const ids = roomSel(); const rs = roomsAct.filter(r => !ids.length || ids.includes(r.id)); if (!rs.length) return 0;
        if (rs.some(r => seatsLeft[r.id] == null)) return null; return rs.reduce((s, r) => s + Math.max(0, +seatsLeft[r.id] || 0), 0); };
      const formNow = () => { const mode = $('#apMode', root).value, opens = $('#apOpens', root).value || null, closes = $('#apCloses', root).value || null, ex = curExam(), tt = $('#apTest', root).value;
        const passes = (stEx || []).map(e => e.pass_score).filter(x => x != null);
        return { title: clean($('#apTitle', root).value) || p.name, summary: clean($('#apSum', root).value) || p.description || '',
          state: stateOf({ reg_mode: mode, opens_on: mode === 'scheduled' ? opens : null, closes_on: closes }, today), opens_on: opens, closes_on: closes,
          test_type: tt, test_mode: tt === 'questions' ? ex?.mode || null : null, test_minutes: tt === 'questions' ? ex?.duration_min || null : null,
          gender_rule: $('#apGender', root).value, min_parts: +$('#apMinParts', root).value || 0,
          book: p.book_name, logo: p.logo_url || null, workdays: p.workdays, recitation: (p.recitation_mode || 'none') !== 'none', recitation_mode: p.recitation_mode, recitation_days: p.recitation_mode === 'days' ? p.recitation_days : null,
          days: daysOf[p.id] || 0, start_after_days: Math.round(+$('#apStart', root).value || 0),
          stages: stageIds.length, stage_pass: passes.length ? Math.min(...passes) : null, seats: seatsNow(), duties: duties || [],
          intro: INTRO.map(x => ({ ...x, icon: x.icon ?? '⭐' })), faq: FAQ, intro_opts: optsNow() }; };

      // ===== بنود «لمحة» =====
      const drawFacts = () => {
        const o = optsNow(), F = formNow();
        $('#apFacts', root).innerHTML = Intro.FACTS.map(f => { const val = f.val(F), on = f.extra ? o.extra.includes(f.k) : !o.hide.includes(f.k);
          return `<label class="adm-fact${val ? '' : ' off'}"><input type="checkbox" data-fk="${f.k}"${on ? ' checked' : ''}><i>${f.icon}</i><span><b>${f.label}${f.extra ? ' <em class="pill plain">إضافي</em>' : ''}</b><small>${val ? val : 'لا قيمة لها في الخطة الآن، فلا تظهر'}</small></span></label>`; }).join('');
        $('#apFacts', root).classList.toggle('dim', !$('#apOv', root).checked);
      };
      $('#apOv', root).addEventListener('change', () => $('#apFacts', root).classList.toggle('dim', !$('#apOv', root).checked));
      drawFacts();

      // ===== الشرائح والأسئلة =====
      const ICONS = { '': 'بدون أيقونة', '⭐': '⭐ نجمة', '📖': '📖 كتاب', '📚': '📚 كتب', '📅': '📅 تقويم', '🎙️': '🎙️ تسميع', '✅': '✅ مهمة', '📝': '📝 اختبار', '⏰': '⏰ وقت', '🎯': '🎯 هدف', '💡': '💡 فائدة', '📌': '📌 تنبيه', '💬': '💬 تواصل', '🤲': '🤲 دعاء', '🏆': '🏆 إنجاز', '🎓': '🎓 شهادة' };
      INTRO.forEach(x => { if (!(x.icon in ICONS)) ICONS[x.icon] = x.icon; });
      const drawIntro = () => listEditor($('#apIntro', root), INTRO, [{ k: 'icon', label: 'الأيقونة', type: 'select', options: ICONS, def: '⭐' }, { k: 'title', label: 'العنوان', ph: 'مثلًا: المقدار اليومي' },
        { k: 'image', label: 'رابط صورة (اختياري)', ph: 'https://...' }, { k: 'body', label: 'الشرح', type: 'textarea', rows: 6, wide: true }], 'إضافة شريحة', markDirty);
      const drawFaq = () => listEditor($('#apFaq', root), FAQ, [{ k: 'q', label: 'السؤال', ph: 'مثلًا: هل يمكنني التسجيل وأنا خارج السعودية؟' }, { k: 'a', label: 'الجواب', type: 'textarea', rows: 3, wide: true }], 'إضافة سؤال', markDirty);
      drawIntro(); drawFaq();
      const cp = $('#apCopy', root);
      if (cp) cp.onclick = () => A.drawer('نسخ الشرائح من برنامج آخر', `
          <label class="f">البرنامج<select id="cpFrom">${others.map(x => { const b = byPlan[x.id]; return `<option value="${x.id}">${esc(b.title || x.name)} (${(b.intro || []).length} شريحة${(b.faq || []).length ? '، ' + b.faq.length + ' سؤال' : ''})</option>`; }).join('')}</select></label>
          <label class="row" style="justify-content:flex-start;gap:8px;margin-top:10px;font-weight:700"><input type="checkbox" id="cpFaq" checked style="width:auto"> مع الأسئلة الشائعة</label>
          <p class="hint" style="margin-top:8px">تُنسخ إلى هذا المحرر فقط، ولا تُحفظ حتى تضغط «حفظ الإعداد». وتعدّلها بعد النسخ كما تشاء.</p>
          <div class="row" style="justify-content:flex-start;gap:8px;margin-top:12px"><button class="btn" type="button" id="cpAdd">إضافة بعد شرائحي</button><button class="btn ghost" type="button" id="cpRep">استبدال شرائحي</button></div>`, d => {
        const run = replace => { const b = byPlan[$('#cpFrom', d).value], withFaq = $('#cpFaq', d).checked;
          const sl = (b.intro || []).map(x => ({ icon: x.icon ?? '⭐', title: x.title || '', body: x.body || '', image: x.image || '' })), fq = (b.faq || []).map(x => ({ q: x.q || '', a: x.a || '' }));
          if (replace) { INTRO.length = 0; if (withFaq) FAQ.length = 0; }
          INTRO.push(...sl.slice(0, Math.max(0, 20 - INTRO.length))); if (withFaq) FAQ.push(...fq.slice(0, Math.max(0, 30 - FAQ.length)));
          sl.forEach(x => { if (!(x.icon in ICONS)) ICONS[x.icon] = x.icon; });
          A.closeDrawer(); drawIntro(); drawFaq(); markDirty(); toast(`نُسخت ${sl.length} شريحة. راجعها ثم احفظ.`); };
        $('#cpAdd', d).onclick = () => run(false);
        $('#cpRep', d).onclick = async () => { if (!INTRO.length || await A.confirmBox('تُحذف شرائحك الحالية في هذا المحرر وتحل محلها المنسوخة. متابعة؟', 'استبدال')) run(true); };
      });

      // ===== المعاينة =====
      let pvMode = 'phone';
      const drawPreview = () => { Intro.mount($('#apPv', root), formNow(), { preview: true, cls: 'pv' + (pvMode === 'phone' ? ' phone' : '') });
        const listed = $('#apListed', root).checked;
        $('#apLive', root).innerHTML = a?.listed && listed ? `<a class="btn ghost sm" href="apply.html?plan=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">فتح الصفحة الحقيقية</a>` : ''; };
      $$('[data-pv]', root).forEach(b => b.onclick = () => { pvMode = b.dataset.pv; $$('[data-pv]', root).forEach(x => x.classList.toggle('ghost', x !== b)); drawPreview(); });

      const paintMeta = () => { const st = (a || v).listed && p.status === 'active' ? stateOf(a || v, today) : null;
        $('#apMeta', root).innerHTML = `${(a || v).listed ? 'تظهر في الصفحة التعريفية' : 'لا تظهر في الصفحة التعريفية'}${st ? ' · التسجيل ' + STATE[st][0] : ''} · ${INTRO.length} شريحة${FAQ.length ? ' · ' + FAQ.length + ' سؤال' : ''}`; };
      paintMeta(); paintDirty(); showTab(TABS.some(t => t[0] === tab) ? tab : 'show');

      // ===== الحفظ =====
      $('#apSave', root).onclick = async () => {
        const b = $('#apSave', root); b.disabled = true;
        const bad = (k, msg) => { showTab(k); throw new Error(msg); };
        try {
          const mode = $('#apMode', root).value, opens = $('#apOpens', root).value || null, closes = $('#apCloses', root).value || null;
          if (mode === 'scheduled' && !opens) bad('show', 'حدد يوم فتح التسجيل');
          if (opens && closes && closes < opens && mode === 'scheduled') bad('show', 'يوم الإغلاق قبل يوم الفتح');
          const start = Math.round(+$('#apStart', root).value);
          if (!(start >= 0 && start <= 60)) bad('test', 'مدة البدء بين 0 و60 يومًا');
          const tt = $('#apTest', root).value, tex = $('#apExam', root).value || null, tries = Math.round(+$('#apTries', root).value || 1);
          if (tt === 'questions' && !tex) bad('test', 'اختر نموذج اختبار القبول');
          if (!(tries >= 1 && tries <= 5)) bad('test', 'عدد المحاولات بين 1 و5');
          const minParts = +$('#apMinParts', root).value || 0, cand = clean($('#apCand', root).value);
          if (!(minParts >= 0 && minParts <= 30)) bad('conds', 'أقل حفظ بين 0 و30 جزءًا');
          if (cand && !/^https?:\/\//i.test(cand)) bad('conds', 'رابط القروب يبدأ بـ https://');
          const wdW = Math.round(+$('#apWdWait', root).value), dsW = Math.round(+$('#apDsWait', root).value);
          if (![wdW, dsW].every(n => n >= 0 && n <= 730)) bad('conds', 'مدة عودة الطالب السابق بين 0 و730 يومًا');
          const intro = INTRO.map(x => ({ icon: x.icon ?? '⭐', title: clean(x.title), body: clean(x.body), image: clean(x.image) })).filter(x => x.title || x.body)
            .map(x => { if (!x.image) delete x.image; return x; });
          if (intro.some(x => x.image && !/^https:\/\//i.test(x.image))) bad('intro', 'رابط الصورة يبدأ بـ https://');
          if (intro.length > 20) bad('intro', 'الحد 20 شريحة');
          const faq = FAQ.map(x => ({ q: clean(x.q), a: clean(x.a) })).filter(x => x.q || x.a);
          if (faq.some(x => !x.q || !x.a)) bad('intro', 'كل سؤال شائع يحتاج سؤالًا وجوابًا');
          if (faq.length > 30) bad('intro', 'الحد 30 سؤالًا');
          const rec = { test_exam_id: tt === 'questions' ? tex : (v.test_exam_id || null), test_attempts: tries, test_teacher_id: $('#apTester', root).value || null, plan_id: p.id, listed: $('#apListed', root).checked, reg_mode: mode, opens_on: mode === 'scheduled' ? opens : null, closes_on: closes,
            title: clean($('#apTitle', root).value) || null, summary: clean($('#apSum', root).value) || null, test_type: tt,
            start_after_days: start, sort: v.sort ?? 0, updated_at: new Date().toISOString(), updated_by: ctx.me.id,
            id_rule: $('#apIdRule', root).value, gender_rule: $('#apGender', root).value, min_parts: minParts, candidates_url: cand || null,
            withdrawn_wait_days: wdW, dismissed_wait_days: dsW, withdrawn_auto: $('#apWdAuto', root).value === '1', dismissed_auto: $('#apDsAuto', root).value === '1',
            room_ids: roomSel(), intro, faq, intro_opts: optsNow() };
          const { data: saved, error } = await db.from('plan_admission').upsert(rec).select().single(); if (error) throw new Error(arMsg(error));
          dirty = false; window.removeEventListener('beforeunload', onUnload); if (window.adminLeaveGuard === leave) window.adminLeaveGuard = null;
          byPlan[p.id] = saved; window.dispatchEvent(new Event('sonnan-admission-saved')); toast('حُفظ إعداد التسجيل');
          const r = rows.find(x => x.p.id === p.id); if (r) r.a = saved;
          editPlan({ p, a: saved }, tab);
        } catch (e) { toast(arMsg(e), true); b.disabled = false; }
      };
    }
  }

  // ===== طلبات التسجيل =====
  const APP_ST = { new: ['قيد المراجعة', 'info'], ineligible: ['غير مستوفٍ', 'plain'], rejected: ['مرفوض', 'bad'], withdrawn: ['منسحب', 'plain'], accepted: ['مقبول', 'ok'] };
  const ageOf = d => { if (!d) return null; const t = A.todayMakkah(); let a = +t.slice(0, 4) - +d.slice(0, 4); if (t.slice(5) < d.slice(5)) a--; return a; };
  const PRIOR = { dismissed: ['مفصول سابقًا', 'bad'], withdrawn: ['منسحب سابقًا', 'warn'] };
  const priorPill = x => x.prior ? ` <span class="pill ${(PRIOR[x.prior.status] || [, 'plain'])[1]}" title="${esc([x.prior.plan, x.prior.ended_on && A.greg(x.prior.ended_on), x.prior.reason].filter(Boolean).join(' · '))}">${(PRIOR[x.prior.status] || ['طالب سابق'])[0]}</span>` : '';
  const matchTxt = m => [m.name, m.plan, m.ended_on && 'فُصل ' + A.greg(m.ended_on), m.reason].filter(Boolean).join(' · ');
  const matchPill = x => x.phone_match ? ` <span class="pill bad" title="${esc(matchTxt(x.phone_match))}">جواله لطالب مفصول</span>` : '';
  const atMakkah = t => t ? new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }) : '';

  const acceptMsg = (x, plan) => `السلام عليكم ${x.name}\nمبارك، قُبل طلبك في ${plan}.\nافتح صفحة «طلبي» واكتب رقم طلبك ${x.code} ورقم جوالك${x.account_new === false ? '' : '، ثم أنشئ كلمة المرور وادخل المنصة'}:\n${location.href.replace(/admin\.html.*$/, 'request.html')}`;
  // hasPw: قبل القبول، هل كتب المتقدم كلمة المرور في نموذج التسجيل (تُستعمل عند إنشاء حسابه)
  const acceptMsgOf = (x, plan, hasPw) => {
    const old = x.account_new === false || (x.account_new == null && !!x.existing_user_id);
    const ready = old || !!x.password_set_at || (x.status === 'new' && hasPw !== false);
    return !ready ? acceptMsg(x, plan)
      : `السلام عليكم ${x.name}\nمبارك، قُبل طلبك في ${plan}.\nادخل المنصة ببريدك ${x.email} و${old ? 'كلمة مرورك المعتادة' : 'كلمة المرور التي اخترتها عند التسجيل'}:\n${location.href.replace(/admin\.html.*$/, 'index.html')}`;
  };

  async function applications(el, ctx) {
    const place = $('#apxTbl', el) ? A.keepPlace(el) : null; if (place) el.style.minHeight = el.offsetHeight + 'px';
    el.innerHTML = secHead('طلبات التسجيل', 'المتقدمون من نموذج التسجيل العام (ليسوا طلابًا بعد)', 'blue') + '<div class="card"><div class="loading">جارٍ التحميل…</div></div>';
    const [{ data: apps, error }, { data: adm }, { data: atts }, { data: admEx }, { data: idp }] = await Promise.all([
      db.from('applications').select('*').order('created_at', { ascending: false }).limit(5000),
      db.from('plan_admission').select('*'),
      db.from('exam_attempts').select('id, application_id, exam_id, attempt_no, status, score, passed, started_at, submitted_at, notes').not('application_id', 'is', null).order('started_at'),
      db.from('exams').select('id, title, mode').eq('kind', 'admission'),
      db.from('application_private').select('app_id, id_type, id_number')
    ]);
    const idOf = Object.fromEntries((idp || []).map(k => [k.app_id, k]));
    const exById = Object.fromEntries((admEx || []).map(e => [e.id, e]));
    const oralOf = x => { const a = admByPlan0[x.plan_id]; return exById[a?.test_exam_id]?.mode && exById[a.test_exam_id].mode !== 'online'; };
    // محاولات اختبار القبول لكل طلب، وملخصها: لم يبدأ / جارٍ / النسبة ونتيجتها
    const attOf = {}; (atts || []).forEach(t => (attOf[t.application_id] = attOf[t.application_id] || []).push(t));
    const testOf = x => { const a = admByPlan0[x.plan_id]; if (a?.test_type !== 'questions') return null; const L = attOf[x.id] || [];
      if (!L.length) return oralOf(x) ? { t: x.room_id ? 'بانتظار المعلم' : 'لم يختر فترته', c: 'plain', v: -1 } : { t: 'لم يبدأ', c: 'plain', v: -1 };
      const best = L.filter(t => t.status === 'graded').sort((p, q) => +q.score - +p.score)[0], cur = L.find(t => t.status === 'in_progress'), pend = L.find(t => t.status === 'submitted');
      if (pend && x.status === 'new') return { t: 'بانتظار تصحيحك', c: 'warn', v: -0.4, pend: true };
      if (!best) return { t: cur ? (oralOf(x) ? 'يختبره المعلم الآن' : 'جارٍ الآن') : 'بانتظار التصحيح', c: 'warn', v: -0.5 };
      return { t: `${+best.score}٪ · ${best.passed ? 'ناجح' : 'راسب'}${L.length > 1 ? ` (${L.length} محاولات)` : ''}`, c: best.passed ? 'ok' : 'bad', v: +best.score, passed: best.passed }; };
    if (error) { el.style.minHeight = ''; el.innerHTML = secHead('طلبات التسجيل', '', 'blue') + `<div class="error">${esc(arMsg(error))}</div>`; return; }
    const admByPlan0 = Object.fromEntries((adm || []).map(a => [a.plan_id, a]));
    const titleOf = Object.fromEntries((ctx.D.plans || []).map(p => [p.id, p.name]));
    (adm || []).forEach(a => { if (a.title) titleOf[a.plan_id] = a.title; });
    const admByPlan = admByPlan0;
    const rows = (apps || []).map(x => ({ x, plan: titleOf[x.plan_id] || '—', st: (APP_ST[x.status] || [x.status])[0], age: ageOf(x.birth_date), day: atMakkah(x.created_at), test: testOf(x) }));
    const anyTest = rows.some(r => r.test);
    const n = k => rows.filter(r => r.x.status === k).length;

    el.innerHTML = STYLE + secHead('طلبات التسجيل', 'المتقدمون من نموذج التسجيل العام (ليسوا طلابًا بعد، ولا يظهرون في أي قائمة أخرى)', 'blue',
      `<button class="btn ghost sm" type="button" id="apxExp">تصدير إكسل</button>`) + `
      <div class="kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:10px">
        ${[['كل الطلبات', rows.length, 'gold'], ['قيد المراجعة', n('new'), 'blue'], ['غير مستوفٍ', n('ineligible'), 'slate'], ['مرفوض', n('rejected'), 'red'], ['مقبول', n('accepted'), 'green']]
          .map(([l, v, c]) => `<div class="card" style="--a:var(--${c})"><span class="hint">${l}</span><b style="font-size:22px">${fmtNum(v)}</b></div>`).join('')}
      </div>
      <div class="card"><div id="apxTbl"></div></div>`;
    $('#apxExp', el).onclick = () => A.exportXlsx('طلبات التسجيل', 'الطلبات', [
      ['رقم الطلب', r => r.x.code], ['الاسم', r => r.x.name], ['الخطة', r => r.plan], ['الحالة', r => r.st], ['السبب', r => r.x.status_note],
      ['الجوال', r => r.x.phone], ['البريد الإلكتروني', r => r.x.email], ['الجنس', r => r.x.gender], ['تاريخ الميلاد', r => r.x.birth_date], ['العمر', r => r.age],
      ['الجنسية', r => r.x.nationality], ['نوع الإثبات', r => idOf[r.x.id]?.id_type], ['رقم الإثبات', r => idOf[r.x.id]?.id_number], ['مكان الإقامة', r => r.x.residence], ['التعليم', r => r.x.education], ['حفظ القرآن', r => r.x.quran_parts], ['العربية', r => r.x.arabic],
      ['اختبار القبول', r => r.test?.t || ''], ['الفترة', r => ctx.D.roomById?.[r.x.room_id]?.name], ['تاريخ الطلب', r => r.day], ['تاريخ البدء', r => r.x.start_date], ['ملاحظة المشرف', r => r.x.admin_note], ['حساب موجود', r => r.x.existing_user_id ? 'نعم' : ''],
      ['اشتراك سابق', r => r.x.prior ? [(PRIOR[r.x.prior.status] || ['طالب سابق'])[0], r.x.prior.plan, r.x.prior.ended_on, r.x.prior.reason].filter(Boolean).join(' · ') : ''],
      ['جواله يطابق مفصولًا', r => r.x.phone_match ? matchTxt(r.x.phone_match) : '']], rows);

    A.dataTable($('#apxTbl', el), {
      rows, sortKey: 'created', dir: -1,
      onRow: r => openApp(r),
      cols: [
        { key: 'code', label: 'رقم الطلب', val: r => r.x.code, html: r => `<span dir="ltr" style="font-family:ui-monospace,monospace;font-weight:700">${esc(r.x.code)}</span>` },
        { key: 'name', label: 'الاسم', val: r => r.x.name, html: r => `<b>${esc(r.x.name)}</b>${priorPill(r.x) || (r.x.existing_user_id ? ' <span class="pill warn" title="البريد مسجّل لحساب في المنصة">له حساب سابق</span>' : '')}${matchPill(r.x)}` },
        { key: 'plan', label: 'الخطة', filter: true, val: r => r.plan },
        { key: 'st', label: 'الحالة', filter: true, val: r => r.st, html: r => `<span class="pill ${(APP_ST[r.x.status] || [, 'plain'])[1]}">${esc(r.st)}</span>` },
        { key: 'gender', label: 'الجنس', filter: true, val: r => r.x.gender },
        { key: 'age', label: 'العمر', num: true, val: r => r.age },
        { key: 'nat', label: 'الجنسية', filter: true, val: r => r.x.nationality },
        ...(anyTest ? [{ key: 'test', label: 'اختبار القبول', num: true, val: r => r.test ? r.test.v : null, html: r => r.test ? `<span class="pill ${r.test.c}">${esc(r.test.t)}</span>` : '<span class="hint">—</span>' }] : []),
        { key: 'room', label: 'الفترة', filter: true, val: r => ctx.D.roomById?.[r.x.room_id]?.name || '' },
        { key: 'parts', label: 'الحفظ (جزء)', num: true, val: r => r.x.quran_parts == null ? null : +r.x.quran_parts },
        { key: 'created', label: 'تاريخ الطلب', num: true, val: r => r.x.created_at, html: r => `<span class="hint">${esc(A.greg(r.day))}</span>` }
      ]
    });
    if (place) { place(el); el.style.minHeight = ''; }

    // إجابات المتقدم: كل سؤال وإجابته والإجابة الصحيحة ودرجته (ورقة المشرف من exam_paper)
    async function showAnswers(attId, x) {
      const { data: pp, error } = await db.rpc('exam_paper', { p_attempt: attId });
      if (error) return toast(arMsg(error), true);
      const ans = pp.answers || {}, mk = pp.marks || {};
      const optTxt = (q, i) => i == null || i === '' ? '<span class="hint">بلا إجابة</span>' : esc(q.kind === 'tf' ? (i === true ? 'صح' : i === false ? 'خطأ' : '') : q.kind === 'short' ? String(i) : (q.options || [])[i] ?? '');
      const show = (q, v) => q.kind === 'multi' ? (Array.isArray(v) && v.length ? v.map(i => optTxt(q, i)).join('، ') : optTxt(q, null)) : optTxt(q, v);
      A.drawer(`إجابات ${x.name} · المحاولة ${pp.attempt_no}`, `<div class="stack">${pp.questions.map((q, i) => { const got = +(mk[q.id] ?? 0), full = got >= +q.points;
        return `<div class="card" style="padding:10px 12px;border-inline-start:4px solid ${full ? '#3a9a6a' : got > 0 ? '#c9a227' : '#c0504d'}"><b>${i + 1}. ${esc(q.text)}</b>
          <div class="small" style="margin-top:6px">إجابته: ${show(q, ans[q.id])}</div><div class="small">الصحيحة: <b>${show(q, q.answer)}</b></div>
          <div class="hint">الدرجة ${got} من ${+q.points}</div></div>`; }).join('')}</div>`);
    }
    // تصحيح المقالي: إجابة المتقدم لكل سؤال، والأسئلة المصححة تلقائيًا تظهر بدرجتها، والمقالي تحدد درجته
    async function gradeApp(attId, x) {
      const { data: pp, error } = await db.rpc('exam_paper', { p_attempt: attId });
      if (error) return toast(arMsg(error), true);
      const ans = pp.answers || {}, mk = { ...(pp.marks || {}) }, auto = q => mk[q.id] != null && (pp.marks || {})[q.id] != null;
      const optTxt = (q, i) => i == null || i === '' ? '<span class="hint">بلا إجابة</span>' : esc(q.kind === 'tf' ? (i === true ? 'صح' : i === false ? 'خطأ' : '') : q.kind === 'short' || q.kind === 'essay' ? String(i) : (q.options || [])[i] ?? '');
      const show = (q, v) => q.kind === 'multi' ? (Array.isArray(v) && v.length ? v.map(i => optTxt(q, i)).join('، ') : optTxt(q, null)) : optTxt(q, v);
      const tot = pp.questions.reduce((t, q) => t + (+q.points || 0), 0);
      A.drawer(`تصحيح ${x.name} · المحاولة ${pp.attempt_no}`, `<div class="stack"><div class="hintbox">حدّد درجة كل سؤال مقالي. النجاح من ${+pp.pass_score}٪؛ من نجح يُقبل تلقائيًا إن كان قد اختار فترته، وإلا يُفتح له اختيارها فيُقبل عنده.</div>
        ${pp.questions.map((q, i) => `<div class="card" style="padding:10px 12px"><b>${i + 1}. ${esc(q.text)}</b> <span class="hint">(${+q.points} درجة)</span>
          <div class="small" style="margin-top:6px;white-space:pre-line">إجابته: ${show(q, ans[q.id])}</div>
          ${q.answer != null && q.answer !== '' ? `<div class="small">الصحيحة: <b>${show(q, q.answer)}</b></div>` : ''}
          ${auto(q) ? `<div class="hint">صُحح تلقائيًا: ${+mk[q.id]} من ${+q.points}</div>` : A.markStepper(q, null)}</div>`).join('')}
        <div class="row"><span>الدرجة</span><b id="gaS">—</b></div>
        <button class="btn" id="gaGo" type="button">اعتماد التصحيح</button></div>`, root => {
        const upd = () => { const got = pp.questions.reduce((t, q) => t + (+mk[q.id] || 0), 0); $('#gaS', root).textContent = fmtNum(tot ? got / tot * 100 : 0, 1) + '٪'; };
        A.wireSteppers(root, (id, v) => { if (v == null) delete mk[id]; else mk[id] = v; upd(); }); upd();
        $('#gaGo', root).onclick = async () => {
          if (pp.questions.some(q => mk[q.id] == null)) return toast('حدّد درجة كل سؤال', true);
          const b = $('#gaGo', root); b.disabled = true;
          const { error: e2 } = await db.rpc('grade_attempt', { p_attempt: attId, p_marks: mk, p_notes: null });
          if (e2) { b.disabled = false; return toast(arMsg(e2), true); }
          toast('اعتُمد التصحيح'); A.closeDrawer(); applications(el, ctx);
        };
      });
    }
    function openApp({ x, plan, st, age, test }) {
      const myAtt = attOf[x.id] || [];
      const ATT_T = { in_progress: 'جارٍ الآن', submitted: 'بانتظار التصحيح', graded: 'مصحّح' };
      const testCard = test ? `<div class="card c-amber"><div class="head"><h3>اختبار القبول</h3><span class="pill ${test.c}">${esc(test.t)}</span></div>
          ${myAtt.length ? `<div style="margin-top:6px">${myAtt.map(t => `<div class="row" style="justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--soft-line)">
            <span>المحاولة ${t.attempt_no} · <span class="hint">${esc(A.greg(atMakkah(t.submitted_at || t.started_at)))}</span>${t.notes ? ` <span class="hint">(${esc(t.notes)})</span>` : ''}</span>
            <span>${t.status === 'graded' ? `<b>${+t.score}٪</b> <span class="pill ${t.passed ? 'ok' : 'bad'}">${t.passed ? 'ناجح' : 'راسب'}</span>` : `<span class="pill warn">${ATT_T[t.status] || t.status}</span>`}
            ${t.status === 'submitted' && x.status === 'new' ? ` <button class="btn sm gold" type="button" data-axgrade="${t.id}">تصحيح</button>` : t.status !== 'in_progress' ? ` <button class="btn ghost sm" type="button" data-axatt="${t.id}">عرض الإجابات</button>` : ''}</span></div>`).join('')}</div>`
            : `<p class="hint" style="margin-top:6px">${oralOf(x) ? (x.room_id ? 'اختار المتقدم فترته، وينتظر أن يختبره المعلم من صفحته.' : 'الاختبار عند المعلم: يختار المتقدم فترته أولًا من صفحة «طلبي»، ثم يختبره المعلم.') : 'لم يبدأ المتقدم الاختبار بعد. يظهر له في صفحة «طلبي» فور تسجيله.'}</p>`}
          ${x.auto_note && x.status === 'new' ? `<div class="error" style="margin-top:8px">${esc(x.auto_note)}${(x.prior || x.phone_match) && /^نجح/.test(x.auto_note) ? '.' : '. عالجه ثم اقبل الطلب يدويًا.'}</div>` : ''}</div>` : '';
      const wa = 'https://wa.me/' + encodeURIComponent(x.phone);
      const line = (l, v) => `<div class="row" style="justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--soft-line)"><span class="hint" style="font-size:12.5px">${l}</span><b style="text-align:left">${v}</b></div>`;
      A.drawer('طلب ' + x.code, `
        <div class="card"><div class="head"><h3>${esc(x.name)}</h3><span id="axSt" class="pill ${(APP_ST[x.status] || [, 'plain'])[1]}">${esc(st)}</span></div>
          ${x.status_note ? `<div class="hintbox">${esc(x.status_note)}</div>` : ''}
          ${x.prior ? `<div class="${x.prior.status === 'dismissed' ? 'error' : 'hintbox'}" style="margin-top:6px"><b>${(PRIOR[x.prior.status] || ['طالب سابق'])[0]}</b>${x.prior.plan ? ` من «${esc(x.prior.plan)}»` : ''}${x.prior.ended_on ? ` بتاريخ ${esc(A.greg(x.prior.ended_on))}` : ''}${x.prior.reason ? `<br>السبب: ${esc(x.prior.reason)}` : ''}</div>` : ''}
          ${x.phone_match ? `<div class="error" style="margin-top:6px"><b>تنبيه: رقم الجوال يطابق جوال طالب مفصول ببريد آخر</b><br>الطالب: ${/^[0-9a-f-]{36}$/.test(x.phone_match.student_id || '') ? `<a href="student-file.html?id=${x.phone_match.student_id}" target="_blank" rel="noopener">${esc(x.phone_match.name)}</a>` : esc(x.phone_match.name)}${x.phone_match.plan ? `، فُصل من «${esc(x.phone_match.plan)}»` : ''}${x.phone_match.ended_on ? ` بتاريخ ${esc(A.greg(x.phone_match.ended_on))}` : ''}${x.phone_match.reason ? `<br>السبب: ${esc(x.phone_match.reason)}` : ''}<br><span class="hint">قد يكون الشخص نفسه، أو قريبًا يستعمل الرقم نفسه، فتأكد قبل القبول.</span></div>` : ''}
          ${x.existing_user_id && x.status === 'new' ? (() => { const es = (ctx.D.students || []).find(v => v.user_id === x.existing_user_id);
            if (!es) return '<div class="hintbox" style="margin-top:6px">هذا البريد مسجّل لحساب موجود في المنصة. عند القبول يُستعمل حسابه نفسه وتبقى كلمة مروره القديمة.</div>';
            if (es.assign) return `<div class="error" style="margin-top:6px">هذا البريد للطالب «${esc(es.name)}» المسجّل حاليًا في خطة «${esc(es.plan)}». لا يُقبل الطلب حتى تُنهي خطته من ملفه.</div>`;
            return `<div class="hintbox" style="margin-top:6px">هذا البريد للطالب السابق «${esc(es.name)}» (${esc(es.statusLabel)}). عند القبول يُضاف إلى حسابه القديم: تُحدَّث بياناته من هذا الطلب، ويعود منتظمًا في الخطة الجديدة، ويبقى سجل خططه السابقة، ويدخل بكلمة مروره القديمة.</div>`; })() : ''}
          <div style="margin-top:6px">
          ${line('الخطة', esc(plan))}${line('الجوال', `<a href="${esc(wa)}" target="_blank" rel="noopener" dir="ltr">+${esc(x.phone)}</a>`)}
          ${line('البريد', `<span dir="ltr">${esc(x.email)}</span>`)}${line('الجنس', esc(x.gender || '—'))}
          ${line('تاريخ الميلاد', x.birth_date ? `${esc(A.greg(x.birth_date))} (${age} سنة)` : '—')}${line('الجنسية', esc(x.nationality || '—'))}
          ${idOf[x.id] ? line('نوع الإثبات', esc(idOf[x.id].id_type)) + line('رقم الإثبات', `<span dir="ltr">${esc(idOf[x.id].id_number)}</span>`) : ''}
          ${line('مكان الإقامة', esc(x.residence || '—'))}${line('التعليم', esc(x.education || '—'))}
          ${line('حفظ القرآن', x.quran_parts == null ? '—' : String(+x.quran_parts) + ' جزء')}${line('إجادة العربية', esc(x.arabic || '—'))}
          ${line('تاريخ الطلب', esc(A.hijri(atMakkah(x.created_at)) + ' · ' + A.greg(atMakkah(x.created_at))))}
          </div></div>
        ${testCard}
        <div class="card c-violet"><h3>ملاحظة للمشرفين</h3><textarea id="axNote" rows="3" style="margin-top:6px" placeholder="لا يراها المتقدم">${esc(x.admin_note || '')}</textarea>
          <button class="btn ghost sm" type="button" id="axSaveNote" style="margin-top:6px;justify-self:start">حفظ الملاحظة</button></div>
        ${x.status === 'new' ? `<div class="card c-green"><h3>قبول الطلب</h3>
          ${test && !test.passed ? `<div class="hintbox" style="margin-top:6px;border-color:#e0b4b4">لم ينجح هذا المتقدم في اختبار القبول${test.v === -1 ? ' (لم يبدأه بعد)' : ''}. يمكنك قبوله مع ذلك إن رأيت.</div>` : ''}
          <p class="hint" style="margin-top:4px">ينشئ حساب الطالب ويسنده للمعلم والفترة والخطة كما في «إضافة طالب»، ثم يبلغه بالطريقة التي تختارها هنا.</p>
          <div class="g2" style="margin-top:8px">
            <label class="f">الفترة <span class="hint">${x.room_id ? 'اختيار المتقدم محدد مسبقًا' : 'لم يختر المتقدم فترة بعد'}</span><select id="axRoom"><option value="">— بلا فترة —</option></select></label>
            <div class="f">المعلم <span class="hint">يتحدد تلقائيًا من الفترة</span><div id="axTeacher" style="padding:10px 12px;border:1px solid var(--line,#dde3e5);border-radius:10px;background:#f6f8f8;font-weight:700">—</div></div>
            <label class="f">تاريخ البدء في الخطة<input type="date" id="axStart"></label>
          </div>
          <div id="aqBox"><h3 style="margin-top:12px;font-size:14px">كيف تبلغه بالقبول؟</h3>
          <div class="row" style="justify-content:flex-start;gap:14px;flex-wrap:wrap;margin-top:6px">
            <label class="small"><input type="checkbox" id="aqInbox"> إشعار في حسابه في المنصة</label>
            <label class="small"><input type="checkbox" id="aqMail"${x.email ? '' : ' disabled'}> بالبريد الإلكتروني</label>
            <label class="small"><input type="checkbox" id="aqWa"${x.phone ? '' : ' disabled'}> رسالة واتساب</label></div>
          <details style="margin-top:6px"><summary class="small" style="cursor:pointer;color:var(--blue,#1d5f8a)">معاينة الرسالة وتعديلها</summary>
            <textarea id="aqMsg" rows="6" style="margin-top:6px">${esc(acceptMsgOf(x, plan))}</textarea>
            <p class="hint">تُحدَّث الرسالة تلقائيًا بعد القبول بحسب حساب الطالب، إلا إذا عدّلتها هنا.</p></details>
          <button class="btn ok" type="button" id="axAccept" style="margin-top:8px">قبول وإبلاغ الطالب</button>
          <div id="aqConfirm" hidden class="hintbox" style="margin-top:8px"></div></div></div>` : ''}
        ${x.status === 'accepted' ? `<div class="card c-green"><h3>مقبول</h3><div style="margin-top:6px">
          ${line('تاريخ القبول', esc(A.greg(atMakkah(x.accepted_at))))}${line('يبدأ في الخطة', x.start_date ? esc(A.hijri(x.start_date) + ' · ' + A.greg(x.start_date)) : '—')}
          ${line('الفترة', esc(ctx.D.roomById?.[x.room_id]?.name || '—'))}
          ${line('كلمة المرور', x.account_new === false ? 'حساب سابق (كلمة مروره القديمة)' : x.password_set_at ? 'وضعها الطالب' : '<span class="pill warn">لم يضعها بعد</span>')}</div>
          <h3 style="margin-top:12px">إبلاغ الطالب بالقبول</h3>
          <textarea id="axMsg" rows="6" style="margin-top:6px">${esc(acceptMsgOf(x, plan))}</textarea>
          <div class="row" style="justify-content:flex-start;gap:14px;flex-wrap:wrap;margin-top:6px">
            <label class="small"><input type="checkbox" id="axInbox" checked> إشعار في حسابه في المنصة (وعلى جواله إن فعّل الإشعارات)</label>
            <label class="small"><input type="checkbox" id="axMail"${x.email ? ' checked' : ' disabled'}> بالبريد الإلكتروني${x.email ? ` (${esc(x.email)})` : ''}</label></div>
          <div class="row" style="justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-top:8px">
            <button class="btn sm" type="button" id="axSend">إرسال الإشعار</button>
            ${x.phone ? '<button class="btn ghost sm" type="button" id="axWa">فتح واتساب</button><button class="btn ghost sm" type="button" id="axCopy">نسخ الرسالة</button>' : ''}</div>
          <p class="hint" style="margin-top:4px">يمكنك تعديل الرسالة قبل الإرسال. الإشعار والبريد يُرسلان مرة واحدة لكل طالب مقبول، والواتساب ترسله أنت من المحادثة.</p></div>` : ''}
        <div class="card c-red"><h3>القرار</h3>
          ${x.status === 'rejected' || x.status === 'ineligible' || x.status === 'withdrawn'
            ? `<button class="btn ghost" type="button" id="axReopen" style="margin-top:8px">إعادة الطلب إلى «قيد المراجعة»</button>`
            : x.status === 'new' ? `<label class="f" style="margin-top:8px">سبب الرفض <span class="hint">اختياري؛ يظهر للمتقدم في صفحة «طلبي»</span><input type="text" id="axReason" maxlength="200"></label>
              <button class="btn danger" type="button" id="axReject" style="margin-top:8px">رفض الطلب</button>` : ''}
        </div>`, root => {
        const save = async (patch, msg) => {
          const { error } = await db.from('applications').update({ ...patch, updated_at: new Date().toISOString(), updated_by: ctx.me.id }).eq('id', x.id);
          if (error) return toast(arMsg(error), true);
          toast(msg); A.closeDrawer(); applications(el, ctx);
        };
 $$('[data-axatt]', root).forEach(b => b.onclick = () => showAnswers(b.dataset.axatt, x));
        $$('[data-axgrade]', root).forEach(b => b.onclick = () => gradeApp(b.dataset.axgrade, x));
        $('#axSaveNote', root).onclick = () => save({ admin_note: clean($('#axNote', root).value) || null }, 'حُفظت الملاحظة');
        const rj = $('#axReject', root); if (rj) rj.onclick = async () => {
          if (!await A.confirmBox(`رفض طلب ${x.name}؟ سيرى المتقدم في صفحة «طلبي» أن طلبه لم يُقبل.`, 'رفض')) return;
          save({ status: 'rejected', status_note: clean($('#axReason', root).value) || null }, 'رُفض الطلب');
        };
        const sd = $('#axSend', root); if (sd) sd.onclick = async () => {
          const msg = $('#axMsg', root).value.trim(), inbox = $('#axInbox', root).checked, mail = $('#axMail', root).checked;
          if (!msg) return toast('اكتب نص الرسالة', true);
          if (!inbox && !mail) return toast('اختر طريقة الإرسال: في حسابه أو بالبريد', true);
          const body = msg.replace(/^السلام عليكم[^\n]*\n/, '');
          sd.disabled = true;
          const { data, error } = await db.rpc('admission_notify', { p_app: x.id, p_inbox: inbox, p_email: mail, p_title: 'مبارك، قُبل طلبك في ' + plan, p_body: body, p_link: null });
          sd.disabled = false;
          if (error) return toast(arMsg(error), true);
          toast(data?.sent ? (mail ? 'أُرسل الإشعار، ويصل البريد خلال دقائق' : 'أُرسل الإشعار') : 'سبق إرسال إشعار القبول لهذا الطالب بهذه الطريقة');
        };
        const wb = $('#axWa', root); if (wb) {
          wb.onclick = () => window.open('https://wa.me/' + String(x.phone).replace(/\D/g, '').replace(/^00/, '') + '?text=' + encodeURIComponent($('#axMsg', root).value.trim()), '_blank', 'noopener');
          $('#axCopy', root).onclick = () => A.copyText($('#axMsg', root).value.trim());
        }
        const ro = $('#axReopen', root); if (ro) ro.onclick = () => save({ status: 'new', status_note: null }, 'أُعيد الطلب إلى قيد المراجعة');
        const acc = $('#axAccept', root);
        if (acc) {
          const roomSel = $('#axRoom', root), tBox = $('#axTeacher', root), startIn = $('#axStart', root);
          const pa = admByPlan[x.plan_id] || {};
          startIn.value = A.addDays(A.todayMakkah(), pa.start_after_days ?? 1);
          const teacherOfRoom = id => (ctx.D.ra || []).find(a => a.room_id === id && a.assignee_type === 'teacher' && !ctx.D.teacherById?.[a.assignee_id]?.is_archived)?.assignee_id || '';
          const showT = () => { const t = teacherOfRoom(roomSel.value); tBox.innerHTML = roomSel.value ? (t ? esc(ctx.D.teacherById?.[t]?.name || '—') : '<span style="color:#b42318">لا معلم في هذه الفترة</span>') : '<span class="hint" style="font-weight:400">بلا معلم — يختار الطالب فترته من صفحته ويعتمدها المشرف</span>'; };
          roomSel.onchange = showT; showT();
          db.rpc('admission_rooms_of', { p_plan: x.plan_id, p_except: x.id }).then(({ data }) => {
            const list = data || [];
            if (x.room_id && !list.some(r => r.id === x.room_id) && ctx.D.roomById?.[x.room_id]) list.unshift({ id: x.room_id, name: ctx.D.roomById[x.room_id].name, left: null });
            roomSel.innerHTML = '<option value="">— بلا فترة —</option>' + list.map(r => `<option value="${esc(r.id)}"${r.left != null && r.left <= 0 && r.id !== x.room_id ? ' disabled' : ''}>${esc(r.name)}${r.left != null ? ` (متبقٍ ${Math.max(0, r.left)})` : ''}</option>`).join('');
            roomSel.value = x.room_id || ''; showT();
          });
          const PREF = 'axNotifyPref', pref = (() => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch (e) { return {}; } })();
          const ckIn = $('#aqInbox', root), ckMail = $('#aqMail', root), ckWa = $('#aqWa', root), msgIn = $('#aqMsg', root), cf = $('#aqConfirm', root);
          ckIn.checked = pref.inbox ?? true; ckMail.checked = !ckMail.disabled && (pref.mail ?? false); ckWa.checked = !ckWa.disabled && (pref.wa ?? true);
          let edited = false; msgIn.addEventListener('input', () => { edited = true; });
          // المعاينة الأولى تفترض أنه كتب كلمة المرور عند التسجيل؛ نتأكد ونصحّحها إن لم يكتبها
          if (!x.existing_user_id) db.rpc('admission_has_pw', { p_app: x.id }).then(({ data }) => { if (data === false && !edited) msgIn.value = acceptMsgOf(x, plan, false); });
          const ways = () => [ckIn.checked && 'إشعار في حسابه', ckMail.checked && 'البريد', ckWa.checked && 'الواتساب'].filter(Boolean);
          acc.onclick = () => {
            const w = ways();
            cf.hidden = false; acc.hidden = true;
            cf.innerHTML = `قبول <b>${esc(x.name)}</b> وإنشاء حسابه طالبًا، ${w.length ? 'وإبلاغه عبر: <b>' + w.join('، ') + '</b>' : '<b>دون إبلاغه</b>'}؟
              <div class="row" style="justify-content:flex-start;gap:6px;margin-top:8px"><button class="btn ok sm" type="button" id="aqYes">تأكيد القبول</button><button class="btn ghost sm" type="button" id="aqNo">تراجع</button></div>`;
            $('#aqNo', root).onclick = () => { cf.hidden = true; acc.hidden = false; };
            $('#aqYes', root).onclick = () => go();
          };
          const go = async () => {
            const inbox = ckIn.checked, mail = ckMail.checked, wa = ckWa.checked;
            try { localStorage.setItem(PREF, JSON.stringify({ inbox, mail, wa })); } catch (e) { /* التفضيل اختياري */ }
            $('#aqYes', root).disabled = true; $('#aqNo', root).disabled = true;
            const { data, error } = await db.rpc('admission_accept', { p_app: x.id, p_room: roomSel.value || null, p_teacher: teacherOfRoom(roomSel.value) || null, p_start: startIn.value || null });
            if (error) { cf.hidden = true; acc.hidden = false; return toast(arMsg(error), true); }
            const fresh = (await db.from('applications').select('*').eq('id', x.id).single()).data || { ...x, account_new: data.account_new };
            const msg = (edited ? msgIn.value : acceptMsgOf(fresh, plan)).trim();
            const res = [['ok', data.account_new ? 'قُبل الطالب وأُنشئ حسابه' : 'قُبل الطالب على حسابه السابق']];
            if (inbox || mail) {
              const { error: e2 } = await db.rpc('admission_notify', { p_app: x.id, p_inbox: inbox, p_email: mail, p_title: 'مبارك، قُبل طلبك في ' + plan, p_body: msg.replace(/^السلام عليكم[^\n]*\n/, ''), p_link: null });
              if (e2) res.push(['bad', 'تعذّر إرسال الإشعار: ' + arMsg(e2)]);
              else { if (inbox) res.push(['ok', 'أُرسل إشعار في حسابه']); if (mail) res.push(['ok', 'البريد في الطريق، يصل خلال دقائق']); }
            }
            if (!inbox && !mail && !wa) res.push(['warn', 'لم يُبلَّغ الطالب بعد']);
            // القبول أولًا، ثم النافذة الموحّدة نفسها التي في الإجراءات: فتح واتساب أو نسخ الرسالة
            A.waBox({ title: 'قُبل ' + x.name, done: res, phone: x.phone, msg });
            // تحديث القائمة خلف النافذة دون إغلاقها
            if (ctx.reload) await ctx.reload();
            await applications(el, ctx);
          };
        }
      });
    }
  }

  window.Admissions = { landing, admPlans, applications };
})();
