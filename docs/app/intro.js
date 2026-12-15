/* شرائح تعريف البرنامج قبل التسجيل: تُستعمل في صفحة التسجيل (apply.html) وفي معاينة «إعداد التسجيل» (admissions.js).
   F: بيانات البرنامج كما يرجعها admission_form (أو ما يبنيه المحرر من بياناته غير المحفوظة). */
(() => {
  'use strict';
  const A = window.App, { esc } = A;
  const dateTxt = d => d ? `${A.hijri(d)} (${A.greg(d)})` : '';
  const daysTxt = arr => (arr || []).slice().sort((a, b) => a - b).map(d => A.DAYS[d]).filter(Boolean).join('، ');
  const nDays = n => n === 1 ? 'يوم دراسي واحد' : n === 2 ? 'يومان دراسيان' : n <= 10 ? n + ' أيام دراسية' : n + ' يومًا دراسيًا';
  const nStages = n => n === 1 ? 'مرحلة واحدة' : n === 2 ? 'مرحلتان' : n <= 10 ? n + ' مراحل' : n + ' مرحلة';

  // نص الشريحة: **غامق**، والأسطر التي تبدأ بنقطة أو رقم تصير قائمة محاذاة لبداية السطر
  const LI = /^([•\-–]|\d+[.)\-]|[٠-٩]+[.)\-])\s*/;
  const rich = t => { const b = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const lines = String(t || '').split(/\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.some(l => LI.test(l))) return `<p>${b(lines.join('\n'))}</p>`;
    let h = '', list = null;
    for (const l of lines) {
      if (LI.test(l)) { const tag = /^(\d+|[٠-٩]+)[.)\-]/.test(l) ? 'ol' : 'ul';
        if (list !== tag) { if (list) h += `</${list}>`; h += `<${tag}>`; list = tag; }
        h += `<li>${b(l.replace(LI, ''))}</li>`; }
      else { if (list) { h += `</${list}>`; list = null; } h += `<p>${b(l)}</p>`; }
    }
    if (list) h += `</${list}>`;
    return `<div class="sl-body">${h}</div>`; };

  // آخر يوم دراسي لو قُبل اليوم: يبدأ بعد start_after_days، ثم يمضي عدد أيام الخطة على أيام الدراسة
  const finishDate = F => {
    const wd = F.workdays && F.workdays.length ? F.workdays : [0, 1, 2, 3, 4], n = +F.days || 0;
    if (!n) return null;
    let d = A.addDays(A.todayMakkah(), +F.start_after_days || 0), left = n, guard = 0, last = null;
    while (left > 0 && guard++ < 5000) { if (wd.includes(new Date(d + 'T12:00:00Z').getUTCDay())) { left--; last = d; } d = A.addDays(d, 1); }
    return last;
  };

  // «الواجبات اليومية»: من ملخص plan_duties (متوسطات أيام الخطة)، وأسماء الواجبات من نوع العمود أو اسمه المخصص
  const TASK_D = { memo: 'الحفظ', link: 'الربط', review: 'المراجعة', repeat: 'التكرار', explain: 'قراءة الشرح', listen: 'السماع', custom: 'مهمة' };
  const UNITS = { 'حديث': ['حديث واحد', 'حديثان', 'أحاديث', 'حديثًا'], 'آية': ['آية واحدة', 'آيتان', 'آيات', 'آية'], 'صفحة': ['صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'],
    'بيت': ['بيت واحد', 'بيتان', 'أبيات', 'بيتًا'], 'سطر': ['سطر واحد', 'سطران', 'أسطر', 'سطرًا'], 'وجه': ['وجه واحد', 'وجهان', 'أوجه', 'وجهًا'],
    'جزء': ['جزء واحد', 'جزءان', 'أجزاء', 'جزءًا'], 'حزب': ['حزب واحد', 'حزبان', 'أحزاب', 'حزبًا'], 'باب': ['باب واحد', 'بابان', 'أبواب', 'بابًا'] };
  const unitOf = h => (String(h || '').match(/من\s+(\S+)\s*$/) || [])[1] || '';
  const count = (x, u) => { const n = x >= 3 ? Math.round(x) : Math.round(x * 10) / 10, f = UNITS[u];
    if (!f) return u ? `${n} ${u}` : String(n);
    return n === 1 ? f[0] : n === 2 ? f[1] : Number.isInteger(n) && n <= 10 ? `${n} ${f[2]}` : `${n} ${f[3]}`; };
  const times = n => { n = Math.round(n); return n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n <= 10 ? n + ' مرات' : n + ' مرة'; };
  const dutiesTxt = D => { if (!Array.isArray(D) || !D.length) return '';
    const hasMemo = D.some(d => d.task === 'memo');
    const li = D.filter(d => +d.filled > 0).map(d => {
      const name = d.label || (d.task === 'repeat' && hasMemo ? 'تكرار الحفظ' : TASK_D[d.task] || 'مهمة');
      const amt = d.avg != null ? `${count(+d.avg, unitOf(d.unit))} تقريبًا` : d.num != null ? (d.task === 'repeat' ? times(+d.num) : String(Math.round(+d.num * 10) / 10)) : '';
      const r = +d.days ? +d.filled / +d.days : 1, oft = r < .95 ? (r >= .5 ? 'في أغلب الأيام' : 'في بعض الأيام') : '';
      return `<li>${esc(name)}${amt ? `: ${esc(amt)}` : ''}${oft ? ` <small>· ${oft}</small>` : ''}</li>`; });
    return li.length ? `<ul class="duties">${li.join('')}</ul>` : ''; };

  // بنود «لمحة»: base تظهر ما لم تُخفَ، وextra لا تظهر إلا إن فُعّلت
  const FACTS = [
    { k: 'book', icon: '📖', label: 'الكتاب', val: F => F.book ? esc(F.book) : '' },
    { k: 'days', icon: '🗓️', label: 'مدة الخطة', val: F => +F.days ? nDays(+F.days) : '' },
    { k: 'workdays', icon: '📅', label: 'أيام الدراسة', val: F => F.workdays?.length ? esc(daysTxt(F.workdays)) : '' },
    { k: 'recitation', icon: '🎙️', label: 'التسميع', val: F => F.recitation ? `تسميع مباشر مع معلم${F.recitation_mode === 'daily' ? ' في كل أيام الدراسة' : F.recitation_days?.length ? ` (${esc(daysTxt(F.recitation_days))})` : ''}` : 'بلا جلسات تسميع' },
    { k: 'test', icon: '📝', label: 'اختبار القبول', val: F => F.test_type === 'questions' ? (F.test_mode && F.test_mode !== 'online' ? 'مع معلم بعد اختيار فترتك' : 'إلكتروني تحله بعد تسجيلك') : F.test_type === 'session' ? 'جلسة تسميع مع معلم' : 'بلا اختبار' },
    { k: 'start', icon: '🚀', label: 'متى تبدأ', val: F => F.start_after_days == null ? '' : +F.start_after_days === 0 ? 'يوم قبولك' : +F.start_after_days === 1 ? 'في اليوم التالي لقبولك' : `بعد ${+F.start_after_days} أيام من قبولك` },
    { k: 'finish', extra: true, icon: '🏁', label: 'تختم تقريبًا', val: F => { const d = finishDate(F); return d ? `${esc(A.hijri(d))} إن قُبلت اليوم` : ''; } },
    { k: 'stages', extra: true, icon: '🧩', label: 'المراحل', val: F => +F.stages ? nStages(+F.stages) + (F.stage_pass != null ? `، يُشترط في اختبار كل منها ${+F.stage_pass}٪` : '') : '' },
    { k: 'duties', extra: true, icon: '📋', label: 'الواجبات اليومية', wide: true, val: F => dutiesTxt(F.duties) },
    { k: 'seats', extra: true, icon: '💺', label: 'المقاعد المتبقية', val: F => F.seats == null ? '' : +F.seats > 0 ? `${+F.seats} مقعدًا` : 'اكتملت المقاعد' }
  ];
  const opts = F => { const o = F.intro_opts && typeof F.intro_opts === 'object' ? F.intro_opts : {}; return { hide_overview: !!o.hide_overview, hide: o.hide || [], extra: o.extra || [] }; };
  const shown = (f, o) => f.extra ? o.extra.includes(f.k) : !o.hide.includes(f.k);
  const facts = F => { const o = opts(F); return FACTS.filter(f => shown(f, o)).map(f => [f.icon, f.label, f.val(F), f.wide]).filter(f => f[2]); };

  const TEST = { none: 'بلا اختبار قبول', session: 'اختبار قبول: جلسة تسميع مع معلم', questions: 'اختبار قبول' };
  const conds = F => [
    F.gender_rule && F.gender_rule !== 'all' ? (F.gender_rule === 'ذكر' ? 'للذكور' : 'للإناث') : '',
    +F.min_parts > 0 ? `حفظ ${+F.min_parts} من أجزاء القرآن على الأقل` : '',
    TEST[F.test_type] ? TEST[F.test_type] + (F.test_type === 'questions' ? (F.test_mode && F.test_mode !== 'online' ? ' مع معلم (تختار فترتك بعد التسجيل، ثم يتواصل معك المعلم ويختبرك)' : ` (تحله من صفحة «طلبي» فور تسجيلك${F.test_minutes ? '، مدته ' + F.test_minutes + ' دقيقة' : ''})`) : '') : '',
    F.closes_on ? `آخر يوم للتسجيل ${dateTxt(F.closes_on)}` : ''
  ].filter(Boolean);
  const closedMsg = F => F.state === 'open' ? '' : F.state === 'soon' ? `التسجيل في «${esc(F.title)}» يفتح ${dateTxt(F.opens_on)} بإذن الله.` : `التسجيل في «${esc(F.title)}» مغلق حاليًا.`;

  const ico = i => i ? `<div class="sl-ico">${esc(i)}</div>` : '';
  const slides = (F, { preview } = {}) => {
    const o = opts(F), cm = closedMsg(F), cs = conds(F), fs = facts(F);
    const own = (Array.isArray(F.intro) ? F.intro : []).filter(x => x && (x.title || x.body));
    const faq = (Array.isArray(F.faq) ? F.faq : []).filter(x => x && x.q && x.a);
    const go = preview ? '<button class="btn gold block big" type="button" id="slGo" disabled>سجّل الآن (معاينة)</button>'
      : cm ? '<a class="btn ghost block big" href="welcome.html#programs">البرامج المتاحة</a>' : '<button class="btn gold block big" type="button" id="slGo">سجّل الآن</button>';
    return [
      o.hide_overview ? null : `${ico('✨')}<h2>${esc(F.title)}</h2>${F.summary ? rich(F.summary) : ''}${fs.length ? `<div class="facts">${fs.map(f => `<div class="fact${f[3] ? ' wide' : ''}"><i>${f[0]}</i><span>${f[1]}</span><b>${f[2]}</b></div>`).join('')}</div>` : ''}`,
      ...own.map(x => `${ico(x.icon == null ? '⭐' : x.icon)}${x.title ? `<h2>${esc(x.title)}</h2>` : ''}${x.image && /^https:\/\//i.test(x.image) ? `<img class="sl-img" src="${esc(x.image)}" alt="" loading="lazy">` : ''}${x.body ? rich(x.body) : ''}`),
      faq.length ? `${ico('❓')}<h2>أسئلة شائعة</h2><div class="faq">${faq.map(x => `<details><summary>${esc(x.q)}</summary>${rich(x.a)}</details>`).join('')}</div>` : null,
      `${ico('🤝')}<h2>جاهز؟</h2><p>${cm ? cm : 'إن ناسبك البرنامج فسجّل الآن، وتتابع طلبك من صفحة «طلبي».'}</p>
        ${cs.length ? `<div class="conds">${cs.map(c => `<span class="pill gold">${esc(c)}</span>`).join('')}</div>` : ''}
        ${go}`].filter(Boolean);
  };

  // يرسم الشرائح في host، ويستدعي onGo عند «سجّل الآن» (لا يُضغط في المعاينة)
  const mount = (host, F, { onGo, preview, cls = '' } = {}) => {
    const S = slides(F, { preview }), N = S.length;
    host.innerHTML = `<section class="ap-card slides ${cls}" aria-roledescription="شرائح" aria-label="تعريف البرنامج">
        <div class="sl-track" tabindex="0">${S.map((h, i) => `<div class="sl" role="group" aria-label="${i + 1} من ${N}">${h}</div>`).join('')}</div>
        <div class="sl-nav"><button class="btn ghost" type="button" data-sl="prev">السابق</button>
          <div class="sl-dots">${S.map((_, i) => `<button type="button" data-i="${i}" aria-label="الشريحة ${i + 1}"></button>`).join('')}</div>
          <button class="btn" type="button" data-sl="next">التالي</button></div>
        <div class="sl-count"></div></section>`;
    const q = s => host.querySelector(s), tr = q('.sl-track'), W = () => tr.clientWidth, dots = [...host.querySelectorAll('.sl-dots button')], els = [...host.querySelectorAll('.sl')];
    let cur = 0;
    // ارتفاع البطاقة على قدر الشريحة الحالية (والطويلة تُمرَّر داخل حدها الأعلى)
    const fit = () => { const e = els[cur]; if (e) tr.style.height = e.offsetHeight + 'px'; };
    const paint = () => { q('[data-sl=prev]').disabled = cur === 0; q('[data-sl=next]').style.visibility = cur === N - 1 ? 'hidden' : ''; q('.sl-count').textContent = `${cur + 1} من ${N}`;
      dots.forEach((b, i) => { b.classList.toggle('on', i === cur); b.disabled = !preview && i > cur + 1; }); const g = q('#slGo'); if (g && !preview) g.disabled = cur !== N - 1; fit(); };
    const go = i => { cur = Math.max(0, Math.min(N - 1, i)); tr.scrollTo({ left: -cur * W(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); paint(); };
    let t = null; tr.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = Math.round(Math.abs(tr.scrollLeft) / W()); if (i !== cur) { cur = i; paint(); } }, 80); });
    q('[data-sl=prev]').onclick = () => go(cur - 1); q('[data-sl=next]').onclick = () => go(cur + 1);
    dots.forEach(b => b.onclick = () => go(+b.dataset.i));
    tr.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur + 1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(cur - 1); } });
    const g = q('#slGo'); if (g && !preview && onGo) g.onclick = onGo;
    if (window.ResizeObserver) { const ro = new ResizeObserver(fit); els.forEach(e => ro.observe(e)); }
    paint();
    return { count: N, go };
  };

  window.Intro = { FACTS, facts, conds, closedMsg, slides, mount, rich, dateTxt, finishDate };
})();
