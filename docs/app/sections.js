/* منصة سنن — أقسام البرامج: بطاقة القسم المشتركة بين الصفحة التعريفية (الزائر) ومعاينة لوحة المشرف.
   القسم تجميع للعرض فقط: لا يغيّر الخطط ولا الطلاب. */
(function () {
  'use strict';
  const { esc } = window.App;
  const COLORS = ['#173F43', '#2A6F6F', '#2F6B9A', '#5F53A6', '#8A5A2B', '#9A3F4A', '#3E6B45'];
  const https = u => /^https:\/\//i.test(u || '') ? u : '';
  const count = n => n === 0 ? 'بلا خطط' : n === 1 ? 'خطة واحدة' : n === 2 ? 'خطتان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} خطط` : `${n} خطة`;
  const days = n => `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'أيام' : 'يومًا'}`;
  // الصورة: رابط https، أو معاينة محلية قبل الحفظ
  const img = s => { const u = s.preview || https(s.image); return u ? String(u).replace(/["'()\\\s<>]/g, encodeURIComponent) : ''; };
  const bg = s => `--c:${/^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : COLORS[0]}${img(s) ? `;background-image:url('${img(s)}')` : ''}`;
  // plans: [{ logo, state: open|soon|closed|later }]
  function cover(s, plans, badge) {
    const logos = [...new Set(plans.map(p => https(p.logo)).filter(Boolean))].slice(0, 3);
    return `<div class="ps-cover${img(s) ? ' img' : ''}" style="${esc(bg(s))}">${img(s) || !logos.length ? '' : `<div class="ps-logos">${logos.map(l => `<img src="${esc(l)}" alt="">`).join('')}</div>`}${badge && s.badge ? `<span class="ps-badge">${esc(s.badge)}</span>` : ''}</div>`;
  }
  function state(plans) {
    const o = plans.filter(p => p.state === 'open').length;
    if (o) return ['open', o === plans.length ? 'التسجيل مفتوح' : `التسجيل مفتوح في ${o === 2 ? 'خطتين' : count(o)}`];
    return plans.some(p => p.state === 'soon' || p.state === 'later') || !plans.length ? ['soon', 'قريبًا'] : ['closed', 'التسجيل مغلق'];
  }
  // href فارغ: بطاقة للمعاينة لا تُضغط
  function card(s, plans, href) {
    const [k, l] = state(plans), tag = href ? 'a' : 'div';
    return `<${tag} class="ps-card"${href ? ` href="${esc(href)}" data-sec="${esc(s.id)}"` : ''}>${cover(s, plans, true)}<div class="ps-in"><h3>${esc(s.name || 'اسم القسم')}</h3>${s.description ? `<p>${esc(s.description)}</p>` : ''}<div><span class="ps-st ${k}">${l}</span></div><div class="ps-ft"><span>${count(plans.length)}</span><b>${plans.length === 1 ? 'عرض الخطة' : 'عرض الخطط'} ←</b></div></div></${tag}>`;
  }
  window.Sections = { COLORS, count, days, cover, card, state, bg, hasImg: s => !!img(s) };
})();
