// طباعة لوحة التقارير وتصديرها: يختار المشرف الأقسام، ثم يطبع (أو يحفظ PDF) أو يصدّر إلى إكسل
(() => {
  const A = window.App, { $, $$, esc, toast } = A;
  const PREF = 'repPrintOff';
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

  // أقسام الصفحة: كل عنوان قسم (sec-h) وما بعده من بطاقات حتى العنوان التالي
  function collect(root) {
    const secs = []; let cur = null;
    const topCards = node => node.matches('.card') ? [node] : [...node.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card'));
    [...root.children].forEach((n, i) => {
      if (n.matches('.sec-h')) { if (i === 0) return; cur = { title: clean(n.querySelector('b')?.textContent), sub: clean(n.querySelector('span')?.textContent), head: n, cards: [] }; secs.push(cur); return; }
      if (!cur || n.matches('style')) return;
      topCards(n).forEach(c => { const t = clean(c.querySelector('.head h3, h3')?.textContent) || clean(c.querySelector('.mini span')?.textContent) || 'بطاقة'; cur.cards.push({ el: c, title: t.length > 70 ? t.slice(0, 70) + '…' : t }); });
    });
    return secs.filter(s => s.cards.length);
  }

  function open(root, meta) {
    if (root.querySelector('.loading')) return toast('انتظر حتى يكتمل حساب التقرير ثم أعد المحاولة', true);
    const secs = collect(root);
    let off = new Set(); try { off = new Set(JSON.parse(localStorage.getItem(PREF)) || []); } catch (e) { /* اختياري */ }
    const key = (s, c) => s.title + '|' + c.title.replace(/[\d٠-٩,،.٪]+/g, '#');
    A.drawer('طباعة التقرير أو تصديره', `
      <div class="hintbox"><b>${esc(meta.periodLabel)}</b><br>${esc(meta.rangeText)}${meta.filters.length ? '<br>' + meta.filters.map(esc).join(' · ') : ''}</div>
      <p class="hint" style="margin-top:8px">اختر ما يدخل في التقرير. لتغيير الفترة أو الفلاتر أغلق هذه النافذة وغيّرها في أعلى اللوحة.</p>
      <div class="row" style="justify-content:flex-start;gap:6px"><button class="btn ghost sm" type="button" id="rpAll">تحديد الكل</button><button class="btn ghost sm" type="button" id="rpNone">إلغاء الكل</button></div>
      <div id="rpList" style="margin-top:6px">${secs.map((s, i) => `<div style="border:1px solid var(--soft-line,#e6eded);border-radius:10px;padding:8px 10px;margin-top:6px">
        <label style="font-weight:800"><input type="checkbox" data-sec="${i}"> ${esc(s.title)}</label>
        <div style="padding-inline-start:22px;display:grid;gap:2px;margin-top:4px">${s.cards.map((c, j) => `<label class="small"><input type="checkbox" data-card="${i}:${j}"${off.has(key(s, c)) ? '' : ' checked'}> ${esc(c.title)}</label>`).join('')}</div></div>`).join('')}</div>
      <div class="row" style="justify-content:flex-start;gap:6px;margin-top:12px;flex-wrap:wrap"><button class="btn" type="button" id="rpPrint">طباعة / حفظ PDF</button><button class="btn ghost" type="button" id="rpXlsx">تصدير إلى إكسل</button></div>
      <p class="hint">للحفظ PDF اختر «حفظ بصيغة PDF» في نافذة الطباعة.</p>`, d => {
      const secBox = i => $(`[data-sec="${i}"]`, d), cardBoxes = i => $$(`[data-card^="${i}:"]`, d);
      const sync = i => { const cs = cardBoxes(i), n = cs.filter(c => c.checked).length; secBox(i).checked = n === cs.length; secBox(i).indeterminate = n > 0 && n < cs.length; };
      secs.forEach((s, i) => { sync(i); secBox(i).onchange = e => { cardBoxes(i).forEach(c => c.checked = e.target.checked); }; cardBoxes(i).forEach(c => c.onchange = () => sync(i)); });
      $('#rpAll', d).onclick = () => { $$('#rpList input', d).forEach(c => { c.checked = true; c.indeterminate = false; }); };
      $('#rpNone', d).onclick = () => { $$('#rpList input', d).forEach(c => { c.checked = false; c.indeterminate = false; }); };
      const chosen = () => {
        const out = [], offNow = [];
        secs.forEach((s, i) => { const cs = s.cards.filter((c, j) => { const on = $(`[data-card="${i}:${j}"]`, d).checked; if (!on) offNow.push(key(s, c)); return on; }); if (cs.length) out.push({ ...s, cards: cs }); });
        try { localStorage.setItem(PREF, JSON.stringify(offNow)); } catch (e) { /* اختياري */ }
        if (!out.length) toast('اختر قسمًا واحدًا على الأقل', true);
        return out;
      };
      $('#rpPrint', d).onclick = () => { const c = chosen(); if (c.length) { A.closeDrawer(); setTimeout(() => print(c, meta), 50); } };
      $('#rpXlsx', d).onclick = () => { const c = chosen(); if (c.length) xlsx(c, meta); };
    });
  }

  // الجداول المقسّمة على صفحات تُعرض كاملة أثناء النسخ ثم تعود
  function withFullTables(cards, fn) {
    const dts = cards.flatMap(c => [...c.el.querySelectorAll('*')].filter(x => x._dt).map(x => x._dt));
    dts.forEach(t => t.showAll(true));
    try { return fn(); } finally { dts.forEach(t => t.showAll(false)); }
  }

  const fmtNow = () => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date());
  const cssStr = s => '"' + String(s).replace(/["\\]/g, ' ').replace(/[\n\r]/g, ' ') + '"';

  function print(secs, meta) {
    document.getElementById('printArea')?.remove(); document.getElementById('printCss')?.remove();
    const area = document.createElement('div'); area.id = 'printArea'; area.dir = 'rtl';
    const logo = A.brandUrl?.(), names = A.brandNames?.() || {};
    area.innerHTML = `<header class="pr-head">${logo ? `<img src="${esc(logo)}" alt="">` : ''}<div><b>${esc(names.org || names.platform || '')}</b><span>${esc(names.platform && names.org ? names.platform : '')}</span></div>
        <div class="pr-title"><h1>${esc(meta.title)}</h1><p>${esc(meta.periodLabel)}: ${esc(meta.rangeText)}</p>${meta.filters.length ? `<p>${meta.filters.map(esc).join(' · ')}</p>` : ''}</div></header>`;
    withFullTables(secs.flatMap(s => s.cards), () => secs.forEach(s => {
      const sec = document.createElement('section'); sec.className = 'pr-sec';
      sec.innerHTML = `<div class="sec-h" style="${esc(s.head.getAttribute('style') || '')}"><b>${esc(s.title)}</b>${s.sub ? `<span>${esc(s.sub)}</span>` : ''}</div>`;
      const g = document.createElement('div'); g.className = 'grid';
      s.cards.forEach(c => { const k = c.el.cloneNode(true); k.classList.remove('is-full'); g.appendChild(k); });
      sec.appendChild(g); area.appendChild(sec);
    }));
    // أدوات الشاشة لا تُطبع
    area.querySelectorAll('.tbl-tools, .tbl-foot, .btn, .seg, .full-btn, .acts, input, select, textarea, [data-more]').forEach(x => x.remove());
    area.querySelectorAll('label').forEach(l => { if (!clean(l.textContent)) l.remove(); });
    area.querySelectorAll('.click').forEach(x => x.classList.remove('click'));
    area.querySelectorAll('th').forEach(th => th.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = n.textContent.replace(/[▲▼]/g, ''); }));
    area.querySelectorAll('th .arr, th .sort').forEach(x => x.remove());
    area.insertAdjacentHTML('beforeend', `<footer class="pr-sign"><div><span>المشرف</span><i></i></div><div><span>التوقيع</span><i></i></div><div><span>الاعتماد</span><i></i></div><div><span>التاريخ</span><i></i></div></footer>`);
    document.body.appendChild(area);
    const printed = 'طُبع في ' + fmtNow() + (meta.by ? ' · بواسطة ' + meta.by : '');
    const css = document.createElement('style'); css.id = 'printCss';
    css.textContent = `@media screen{#printArea{display:none}}
      @media print{
        @page{size:A4;margin:14mm 10mm 16mm;@bottom-right{content:${cssStr(printed)};font:10px Tajawal,sans-serif;color:#5F7679}@bottom-left{content:"صفحة " counter(page) " من " counter(pages);font:10px Tajawal,sans-serif;color:#5F7679}}
        html,body{background:#fff!important;overflow:visible!important;height:auto!important}
        body>*:not(#printArea){display:none!important}
        #printArea{display:block;font-size:12px;color:#0F2F33;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        #printArea .pr-head{display:flex;align-items:center;gap:12px;border-bottom:3px solid var(--gold,#C9A24A);padding-bottom:8px;margin-bottom:10px}
        #printArea .pr-head img{height:52px;width:auto}
        #printArea .pr-head>div:first-of-type{display:flex;flex-direction:column;white-space:nowrap}#printArea .pr-head>div:first-of-type b{font-size:15px}#printArea .pr-head>div:first-of-type span{font-size:11px;color:#5F7679}
        #printArea .pr-title{margin-inline-start:auto;text-align:end}#printArea .pr-title h1{font-size:18px;margin:0}#printArea .pr-title p{margin:2px 0 0;font-size:11.5px;color:#30494c}
        #printArea .pr-sec{margin-top:6px}
        #printArea .sec-h{break-after:avoid;margin:10px 0 6px}
        #printArea .grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:8px;margin-bottom:8px}
        #printArea .grid>.card{grid-column:span 6}#printArea .grid>.card.span12,#printArea .grid>.card:has(table),#printArea .grid>.card:has(.cols-chart),#printArea .grid>.card:has(.soon){grid-column:span 12}
        #printArea .pr-sec{zoom:.82}
        #printArea .card{break-inside:avoid;box-shadow:none!important;border:1px solid #dbe4e5;margin:0}
        #printArea .card:has(table){break-inside:auto}
        #printArea .tbl-wrap{max-height:none!important;overflow:visible!important}
        #printArea table{font-size:10px;width:100%!important;min-width:0!important;table-layout:auto}#printArea th,#printArea td{white-space:normal!important;padding:3px 5px!important;word-break:normal}#printArea thead{display:table-header-group}#printArea tr{break-inside:avoid}
        #printArea th{position:static!important}
        #printArea .pr-sign{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:28px;break-inside:avoid}
        #printArea .pr-sign div{display:flex;flex-direction:column;gap:22px;font-weight:700}#printArea .pr-sign i{border-bottom:1px solid #0F2F33;display:block}
      }`;
    document.head.appendChild(css);
    const done = () => { area.remove(); css.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    const imgs = [...area.querySelectorAll('img')].filter(i => !i.complete);
    Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 3000); }))).then(() => window.print());
  }

  // كل بطاقة ورقة في ملف الإكسل، مع ورقة أولى لمعلومات التقرير
  function sheetRows(card) {
    const el = card.el, rows = [];
    const num = s => { const t = clean(s).replace(/[٬,]/g, ''); const m = t.match(/^-?[\d.]+(?=٪?$)/); return m && t.length <= m[0].length + 1 ? +m[0] : clean(s); };
    el.querySelectorAll('.mini').forEach(m => rows.push([clean(m.querySelector('span')?.textContent), num(m.querySelector('b')?.textContent), clean(m.querySelector('small')?.textContent)]));
    el.querySelectorAll('.bars .br').forEach(b => rows.push([clean(b.querySelector('.lb')?.textContent), num(b.querySelector('.n')?.textContent)]));
    el.querySelectorAll('.legend .lg').forEach(l => rows.push([clean(l.querySelector('em')?.textContent), num(l.querySelector('.n')?.textContent), clean(l.querySelector('.p')?.textContent)]));
    el.querySelectorAll('.cols-chart .col').forEach(c => { const t = c.getAttribute('title') || '', i = t.lastIndexOf(':'); rows.push([clean(t.slice(0, i)), num(t.slice(i + 1).replace(/[^\d.]/g, ''))]); });
    el.querySelectorAll('table').forEach(t => {
      if (rows.length) rows.push([]);
      t.querySelectorAll('tr').forEach(tr => { if (tr.closest('.tbl-tools')) return; rows.push([...tr.children].map(td => num(td.textContent.replace(/[▲▼]/g, '')))); });
    });
    el.querySelectorAll('.soon-i').forEach(b => rows.push([clean(b.querySelector('b')?.textContent), clean(b.querySelector('span')?.textContent)]));
    if (!rows.length) clean(el.innerText).split(/\n/).forEach(l => l && rows.push([l]));
    return rows.filter((r, i, a) => r.length || (i && a[i - 1].length));
  }

  function xlsx(secs, meta) {
    if (!window.XLSX) return toast('أداة الإكسل لم تُحمَّل بعد، أعد المحاولة', true);
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    const used = new Set(), sheetName = t => { let n = t.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'ورقة', b = n, i = 2; while (used.has(n)) n = b.slice(0, 26) + ' ' + i++; used.add(n); return n; };
    const add = (name, aoa) => { const ws = XLSX.utils.aoa_to_sheet(aoa); const w = Math.max(...aoa.map(r => r.length), 1); ws['!cols'] = Array.from({ length: w }, (_, i) => ({ wch: i ? 14 : 34 })); ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, sheetName(name)); };
    const names = A.brandNames?.() || {};
    add('معلومات التقرير', [[meta.title], [names.org || names.platform || ''], [], ['الفترة', meta.periodLabel], ['من – إلى', meta.rangeText], ...meta.filters.map(f => { const i = f.indexOf(':'); return [f.slice(0, i), clean(f.slice(i + 1))]; }), ['التصدير', fmtNow()], ['بواسطة', meta.by || ''], [],
      ['الأقسام'], ...secs.flatMap(s => s.cards.map(c => [s.title, c.title]))]);
    withFullTables(secs.flatMap(s => s.cards), () => secs.forEach(s => s.cards.forEach(c => add(c.title, [[c.title], [s.title], [], ...sheetRows(c)]))));
    XLSX.writeFile(wb, `${meta.title} - ${meta.fileRange}.xlsx`);
    toast('صُدّر التقرير');
  }

  window.RepPrint = { open };
})();
