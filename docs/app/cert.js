/* الشهادات والتهاني: الرسم والتحميل، والتصميم، ومعايير الخطة، والإصدار والسجل، وصفحة الطالب */
window.Cert = (() => {
  'use strict';
  const HERE = new URL('.', document.currentScript.src).href, VER = (document.currentScript.src.split('?')[1] || '');
  const VERIFY = 'https://sonnan.vercel.app/app/verify.html?c=';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CTX = {}; // صفحة الخطط لا تحمّل app.js فتمرّر أدواتها
  const db = () => CTX.db || window.App.db, toast = (m, bad) => (CTX.toast || window.App.toast)(m, bad);
  const num = (v, d = 1) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('ar-SA-u-nu-latn', { maximumFractionDigits: d });
  const todayM = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
  const dayOf = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date(ts));
  const at = iso => new Date(iso + 'T12:00:00Z');
  const hijNum = iso => { const p = Object.fromEntries(new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(at(iso)).map(x => [x.type, x.value.replace(/\D/g, '')])); return `${p.day.padStart(2, '0')} / ${p.month.padStart(2, '0')} / ${p.year || p.relatedYear}`; };
  const gregNum = iso => iso.split('-').reverse().join(' / ');
  const hijTxt = iso => new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(at(iso));
  const gregTxt = iso => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(at(iso)) + ' م';
  const must = r => { if (r.error) throw r.error; return r.data; };

  // ============ الخطوط والصور ============
  const FACES = [['Amiri', 'amiri', 400], ['Amiri', 'amiri', 700], ['Aref Ruqaa', 'aref-ruqaa', 700], ['IBM Plex Sans Arabic', 'ibm-plex-sans-arabic', 400], ['IBM Plex Sans Arabic', 'ibm-plex-sans-arabic', 600]];
  let fontsP = null;
  function fonts() {
    if (fontsP) return fontsP;
    const AR = 'U+0600-06FF,U+0750-077F,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF', LA = 'U+0000-00FF,U+2000-206F', st = document.createElement('style');
    st.textContent = FACES.map(([f, n, w]) => [['arabic', AR], ['latin', LA]].map(([s, u]) => `@font-face{font-family:'${f}';font-weight:${w};src:url('${HERE}fonts/${n}-${s}-${w}-normal.woff2') format('woff2');unicode-range:${u}}`).join('')).join('');
    document.head.append(st);
    return fontsP = Promise.all(FACES.map(([f, , w]) => document.fonts.load(`${w} 20px "${f}"`, 'شهادة 12 HFZ')));
  }
  const imgs = {};
  const loadImg = src => imgs[src] ||= new Promise((ok, no) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => { delete imgs[src]; no(new Error('تعذّر تحميل صورة التصميم. تحقق من الاتصال ثم أعد المحاولة.')); }; i.src = src; });
  const asset = n => loadImg(HERE + 'cert/' + n);
  const priv = {};
  const privImg = path => priv[path] ||= db().storage.from('certs-private').download(path).then(r => { if (r.error) throw r.error; return loadImg(URL.createObjectURL(r.data)); })
    .catch(() => { delete priv[path]; throw new Error('تعذّر تحميل التوقيع والختم. أعد المحاولة بعد لحظات.'); });
  let qrP = null;
  const qrLib = () => qrP ||= window.qrcode ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = HERE + 'cert/qrcode.js?' + VER; s.onload = ok; s.onerror = () => { qrP = null; no(new Error('تعذّر تحميل رمز التحقق')); }; document.head.append(s); });

  // ============ الرسم ============
  const F = { ruqaa: '"Aref Ruqaa",Amiri,serif', amiri: 'Amiri,serif', plex: '"IBM Plex Sans Arabic",Tahoma,sans-serif' };
  const C = { green: '#0A3B2C', gold: '#C39A45', soft: '#DCC48C', paper: '#FCFBF7', ink: '#20302A', muted: '#4A5A53' };
  const contain = (x, im, X, Y, W, H, ax = .5, ay = .5) => { const s = Math.min(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s; x.drawImage(im, X + (W - w) * ax, Y + (H - h) * ay, w, h); };
  function qr(x, text, X, Y, S, color) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), k = x.getTransform().a, e = Array.from({ length: n + 1 }, (_, i) => i * S / n), px = v => Math.round(v * k) / k; x.fillStyle = color;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) { const l = px(X + e[c]), t = px(Y + e[r]); x.fillRect(l, t, px(X + e[c + 1]) - l, px(Y + e[r + 1]) - t); }
  }
  const text = (x, s, X, Y, font, color, align, dir = 'rtl') => { x.font = font; x.fillStyle = color; x.textAlign = align; x.direction = dir; x.textBaseline = 'alphabetic'; x.fillText(s, X, Y); };
  function wrap(x, s, max, balance) {
    const run = m => { const L = []; String(s).split('\n').forEach(p => { let l = ''; p.split(/\s+/).filter(Boolean).forEach(w => { const t = l ? l + ' ' + w : w; if (l && x.measureText(t).width > m) { L.push(l); l = w; } else l = t; }); L.push(l); }); return L; };
    let L = run(max); if (balance && L.length > 1) { let a = max / 2, b = max; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; run(m).length > L.length ? a = m : b = m; } L = run(b); }
    return L;
  }
  // الرقم ثم علامة النسبة لمن يقرأ من اليمين
  const pct = v => Math.round(v) + '\u200f٪';
  // تنسيق كل نص كما اختاره المشرف: z الحجم، b العرض (0 عادي، 1 عريض، 2 أعرض)، c اللون، x وy الإزاحة
  const sty = (o, k) => ({ z: 1, x: 0, y: 0, ...o.st?.[k] });
  const face = (fam, z, b) => `${fam === F.ruqaa ? 700 : b ? (fam === F.plex ? 600 : 700) : 400} ${z}px ${fam}`, fat = (fam, b) => Math.max(0, b - (fam === F.ruqaa ? 0 : 1)) * .028;
  const ink = (x, s, X, Y, fam, z, b, color, align, dir) => { text(x, s, X, Y, face(fam, z, b), color, align, dir); const k = fat(fam, b); if (k) { x.strokeStyle = color; x.lineWidth = z * k; x.lineJoin = 'round'; x.strokeText(s, X, Y); } };
  // سطر من أجزاء [النص، عريض؟، لون، اتجاه] يبدأ من اليمين، ويصغر إن زاد عن عرضه. يعيد موضعه للمصمم
  function line(x, o, k, runs, R, Y, z0, fam, color, max, min, b0 = 0, vc) {
    const t = sty(o, k); if (t.h) return null; fam = F[t.f] || fam; const b = t.b ?? b0, B = r => Math.max(b, r[1] ? 1 : 0), X = R + t.x, room = Math.max(80, max + t.x); let z = z0 * t.z; Y += t.y;
    const W = () => runs.reduce((a, r) => { x.font = face(fam, z, B(r)); return a + x.measureText(r[0]).width; }, 0), want = z; while (W() > room && z > min) z -= .5;
    let p = X; runs.forEach(r => { ink(x, r[0], p, Y, fam, z, B(r), t.c || (r[1] && vc) || r[2] || color, 'right', r[3]); p -= x.measureText(r[0]).width; });
    const w = Math.max(X - p, 20); return { k, X: X - w / 2, Y: Y - z * .32, w, h: z * 1.5, cap: want - z > .4 };
  }
  const TX = {
    intro: 'تشهد منصة حفّاظ التابعة لجمعية سنن التعليمية بأن {الطالب}',
    program: 'قد {ختم} حفظ {البرنامج}', // ويُلحق به «بتقدير …» وحده إن فُعّل التقدير للخطة
    terms: 'لدى قسم التعليم عن بُعد، بنسبة انضباط {الانضباط}، واجتياز جميع الاختبارات المرحلية بنسبة {الاختبارات}.',
    advice: 'والجمعية إذ تمنحه هذه الشهادة توصيه بتقوى الله، وتعاهد ما اكتسب من العلم والعمل به، وإكمال مشواره العلمي، سائلين الله له دوام التوفيق والسداد، والبذل والعطاء.',
    advice_f: 'والجمعية إذ تمنحها هذه الشهادة توصيها بتقوى الله، وتعاهد ما اكتسبت من العلم والعمل به، وإكمال مشوارها العلمي، سائلين الله لها دوام التوفيق والسداد، والبذل والعطاء.'
  };
  // الأرقام في نص الشهادة: يكتب المشرف اسم الرقم بين قوسين، وتضع المنصة رقم الطالب
  const NUMS = { 'الانضباط': 'il', 'الالتزام': 'il', 'الاختبارات': 'ex_avg', 'الضبط': 'dabt' }, MINS = [['il', 'الانضباط'], ['ex_avg', 'الاختبارات'], ['dabt', 'الضبط']], PH = /({(?:البرنامج|التقدير|الانضباط|الالتزام|الاختبارات|الضبط)})/;
  // ما دون الحد أو بلا رقم تسقط عبارة نسبته، وتسقط جملة الاختبارات كلها عمّن لم يجتزها كلها. تعيد أجزاء السطر [النص، عريض؟]
  function fill(s, d, o, title) {
    const get = k => { if (k === 'البرنامج') return title; if (k === 'التقدير') return d.grade || ''; const f = NUMS[k], v = d[f]; return v == null || isNaN(v) || Math.round(v) < (o.min?.[f] ?? 80) ? '' : pct(v); };
    const dot = /[.]\s*$/.test(s) ? '.' : ''; let gone = false;
    const L = s.replace(/[.]\s*$/, '').split('،').map((c, i) => { if (d.ex_all === false && /الاختبار/.test(c)) return null;
      (c.match(/{([^{}]+)}/g) || []).forEach(m => { const k = m.slice(1, -1); if (k in NUMS || k === 'التقدير') { if (get(k)) return; const n = c.replace(new RegExp('\\s*(?:بنسبة|بمتوسط|بدرجة|بتقدير|نسبته|نسبتها|بلغت)(?:(?!بنسبة|بمتوسط|بدرجة|بتقدير|نسبته|نسبتها|بلغت)[^{}])*{' + k + '}'), ''); c = n !== c ? n : i || k in NUMS && /،/.test(s) ? '' : c.replace(m, ''); } }); return c; })
      .filter(c => { const ok = c != null && c.trim(); if (!ok) gone = true; return ok; }).map((c, i) => gone && i === 1 ? c.replace(/^(\s*)واجتياز/, '$1مع اجتياز') : c);
    return (L.join('،') + dot).split(PH).filter(Boolean).map(x => PH.test(x) ? [get(x.slice(1, -1)), 1] : [x, 0]).filter(x => x[0]);
  }
  const gradeOf = (pc, v) => pc?.grade_on && v?.[pc.grade_basis] != null ? [...pc.grades].sort((a, b) => b.min - a.min).find(g => +v[pc.grade_basis] >= g.min)?.name || '' : '';
  const PAPER = [72, 566, 743, 170]; // موضع شريط التوقيعين والختم
  // شريط التوقيع: مدموج على لون الورق كما يظهر في الشهادة، ولا تخرج صور التوقيع نفسها
  async function drawStrip(o, im) {
    await fonts(); const k = 3, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = PAPER[2] * k; c.height = PAPER[3] * k; x.textRendering = 'optimizeLegibility'; x.scale(k, k); x.fillStyle = C.paper; x.fillRect(0, 0, PAPER[2], PAPER[3]); x.translate(-PAPER[0], -PAPER[1]);
    const sg = (k, nm, role, r, im, w, h, y) => { if (im) contain(x, im, r - w, y, w, h, 1, 1); if (!nm && !im) return; x.fillStyle = C.ink; x.fillRect(r - 229, 664, 229, 1);
      line(x, o, k, [[nm, 1]], r, 689, 19, F.amiri, C.ink, 229, 11, 1); const t = sty(o, k); line(x, { st: { r: { z: t.z, c: t.c, b: t.b === 2 ? 1 : 0 } } }, 'r', [[role, 0]], r, 717.5 + (t.z - 1) * 16, 17, F.amiri, C.muted, 229, 10); };
    sg('a', o.a_name || '', o.a_role || 'رئيس مجلس الإدارة', 815, im.a, 186, 72, 586); sg('b', o.b_name || '', o.b_role || 'المدير التنفيذي', 558, im.b, 140, 84, 574);
    if (im.stamp) contain(x, im.stamp, 72, 593.5, 178, 134);
    return c;
  }
  async function drawDef(x, d, o) {
    const box = [];
    const [rib, huf, sun, ttl] = await Promise.all(['ribbon.svg', 'huffaz-white.png', 'sunan-logo.png', 'title.svg'].map(asset)); await qrLib();
    const strip = o._strip || (o.strip ? await privImg(o.strip) : null), t = { ...TX, ...Object.fromEntries(Object.entries(o.tx || {}).filter(([, v]) => v)) }, fem = d.gender === 'f';
    x.fillStyle = C.paper; x.fillRect(0, 0, 1123, 794);
    x.strokeStyle = C.gold; x.lineWidth = 1; x.strokeRect(24.5, 24.5, 1074, 728);
    x.fillStyle = C.gold; x.fillRect(0, 777, 1123, 3); x.fillStyle = C.green; x.fillRect(0, 780, 1123, 14);
    if (strip) x.drawImage(strip, ...PAPER);
    x.drawImage(rib, 863, 0, 188, 336); contain(x, huf, 885, 202, 144, 92); contain(x, sun, 72, 66, 176, 100); contain(x, ttl, 439, 54, 376, 134);
    // عمود التحقق
    x.fillStyle = '#fff'; x.fillRect(895, 364, 124, 124); x.strokeStyle = C.gold; x.strokeRect(895.5, 364.5, 123, 123); qr(x, VERIFY + d.code, 903, 372, 108, C.green);
    const mid = (k, rows, b0) => { const t = sty(o, k), b = t.b ?? 1; if (t.h) return; let w = 20, y0 = 1e4, y1 = 0; rows.forEach(([s, y, big, dir]) => { const z = (big ? 16 : 13) * t.z, Y = rows[0][1] + (y - rows[0][1]) * t.z + t.y; ink(x, s, 957 + t.x, Y, F.plex, z, big ? b : 0, t.c || (big ? C.ink : C.muted), 'center', dir); w = Math.max(w, x.measureText(s).width); y0 = Math.min(y0, Y - z); y1 = Math.max(y1, Y + z * .4); }); box.push({ k, X: 957 + t.x, Y: (y0 + y1) / 2, w, h: y1 - y0 }); };
    text(x, 'امسح للتحقق من الشهادة', 957, 510, `400 13px ${F.plex}`, C.muted, 'center'); { const l = 'رمز التحقق: ', k = keyOf(d.code); x.font = `600 13px ${F.plex}`; const w2 = x.measureText(k).width; x.font = `400 13px ${F.plex}`; const w1 = x.measureText(l).width, R = 957 + (w1 + w2) / 2; text(x, l, R, 533, x.font, C.muted, 'right'); text(x, k, R - w1, 533, `600 13px ${F.plex}`, C.ink, 'right', 'ltr'); }
    mid('no', [['رقم الشهادة', 575.2], [d.no, 599, 1, 'ltr']]); mid('date', [['تاريخ الإصدار', 666], [hijNum(d.issued_on) + ' هـ', 689.8, 1], [gregNum(d.issued_on) + ' م', 715.4, 1]]);
    // النص
    const sub = s => s.replace(/{الطالب}/g, fem ? 'الطالبة' : 'الطالب').replace(/{ختم}/g, fem ? 'ختمت' : 'ختم').replace(/{الاسم}/g, d.name);
    // أجزاء السطر بعد وضع البيانات، ولا يتكرر «حفظ» إن بدأ به اسم الخطة
    const parts = s => fill(sub(s), d, o, /حفظ\s*{البرنامج}/.test(s) ? d.title.replace(/^حفظ\s+/, '') : d.title), L = (...a) => box.push(line(x, o, ...a));
    L('intro', parts(t.intro), 815, 235, 22, F.amiri, C.ink, 743, 12); L('name', [[d.name, 0]], 815, 317.2, 54, F.ruqaa, C.green, 743, 18);
    if (o.show_id !== false && d.id_number) L('id', [[(d.id_label || 'رقم الهوية') + ': ', 0, C.muted], [d.id_number, 1, C.ink, 'ltr']], 815, 357.2, 15, F.plex, C.muted, 743, 9);
    x.fillStyle = C.soft; x.fillRect(72, 381.7, 743, 1);
    const gr = d.grade && !/{التقدير}/.test(t.intro + t.program + t.terms) ? ' بتقدير {التقدير}' : '';
    L('program', parts(t.program + gr), 815, 424.7, 28, F.amiri, C.ink, 743, 16, 0, C.green); L('terms', parts(t.terms), 815, 463.5, 21, F.amiri, C.ink, 743, 13);
    box.push(para(x, o, 'advice', parts(fem ? t.advice_f : t.advice).map(r => r[0]).join(''), 815, 502.1, 18, F.amiri, C.muted, 620, 743, 1.65, 3));
    if (strip) [['a', 815, o.a_name], ['b', 558, o.b_name]].forEach(([k, r]) => box.push({ k, X: r - 114.5, Y: 694, w: 229, h: 56, fix: 1 }));
    return box;
  }
  // فقرة تلتف على أسطر: تتسع حتى أقصى عرض إن زادت أسطرها عن العدد، ولا يُقص منها شيء
  function para(x, o, k, s, R, Y, z0, fam, color, max, wide, lh, n) {
    const t = sty(o, k); if (t.h) return null; fam = F[t.f] || fam; const z = z0 * t.z, b = t.b ?? 0, X = R + t.x; Y += t.y; x.font = face(fam, z, b); let m = max + Math.min(0, t.x), L = wrap(x, s, m, true); while (L.length > n && m < wide + t.x) { m = Math.min(wide + t.x, m + 30); L = wrap(x, s, m, true); }
    L.forEach((l, i) => ink(x, l, X, Y + i * z * lh, fam, z, b, t.c || color, 'right')); const w = Math.max(20, ...L.map(l => x.measureText(l).width)), H = L.length * z * lh;
    return { k, X: X - w / 2, Y: Y - z * lh * .7 + H / 2, w, h: H, end: Y + (L.length - 1) * z * lh };
  }
  const keyOf = c => String(c || '').slice(0, 6).toUpperCase(); // الرمز القصير للتحقق اليدوي
  // الحقول الحرة: على تصميم مرفوع، أو بطاقة التهنئة
  const val = (f, d) => ({ name: d.name, plan: d.title, hij: hijTxt(d.done_on), greg: gregTxt(d.done_on), ihij: hijTxt(d.issued_on), igreg: gregTxt(d.issued_on), grade: d.grade || '', dabt: d.dabt == null ? '' : pct(d.dabt), il: d.il == null ? '' : pct(d.il), ex: d.ex_avg == null ? '' : pct(d.ex_avg), teacher: d.teacher || '', no: d.no || '', key: keyOf(d.code), id: d.id_number || '', idt: d.id_number ? d.id_label || 'رقم الهوية' : '', occ: d.occ || '', msg: d.msg || '', txt: f.t || '' })[f.k] ?? '';
  function drawFields(x, W, H, L, d) {
    return L.map((f, i) => { const X = f.x / 100 * W, Y = f.y / 100 * H, z0 = f.z / 100 * W;
      if (f.k === 'qr') { x.fillStyle = '#fff'; x.fillRect(X - z0 / 2, Y - z0 / 2, z0, z0); qr(x, VERIFY + (d.code || 'SAMPLE'), X - z0 * .46, Y - z0 * .46, z0 * .92, f.c || '#0F2F33'); return { k: i, X, Y, w: z0, h: z0 }; }
      const s = String(val(f, d)), fam = F[f.f] || F.plex, b = f.b ?? (f.f === 'ruqaa' ? 0 : 1), fo = () => x.font = face(fam, z, b); let z = z0; fo();
      const room = W * 2 * Math.min(f.x, 100 - f.x) / 100 * .97, long = f.k === 'txt' || f.k === 'msg';
      let L2 = [s]; if (long) L2 = wrap(x, s, Math.min(room, W * (f.w || 64) / 100), true); else while (x.measureText(s).width > room && z > z0 * .3) { z *= .97; fo(); }
      const lh = z * 1.6, bw = Math.max(z, ...L2.map(l => x.measureText(l).width)), m = x.measureText('شهادة'), up = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      L2.forEach((l, j) => ink(x, l, X, Y + (j - (L2.length - 1) / 2) * lh + up, fam, z, b, f.c || '#0F2F33', 'center', ['no', 'id', 'key'].includes(f.k) ? 'ltr' : 'rtl'));
      return { k: i, X, Y, w: bw, h: lh * L2.length, cap: z < z0 * .98 }; });
  }
  const fld = (k, x, y, z, c, f, t) => ({ k, x, y, z, c: c || '#0F2F33', f: f || 'plex', ...(t != null ? { t } : {}) });
  // بطاقة التهنئة المعتمدة 1080×1920. {ه} تصير «ها» للطالبة
  const CX = {
    line: 'تهنئ منصة حفّاظ التابعة لجمعية سنن التعليمية {الطالب}', hadith: '«نضّر الله امرأً سمع منا حديثًا فحفظه حتى يبلّغه»',
    wish: 'والمنصة إذ تفخر به في هذا التفوق والتميز؛ تتمنى له مزيدًا من الإنجاز والنجاح في مسيرته العلمية.',
    wish_f: 'والمنصة إذ تفخر بها في هذا التفوق والتميز؛ تتمنى لها مزيدًا من الإنجاز والنجاح في مسيرتها العلمية.'
  };
  const LEAD = { graduate: 'على ختم{ه} حفظ', stage: 'على اجتياز{ه}', half: 'على بلوغ{ه} نصف', top: 'على المركز الأول في لوحة الشرف', other: '' };
  const bare = s => String(s || '').replace(/^حفظ\s+/, '');
  async function drawCong(x, d, o) {
    const [bg, rib, huf, sun, ttl] = await Promise.all(['congrats-bg.svg', 'congrats-ribbon.svg', 'huffaz-white.png', 'sunan-logo.png', 'tahnia.svg'].map(asset));
    const fem = d.gender === 'f', tx = { ...CX, ...Object.fromEntries(Object.entries(o.tx || {}).filter(([, v]) => v)) }, sub = s => s.replace(/{ه}/g, fem ? 'ها' : 'ه').replace(/{الطالب}/g, fem ? 'الطالبة' : 'الطالب').replace(/{الاسم}/g, d.name);
    x.drawImage(bg, 0, 0, 1080, 1920); x.strokeStyle = C.gold; x.lineWidth = 2; x.strokeRect(37, 37, 1006, 1822); x.fillStyle = C.gold; x.fillRect(0, 1895, 1080, 5); x.fillStyle = C.green; x.fillRect(0, 1900, 1080, 20);
    x.drawImage(rib, 736, 0, 252, 590); contain(x, huf, 760, 392, 204, 130); contain(x, sun, 92, 100, 232, 132); contain(x, ttl, 312, 262, 364, 328);
    const box = [], L = (k, runs, y, z, fam, color, b0 = 0) => box.push(line(x, o, k, runs, 988, y, z, fam, color, 896, 30, b0));
    L('line', [[sub(tx.line), 0]], 724, 46, F.amiri, C.ink); L('name', [[d.name, 0]], 918.6, 128, F.ruqaa, C.green); x.fillStyle = C.soft; x.fillRect(92, 989.6, 896, 2);
    if (d.lead) L('lead', [[sub(d.lead), 0]], 1075.6, 46, F.amiri, C.ink); L('ach', [[d.ach, 0]], 1178.2, 74, F.amiri, C.green, 1);
    L('date', [['بتاريخ ', 0, C.muted], [hijNum(d.date) + ' هـ', 1, C.ink]], 1269.2, 34, F.plex, C.muted);
    { const s = sub(d.custom && d.msg ? d.msg : fem ? tx.wish_f : tx.wish); let z = 42; do { x.font = `400 ${z}px ${F.amiri}`; } while (wrap(x, s, 880, true).length > 3 && (z -= 2) > 24); box.push(para(x, o, 'wish', s, 988, 1374.2, z, F.amiri, C.muted, 880, 896, 1.7, 3)); }
    x.fillStyle = C.soft; x.fillRect(92, 1606, 896, 2); L('hadith', [[tx.hadith, 0]], 1686, 46, F.amiri, '#80591A');
    if (o.email) text(x, o.email, 92, 1812.5, `600 27px ${F.plex}`, C.ink, 'left', 'ltr'); if (o.phone) text(x, o.phone, 988, 1812.5, `600 27px ${F.plex}`, C.ink, 'right', 'ltr');
    return box;
  }
  // يرسم الوثيقة كاملة ويعيد اللوحة، ومعها مواضع الحقول للمصمم
  async function draw(kind, d, tpl, width) {
    await fonts(); const up = tpl?.mode === 'up' && tpl.img_url, r = up ? +tpl.ratio || 1.414 : kind === 'cert' ? 1123 / 794 : 1080 / 1920;
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(width); c.height = Math.round(width / r); x.textRendering = 'optimizeLegibility';
    let boxes = [];
    if (up) { const im = await loadImg(tpl.img_url); if (tpl.fields.some(f => f.k === 'qr')) await qrLib(); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); boxes = drawFields(x, c.width, c.height, tpl.fields || [], d); }
    else if (kind === 'cert') { x.scale(width / 1123, width / 1123); boxes = await drawDef(x, d, tpl?.opts || {}); }
    else { x.scale(width / 1080, width / 1080); boxes = await drawCong(x, d, tpl?.opts || {}); }
    if (!up) { const k = width / (kind === 'cert' ? 1123 : 1080); boxes = boxes.filter(Boolean).map(b => ({ ...b, X: b.X * k, Y: b.Y * k, w: b.w * k, h: b.h * k })); }
    c._boxes = boxes; return c;
  }
  // ما يُكتب قبل رقم الإثبات. يُختار تلقائيًا من نوع الإثبات في ملف الطالب، ويُعدَّل عند الإصدار وبعده
  const IDL = ['رقم الهوية الوطنية', 'رقم الإقامة', 'رقم جواز السفر', 'رقم تأشيرة الزيارة', 'رقم البطاقة الشخصية', 'رقم شهادة الميلاد', 'رقم الهوية'];
  const SAMPLE = () => ({ name: 'عبدالله بن محمد بن علي الأحمد', gender: 'm', id_label: 'رقم الهوية الوطنية', id_number: '0000000000', title: 'حفظ الجمع بين الصحيحين - المجلد الأول', grade: '', ex_all: true, no: 'HFZ-0000-0000', code: 'SAMPLE', issued_on: todayM(), done_on: todayM(), dabt: 97, il: 91, ex_avg: 92, teacher: 'اسم المعلم', last_ok: true, occ: 'ختم الخطة', msg: CX.wish, lead: LEAD.graduate, ach: 'المجلد الأول من الجمع بين الصحيحين', date: todayM() });
  const certData = (c, p) => ({ ...c.data, name: c.name, title: c.title, no: c.no, code: c.code, done_on: c.done_on, issued_on: dayOf(c.issued_at), id_label: p?.id_label, id_number: p?.id_number });
  const congData = g => { const f = g.data.gender === 'f', T = bare(g.title), ach = g.data.ach ?? (g.occasion === 'graduate' ? T : g.occasion === 'half' ? T : g.label), day = g.data.date || dayOf(g.created_at);
    return { ...g.data, name: g.name, title: g.title, occ: g.data.ach || (g.occasion === 'graduate' ? 'ختم ' + T : g.occasion === 'half' ? 'نصف ' + T : g.label), msg: g.data.custom && g.msg ? g.msg : f ? CX.wish_f : CX.wish, lead: g.data.lead ?? LEAD[g.occasion], ach, date: day, done_on: day, issued_on: dayOf(g.created_at) }; };

  // ============ الملفات ============
  const blobOf = (c, t, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('تعذّر تجهيز الملف')), t, q));
  async function pdf(c) {
    const jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', .94)).arrayBuffer()), r = c.width / c.height, w = r >= 1 ? 841.89 : 595.28, h = +(w / r).toFixed(2), enc = new TextEncoder(), parts = [], off = []; let n = 0;
    const add = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); n += u.length; }, obj = (i, s) => { off[i] = n; add(`${i} 0 obj\n${s}`); }, body = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    add('%PDF-1.4\n%\u00e2\u00e3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>\nendobj\n'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n');
    obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>\nendobj\n`);
    obj(4, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); add(jpg); add('\nendstream\nendobj\n');
    obj(5, `<</Length ${body.length}>>\nstream\n${body}\nendstream\nendobj\n`); const xr = n;
    add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(i => String(off[i]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  const save = (b, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const FULL = { cert: 3369, cong: 1080 };
  const TPL = {}; // التصميم الحالي للتهنئة (العام ولكل خطة)
  const tplOf = async (kind, plan) => { const L = await (TPL[kind] ||= db().from('cert_templates').select('*').eq('kind', kind).then(must).catch(e => { delete TPL[kind]; throw e; })); return L.find(t => t.plan_id === plan) || L.find(t => !t.plan_id) || null; };

  // عرض وثيقة في نافذة مع التحميل والمشاركة
  async function view(kind, d, tpl) {
    css(); $('#ctView')?.remove(); const w = document.createElement('div'); w.id = 'ctView'; w.className = 'ct-view'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', kind === 'cert' ? 'الشهادة' : 'التهنئة');
    const L = kind === 'cert' ? 'شهادة' : 'تهنئة', fn = `${L} ${d.name}`.replace(/[\\/:*?"<>|]/g, ' ');
    w.innerHTML = `<div class="ct-box${kind === 'cong' ? ' sq' : ''}"><div class="ct-doc"><p class="hint">جارٍ التجهيز…</p></div><div class="ct-acts">${kind === 'cert' ? '<button type="button" class="btn" data-a="pdf">تحميل PDF</button>' : ''}<button type="button" class="btn${kind === 'cert' ? ' ghost' : ''}" data-a="png">حفظ صورة</button>${navigator.canShare ? '<button type="button" class="btn ghost" data-a="share">مشاركة</button>' : ''}<button type="button" class="btn ghost" data-a="x">إغلاق</button></div></div>`;
    const back = document.activeElement, close = () => { w.remove(); document.removeEventListener('keydown', key); back?.focus?.(); }, key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key); w.onclick = e => { if (e.target === w) close(); }; document.body.append(w); $('[data-a=x]', w).focus();
    const box = $('.ct-doc', w), full = () => draw(kind, d, tpl, FULL[kind]);
    try { const c = await draw(kind, d, tpl, kind === 'cert' ? 1684 : 1080); c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${L} ${d.name}`); box.replaceChildren(c); } catch (e) { box.innerHTML = `<div class="error">${esc(e.message)}</div>`; }
    $$('[data-a]', w).forEach(b => b.onclick = async () => { const a = b.dataset.a; if (a === 'x') return close(); b.disabled = true;
      try { const c = await full(); if (a === 'pdf') save(await pdf(c), fn + '.pdf'); else { const g = await blobOf(c, 'image/png'); if (a === 'png') save(g, fn + '.png'); else { const f = new File([g], fn + '.png', { type: 'image/png' }); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: L }); else save(g, fn + '.png'); } } }
      catch (e) { if (e.name !== 'AbortError') toast(e.message, true); } b.disabled = false; });
  }
  const openCert = async c => { try { const p = await db().from('certificate_private').select('*').eq('certificate_id', c.id).maybeSingle(); await view('cert', certData(c, p.data), c.tpl); } catch (e) { toast(e.message, true); } };
  const openCong = async g => { try { await view('cong', congData(g), await tplOf('cong', g.plan_id)); } catch (e) { toast(e.message, true); } };

  // ============ المعايير ============
  const CR = [
    ['khatm', 'ختم مقرر الخطة', 'المهمة الأساسية كما تُحسب في «الطريق إلى الختم»', 'pct', 100], ['exams', 'اجتياز الاختبارات', 'اختبارات مراحل الخطة', 'ex', 'all'], ['exam_avg', 'متوسط درجات الاختبارات', 'لا يقل عن', 'pct', 80],
    ['dabt', 'الضبط', 'لا يقل عن', 'pct', 80], ['il_t', 'الالتزام اليومي في التسميع', 'لا يقل عن', 'pct', 70], ['il_s', 'الالتزام اليومي في تنفيذ الطالب', 'لا يقل عن', 'pct', 50],
    ['ach', 'الإنجاز الكلي للمهام', 'كل مهام الخطة بأوزانها، لا يقل عن', 'pct', 85], ['stumbles', 'أيام التعثر', 'من بداية الخطة حتى الختم، لا تزيد عن', 'n', 10], ['level', 'نظام الانضباط', 'ألا يبلغ هذا المستوى أو ما فوقه', 'lv', '']];
  const CN = Object.fromEntries(CR.map(c => [c[0], c[1]]));
  const itemTxt = (i, forStu) => i.k === 'exams' ? (i.need === 0 ? 'لا اختبارات مطلوبة' : i.v === 'last' ? (i.ok ? `${forStu ? 'اجتزت' : 'اجتاز'} الاختبار الأخير` : 'لم يُجتز الاختبار الأخير') : `${forStu ? 'اجتزت' : 'اجتاز'} ${i.have} من ${i.need}${i.miss?.length ? (forStu && i.miss.length > 2 ? `، القادم: ${i.miss[0]}` : `، ${forStu ? 'وبقي' : 'الباقي'}: ${i.miss.join('، ')}`) : ''}`)
    : i.k === 'stumbles' ? `${num(i.have)}، والحد ${num(i.need)}` : i.k === 'level' ? (i.ok ? 'لا شيء يمنع' : 'صدر: ' + i.have) : i.k === 'khatm' ? `${num(i.have)}٪ من ${num(i.need)}٪` : i.have == null ? 'لم يُحسب بعد' : `${num(i.have)}٪، والمطلوب ${num(i.need)}٪`;
  const OCC = [['graduate', 'ختم الخطة', 'مع إصدار الشهادة'], ['stage', 'اجتياز اختبار مرحلة', 'بعد كل مرحلة'], ['half', 'بلوغ نصف الخطة', 'مرة واحدة'], ['top', 'المركز الأول في لوحة الشرف', 'أول كل شهر عن الشهر الذي قبله']];
  const congT = g => g.occasion === 'graduate' ? 'تهنئة ختم الخطة' : g.occasion === 'half' ? 'تهنئة بلوغ نصف الخطة' : g.occasion === 'top' ? 'الأول في لوحة الشرف ' + g.label : g.occasion === 'other' ? 'تهنئة: ' + (g.data.ach || g.label) : 'تهنئة اجتياز ' + g.label;
  const BASIS = [['ex_avg', 'متوسط الاختبارات المرحلية'], ['il', 'الانضباط (الالتزام اليومي)'], ['dabt', 'الضبط (درجات المعلم في التسميع)']];
  const DEF_PC = { enabled: false, mode: 'approve', criteria: { khatm: { on: true, v: 100 }, exams: { on: true, v: 'all' } }, title: '', show_student: true, free_room: true, grade_on: false, grade_basis: 'ex_avg', grades: [{ min: 90, name: 'ممتاز' }, { min: 80, name: 'جيد جدًا' }, { min: 70, name: 'جيد' }, { min: 0, name: 'مقبول' }], congrats: { graduate: { on: true } }, next_plan: null };
  // تبويب الخطة: واحد في محرر الخطة وفي قسم الشهادات. o = { plan, plans, canEdit }
  async function planTab(el, o) {
    css(); const P = o.plan, dis = o.canEdit === false ? ' disabled' : ''; el.innerHTML = '<div class="loading">جارٍ التحميل…</div>';
    const row = must(await db().from('plan_cert').select('*').eq('plan_id', P.id).maybeSingle()), S = structuredClone({ ...DEF_PC, ...(row || {}) });
    const LV = Object.entries(P.discipline_rules?.levels || {}).flatMap(([t, L]) => Array.isArray(L) ? L.map((l, i) => [`${t}:${i}`, `${l.name || 'المستوى ' + (i + 1)}${Object.keys(P.discipline_rules.levels).length > 1 ? (t === 'recitation' ? ' (التسميع)' : ' (التنفيذ)') : ''}`]) : []);
    const usable = CR.filter(([k]) => !(['dabt', 'il_t'].includes(k) && P.recitation_mode === 'none') && !(k === 'il_s' && P.student_execution === 'none') && !(k === 'level' && !LV.length));
    const vIn = ([k, l, , t, dv]) => { const v = S.criteria[k]?.v ?? dv; return t === 'ex' ? `<select data-v="${k}" aria-label="${l}"${dis}><option value="all"${v === 'all' ? ' selected' : ''}>كل الاختبارات</option><option value="last"${v === 'last' ? ' selected' : ''}>الاختبار الأخير فقط</option></select>`
      : t === 'lv' ? `<select data-v="${k}" aria-label="${l}"${dis}>${LV.map(([a, b]) => `<option value="${esc(a)}"${v === a ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>` : `<input type="number" min="0" max="${t === 'pct' ? 100 : 999}" value="${esc(v)}" data-v="${k}" aria-label="${l}"${dis}><span>${t === 'pct' ? '٪' : 'أيام'}</span>`; };
    const rowH = (id, on, t, h, v) => `<div class="ct-r${on ? '' : ' off'}"><input type="checkbox" class="ct-sw" data-${id} ${on ? 'checked' : ''} aria-label="${esc(t)}"${dis}><div><b>${esc(t)}</b><div class="hint">${esc(h)}</div></div><div class="ct-v">${v}</div></div>`;
    el.innerHTML = `<div class="stack ct">
      <section class="card"><label class="ct-main"><input type="checkbox" class="ct-sw" id="ctOn" ${S.enabled ? 'checked' : ''}${dis}><span><b>إصدار الشهادات لهذه الخطة</b><span class="hint" id="ctOnH"></span></span></label></section>
      <div class="ct-two" data-on><section class="card"><h3>معايير التخرج</h3><p class="hint">فعّل ما تريد وحدد قيمته. المطفأ لا يُنظر إليه.</p><div id="ctCr">${usable.map(c => rowH(`c="${c[0]}"`, S.criteria[c[0]]?.on, c[1], c[2], vIn(c))).join('')}</div></section>
      <div class="stack"><section class="card"><h3>الخلاصة</h3><div class="ct-sum" id="ctSum"></div></section>
        <section class="card"><h3>طريقة الإصدار</h3><div class="seg" id="ctMode"><button type="button" data-m="approve"${dis}>بموافقتي</button><button type="button" data-m="auto"${dis}>تلقائيًا</button></div><p class="hint" id="ctModeH"></p></section>
        <section class="card"><h3>الخيارات</h3>${rowH('o="show_student"', S.show_student, 'يرى الطالب ما ينقصه', 'بطاقة «الطريق إلى الشهادة» في صفحته', '')}${rowH('o="free_room"', S.free_room, 'إخلاء فترته بعد الختم', 'يتاح مقعده لطالب آخر', '')}</section></div></div>
      <section class="card" data-on><h3>من يستحق بهذه المعايير؟</h3><p class="hint">أقرب ثمانية طلاب إلى الختم، بالمعايير المعروضة أعلاه قبل حفظها.</p><div><button type="button" class="btn ghost" id="ctTry">اعرض النتيجة</button></div><div id="ctWho"></div></section>
      <section class="card" data-on><h3>ما يُكتب في الشهادة</h3><div class="ct-g"><label>اسم البرنامج<input type="text" id="ctTitle" maxlength="120" placeholder="${esc(P.name)}" value="${esc(S.title || '')}"${dis}><span class="hint">اتركه فارغًا ليُكتب اسم الخطة.</span></label>
        <label>الخطة التالية المقترحة للخاتم<select id="ctNext"${dis}><option value="">بلا اقتراح</option>${(o.plans || []).filter(p => p.id !== P.id && p.status === 'active').map(p => `<option value="${p.id}"${S.next_plan === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select><span class="hint">تظهر له إن كان التسجيل فيها مفتوحًا.</span></label></div>
        ${rowH('o="grade_on"', S.grade_on, 'كتابة التقدير', 'مطفأ: لا يُكتب تقدير، وتبقى النسب في النص. مفعّل: يُكتب «بتقدير …» بعد اسم البرنامج.', '')}
        <div id="ctGrW"><label class="ct-pick">يُبنى التقدير على<select id="ctGb"${dis}>${BASIS.map(([k, l]) => `<option value="${k}"${S.grade_basis === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label><div class="ct-gr" id="ctGr"></div><p class="hint" id="ctGh"></p>${dis ? '' : '<button type="button" class="btn ghost" id="ctGa">إضافة تقدير</button>'}</div></section>
      ${o.canEdit === false ? '' : '<div class="ct-save"><button type="button" class="btn" id="ctSave">حفظ إعدادات الشهادة</button><span class="hint" id="ctDirty"></span></div>'}</div>`;
    const read = () => { usable.forEach(([k, , , t]) => S.criteria[k] = { on: $(`[data-c="${k}"]`, el).checked, v: (v => t === 'pct' || t === 'n' ? Math.max(0, +v || 0) : v)($(`[data-v="${k}"]`, el).value) }); S.enabled = $('#ctOn', el).checked;
      $$('[data-o]', el).forEach(x => S[x.dataset.o] = x.checked); S.title = $('#ctTitle', el).value.trim() || null; S.next_plan = $('#ctNext', el).value || null; S.grade_basis = $('#ctGb', el).value; S.grades = S.grades.map((g, i) => ({ name: $(`[data-gn="${i}"]`, el).value.trim(), min: Math.min(100, Math.max(0, +$(`[data-gm="${i}"]`, el).value || 0)) }));
    };
    const drawG = () => { $('#ctGr', el).innerHTML = S.grades.map((g, i) => `<div><input type="text" data-gn="${i}" maxlength="30" value="${esc(g.name)}" aria-label="اسم التقدير ${i + 1}"${dis}><span class="hint">من</span><input type="number" min="0" max="100" data-gm="${i}" value="${g.min}" aria-label="أقل نسبة للتقدير ${i + 1}"${dis}><span class="hint" data-gt="${i}"></span>${dis || S.grades.length < 2 ? '' : `<button type="button" class="btn ghost ct-bad" data-gd="${i}" aria-label="حذف التقدير ${i + 1}">حذف</button>`}</div>`).join('');
      $$('[data-gd]', el).forEach(b => b.onclick = () => { read(); S.grades.splice(+b.dataset.gd, 1); drawG(); el.oninput(); }); };
    drawG(); const ga = $('#ctGa', el); if (ga) ga.onclick = () => { read(); S.grades.push({ name: '', min: 0 }); drawG(); el.oninput(); $(`[data-gn="${S.grades.length - 1}"]`, el).focus(); };
    const paintG = () => { $('#ctGrW', el).hidden = !S.grade_on; const L = [...S.grades].sort((a, b) => b.min - a.min); S.grades.forEach((g, i) => { const up = L.filter(x => x.min > g.min).pop(); $(`[data-gt="${i}"]`, el).textContent = up ? `إلى أقل من ${up.min}٪` : 'إلى 100٪'; });
      const lo = L[L.length - 1]?.min; $('#ctGh', el).textContent = S.grades.some((g, i) => S.grades.findIndex(x => x.min === g.min) !== i) ? 'يوجد تقديران يبدآن من النسبة نفسها.' : lo > 0 ? `من كان دون ${lo}٪ لا يُكتب له تقدير.` : ''; };
    const paint = () => { read(); paintG();
      // الإصدار مطفأ: تختفي إعدادات الشهادة كلها
      $$('[data-on]', el).forEach(x => x.style.display = S.enabled ? '' : 'none');
      $('#ctOnH', el).textContent = S.enabled ? 'اضبط الإعدادات أدناه ثم احفظ، ولا يبدأ الإصدار إلا بعد الحفظ.' : row?.enabled ? 'بعد الحفظ يتوقف الإصدار لهذه الخطة، وتبقى إعداداتها محفوظة.' : 'مطفأ: لا تصدر شهادة ولا يتغير حال أي طالب. شغّله لتظهر إعداداته.'; $$('.ct-r', el).forEach(r => r.classList.toggle('off', !$('.ct-sw', r).checked));
      const L = usable.filter(c => S.criteria[c[0]].on).map(([k, l, , t]) => { const v = S.criteria[k].v; return k === 'exams' ? (v === 'last' ? 'اجتاز الاختبار الأخير' : 'اجتاز كل الاختبارات') : k === 'khatm' ? `ختم ${v}٪ من المقرر` : k === 'stumbles' ? `كانت أيام تعثره ${v} أو أقل` : t === 'lv' ? `لم يبلغ «${(LV.find(x => x[0] === v) || [])[1] || ''}» في الانضباط` : `${l} ${v}٪ أو أكثر`; });
      const base = S.criteria.khatm.on || S.criteria.exams.on; $('#ctSum', el).innerHTML = !base ? '<b class="ct-bad">فعّل «ختم مقرر الخطة» أو «اجتياز الاختبارات»، وإلا استحق كل طالب الشهادة من أول يوم.</b>' : '<b>يستحق الطالب الشهادة إذا:</b><br>• ' + L.map(esc).join('<br>• ');
      $$('[data-m]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === S.mode)); $('#ctModeH', el).textContent = S.mode === 'auto' ? 'تصدر خلال ساعة من استيفاء المعايير، ويصلك إشعار، ويصير الطالب خاتمًا.' : 'يصلك إشعار، ويبقى الطالب في قائمة الانتظار حتى تعتمده، ثم يصير خاتمًا.'; };
    paint(); el.oninput = () => { paint(); const x = $('#ctDirty', el); if (x) x.textContent = 'تغييرات غير محفوظة'; };
    $$('[data-m]', el).forEach(b => b.onclick = () => { S.mode = b.dataset.m; el.oninput(); });
    const preview = async () => must(await db().rpc('cert_preview', { p_plan: P.id, p_crit: S.criteria }));
    $('#ctTry', el).onclick = async e => { const b = e.target, w = $('#ctWho', el); read(); b.disabled = true; w.innerHTML = '<p class="hint">جارٍ الحساب…</p>';
      try { const L = await preview(); w.innerHTML = L.length ? `<div class="ct-scroll"><table><thead><tr><th>الطالب</th>${L[0].items.map(i => `<th>${CN[i.k]}</th>`).join('')}${S.grade_on ? '<th>التقدير</th>' : ''}<th>النتيجة</th></tr></thead><tbody>${L.map(r => `<tr><td><b>${esc(r.name)}</b></td>${r.items.map(i => `<td class="${i.ok ? 'ct-ok' : 'ct-bad'}">${esc(itemTxt(i))}</td>`).join('')}${S.grade_on ? `<td>${esc(gradeOf(S, r.vals) || '—')}<br><span class="hint">${r.vals[S.grade_basis] == null ? '' : num(r.vals[S.grade_basis]) + '٪'}</span></td>` : ''}<td><span class="pill ${r.ok ? 'ok' : 'plain'}">${r.ok ? 'يستحق' : 'لم يستوفِ'}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="hint">لا طلاب منتظمون في هذه الخطة.</p>'; } catch (x) { w.innerHTML = `<div class="error">${esc(x.message)}</div>`; } b.disabled = false; };
    const sv = $('#ctSave', el); if (sv) sv.onclick = async () => { read(); if (S.enabled && S.grade_on && S.grades.some(g => !g.name)) return toast('اكتب اسم كل تقدير', true); if (S.enabled && S.grade_on && new Set(S.grades.map(g => g.min)).size < S.grades.length) return toast('لكل تقدير نسبة بداية مختلفة', true); S.grades = S.grades.filter(g => g.name).sort((a, b) => b.min - a.min); if (S.enabled && !S.criteria.khatm.on && !S.criteria.exams.on) return toast('فعّل الختم أو اجتياز الاختبارات أولًا', true);
      sv.disabled = true;
      try { if (S.enabled && S.mode === 'auto' && !(row?.enabled && row.mode === 'auto') && sv.dataset.sure !== '1') { const n = (await preview()).filter(r => r.ok).length; sv.dataset.sure = '1'; sv.disabled = false; $('#ctDirty', el).innerHTML = `<b class="ct-bad">الإصدار التلقائي يجعل كل من استوفى المعايير خاتمًا دون الرجوع إليك${n ? `، ومنهم الآن ${n} ممن عُرض` : ''}. اضغط الحفظ مرة أخرى للتأكيد.</b>`; return; }
        const { plan_id, enabled, mode, criteria, title, show_student, free_room, grade_on, grade_basis, grades, next_plan } = { ...S, plan_id: P.id }; must(await db().from('plan_cert').upsert({ plan_id, enabled, mode, criteria, title, show_student, free_room, grade_on, grade_basis, grades, next_plan })); toast('حُفظت إعدادات الشهادة'); await planTab(el, o); o.onSave?.(); }
      catch (e) { toast('لم تُحفظ: ' + e.message, true); sv.disabled = false; } };
  }

  // تهاني الخطة: مستقلة عن معايير الشهادة، وتُحفظ وحدها
  async function congPlanTab(el, o) {
    css(); const P = o.plan, dis = o.canEdit === false ? ' disabled' : ''; el.innerHTML = '<div class="loading">جارٍ التحميل…</div>';
    const row = must(await db().from('plan_cert').select('enabled, congrats').eq('plan_id', P.id).maybeSingle()), C = structuredClone(row?.congrats || DEF_PC.congrats);
    const hint = (k, h) => k !== 'graduate' ? h : row?.enabled ? 'تصدر مع الشهادة' : 'تصدر مع الشهادة. وإصدار الشهادات مطفأ في هذه الخطة، فلا تصل حتى تشغّله من «الشهادات».';
    el.innerHTML = `<div class="stack ct"><section class="card"><h3>متى تُرسل التهنئة؟</h3><p class="hint">تصل الطالب في صفحته وإشعاراته، وتبدأ مما يحدث بعد تشغيلها. اترك النص فارغًا ليبقى نص البطاقة المعتمد، أو اكتب غيره، وتضع المنصة القيم مكان {الاسم} و{الخطة} و{المناسبة}.</p>
      ${OCC.map(([k, l, h]) => `<div><div class="ct-r"><input type="checkbox" class="ct-sw" data-q="${k}" ${C[k]?.on ? 'checked' : ''} aria-label="${l}"${dis}><div><b>${l}</b><div class="hint">${hint(k, h)}</div></div><div class="ct-v"></div></div><textarea rows="2" data-qt="${k}" placeholder="${esc(CX.wish)}" aria-label="نص تهنئة: ${l}"${dis}>${esc(C[k]?.text || '')}</textarea></div>`).join('')}</section>
      ${dis ? '' : '<div class="ct-save"><button type="button" class="btn" id="cpSave">حفظ إعدادات التهنئة</button><span class="hint" id="cpDirty"></span></div>'}</div>`;
    const paint = () => OCC.forEach(([k]) => { const on = $(`[data-q="${k}"]`, el).checked; $(`[data-qt="${k}"]`, el).hidden = !on; $(`[data-q="${k}"]`, el).closest('.ct-r').classList.toggle('off', !on); });
    paint(); el.oninput = () => { paint(); const x = $('#cpDirty', el); if (x) x.textContent = 'تغييرات غير محفوظة'; };
    const sv = $('#cpSave', el); if (sv) sv.onclick = async () => { sv.disabled = true; OCC.forEach(([k]) => C[k] = { ...C[k], on: $(`[data-q="${k}"]`, el).checked, text: $(`[data-qt="${k}"]`, el).value.trim() });
      try { must(await db().from('plan_cert').upsert({ plan_id: P.id, congrats: C })); toast('حُفظت إعدادات التهنئة'); await congPlanTab(el, o); o.onSave?.(); } catch (e) { toast('لم تُحفظ: ' + e.message, true); sv.disabled = false; } };
  }

  // بطاقة تهنئة بيد المشرف: معاينة وتعديل، ثم تنزيل أو إصدار إلى صفحة الطالب
  function congForm(D, g, done, sid) {
    const A = window.App, S = D.students.filter(s => !s.is_archived && (s.assign || s.status === 'graduated')), d0 = g ? congData(g) : null, opt = s => `${s.name} (${s.plan !== '—' ? s.plan : 'خاتم'})`;
    A.drawer(g ? 'تعديل بطاقة التهنئة' : 'بطاقة تهنئة لطالب', `<div class="stack ct">${g ? '' : `<label>الطالب<input type="text" id="cgS" list="cgL" placeholder="اكتب اسم الطالب واختره" autocomplete="off"><datalist id="cgL">${S.map(s => `<option value="${esc(opt(s))}"></option>`).join('')}</datalist></label><label>المناسبة<select id="cgO"><option value="graduate">ختم مجلد أو برنامج</option><option value="stage">اجتياز مرحلة</option><option value="other">مناسبة أخرى</option></select></label>`}
      <div class="ct-doc ct-tall" id="cgD"></div><label>الاسم في البطاقة<input type="text" id="cgN" maxlength="120" value="${esc(g?.name || '')}"></label><div class="ct-g"><label>السطر قبل الإنجاز<input type="text" id="cgA" maxlength="80" value="${esc((d0?.lead ?? LEAD.graduate).replace('{ه}', d0?.gender === 'f' ? 'ها' : 'ه'))}"></label><label>سطر الإنجاز<input type="text" id="cgB" maxlength="120" value="${esc(d0?.ach || '')}"></label><label>التاريخ<input type="date" id="cgT" value="${d0?.date || todayM()}"></label><label>صيغة النص<select id="cgG"><option value="m">للطالب</option><option value="f"${d0?.gender === 'f' ? ' selected' : ''}>للطالبة</option></select></label></div>
      <label>نص التهنئة<textarea id="cgM" rows="3" maxlength="400" placeholder="${esc(CX.wish)}">${esc(g?.data.custom ? g.msg : '')}</textarea><span class="hint">اتركه فارغًا ليبقى النص المعتمد.</span></label><div class="ct-bar"><button type="button" class="btn" id="cgGo">${g ? 'حفظ التعديل' : 'إصدار إلى صفحة الطالب'}</button><button type="button" class="btn ghost" id="cgP">تنزيل الصورة</button></div><p class="hint">التنزيل لا يُصدر شيئًا للطالب ولا ينشر البطاقة في أي مكان.</p></div>`, m => {
      let s = g ? D.studentById[g.student_id] : null; const v = q => $(q, m).value.trim(), gen = () => v('#cgG') === 'f' ? 'ها' : 'ه';
      const data = () => ({ name: v('#cgN') || '—', title: s?.planObj?.name || g?.title || '', occ: v('#cgB'), lead: v('#cgA'), ach: v('#cgB') || '—', date: v('#cgT') || todayM(), done_on: v('#cgT') || todayM(), issued_on: todayM(), gender: v('#cgG'), custom: !!v('#cgM'), msg: v('#cgM') || (v('#cgG') === 'f' ? CX.wish_f : CX.wish) }), tpl = () => tplOf('cong', g ? g.plan_id : s?.assign?.plan_id);
      let t; const paint = async () => { try { const c = await draw('cong', data(), await tpl(), 720); $('#cgD', m)?.replaceChildren(c); } catch (e) { const b = $('#cgD', m); if (b) b.innerHTML = `<div class="error">${esc(e.message)}</div>`; } };
      const pick = x => { s = x; $('#cgN', m).value = s.name; $('#cgG', m).value = s.gender === 'أنثى' || s.gender === 'امرأة' ? 'f' : 'm'; fill(); }, fill = () => { const k = $('#cgO', m).value; $('#cgA', m).value = LEAD[k].replace('{ه}', gen()); $('#cgB', m).value = k === 'graduate' ? bare(s?.planObj?.name) : ''; };
      if (!g) { $('#cgS', m).onchange = $('#cgS', m).oninput = e => { const x = S.find(z => opt(z) === e.target.value); if (x && x !== s) pick(x); }; $('#cgO', m).onchange = fill; $('#cgG', m).onchange = () => { const a = $('#cgA', m); a.value = a.value.replace(/^(على (?:ختم|اجتياز|بلوغ))(?:ها|ه)(?= |$)/, '$1' + gen()); }; if (sid) { const x = S.find(z => z.id === sid); if (x) { $('#cgS', m).value = opt(x); pick(x); } } }
      paint(); m.addEventListener('input', () => { clearTimeout(t); t = setTimeout(paint, 250); }); m.addEventListener('change', () => { clearTimeout(t); t = setTimeout(paint, 60); });
      const ok = () => (!g && !s) ? 'اختر الطالب من القائمة' : !v('#cgN') ? 'اكتب اسم الطالب' : !v('#cgB') ? 'اكتب سطر الإنجاز' : '';
      $('#cgP', m).onclick = async () => { if (ok()) return toast(ok(), true); try { save(await blobOf(await draw('cong', data(), await tpl(), 1080), 'image/png'), `تهنئة ${v('#cgN')}.png`); } catch (e) { toast(e.message, true); } };
      $('#cgGo', m).onclick = async e => { if (ok()) return toast(ok(), true); e.target.disabled = true; const x = await db().rpc('congrat_save', { p_id: g?.id || null, p_student: s?.id || null, p_name: v('#cgN'), p_data: { lead: v('#cgA'), ach: v('#cgB'), date: v('#cgT'), gender: v('#cgG'), msg: v('#cgM') } });
        if (x.error) { e.target.disabled = false; return toast(x.error.message, true); } A.closeDrawer(); toast(g ? 'حُفظ التعديل' : 'صدرت البطاقة إلى صفحة الطالب'); done?.(); }; });
  }

  // ============ قسم الإدارة ============
  // قسمان مستقلان: «الشهادات» (kind = cert) و«التهاني» (kind = cong)
  const TABS = { cert: [['queue', 'بانتظار الموافقة'], ['log', 'سجل الشهادات'], ['plans', 'معايير الخطط'], ['design', 'تصميم الشهادة']], cong: [['cong', 'سجل التهاني'], ['cplans', 'التهاني التلقائية'], ['design', 'تصميم التهنئة']] };
  const LAST = { cert: 'queue', cong: 'cong' };
  async function admin(el, o) { // o = { kind, D, head, canEdit, refresh }
    const KIND = o.kind || 'cert';
    css(); const A = window.App, D = o.D; el.innerHTML = `${o.head}<div class="seg ct-tabs" role="tablist">${TABS[KIND].map(([k, l]) => `<button type="button" role="tab" data-t="${k}">${l}</button>`).join('')}</div><div id="ctB"></div>`;
    const box = $('#ctB', el), go = async t => { LAST[KIND] = t; $$('[data-t]', el).forEach(b => { b.setAttribute('aria-pressed', b.dataset.t === t); b.setAttribute('aria-selected', b.dataset.t === t); }); const h = document.createElement('div'); h.innerHTML = '<div class="loading">جارٍ التحميل…</div>'; box.replaceChildren(h); try { await V[t](h); } catch (e) { h.innerHTML = `<div class="error">${esc(e.message)}</div>`; } };
    $$('[data-t]', el).forEach(b => b.onclick = () => go(b.dataset.t));
    const pn = id => D.planById[id]?.name || '—', reload = async () => { await o.refresh?.(); await go(LAST[KIND]); };
    const V = {
      async queue(h) {
        const [Q, pc] = await Promise.all([db().rpc('cert_queue').then(must), db().from('plan_cert').select('plan_id, enabled, mode').then(must)]), on = pc.filter(p => p.enabled);
        Q.sort((a, b) => b.ok - a.ok || (a.done_on || '') .localeCompare(b.done_on || ''));
        h.innerHTML = !on.length ? '<section class="card"><b>لم تُفعَّل الشهادات في أي خطة بعد</b><p>افتح «معايير الخطط»، واختر الخطة، ثم شغّل الإصدار وحدد معاييرها واحفظ.</p><div><button type="button" class="btn" id="ctGo">معايير الخطط</button></div></section>'
          : Q.length ? `<section class="card"><div class="ct-scroll"><table><thead><tr><th>الطالب</th><th>الخطة</th><th>أتم المقرر</th><th>المعايير</th><th></th></tr></thead><tbody>${Q.map((r, i) => `<tr><td><b>${esc(r.name)}</b>${r.dup ? `<br><span class="pill warn">له شهادة سابقة في الخطة ${esc(r.dup)}</span>` : ''}</td><td>${esc(pn(r.plan_id))}</td><td>${r.done_on ? hijTxt(r.done_on) : '—'}</td><td>${r.ok ? '<span class="pill ok">استوفى الكل</span>' : r.items.filter(x => !x.ok).map(x => `<div class="ct-bad">ينقصه: ${CN[x.k]} (${esc(itemTxt(x))})</div>`).join('')}</td><td>${o.canEdit ? `<button type="button" class="btn${r.ok ? '' : ' ghost'}" data-i="${i}">${r.ok ? 'مراجعة وإصدار' : 'منح باستثناء'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section>`
          : `<section class="card"><b>لا أحد بانتظار الموافقة الآن</b><p class="hint">يظهر هنا كل طالب أتم مقرر خطته، ومعه ما استوفاه وما ينقصه. الإصدار مفعّل في: ${on.map(p => esc(pn(p.plan_id))).join('، ')}.</p></section>`;
        const g = $('#ctGo', h); if (g) g.onclick = () => go('plans'); $$('[data-i]', h).forEach(b => b.onclick = () => form(Q[b.dataset.i]));
      },
      async log(h) {
        const L = await A.fetchAll(() => db().from('certificates').select('*').order('issued_at', { ascending: false }).order('id')); let q = '', st = '';
        const cur = await db().from('cert_templates').select('plan_id, updated_at').eq('kind', 'cert').then(must);
        h.innerHTML = `<section class="card"><div class="ct-bar"><input type="search" id="ctQ" placeholder="ابحث بالاسم أو رقم الشهادة" aria-label="بحث"><select id="ctS" aria-label="الحالة"><option value="">كل الحالات</option><option value="valid">صالحة</option><option value="revoked">ملغاة</option></select>${o.canEdit && L.some(c => c.status === 'valid') && cur.length ? '<button type="button" class="btn ghost" id="ctAll">تطبيق التصميم الحالي على ما سبق</button>' : ''}</div><div id="ctL"></div></section>`;
        const paint = () => { const R = L.filter(c => (!st || c.status === st) && (!q || (A.norm ? A.norm(c.name + ' ' + c.no) : c.name + ' ' + c.no).includes(A.norm ? A.norm(q) : q))); $('#ctL', h).innerHTML = R.length ? `<div class="ct-scroll"><table><thead><tr><th>الرقم</th><th>الاسم</th><th>البرنامج</th><th>الإصدار</th><th>الحالة</th><th></th></tr></thead><tbody>${R.map(c => `<tr><td dir="ltr">${esc(c.no)}</td><td><b>${esc(c.name)}</b>${c.exception ? `<br><span class="hint">باستثناء: ${esc(c.exception)}</span>` : ''}</td><td>${esc(c.title)}</td><td>${hijTxt(dayOf(c.issued_at))}<br><span class="hint">${c.auto ? 'تلقائيًا' : esc(D.userById?.[c.issued_by]?.name || 'الإدارة')}</span></td><td>${c.status === 'valid' ? '<span class="pill ok">صالحة</span>' : `<span class="pill bad">ملغاة</span><br><span class="hint">${esc(c.revoke_reason)}</span>`}</td><td class="ct-act">${c.status === 'valid' ? `<button type="button" class="btn ghost" data-w="${c.id}">عرض</button>${o.canEdit ? `<button type="button" class="btn ghost" data-e="${c.id}">تعديل</button><button type="button" class="btn ghost ct-bad" data-r="${c.id}">إلغاء</button>` : ''}` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hint">لا توجد شهادات.</p>';
          const by = id => L.find(c => c.id === id); $$('[data-w]', h).forEach(b => b.onclick = () => openCert(by(b.dataset.w))); $$('[data-e]', h).forEach(b => b.onclick = () => form(null, by(b.dataset.e))); $$('[data-r]', h).forEach(b => b.onclick = () => revoke(by(b.dataset.r))); };
        $('#ctQ', h).oninput = e => { q = e.target.value.trim(); paint(); }; $('#ctS', h).onchange = e => { st = e.target.value; paint(); }; paint();
        const all = $('#ctAll', h); if (all) all.onclick = async () => { const V2 = L.filter(c => c.status === 'valid'); if (!await A.confirmBox(`سيتغير شكل ${V2.length} من الشهادات الصادرة إلى التصميم الحالي. البيانات والأرقام لا تتغير.`, 'تطبيق', false)) return; let bad = 0; for (const c of V2) { const r = await db().rpc('cert_update', { p_id: c.id, p_retemplate: true }); if (r.error) bad++; } toast(bad ? `تعذّر تطبيقه على ${bad}` : 'طُبّق التصميم على كل الشهادات الصالحة', !!bad); go('log'); };
      },
      async cong(h) {
        const L = must(await db().from('congrats').select('*').eq('hidden', false).order('created_at', { ascending: false }).limit(300));
        h.innerHTML = `<section class="card"><div class="ct-bar">${o.canEdit ? '<button type="button" class="btn" id="cgNew">بطاقة تهنئة لطالب</button>' : ''}<span class="hint">${L.length ? `أحدث ${L.length} بطاقة.` : 'لم تصدر بطاقات بعد. تشغّل الإرسال التلقائي من «التهاني التلقائية».'}</span></div>${L.length ? `<div class="ct-scroll"><table><thead><tr><th>الطالب</th><th>المناسبة</th><th>الخطة</th><th>التاريخ</th><th>رآها</th><th></th></tr></thead><tbody>${L.map((g, i) => `<tr><td><b>${esc(g.name)}</b></td><td>${esc(congT(g))}</td><td>${esc(g.title)}</td><td>${hijTxt(g.data.date || dayOf(g.created_at))}</td><td>${g.seen_at ? 'نعم' : 'لا'}</td><td class="ct-act"><button type="button" class="btn ghost" data-i="${i}">عرض</button>${o.canEdit ? `<button type="button" class="btn ghost" data-ge="${i}">تعديل</button><button type="button" class="btn ghost ct-bad" data-gx="${i}">سحب</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
        $$('[data-i]', h).forEach(b => b.onclick = () => openCong(L[b.dataset.i])); const n = $('#cgNew', h); if (n) n.onclick = () => congForm(D, null, () => go('cong')); $$('[data-ge]', h).forEach(b => b.onclick = () => congForm(D, L[b.dataset.ge], () => go('cong')));
        $$('[data-gx]', h).forEach(b => b.onclick = async () => { const g = L[b.dataset.gx]; if (!await A.confirmBox(`تُسحب بطاقة «${g.name}» من صفحة الطالب، ولا تصدر له مرة أخرى للمناسبة نفسها.`, 'سحب البطاقة', true)) return; const x = await db().rpc('congrat_hide', { p_id: g.id }); toast(x.error ? x.error.message : 'سُحبت البطاقة', !!x.error); go('cong'); });
      },
      async cplans(h) {
        const L = D.plans.filter(p => p.status === 'active'), pc = Object.fromEntries((await db().from('plan_cert').select('plan_id, enabled, congrats').then(must)).map(x => [x.plan_id, x])); if (!L.some(p => p.id === V.pid)) V.pid = L[0]?.id;
        if (!L.length) { h.innerHTML = '<p class="hint">لا توجد خطط مفعّلة.</p>'; return; }
        // ما يعمل فعلًا الآن: تهنئة الختم لا تصدر ما دام إصدار الشهادات مطفأ
        const n = p => OCC.filter(([k]) => pc[p.id]?.congrats?.[k]?.on && (k !== 'graduate' || pc[p.id].enabled)).length;
        h.innerHTML = `<label class="ct-pick">الخطة<select id="ctP">${L.map(p => `<option value="${p.id}"${p.id === V.pid ? ' selected' : ''}>${esc(p.name)} (${n(p) ? 'تعمل: ' + n(p) : 'لا شيء يعمل'})</option>`).join('')}</select></label><div id="ctPB"></div>`;
        const show = () => congPlanTab($('#ctPB', h), { plan: D.planById[V.pid], canEdit: o.canEdit, onSave: () => go('cplans') }).catch(e => { $('#ctPB', h).innerHTML = `<div class="error">${esc(e.message)}</div>`; });
        $('#ctP', h).onchange = e => { V.pid = e.target.value; show(); }; show();
      },
      async plans(h) {
        const L = D.plans.filter(p => p.status === 'active'), pc = Object.fromEntries((await db().from('plan_cert').select('plan_id, enabled, mode').then(must)).map(x => [x.plan_id, x])); if (!L.some(p => p.id === V.pid)) V.pid = L[0]?.id;
        if (!L.length) { h.innerHTML = '<p class="hint">لا توجد خطط مفعّلة.</p>'; return; }
        h.innerHTML = `<label class="ct-pick">الخطة<select id="ctP">${L.map(p => `<option value="${p.id}"${p.id === V.pid ? ' selected' : ''}>${esc(p.name)} (${pc[p.id]?.enabled ? (pc[p.id].mode === 'auto' ? 'مفعّل تلقائيًا' : 'مفعّل بالموافقة') : 'مطفأ'})</option>`).join('')}</select></label><div id="ctPB"></div>`;
        const show = () => planTab($('#ctPB', h), { plan: D.planById[V.pid], plans: D.plans, canEdit: o.canEdit, onSave: () => { o.refresh?.(); go('plans'); } }).catch(e => { $('#ctPB', h).innerHTML = `<div class="error">${esc(e.message)}</div>`; }); $('#ctP', h).onchange = e => { V.pid = e.target.value; show(); }; await show();
      },
      design: h => designer(h, { kind: KIND, D, canEdit: o.canEdit })
    };
    // الإصدار (من القائمة) أو التعديل (لشهادة صدرت)
    async function form(r, c) {
      const pr = c ? (await db().from('certificate_private').select('*').eq('certificate_id', c.id).maybeSingle()).data : r.ident && { id_label: r.ident.label, id_number: r.ident.number }, plan = c ? c.plan_id : r.plan_id, tpl = c ? c.tpl : await tplOf('cert', plan);
      const pcf = c ? null : must(await db().from('plan_cert').select('title, grades, grade_on, grade_basis').eq('plan_id', plan).single()), v = c ? c.data : r.vals, gr = c ? c.data.grade : gradeOf(pcf, v), hasG = c ? !!gr : pcf.grade_on;
      const canId = c ? !!pr : !!r.ident;
      A.drawer(c ? 'تعديل الشهادة' : r.ok ? 'مراجعة وإصدار' : 'منح باستثناء', `<div class="stack ct">
        ${r?.dup ? `<div class="hintbox">لهذا الطالب شهادة صالحة في الخطة نفسها برقم <span dir="ltr">${esc(r.dup)}</span>.</div>` : ''}<div class="ct-doc" id="cfDoc"></div>
        <label>الاسم في الشهادة<input type="text" id="cfN" maxlength="120" value="${esc(c ? c.name : r.name)}"></label>
        <div class="ct-g">${canId ? `<label>نوع الإثبات<select id="cfL">${[...new Set([...IDL, pr.id_label || 'رقم الهوية'])].map(l => `<option${l === (pr.id_label || 'رقم الهوية') ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value="*">غير ذلك (اكتبه)</option></select><input type="text" id="cfLx" maxlength="40" placeholder="مثال: رقم رخصة القيادة" aria-label="نوع الإثبات كما يُكتب" hidden>${c ? '' : '<span class="hint">مأخوذ مما سجّله الطالب، وتستطيع تغييره.</span>'}</label><label>رقم الإثبات<input type="text" id="cfI" dir="ltr" maxlength="40" value="${esc(pr.id_number || '')}">${pr.id_number ? '' : '<span class="hint">غير مسجّل، فلا يُكتب في الشهادة.</span>'}</label>` : ''}
        ${hasG ? `<label>التقدير<input type="text" id="cfG" maxlength="30" value="${esc(gr || '')}">${c ? '' : `<span class="hint">بحسب ${BASIS.find(b => b[0] === pcf.grade_basis)[1]}: ${v[pcf.grade_basis] == null ? '—' : num(v[pcf.grade_basis]) + '٪'}</span>`}</label>` : ''}<label>صيغة النص<select id="cfS"><option value="m">للطالب</option><option value="f"${(c ? c.data.gender : r.gender) === 'f' ? ' selected' : ''}>للطالبة</option></select></label></div>
        ${c ? '<label class="ct-main"><input type="checkbox" class="ct-sw" id="cfT"><span><b>تطبيق التصميم الحالي</b><span class="hint">الشهادة تحتفظ بالتصميم الذي صدرت به ما لم تشغّل هذا.</span></span></label>'
          : `${r.items.map(i => `<div class="${i.ok ? 'ct-ok' : 'ct-bad'}">${i.ok ? '✓' : '✕'} ${CN[i.k]}: ${esc(itemTxt(i))}</div>`).join('')}${r.ok ? '' : '<label>سبب الاستثناء<textarea id="cfE" rows="2" maxlength="500"></textarea><span class="hint">يُحفظ في السجل، ولا يظهر في الشهادة.</span></label>'}<p class="hint">بعد الإصدار تنتهي خطة الطالب ويصير «خاتمًا»، وتصله الشهادة وإشعار بها.</p>`}
        <div class="ct-bar"><button type="button" class="btn" id="cfGo">${c ? 'حفظ التعديل' : 'اعتماد وإصدار'}</button></div></div>`, m => {
        const idl = () => { const s = $('#cfL', m).value; return s === '*' ? $('#cfLx', m).value.trim() || 'رقم الهوية' : s; };
        if (canId) $('#cfL', m).onchange = () => { const x = $('#cfLx', m); x.hidden = $('#cfL', m).value !== '*'; if (!x.hidden) x.focus(); };
        const data = () => ({ ...SAMPLE(), ...v, gender: $('#cfS', m).value, grade: $('#cfG', m)?.value.trim() || '', name: $('#cfN', m).value.trim() || '—', title: c ? c.title : pcf.title || pn(plan), no: c?.no || 'HFZ-0000-0000', code: c?.code || 'SAMPLE', done_on: (c || r).done_on || todayM(), issued_on: c ? dayOf(c.issued_at) : todayM(), id_label: canId ? idl() : null, id_number: canId ? $('#cfI', m).value.trim() : null, teacher: c ? c.data.teacher : D.studentById[r.student_id]?.teacher });
        let t; const paint = async () => { try { const cv = await draw('cert', data(), $('#cfT', m)?.checked ? await tplOf('cert', plan) : tpl, 1123); $('#cfDoc', m).replaceChildren(cv); } catch (e) { $('#cfDoc', m).innerHTML = `<div class="error">${esc(e.message)}</div>`; } }; paint(); m.oninput = () => { clearTimeout(t); t = setTimeout(paint, 250); };
        $('#cfGo', m).onclick = async e => { const b = e.target, over = { ...(hasG ? { grade: $('#cfG', m).value.trim() } : {}), gender: $('#cfS', m).value, ...(canId ? { id_label: idl(), id_number: $('#cfI', m).value.trim() } : {}) }, ex = $('#cfE', m)?.value.trim(); if (r && !r.ok && !ex) return toast('اكتب سبب الاستثناء', true); b.disabled = true;
          const x = c ? await db().rpc('cert_update', { p_id: c.id, p_name: $('#cfN', m).value.trim(), p_retemplate: $('#cfT', m).checked, p_over: over }) : await db().rpc('cert_issue', { p_student: r.student_id, p_name: $('#cfN', m).value.trim(), p_exception: ex || null, p_over: over });
          if (x.error) { b.disabled = false; return toast(x.error.message, true); } A.closeDrawer(); toast(c ? 'حُفظ التعديل' : 'صدرت الشهادة، وصار الطالب خاتمًا'); if (!c) LAST.cert = 'log'; reload(); }; });
    }
    async function revoke(c) {
      const can = (await db().from('students').select('status').eq('id', c.student_id).maybeSingle()).data?.status === 'graduated';
      A.drawer('إلغاء الشهادة', `<div class="stack ct"><p>تُلغى شهادة <b>${esc(c.name)}</b> رقم <span dir="ltr">${esc(c.no)}</span>، ويظهر لمن يتحقق منها أنها ملغاة. يبقى سجلها محفوظًا.</p><label>سبب الإلغاء<textarea id="rvR" rows="2" maxlength="500"></textarea></label>
        ${can ? '<label class="ct-main"><input type="checkbox" class="ct-sw" id="rvB" checked><span><b>إعادة الطالب إلى خطته</b><span class="hint">يرجع منتظمًا من حيث وقف، وإلى فترته إن بقي فيها مقعد. الأيام بين الختم والعودة لا تُحسب عليه.</span></span></label>' : ''}<div><button type="button" class="btn danger" id="rvGo">إلغاء الشهادة</button></div></div>`, m => { $('#rvGo', m).onclick = async e => { const t = $('#rvR', m).value.trim(); if (!t) return toast('اكتب سبب الإلغاء', true); e.target.disabled = true; const x = await db().rpc('cert_revoke', { p_id: c.id, p_reason: t, p_back: !!$('#rvB', m)?.checked }); if (x.error) { e.target.disabled = false; return toast(x.error.message, true); } A.closeDrawer(); toast('أُلغيت الشهادة'); reload(); }; });
    }
    await go(LAST[KIND]);
  }

  // ============ التصاميم ============
  const FD = { name: 'اسم الطالب', plan: 'اسم الخطة', grade: 'التقدير', hij: 'تاريخ الختم هجري', greg: 'تاريخ الختم ميلادي', ihij: 'تاريخ الإصدار هجري', igreg: 'تاريخ الإصدار ميلادي', dabt: 'نسبة الضبط', il: 'نسبة الانضباط', ex: 'متوسط الاختبارات', teacher: 'اسم المعلم', idt: 'نوع الإثبات', id: 'رقم الإثبات', no: 'رقم الشهادة', qr: 'باركود التحقق', key: 'رمز التحقق', occ: 'المناسبة', msg: 'نص التهنئة' };
  const ONLY = { cert: ['idt', 'id', 'no', 'qr', 'ihij', 'igreg'], cong: ['occ', 'msg'] };
  async function shrink(file, max, type) { // تصغير الصورة قبل رفعها
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('الصورة بصيغة PNG أو JPG أو WebP فقط'); const u = URL.createObjectURL(file); let im; try { im = await loadImg(u); } catch (e) { throw new Error('تعذّر فتح الصورة'); }
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s); const x = c.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height);
    return { blob: await blobOf(c, type, .93), ratio: c.width / c.height };
  }
  const put = async (bucket, name, blob) => { must(await db().storage.from(bucket).upload(name, blob, { contentType: blob.type, upsert: false })); return name; };
  // نصوص النموذج المعتمد التي تُحرَّر بالضغط عليها، وما يتغير فيها وحده لكل طالب
  const EL = { cert: { intro: 'السطر الأول', name: 'اسم الطالب', id: 'نوع الإثبات ورقمه', program: 'سطر الختم', terms: 'سطر النسب', advice: 'الوصية', no: 'رقم الشهادة', date: 'تاريخ الإصدار', a: 'التوقيع الأول', b: 'التوقيع الثاني' }, cong: { line: 'السطر الأول', name: 'اسم الطالب', lead: 'سطر المناسبة', ach: 'الإنجاز', date: 'التاريخ', wish: 'نص التهنئة', hadith: 'الحديث' } };
  const EDT = { cert: ['intro', 'program', 'terms', 'advice'], cong: ['line', 'wish', 'hadith'] };
  const NOTE = { name: 'تكتب المنصة اسم كل طالب تلقائيًا.', id: 'يُؤخذ من ملف كل طالب: هوية أو إقامة أو جواز سفر أو غيرها. ومن لا رقم له لا يُكتب له شيء.', no: 'رقم يتولد لكل شهادة.', date: 'يُكتب تلقائيًا.', lead: 'يتغير بحسب المناسبة، ونصه في «التهاني التلقائية».', ach: 'يتغير بحسب المناسبة، ونصه في «التهاني التلقائية».' };
  const AUTO = { 'البرنامج': 'اسم الخطة', 'الانضباط': 'نسبة الانضباط', 'الالتزام': 'نسبة الانضباط', 'الاختبارات': 'نسبة الاختبارات', 'الضبط': 'نسبة الضبط', 'التقدير': 'التقدير', 'الاسم': 'اسم الطالب', 'الطالب': 'الطالب / الطالبة', 'ختم': 'ختم / ختمت', 'ه': 'ـه / ـها' };
  const PUT = { cert: ['البرنامج', 'الانضباط', 'الاختبارات', 'الضبط', 'التقدير', 'الطالب', 'ختم'], cong: ['الاسم', 'الطالب', 'ه'] };
  async function designer(el, o) {
    const [all, GP] = await Promise.all([db().from('cert_templates').select('*').then(must), db().from('plan_cert').select('plan_id, title, grade_on, grades').then(must)]), dis = o.canEdit === false ? ' disabled' : '';
    const kind = o.kind || 'cert', DEF = kind === 'cert' ? TX : CX, U = kind === 'cert' ? 1123 : 1080; let plan = '', idv = IDL[0], pg = 'm', T, sel = null, files = {}, urls = {}, dirty = false, hist = [], last = '', tag = '', tagAt = 0, boxes = [];
    const own = () => all.find(t => t.kind === kind && (t.plan_id || '') === plan), glob = () => all.find(t => t.kind === kind && !t.plan_id);
    const load = () => { const s = own() || glob(); T = structuredClone(s ? { mode: s.mode, img_url: s.img_url, ratio: +s.ratio, fields: s.fields, opts: s.opts || {} } : { mode: 'def', img_url: null, ratio: kind === 'cert' ? 1.414 : .5625, fields: [], opts: {} }); sel = null; files = {}; urls = {}; dirty = false; hist = []; last = JSON.stringify(T); };
    el.innerHTML = `<div class="ct"><div class="ct-bar"><label class="ct-pick">يُطبَّق على<select id="dsP"><option value="">كل الخطط</option>${o.D.plans.filter(p => p.status === 'active').map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      <div class="ds-seg" role="group" aria-label="المعاينة"><button type="button" data-pg="m" aria-pressed="true">معاينة لطالب</button><button type="button" data-pg="f" aria-pressed="false">لطالبة</button></div>${dis ? '' : '<button type="button" class="btn ghost" id="dsUn" disabled>تراجع</button><span id="dsB"></span><span class="hint" id="dsD" role="status"></span>'}</div>
      ${dis ? '' : `<p class="ds-tip">اضغط على أي نص في ${kind === 'cert' ? 'الشهادة' : 'التهنئة'} لتعديله وتكبيره وتصغيره وتعريضه، واسحبه لتغيير مكانه.</p>`}
      <div class="ct-two ds"><div class="ds-l"><div class="ct-doc" id="dsDoc"></div><p class="hint" id="dsH">الأسماء والأرقام هنا للعرض فقط.</p></div><div class="ds-r"><div class="ds-pop" id="dsPop" role="group" aria-label="تعديل النص" hidden></div><section class="card" id="dsS"></section></div></div></div>`;
    const doc = $('#dsDoc', el), side = $('#dsS', el), popE = $('#dsPop', el), un = $('#dsUn', el); let seq = 0, tm;
    const names = () => EL[kind], nameOf = k => T.mode === 'up' ? (T.fields[k]?.k === 'txt' ? 'نص كتبته' : FD[T.fields[k]?.k]) : names()[k];
    const smp = () => { const g = GP.find(x => x.plan_id === plan), S = SAMPLE(); return { ...S, id_label: idv, gender: pg, ...(pg === 'f' ? { name: 'فاطمة بنت محمد بن علي الأحمد', msg: CX.wish_f } : {}), ...(plan ? { title: g?.title || o.D.plans.find(p => p.id === plan)?.name || S.title } : {}), grade: T.mode === 'up' ? 'ممتاز' : g?.grade_on ? [...g.grades].sort((a, b) => b.min - a.min)[0]?.name || '' : '' }; };
    const paint = async () => { const my = ++seq; try { let tpl = T; if (kind === 'cert' && T.mode === 'def' && (Object.keys(files).length || T.opts._re)) { const im = {}; for (const k of ['a', 'b', 'stamp']) im[k] = files[k] ? await loadImg(urls[k]) : T.opts[k] ? await privImg(T.opts[k]) : null; tpl = { ...T, opts: { ...T.opts, _strip: await drawStrip(T.opts, im) } }; }
        const c = await draw(kind, smp(), tpl, 1123); if (my !== seq) return; boxes = c._boxes.filter(Boolean); const w = document.createElement('div'); w.className = 'ds-w' + (kind === 'cong' ? ' sq' : ''); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'معاينة التصميم'); w.append(c);
        if (!dis) boxes.forEach(b => { const e = document.createElement('button'); e.type = 'button'; e.className = 'ds-f' + (sel === b.k ? ' sel' : ''); e.dataset.f = b.k; e.setAttribute('aria-label', 'تعديل: ' + nameOf(b.k)); e.title = nameOf(b.k); e.style.cssText = `left:${b.X / c.width * 100}%;top:${b.Y / c.height * 100}%;width:${b.w / c.width * 100 + 1.2}%;height:${b.h / c.height * 100}%`; w.append(e); wire(e, b, c); });
        const foc = doc.contains(document.activeElement) ? document.activeElement.dataset.f : null; doc.replaceChildren(w); if (foc != null) $(`[data-f="${foc}"]`, doc)?.focus({ preventScroll: true }); note(); } catch (e) { if (my === seq) doc.innerHTML = `<div class="error">${esc(e.message)}</div>`; } };
    const later = () => { clearTimeout(tm); tm = setTimeout(paint, 140); };
    // كل تغيير يُحفظ ما قبله للتراجع. التغييرات المتتابعة على الشيء نفسه خطوة واحدة
    const ch = g => { const now = JSON.stringify(T); if (now !== last) { if (g !== tag || !g || Date.now() - tagAt > 1200) { hist.push(last); if (hist.length > 60) hist.shift(); } last = now; tag = g; tagAt = Date.now(); } dirty = true; if (un) un.disabled = !hist.length; const x = $('#dsD', el); if (x) x.textContent = 'تغييرات غير محفوظة'; };
    if (un) un.onclick = () => { if (!hist.length) return; last = hist.pop(); T = JSON.parse(last); tag = ''; un.disabled = !hist.length; if (T.mode === 'up' && !T.fields[sel]) sel = null; panel(); pop(); paint(); };
    $$('[data-pg]', el).forEach(b => b.onclick = () => setPg(b.dataset.pg)); const setPg = v => { pg = v; $$('.ct-bar [data-pg]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.pg === v)); pop(); paint(); };
    const S = (k = sel) => T.opts.st?.[k] || {}, setS = (p, v) => { if (T.mode === 'up') T.fields[sel][p] = v; else { const s = { ...S(), [p]: v }; T.opts.st = { ...T.opts.st, [sel]: s }; if (sel === 'a' || sel === 'b') T.opts._re = 1; } };
    const pick = k => { const fresh = sel !== k; sel = k; $$('[data-f]', doc).forEach(x => x.classList.toggle('sel', k != null && x.dataset.f === String(k))); if (fresh || popE.hidden) pop(); marks(); };
    const marks = () => $$('[data-el]', side).forEach(b => b.setAttribute('aria-pressed', b.dataset.el === String(sel)));
    const wire = (e, b, c) => { const k = b.k, up = T.mode === 'up', f = up ? T.fields[k] : null; let moved = false;
      e.onclick = () => { if (moved) { moved = false; return; } pick(k); };
      e.onpointerdown = d => { moved = false; if (b.fix || d.button || d.pointerType !== 'mouse' && sel !== k) return; e.setPointerCapture(d.pointerId); const r = doc.firstChild.getBoundingClientRect(), t0 = S(k), ox = up ? f.x : t0.x || 0, oy = up ? f.y : t0.y || 0, H = c.height / c.width * U;
        e.onpointermove = m => { const dx = m.clientX - d.clientX, dy = m.clientY - d.clientY; if (!moved && Math.hypot(dx, dy) < 4) return; if (!moved) { moved = true; popE.hidden = true; sel = k; } let px, py;
          if (up) { f.x = Math.max(3, Math.min(97, ox + dx / r.width * 100)); f.y = Math.max(3, Math.min(97, oy + dy / r.height * 100)); if (Math.abs(f.x - 50) < .8) f.x = 50; px = f.x; py = f.y; }
          else { const bx = b.X / c.width * U, by = b.Y / c.height * H; let nx = Math.max(-bx + U * .04, Math.min(U * .96 - bx, dx / r.width * U)) + ox, ny = Math.max(-by + H * .03, Math.min(H * .97 - by, dy / r.height * H)) + oy; if (Math.abs(nx) < 5) nx = 0; if (Math.abs(ny) < 4) ny = 0; T.opts.st = { ...T.opts.st, [k]: { ...t0, x: Math.round(nx), y: Math.round(ny) } }; px = (bx + nx - ox) / U * 100; py = (by + ny - oy) / H * 100; }
          e.style.left = px + '%'; e.style.top = py + '%'; };
        e.onpointerup = e.onpointercancel = () => { e.onpointermove = e.onpointerup = e.onpointercancel = null; if (moved) { ch(); paint().then(pop); marks(); setTimeout(() => moved = false); } }; };
      e.onkeydown = d => { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[d.key]; if (!m || b.fix) return; d.preventDefault(); sel = k; if (up) { f.x = Math.max(3, Math.min(97, f.x + m[0] * .5)); f.y = Math.max(3, Math.min(97, f.y + m[1] * .5)); } else T.opts.st = { ...T.opts.st, [k]: { ...S(k), x: (S(k).x || 0) + m[0] * 4, y: (S(k).y || 0) + m[1] * 4 } }; ch('mv' + k); paint(); }; };
    // ---- محرر النص: الكلمات التي تتغير لكل طالب تظهر بقيمتها داخل النص، ولا تُكتب بأقواس
    const chip = k => { const d = smp(), f = pg === 'f', v = { 'البرنامج': bare(d.title), 'التقدير': d.grade || 'التقدير', 'الاسم': d.name, 'الطالب': f ? 'الطالبة' : 'الطالب', 'ختم': f ? 'ختمت' : 'ختم', 'ه': f ? 'ها' : 'ه' }[k] ?? pct(d[NUMS[k]]); return `<span class="ds-ph" contenteditable="false" data-ph="${k}" title="${AUTO[k]}: يتغير وحده لكل طالب">${esc(v)}<button type="button" tabindex="-1" data-rm aria-label="إزالة ${AUTO[k]}">×</button></span>`; };
    const toHtml = s => s.split(/({[^{}]+})/).map(p => { const k = p.slice(1, -1); return /^{[^{}]+}$/.test(p) && AUTO[k] ? chip(k) : esc(p).replace(/\n/g, '<br>'); }).join('');
    const toTxt = n => [...n.childNodes].map(c => c.nodeType === 3 ? c.data : c.dataset?.ph ? `{${c.dataset.ph}}` : c.nodeName === 'BR' ? '\n' : c.nodeName === 'BUTTON' ? '' : '\n' + toTxt(c)).join('').replace(/[\u200b\u00a0]/g, m => m === '\u00a0' ? ' ' : '');
    const txKey = () => (sel === 'advice' || sel === 'wish') && pg === 'f' ? sel + '_f' : sel;
    const zNow = () => T.mode === 'up' ? T.fields[sel].z : Math.round((S().z || 1) * 100), zLim = () => T.mode === 'up' ? (T.fields[sel].k === 'qr' ? [4, 30, .5] : [1, 20, .1]) : [40, 250, 1];
    const zTxt = v => T.mode === 'up' ? Math.round(v * 10) / 10 : v + '\u200f٪';
    const note = () => { const n = $('#dsN0', popE), b = boxes.find(x => x.k === sel); if (n) n.textContent = b?.cap ? 'بلغ النص أقصى عرض متاح له هنا، فلا يكبر أكثر لهذا الاسم أو النص.' : b?.end > 578 && kind === 'cert' ? 'النص يقترب من التوقيعين. صغّره أو اسحبه إلى أعلى.' : ''; };
    const pop = () => {
      const up = T.mode === 'up', f = up ? T.fields[sel] : null; if (sel == null || dis || (up ? !f : !names()[sel])) { popE.hidden = true; popE.innerHTML = ''; return; }
      const s = up ? f : S(), qrF = f?.k === 'qr', ed = !up && EDT[kind].includes(sel), hid = !up && (sel === 'id' ? T.opts.show_id === false : !!s.h), O = T.opts, isName = sel === 'name', [mn, mx, stp] = zLim(), bNow = s.b ?? (up ? (f.f === 'ruqaa' ? 0 : 1) : ['no', 'date', 'ach', 'a', 'b'].includes(sel) && !(kind === 'cong' && sel === 'date') ? 1 : 0), long = up && (f.k === 'txt' || f.k === 'msg'), noF = ['no', 'date', 'a', 'b'].includes(sel) && !up;
      popE.innerHTML = `<div class="ds-hd"><b>${nameOf(sel)}</b><button type="button" class="ds-x" id="dpX" aria-label="إغلاق">×</button></div>
        ${hid ? '<p class="hint">هذا النص مخفي.</p><button type="button" class="btn" id="dpSh">إظهاره</button>' : `
        ${ed && txKey() !== sel || ['advice', 'wish'].includes(sel) && !up ? `<div class="ds-seg" role="group"><button type="button" data-g="m" aria-pressed="${pg === 'm'}">نص الطالب</button><button type="button" data-g="f" aria-pressed="${pg === 'f'}">نص الطالبة</button></div>` : ''}
        ${ed ? `<div class="ds-ed" id="dpE" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${nameOf(sel)}">${toHtml((O.tx?.[txKey()] || DEF[txKey()]))}</div><div class="ds-put"><span class="hint">أضف في موضع المؤشر:</span>${PUT[kind].map(k => `<button type="button" data-put="${k}">+ ${AUTO[k]}</button>`).join('')}</div>` : ''}
        ${f?.k === 'txt' ? `<textarea id="dpT" rows="2" aria-label="النص">${esc(f.t)}</textarea>` : ''}
        ${sel === 'a' || sel === 'b' ? (up ? '' : `<label>الاسم<input type="text" data-o="${sel}_name" maxlength="60" value="${esc(O[sel + '_name'] || '')}"></label><label>الصفة<input type="text" data-o="${sel}_role" maxlength="60" placeholder="${sel === 'a' ? 'رئيس مجلس الإدارة' : 'المدير التنفيذي'}" value="${esc(O[sel + '_role'] || '')}"></label><button type="button" class="btn ghost" data-im="${sel}">${files[sel] || O[sel] ? 'تغيير صورة التوقيع' : 'رفع صورة التوقيع'}</button>`) : ''}
        ${!up && NOTE[sel] && !(kind === 'cong' && sel === 'id') ? `<p class="hint">${NOTE[sel]}</p>` : ''}
        ${sel === 'id' || f?.k === 'idt' ? `<label>عاين بنوع<select id="dpI">${IDL.map(l => `<option${l === idv ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
        <div class="ds-z"><span>الحجم</span><button type="button" data-z="-1" aria-label="تصغير">−</button><input type="range" id="dpZ" min="${mn}" max="${mx}" step="${stp}" value="${zNow()}" aria-label="الحجم"><button type="button" data-z="1" aria-label="تكبير">+</button><output id="dpV">${zTxt(zNow())}</output></div>
        ${qrF ? '' : `<div class="ds-z"><span>العرض</span><div class="ds-seg" role="group" aria-label="عرض الخط">${['عادي', 'عريض', 'أعرض'].map((l, i) => `<button type="button" data-b="${i}" aria-pressed="${bNow === i}">${l}</button>`).join('')}</div></div>`}
        ${long ? `<div class="ds-z"><span>عرض السطر</span><input type="range" id="dpW" min="20" max="96" value="${f.w || 64}" aria-label="عرض السطر"></div>` : ''}
        <div class="ds-row">${qrF || noF ? '' : `<label>الخط<select id="dpF">${up ? '' : '<option value="">الأصلي</option>'}${[['ruqaa', 'رقعة'], ['amiri', 'نسخ'], ['plex', 'حديث']].map(([k, l]) => `<option value="${k}"${s.f === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`}<label>اللون<input type="color" id="dpC" value="${esc(s.c || (up ? '#0F2F33' : isName || sel === 'program' ? C.green : C.ink))}"></label>${up ? '<button type="button" class="btn ghost ct-bad" id="dpD">إزالة</button>' : `<button type="button" class="btn ghost" id="dpR">إرجاع الأصل</button>${isName || sel === 'a' || sel === 'b' ? '' : '<button type="button" class="btn ghost ct-bad" id="dpH">إخفاء</button>'}`}</div><p class="ds-warn" id="dsN0" role="status"></p>`}`;
      popE.hidden = false; note(); const q = s => $(s, popE); q('#dpX').onclick = () => { popE.hidden = true; pick0(); };
      const hide = v => { if (sel === 'id') T.opts.show_id = !v; else setS('h', v ? 1 : 0); ch(); panel(); paint().then(pop); }; if (q('#dpSh')) q('#dpSh').onclick = () => hide(false); if (q('#dpH')) q('#dpH').onclick = () => hide(true); if (hid) return;
      const setZ = v => { v = Math.max(mn, Math.min(mx, v)); setS('z', up ? +v.toFixed(2) : v / 100); q('#dpZ').value = v; q('#dpV').textContent = zTxt(v); ch('z' + sel); later(); };
      q('#dpZ').oninput = e => setZ(+e.target.value); $$('[data-z]', popE).forEach(b => b.onclick = () => { const v = zNow(), d = up ? Math.max(.1, v * .06) : 5; setZ(v + d * b.dataset.z); });
      $$('[data-b]', popE).forEach(b => b.onclick = () => { setS('b', +b.dataset.b); $$('[data-b]', popE).forEach(x => x.setAttribute('aria-pressed', x === b)); ch(); paint(); });
      if (q('#dpF')) q('#dpF').onchange = e => { setS('f', e.target.value); ch(); paint(); }; q('#dpC').oninput = e => { setS('c', e.target.value); ch('c' + sel); later(); }; if (q('#dpW')) q('#dpW').oninput = e => { f.w = +e.target.value; ch('w' + sel); later(); };
      if (q('#dpI')) q('#dpI').onchange = e => { idv = e.target.value; paint(); }; if (q('#dpT')) q('#dpT').oninput = e => { f.t = e.target.value; ch('t' + sel); later(); };
      if (q('#dpD')) q('#dpD').onclick = () => { T.fields.splice(sel, 1); sel = null; ch(); panel(); pop(); paint(); };
      if (q('#dpR')) q('#dpR').onclick = () => { const { [sel]: _, ...st } = T.opts.st || {}; T.opts.st = st; if (ed) T.opts.tx = { ...T.opts.tx, [txKey()]: '' }; if (sel === 'a' || sel === 'b') T.opts._re = 1; ch(); paint().then(pop); };
      $$('[data-g]', popE).forEach(b => b.onclick = () => setPg(b.dataset.g)); $$('[data-im]', popE).forEach(b => b.onclick = () => ask(b.dataset.im));
      $$('[data-o]', popE).forEach(i => i.oninput = () => { T.opts[i.dataset.o] = i.value.trim(); T.opts._re = 1; ch('o' + i.dataset.o); later(); });
      const E = q('#dpE'); if (E) { let rng = null; const key = txKey(), many = sel === 'advice' || sel === 'wish';
        const put = () => { let v = toTxt(E); v = (many ? v : v.replace(/\s*\n\s*/g, ' ')).trim(); T.opts.tx = { ...T.opts.tx, [key]: v === DEF[key] ? '' : v || ' ' }; ch('x' + key); later(); }, keep = () => { const s = getSelection(); if (s.rangeCount && E.contains(s.anchorNode)) rng = s.getRangeAt(0).cloneRange(); };
        E.oninput = () => { keep(); put(); }; E.onkeyup = E.onmouseup = E.onblur = keep; E.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); }; E.onkeydown = e => { if (e.key === 'Enter' && !many) e.preventDefault(); if (e.key === 'Escape') { popE.hidden = true; pick0(); } };
        E.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { const c = b.parentElement; rng = document.createRange(); rng.setStartBefore(c); rng.collapse(true); c.remove(); put(); } };
        $$('[data-put]', popE).forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => { const h = document.createElement('template'); h.innerHTML = chip(b.dataset.put); const n = h.content.firstChild; if (!rng || !E.contains(rng.startContainer)) { rng = document.createRange(); rng.selectNodeContents(E); rng.collapse(false); } rng.deleteContents(); const nx = rng.startContainer.nodeType === 3 ? rng.startContainer.data.slice(rng.startOffset) : rng.startContainer.childNodes[rng.startOffset]?.textContent || '', sp = document.createTextNode(/^[\s.،]/.test(nx) ? '\u200b' : ' '); rng.insertNode(sp); rng.insertNode(n); if (n.previousSibling?.textContent && !/\s$/.test(n.previousSibling.textContent)) n.before(' '); rng.setStartAfter(sp); rng.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(rng); put(); }; });
        if (innerWidth > 900) { E.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(E); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); keep(); } }
    };
    const pick0 = () => { sel = null; $$('.ds-f.sel', doc).forEach(x => x.classList.remove('sel')); marks(); };
    let want = 'img'; const ask = w => { want = w; $('#dsF', side).click(); };
    const panel = () => {
      const used = T.fields.map(x => x.k), L = kind === 'cert' ? 'الشهادة' : 'التهنئة', O = T.opts;
      side.innerHTML = `<h3>تصميم ${L}</h3>${plan && !own() ? '<p class="hint">تستخدم هذه الخطة التصميم العام. إن عدّلت وحفظت صار لها تصميم خاص.</p>' : ''}
        <label class="ct-opt"><input type="radio" name="dsM" value="def" ${T.mode === 'def' ? 'checked' : ''}${dis}><span><b>نموذج المنصة</b><span class="hint">${kind === 'cert' ? 'النموذج المعتمد للجمعية' : 'البطاقة المعتمدة للجمعية'}</span></span></label><label class="ct-opt"><input type="radio" name="dsM" value="up" ${T.mode === 'up' ? 'checked' : ''}${dis}><span><b>تصميم مرفوع</b><span class="hint">صورة PNG أو JPG، مكتوبة أو فارغة</span></span></label><input type="file" id="dsF" accept="image/png,image/jpeg,image/webp" hidden>
        ${T.mode === 'up' ? `<div><button type="button" class="btn ghost" id="dsU"${dis}>${T.img_url ? 'تغيير الصورة' : 'اختيار الصورة'}</button></div>${T.img_url ? `<h4>ماذا تكتب المنصة عليه؟</h4><div class="ct-chips">${Object.entries(FD).filter(([k]) => !ONLY[kind === 'cert' ? 'cong' : 'cert'].includes(k)).map(([k, l]) => `<button type="button" data-add="${k}" aria-pressed="${used.includes(k)}"${dis}>${used.includes(k) ? '✓ ' : '+ '}${l}</button>`).join('')}<button type="button" data-add="txt"${dis}>+ نص تكتبه أنت</button></div><p class="hint">اضغط على ما أضفته فوق التصميم لتعديله أو إزالته، واسحبه إلى مكانه.</p>` : ''}`
          : `<h4>النصوص</h4><div class="ct-chips">${Object.entries(names()).map(([k, l]) => `<button type="button" data-el="${k}" aria-pressed="${sel === k}"${dis}>${l}${(k === 'id' ? O.show_id === false : O.st?.[k]?.h) ? ' (مخفي)' : ''}</button>`).join('')}</div>
          ${kind === 'cert' ? `<h4>صور التوقيعين والختم</h4><div class="ct-chips">${[['a', 'التوقيع الأول'], ['b', 'التوقيع الثاني'], ['stamp', 'الختم']].map(([k, l]) => `<button type="button" data-im="${k}"${dis}>${files[k] || O[k] ? 'تغيير' : 'رفع'} ${l}</button>`).join('')}</div><span class="hint">PNG بخلفية شفافة. تُحفظ الصور في مخزن خاص لا يُفتح برابط عام.</span>
          <div class="ct-sel"><b>أقل نسبة تُكتب</b><div class="ct-mn">${MINS.map(([k, l]) => `<label>${l}<input type="number" min="0" max="100" data-mn="${k}" value="${O.min?.[k] ?? 80}"${dis}></label>`).join('')}</div><span class="hint">من كانت نسبته دونها يُكتب له السطر بلا رقم. ومن لم يجتز كل اختباراته لا تُذكر الاختبارات في شهادته.</span></div><p class="hint">التقدير يُضاف وحده بعد اسم الخطة إن فعّلته في معاييرها. ويسري التصميم على الشهادات الجديدة، وتبقى الصادرة كما هي.</p>`
          : `<h4>بيانات التواصل</h4><label>البريد<input type="email" dir="ltr" data-oc="email" maxlength="80" value="${esc(O.email || '')}"${dis}></label><label>الهاتف<input type="text" dir="ltr" data-oc="phone" maxlength="30" value="${esc(O.phone || '')}"${dis}></label><p class="hint">ولكل مناسبة نص خاص بها إن شئت، تكتبه في «التهاني التلقائية».</p>`}`}`;
      if (!dis) { $('#dsB', el).innerHTML = `<button type="button" class="btn" id="dsGo">حفظ التصميم</button>${plan && own() ? ' <button type="button" class="btn ghost" id="dsDel">الرجوع إلى التصميم العام</button>' : ''}`; $('#dsD', el).textContent = dirty ? 'تغييرات غير محفوظة' : ''; }
      const fi = $('#dsF', side);
      $$('[name=dsM]', side).forEach(r => r.onchange = () => { T.mode = r.value; sel = null; ch(); panel(); pop(); if (T.mode === 'def' || T.img_url) paint(); else ask('img'); });
      const u = $('#dsU', side); if (u) u.onclick = () => ask('img'); $$('[data-im]', side).forEach(b => b.onclick = () => ask(b.dataset.im));
      fi.onchange = async () => { const x = fi.files[0]; if (!x) return; try { if (want === 'img') { const r = await shrink(x, kind === 'cert' ? 3508 : 1920, 'image/jpeg'); if (r.blob.size > 5e6) throw new Error('الصورة كبيرة جدًا'); files.img = r.blob; T.img_url = URL.createObjectURL(r.blob); T.ratio = +r.ratio.toFixed(4); T.mode = 'up'; if (!T.fields.length) T.fields = [fld('name', 50, 50, 5, '#0A3B2C', 'ruqaa')]; } else { const r = await shrink(x, 1200, 'image/png'); files[want] = r.blob; urls[want] = URL.createObjectURL(r.blob); } ch(); panel(); paint().then(pop); } catch (e) { toast(e.message, true); } fi.value = ''; };
      $$('[data-el]', side).forEach(b => b.onclick = () => { pick(b.dataset.el); if (innerWidth <= 900) doc.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
      $$('[data-add]', side).forEach(b => b.onclick = () => { const k = b.dataset.add, i = used.indexOf(k); if (k !== 'txt' && i >= 0) { sel = i; pop(); return paint().then(pop); } T.fields.push(fld(k, 50, Math.max(10, 92 - (T.fields.length * 8) % 40), k === 'qr' ? 10 : k === 'name' ? 5 : 2.6, '#0F2F33', 'plex', k === 'txt' ? 'اكتب النص هنا' : null)); sel = T.fields.length - 1; ch(); panel(); paint().then(pop); });
      $$('[data-mn]', side).forEach(i => i.oninput = () => { T.opts.min = { ...T.opts.min, [i.dataset.mn]: Math.min(100, Math.max(0, +i.value || 0)) }; ch('mn'); later(); }); $$('[data-oc]', side).forEach(i => i.oninput = () => { T.opts[i.dataset.oc] = i.value.trim(); ch('oc'); later(); });
      const del = $('#dsDel', el); if (del) del.onclick = async () => { const x = own(); try { must(await db().from('cert_templates').delete().eq('id', x.id)); all.splice(all.indexOf(x), 1); delete TPL[kind]; fresh(); toast('رجعت الخطة إلى التصميم العام'); } catch (e) { toast(e.message, true); } };
      const go = $('#dsGo', el); if (go) go.onclick = async () => { if (T.mode === 'up' && !T.img_url) return toast('اختر صورة التصميم أولًا', true); go.disabled = true; const O = T.opts;
        try { const id = () => crypto.randomUUID(); if (files.img) { const n = await put('certs', `${kind}-${id()}.jpg`, files.img); T.img_url = db().storage.from('certs').getPublicUrl(n).data.publicUrl; }
          if (kind === 'cert' && (O._re || files.a || files.b || files.stamp)) { const im = {}; for (const k of ['a', 'b', 'stamp']) { if (files[k]) O[k] = await put('certs-private', `asset-${id()}.png`, files[k]); im[k] = O[k] ? await privImg(O[k]) : null; } O.strip = await put('certs-private', `strip-${id()}.png`, await blobOf(await drawStrip(O, im), 'image/png')); delete O._re; }
          const row = { kind, plan_id: plan || null, mode: T.mode, img_url: T.img_url, ratio: T.ratio, fields: T.fields, opts: O, updated_at: new Date().toISOString() }, x = own(), r = must(await (x ? db().from('cert_templates').update(row).eq('id', x.id) : db().from('cert_templates').insert(row)).select().single()); if (x) all[all.indexOf(x)] = r; else all.push(r); delete TPL[kind]; fresh(); toast('حُفظ التصميم'); }
        catch (e) { toast('لم يُحفظ: ' + e.message, true); go.disabled = false; } };
    };
    const fresh = () => { load(); if (un) un.disabled = true; panel(); pop(); return paint(); };
    $('#dsP', el).onchange = e => { if (dirty && !confirm('عندك تغييرات لم تُحفظ. هل تنتقل وتتركها؟')) { e.target.value = plan; return; } plan = e.target.value; fresh(); }; await fresh();
  }

  // ============ صفحة الطالب ============
  async function mine(sid) { const [c, g] = await Promise.all([db().from('certificates').select('*').eq('student_id', sid).eq('status', 'valid').order('issued_at', { ascending: false }).then(must), db().from('congrats').select('*').eq('student_id', sid).eq('hidden', false).order('created_at', { ascending: false }).then(must)]); return { certs: c, congs: g }; }
  const list = M => `${M.certs.map(c => `<div class="ct-it"><div><b>خاتم: ${esc(c.title)}</b><span class="hint">${hijTxt(c.done_on)}${c.data.grade ? ' · ' + esc(c.data.grade) : ''} · <span dir="ltr">${esc(c.no)}</span></span></div><button type="button" class="btn" data-cc="${c.id}">الشهادة</button></div>`).join('')}${M.congs.map(g => `<div class="ct-it"><div><b>${esc(congT(g))}</b><span class="hint">${esc(g.title)} · ${hijTxt(dayOf(g.created_at))}</span></div><button type="button" class="btn ghost" data-cg="${g.id}">التهنئة</button></div>`).join('')}`;
  const two = (M, f) => [['الشهادات', { certs: M.certs, congs: [] }, M.certs.length], ['التهاني', { certs: [], congs: M.congs }, M.congs.length]].filter(x => x[2]).map(([t, m]) => f(t, list(m))).join('');
  const wire = (el, M) => { $$('[data-cc]', el).forEach(b => b.onclick = () => openCert(M.certs.find(c => c.id === b.dataset.cc))); $$('[data-cg]', el).forEach(b => b.onclick = () => openCong(M.congs.find(c => c.id === b.dataset.cg))); };
  // بطاقات الرئيسية: الخاتم، أو ما ينقصه للشهادة، ورابط الإنجازات. وتفتح التهنئة الجديدة مرة واحدة
  async function home(el, s, asg, onName) {
    css(); try {
      const [M, pr] = await Promise.all([mine(s.id), asg ? db().rpc('my_cert_progress').then(must) : null]); let h = '';
      if (s.status === 'graduated' && M.certs[0]) { const c = M.certs[0], nx = must(await db().rpc('my_next_plan')); h = `<section class="card ct-win"><span class="pill info">خاتم</span><b>مبارك، ختمت ${esc(c.title.replace(/^حفظ /, ''))}</b><span class="hint">${hijTxt(c.done_on)}${c.data.grade ? ' · التقدير: ' + esc(c.data.grade) : ''}</span><a class="btn block" href="#certs">عرض شهادتي</a>${nx ? `<p>الخطة التالية: <b>${esc(nx.name)}</b></p><a class="btn block" href="apply.html?plan=${nx.id}">التسجيل فيها</a>` : ''}</section>`; }
      // داخل بطاقة «الطريق إلى الختم» إن وُجدت: الختم يظهر في شريطها فلا يُكرر، إلا إن كان المطلوب للشهادة غير 100٪
      const slot = document.getElementById('certIn'), its = (pr?.items || []).filter(i => !(slot && i.k === 'khatm' && +i.need >= 100)); let g = '';
      if (pr?.items) g = `${slot ? (its.length ? '' : '<b>تصدر شهادتك بعد ختم الخطة</b>') : `<div class="row"><b>الطريق إلى الشهادة</b>${its.length > 1 ? `<span class="hint">استوفيت ${its.filter(i => i.ok).length} من ${its.length} شروط</span>` : ''}</div>`}${its.map(i => `<div class="ct-st ${i.ok ? 'ok' : ''}"><i aria-hidden="true">${i.ok ? '✓' : ''}</i><span><b>${CN[i.k]}</b><span class="hint">${esc(itemTxt(i, true))}</span></span></div>${i.k === 'exams' && i.v !== 'last' && i.st?.length > 1 ? `<div class="ct-dt" aria-hidden="true">${i.st.map(x => `<i class="${x.ok ? 'ok' : ''}" title="${esc(x.n)}: ${x.ok ? 'اجتزته' : 'لم يُجتز بعد'}"></i>`).join('')}</div>` : ''}`).join('')}${pr.ok ? `<p class="okbox">${pr.mode === 'auto' ? 'استوفيت المعايير، وتصدر شهادتك قريبًا.' : 'استوفيت المعايير، وشهادتك بانتظار اعتماد الإدارة.'}</p>` : ''}${!pr.named && (pr.pct >= 80 || pr.ok) ? `<div class="ct-nm" id="chB"><label>راجع اسمك<input type="text" id="chN" maxlength="120" value="${esc(pr.name)}"><span class="hint">هذا اسمك في حسابك، وبه تُكتب شهادتك. إن كان ناقصًا فأكمله، ثم احفظه.</span></label><button type="button" class="btn ghost" id="chS">حفظ الاسم</button></div>` : ''}`;
      if (g && slot) { slot.className = 'ct-prog ct-in'; slot.innerHTML = g; const t = document.getElementById('finT'); if (t) t.textContent = 'الطريق إلى الختم والشهادة'; } else if (g) h += `<section class="card ct-prog">${g}</section>`;
      el.innerHTML = h; wire(el, M);
      const sv = document.getElementById('chS'); if (sv) sv.onclick = async () => { const n = document.getElementById('chN').value.trim().replace(/\s+/g, ' '); sv.disabled = true; const r = await db().rpc('my_cert_name', { p_name: n }); if (r.error) { sv.disabled = false; return toast(r.error.message, true); } document.getElementById('chB')?.remove(); onName?.(n); toast('حُفظ اسمك في حسابك'); };
      const nw = M.congs.find(g => !g.seen_at); if (nw) { for (const g of M.congs.filter(g => !g.seen_at)) db().rpc('congrat_seen', { p_id: g.id }).then(() => {}); openCong(nw); }
    } catch (e) { console.warn('cert', e); el.innerHTML = ''; }
  }
  async function has(sid) { const n = t => { const q = db().from(t).select('id', { count: 'exact', head: true }).eq('student_id', sid); return (t === 'congrats' ? q.eq('hidden', false) : q.eq('status', 'valid')).then(r => { if (r.error) throw r.error; return r.count; }); }; const [a, b] = await Promise.all([n('certificates'), n('congrats')]); return a + b > 0; }
  // صفحة «إنجازاتي»: صورة كل شهادة مع بياناتها وتحميلها، وتحتها التهاني
  async function page(el, s) {
    css(); const M = await mine(s.id);
    el.innerHTML = `<div class="h3row"><h3>إنجازاتي</h3><span></span></div>${M.certs.length ? `<h4 class="ct-h">الشهادات</h4>${M.certs.map(c => `<section class="card ct-ach"><button type="button" class="ct-doc" data-cc="${c.id}" aria-label="عرض شهادة ${esc(c.title)}"><span class="hint">جارٍ التجهيز…</span></button><b>${esc(c.title)}</b><span class="hint">تاريخ الختم: ${hijTxt(c.done_on)}${c.data.grade ? ' · التقدير: ' + esc(c.data.grade) : ''}</span><span class="hint">رقم الشهادة: <span dir="ltr">${esc(c.no)}</span></span><div class="ct-bar"><button type="button" class="btn" data-dl="${c.id}">تحميل PDF</button><button type="button" class="btn ghost" data-cc="${c.id}">عرض ومشاركة</button></div></section>`).join('')}` : ''}${M.congs.length ? `<h4 class="ct-h">التهاني</h4><section class="card">${list({ certs: [], congs: M.congs })}</section>` : ''}${M.certs.length + M.congs.length ? '' : '<div class="empty">تظهر هنا شهاداتك وتهانيك حين تختم خطتك أو تبلغ مرحلة منها.</div>'}`;
    wire(el, M); if (!M.certs.length) return;
    const pr = db().from('certificate_private').select('*').in('certificate_id', M.certs.map(c => c.id)).then(must), dat = async c => certData(c, (await pr).find(p => p.certificate_id === c.id));
    $$('[data-dl]', el).forEach(b => b.onclick = async () => { const c = M.certs.find(x => x.id === b.dataset.dl); b.disabled = true; try { save(await pdf(await draw('cert', await dat(c), c.tpl, FULL.cert)), `شهادة ${c.name}`.replace(/[\\/:*?"<>|]/g, ' ') + '.pdf'); } catch (e) { toast(e.message, true); } b.disabled = false; });
    (async () => { for (const c of M.certs) { const h = $(`.ct-doc[data-cc="${c.id}"]`, el); if (!h?.isConnected) return; try { h.replaceChildren(await draw('cert', await dat(c), c.tpl, 1123)); } catch (e) { h.innerHTML = '<span class="hint">تعذّر عرض الصورة. اضغط «عرض ومشاركة».</span>'; } } })();
  }
  // ملف الطالب عند الإدارة، وبطاقة الخاتمين عند المعلم
  async function fileBlock(el, sid) { css(); const M = await mine(sid); if (!(M.certs.length + M.congs.length)) return el.remove(); el.innerHTML = two(M, (t, h) => `<h3>${t}</h3>${h}`); wire(el, M); }
  async function teacher(el) { css(); try { const L = must(await db().from('certificates').select('*').eq('status', 'valid').order('issued_at', { ascending: false })); if (!L.length) return el.remove(); el.innerHTML = `<section class="card"><div class="row"><b>طلابي الخاتمون</b><span class="hint">${L.length}</span></div>${list({ certs: L, congs: [] }).replaceAll('<b>خاتم: ', '<b>')}</section>`; $$('.ct-it', el).forEach((x, i) => $('b', x).textContent = `${L[i].name} · ${L[i].title}`); wire(el, { certs: L, congs: [] }); } catch (e) { el.remove(); } }

  function css() {
    if ($('#ctCss')) return; const s = document.createElement('style'); s.id = 'ctCss';
    s.textContent = `.ct.stack{display:grid;gap:12px}.ct .seg{display:flex;flex-wrap:wrap;gap:6px}.ct .seg button{border:1px solid var(--line);background:#fff;border-radius:20px;padding:6px 16px;font:inherit;font-size:13px;font-weight:700;color:var(--muted);cursor:pointer}.ct .seg button[aria-pressed=true]{background:#0F2F33;color:#fff;border-color:#0F2F33}.ct h3,.ct-two h3{font-size:14.5px;margin:0 0 4px}.ct h4{font-size:12.5px;margin:12px 0 4px}.ct .hint{display:block;line-height:1.6}.ct label:not(.ct-main):not(.ct-opt),.ct-prog label,.ct-pick{display:grid;gap:3px;font-weight:700;font-size:12.5px}.ct .card{display:grid;gap:8px;align-content:start}
.ct-two{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:12px;align-items:start}.ct-two.ds{grid-template-columns:minmax(0,1fr) 320px}.ct-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.ct-tabs{margin:0 0 12px}.ct-pick{max-width:420px;margin-bottom:10px}
.ct-r{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:8px 2px;border-bottom:1px dashed var(--line)}.ct-r:last-child{border:0}.ct-r .ct-v{display:flex;gap:5px;align-items:center}.ct-r .ct-v input{width:70px}.ct-r .ct-v select{width:auto;max-width:190px}.ct-r.off .ct-v{opacity:.4}.ct-r.off b{color:var(--muted)}
.ct-sw{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:20px;background:#B9C8C8;position:relative;margin:0;cursor:pointer;flex:none;border:0;padding:0}.ct-sw::after{content:"";position:absolute;top:3px;right:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:right .15s}.ct-sw:checked{background:var(--green)}.ct-sw:checked::after{right:19px}.ct-sw:focus-visible,.ds-f:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.ct-main,.ct-opt{display:flex;gap:10px;align-items:center;cursor:pointer}.ct-opt{border:1px solid var(--line);border-radius:10px;padding:7px 10px}.ct-opt:has(:checked){border-color:var(--teal);background:#EFF7F7}.ct-opt input{width:auto}.ct-sum{background:#F4F8F8;border-radius:8px;padding:9px 12px;line-height:1.9}.ct-bad{color:#A32D38}.ct-ok{color:#1F6A4A}
.ct-gr{display:grid;grid-template-columns:1fr;gap:8px;max-width:620px}#ctGr>div{flex-wrap:wrap;padding-bottom:8px;border-bottom:1px dashed var(--soft-line)}#ctGr>div input[type=text]{flex:1 1 130px;width:auto;min-width:0}#ctGr>div input[type=number]{width:74px;flex:none}#ctGr [data-gt]{white-space:nowrap;min-width:92px}#ctGr .btn{margin-inline-start:auto}.ct-mn{display:flex;gap:8px}.ct-mn input{width:100%}#ctGrW{display:grid;gap:8px;justify-items:start}#ctGrW[hidden]{display:none}#ctGrW .ct-gr{width:100%}.ct-gr>div{display:flex;gap:5px;align-items:center}.ct-gr input[type=number]{width:68px;flex:none}.ct-save{position:sticky;bottom:0;background:var(--bg,#E9EFEF);padding:10px 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap;z-index:2}.ct-bar{display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-bottom:10px}.ct-bar input[type=search]{width:260px;max-width:100%}.ct-bar>select{width:auto}
.ct-scroll{overflow-x:auto}.ct-scroll table{width:100%}.ct-scroll td{vertical-align:middle}.ct-act{white-space:nowrap}.ct-act .btn{margin-inline-start:4px}.ct-doc canvas{display:block;width:100%;height:auto;box-shadow:0 4px 18px rgba(15,47,51,.18);background:#fff}.ct-chips{display:flex;flex-wrap:wrap;gap:5px}.ct-chips button{border:1px solid var(--line);background:#fff;border-radius:16px;padding:3px 10px;font-size:12px;font-weight:700}.ct-chips [aria-pressed=true]{background:#E2F4EB;border-color:#9BD3B8;color:#1C6A47}
.ct-sel{display:grid;gap:7px;background:#F4F8F8;border-radius:10px;padding:9px 11px}.ct-sel input[type=color]{width:56px;height:30px;padding:2px}.ds-w{position:relative}.ds-w.sq{max-width:440px;margin:auto}.ct-tall{max-width:270px;margin:auto}.ds-f{position:absolute;transform:translate(-50%,-50%);border:1px dashed rgba(42,140,140,.8);background:transparent;cursor:grab;touch-action:none;padding:0}.ds-f.sel{border:2px solid var(--red)}.ds-f{border-color:transparent;border-radius:4px;touch-action:manipulation}.ds-f:hover{border:1px dashed rgba(42,140,140,.9);background:rgba(42,140,140,.07)}.ds-f.sel{border:2px solid var(--teal);touch-action:none}
      .ds-l,.ds-r{min-width:0}.ds-tip{background:#EFF7F7;border:1px solid #BFE0E0;border-radius:10px;padding:8px 12px;font-weight:700;font-size:13px;margin:0 0 10px}
      .ds-pop[hidden]{display:none}.ds-pop{position:sticky;top:64px;z-index:30;margin-bottom:10px;display:grid;grid-template-columns:minmax(0,1fr);gap:9px;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 6px 20px rgba(15,47,51,.16);padding:12px 14px}.ds-pop label{display:grid;gap:3px;font-weight:700;font-size:12.5px}.ds-pop p{margin:0}
      .ds-hd{display:flex;justify-content:space-between;align-items:center}.ds-x{border:0;background:#EEF3F3;border-radius:50%;width:32px;height:32px;font-size:19px;line-height:1}
      .ds-ed{border:1px solid var(--line);border-radius:10px;padding:9px 11px;line-height:2.1;font-size:15px;min-height:44px;max-height:190px;overflow:auto;background:#FCFBF7;word-break:normal;overflow-wrap:break-word;line-break:auto}.ds-ed:focus{outline:2px solid var(--teal)}
      .ds-ph{background:#E2F4EB;color:#1C6A47;border-radius:6px;padding:2px 7px;font-weight:700}.ds-ph button{border:0;background:none;color:inherit;font-size:14px;padding:0 5px 0 0;min-height:0;cursor:pointer}
      .ds-put{display:flex;flex-wrap:wrap;gap:5px;align-items:center}.ds-put button{border:1px dashed #9BD3B8;background:#fff;color:#1C6A47;border-radius:14px;padding:3px 9px;font-size:12px;font-weight:700}
      .ds-z{display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px}.ds-z>span{min-width:46px}.ds-z input{flex:1;min-width:0}.ds-z>button{width:38px;height:36px;border:1px solid var(--line);border-radius:9px;background:#fff;font-size:20px;font-weight:700;line-height:1}.ds-z output{min-width:44px;text-align:center}
      .ds-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}.ds-seg button{border:0;background:#fff;padding:7px 13px;font-weight:700;font-size:13px}.ds-seg [aria-pressed=true]{background:var(--teal);color:#fff}
      .ds-row{display:flex;gap:8px;align-items:end;flex-wrap:wrap}.ds-row input[type=color]{width:48px;height:36px;padding:2px}.ds-row select{width:auto}.ds-warn{color:#8A5A00;font-weight:700;font-size:12.5px}.ds-warn:empty{display:none}
      @media(max-width:900px){.ds-pop{position:fixed;inset:auto 0 0 0;margin:0;max-height:56vh;overflow:auto;border-radius:16px 16px 0 0;z-index:80}}
.ct-view{position:fixed;inset:0;z-index:60;background:rgba(8,26,28,.82);display:grid;place-items:center;padding:12px;overflow:auto}.ct-box{width:min(1100px,100%);display:grid;gap:12px}.ct-box.sq{width:min(440px,100%,46dvh)}.ct-view .hint{color:#fff;text-align:center}.ct-view .ct-doc canvas{max-height:none}.ct-acts{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}.ct-acts .btn.ghost{background:#fff}
.ct-it{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px dashed var(--line)}.ct-it:last-child{border:0}.ct-it .hint{display:block}.ct-win,.ct-prog{margin-bottom:10px;gap:9px}.ct-in{display:grid;margin:10px 0 0;padding-top:10px;border-top:1px solid var(--soft-line,#E6EDED)}.ct-nm{display:grid;gap:8px}.ct-prog .ct-st>span{flex:1;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 10px}.ct-dt{display:flex;flex-wrap:wrap;gap:6px;margin:-3px 29px 0 0}.ct-dt i{width:11px;height:11px;border-radius:50%;border:1.5px solid #B9C8C8}.ct-dt .ok{background:var(--green);border-color:var(--green)}.ct-win>.pill{align-self:start}.ct-win .ct-bar{margin:0}.ct-st{display:flex;gap:9px;align-items:center}.ct-st i{width:20px;height:20px;border-radius:50%;background:#C4D1D1;color:#fff;display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:700;flex:none}.ct-st.ok i{background:var(--green)}.ct-st .hint{display:block}
.ct-h{margin:4px 2px 6px!important;font-size:14px}.ct-ach{display:grid;gap:5px;margin-bottom:10px}.ct-ach .ct-doc{display:block;border:0;background:none;padding:0;width:100%;cursor:pointer;margin-bottom:4px}.ct-ach .ct-bar{margin:4px 0 0}
@media(max-width:900px){.ct-two,.ct-two.ds{grid-template-columns:minmax(0,1fr)}}@media(max-width:560px){.ct-r{grid-template-columns:auto 1fr}.ct-r .ct-v{grid-column:2}.ct-r .ct-v:empty{display:none}}@media print{.ct-it .btn{display:none}}`;
    document.head.append(s);
  }
  return { congForm, use: o => Object.assign(CTX, o), admin, planTab, congPlanTab, home, page, has, fileBlock, teacher, draw, drawStrip, pdf, view, openCert, SAMPLE };
})();
