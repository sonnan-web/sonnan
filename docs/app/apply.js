// أدوات مشتركة لصفحتَي التسجيل («apply.html») ومتابعة الطلب («request.html») — للمتقدمين بلا حساب
(() => {
'use strict';
const { $, esc, isIOS, isAndroid, isStandalone } = App;

// مفاتيح الدول الأكثر ورودًا (والجوال يُحفظ أرقامًا فقط مع المفتاح، مثل المسار الحالي)
const DIAL = [
  ['966', 'السعودية'], ['967', 'اليمن'], ['20', 'مصر'], ['971', 'الإمارات'], ['965', 'الكويت'], ['974', 'قطر'], ['973', 'البحرين'], ['968', 'عُمان'],
  ['962', 'الأردن'], ['963', 'سوريا'], ['961', 'لبنان'], ['970', 'فلسطين'], ['964', 'العراق'], ['249', 'السودان'], ['211', 'جنوب السودان'], ['218', 'ليبيا'], ['216', 'تونس'],
  ['213', 'الجزائر'], ['212', 'المغرب'], ['222', 'موريتانيا'], ['252', 'الصومال'], ['253', 'جيبوتي'], ['269', 'جزر القمر'], ['90', 'تركيا'],
  ['92', 'باكستان'], ['91', 'الهند'], ['880', 'بنغلاديش'], ['93', 'أفغانستان'], ['60', 'ماليزيا'], ['62', 'إندونيسيا'], ['234', 'نيجيريا'],
  ['251', 'إثيوبيا'], ['291', 'إريتريا'], ['254', 'كينيا'], ['221', 'السنغال'], ['235', 'تشاد'], ['227', 'النيجر'], ['223', 'مالي'], ['98', 'إيران'],
  ['44', 'بريطانيا'], ['49', 'ألمانيا'], ['33', 'فرنسا'], ['32', 'بلجيكا'], ['31', 'هولندا'], ['46', 'السويد'], ['47', 'النرويج'], ['45', 'الدنمارك'],
  ['43', 'النمسا'], ['39', 'إيطاليا'], ['34', 'إسبانيا'], ['7', 'روسيا وكازاخستان'], ['1', 'أمريكا وكندا'], ['61', 'أستراليا'],
  ['355', 'ألبانيا'], ['376', 'أندورا'], ['244', 'أنغولا'], ['54', 'الأرجنتين'], ['374', 'أرمينيا'], ['297', 'أروبا'], ['994', 'أذربيجان'],
  ['375', 'بيلاروسيا'], ['501', 'بليز'], ['229', 'بنين'], ['975', 'بوتان'], ['591', 'بوليفيا'], ['387', 'البوسنة والهرسك'], ['267', 'بوتسوانا'],
  ['55', 'البرازيل'], ['673', 'بروناي'], ['359', 'بلغاريا'], ['226', 'بوركينا فاسو'], ['257', 'بوروندي'], ['855', 'كمبوديا'], ['237', 'الكاميرون'],
  ['238', 'الرأس الأخضر'], ['236', 'أفريقيا الوسطى'], ['56', 'تشيلي'], ['86', 'الصين'], ['57', 'كولومبيا'], ['242', 'الكونغو'], ['243', 'الكونغو الديمقراطية'],
  ['506', 'كوستاريكا'], ['225', 'ساحل العاج'], ['385', 'كرواتيا'], ['53', 'كوبا'], ['357', 'قبرص'], ['420', 'التشيك'], ['593', 'الإكوادور'],
  ['503', 'السلفادور'], ['240', 'غينيا الاستوائية'], ['372', 'إستونيا'], ['268', 'إسواتيني'], ['679', 'فيجي'], ['358', 'فنلندا'], ['241', 'الغابون'],
  ['220', 'غامبيا'], ['995', 'جورجيا'], ['233', 'غانا'], ['30', 'اليونان'], ['502', 'غواتيمالا'], ['224', 'غينيا'], ['245', 'غينيا بيساو'],
  ['592', 'غيانا'], ['509', 'هايتي'], ['504', 'هندوراس'], ['852', 'هونغ كونغ'], ['36', 'المجر'], ['354', 'آيسلندا'], ['353', 'أيرلندا'],
  ['81', 'اليابان'], ['996', 'قيرغيزستان'], ['856', 'لاوس'], ['371', 'لاتفيا'], ['266', 'ليسوتو'], ['231', 'ليبيريا'], ['423', 'ليختنشتاين'],
  ['370', 'ليتوانيا'], ['352', 'لوكسمبورغ'], ['261', 'مدغشقر'], ['265', 'مالاوي'], ['960', 'المالديف'], ['356', 'مالطا'], ['230', 'موريشيوس'],
  ['52', 'المكسيك'], ['373', 'مولدوفا'], ['377', 'موناكو'], ['976', 'منغوليا'], ['382', 'الجبل الأسود'], ['258', 'موزمبيق'], ['95', 'ميانمار'],
  ['264', 'ناميبيا'], ['977', 'نيبال'], ['64', 'نيوزيلندا'], ['505', 'نيكاراغوا'], ['850', 'كوريا الشمالية'], ['389', 'مقدونيا الشمالية'],
  ['507', 'بنما'], ['675', 'بابوا غينيا الجديدة'], ['595', 'باراغواي'], ['51', 'بيرو'], ['63', 'الفلبين'], ['48', 'بولندا'], ['351', 'البرتغال'],
  ['40', 'رومانيا'], ['250', 'رواندا'], ['378', 'سان مارينو'], ['381', 'صربيا'], ['248', 'سيشل'], ['232', 'سيراليون'], ['65', 'سنغافورة'],
  ['421', 'سلوفاكيا'], ['386', 'سلوفينيا'], ['27', 'جنوب أفريقيا'], ['82', 'كوريا الجنوبية'], ['94', 'سريلانكا'], ['597', 'سورينام'],
  ['41', 'سويسرا'], ['886', 'تايوان'], ['992', 'طاجيكستان'], ['255', 'تنزانيا'], ['66', 'تايلاند'], ['670', 'تيمور الشرقية'], ['228', 'توغو'],
  ['993', 'تركمانستان'], ['256', 'أوغندا'], ['380', 'أوكرانيا'], ['598', 'الأوروغواي'], ['998', 'أوزبكستان'], ['58', 'فنزويلا'], ['84', 'فيتنام'],
  ['260', 'زامبيا'], ['263', 'زيمبابوي'], ['383', 'كوسوفو'], ['599', 'كوراساو'], ['590', 'غوادلوب'], ['262', 'ريونيون'],
  ['239', 'ساو تومي وبرينسيب'], ['677', 'جزر سليمان'], ['685', 'ساموا'], ['676', 'تونغا'], ['678', 'فانواتو'], ['686', 'كيريباتي'], ['674', 'ناورو'],
  ['688', 'توفالو'], ['680', 'بالاو'], ['691', 'ميكرونيزيا'], ['692', 'جزر مارشال'], ['853', 'ماكاو']
];
const toWestern = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
// اختيار بالبحث: زر بشكل الخانة يفتح نافذة بحث؛ القيمة في خانة مخفية بالـid نفسه
const norm = t => String(t || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();
const PICK = {
  dial: { title: 'مفتاح الدولة', ph: 'ابحث باسم الدولة أو رقم المفتاح', items: () => DIAL.map(([c, n]) => ({ v: c, label: `+${c} ${n}`, key: norm(n) + ' ' + c + ' +' + c })) }
};
const pickLabel = (kind, v) => (PICK[kind]?.items().find(x => x.v === v) || {}).label || v;
const pickField = (id, kind, value = '', ph = 'اختر') => `<input type="hidden" id="${id}" value="${esc(value)}"><button type="button" class="pickbtn${kind === 'dial' ? ' dial' : ''}" data-pick-for="${id}" data-kind="${kind}" data-ph="${esc(ph)}" aria-haspopup="dialog">${value ? esc(pickLabel(kind, value)) : `<span class="ph">${esc(ph)}</span>`}</button>`;
const dialSelect = (id, sel = '966') => pickField(id, 'dial', sel);
function openPick(btn) {
  const cfg = PICK[btn.dataset.kind], hid = document.getElementById(btn.dataset.pickFor); if (!cfg || !hid) return;
  const items = cfg.items(), ov = document.createElement('div');
  ov.className = 'pickov'; ov.innerHTML = `<div class="picksh" role="dialog" aria-label="${esc(cfg.title)}"><div class="pickhd"><b>${esc(cfg.title)}</b><button type="button" class="pickx" aria-label="إغلاق">✕</button></div>
    <input type="search" class="pickq" placeholder="${esc(cfg.ph)}" autocomplete="off"><div class="pickl"></div></div>`;
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  const q = ov.querySelector('.pickq'), list = ov.querySelector('.pickl');
  const close = () => { ov.remove(); document.body.style.overflow = ''; btn.focus(); };
  const choose = (v, label) => { hid.value = v; btn.innerHTML = esc(label); hid.dispatchEvent(new Event('change', { bubbles: true })); close(); };
  const draw = () => {
    const t = norm(toWestern(q.value)), hits = t ? items.filter(x => x.key.includes(t)) : items;
    list.innerHTML = hits.slice(0, 300).map(x => `<button type="button" class="picki${x.v === hid.value ? ' on' : ''}" data-v="${esc(x.v)}">${esc(x.label)}</button>`).join('')
      + (cfg.other && q.value.trim() && !items.some(x => norm(x.v) === t) ? `<button type="button" class="picki other" data-other="1">${esc(cfg.other)}: «${esc(q.value.trim())}»</button>` : '')
      + (!hits.length && !cfg.other ? '<p class="hint" style="padding:10px">لا نتائج</p>' : '');
  };
  draw(); q.oninput = draw;
  list.onclick = e => { const b = e.target.closest('.picki'); if (!b) return; if (b.dataset.other) choose(q.value.trim().slice(0, 80), q.value.trim().slice(0, 80)); else { const it = items.find(x => x.v === b.dataset.v); choose(it.v, it.label); } };
  ov.querySelector('.pickx').onclick = close; ov.onclick = e => { if (e.target === ov) close(); };
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  setTimeout(() => q.focus(), 50);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-pick-for]'); if (b) { e.preventDefault(); openPick(b); } });
// زر «عين» لإظهار كلمة المرور
const eyeSvg = on => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${on ? '' : '<path d="M3 3l18 18"/>'}</svg>`;
function pwEyes(root = document) {
  root.querySelectorAll('input[type=password]:not([data-eyed])').forEach(inp => {
    inp.dataset.eyed = '1'; const w = document.createElement('span'); w.className = 'pwwrap'; inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pweye'; b.setAttribute('aria-label', 'إظهار كلمة المرور'); b.innerHTML = eyeSvg(true); w.appendChild(b);
    b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = eyeSvg(!show); b.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'); };
  });
}
// الجوال الكامل: المفتاح + الرقم بلا صفر في أوله (ومن كتب الرقم دوليًا كاملًا يُؤخذ كما هو)
function phoneOf(dial, num) {
  let n = toWestern(num).replace(/\D/g, '');
  if (n.startsWith('00')) return n.slice(2);
  if (n.startsWith(dial) && n.length > dial.length + 6) return n;
  return dial + n.replace(/^0+/, '');
}

// الطلبات المحفوظة على هذا الجهاز (رقم الطلب والجوال فقط)
const KEY = 'sonnan-applications';
const store = {
  all() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } },
  add(x) { const a = store.all().filter(y => y.code !== x.code); a.unshift(x); try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 5))); } catch (e) {} },
  remove(code) { try { localStorage.setItem(KEY, JSON.stringify(store.all().filter(y => y.code !== code))); } catch (e) {} }
};

// «ثبّت التطبيق» لمتابعة الطلب: نافذة منبثقة تظهر أول مرة، وبعد إغلاقها شريط صغير يفتحها من جديد
// اسم التطبيق من إعدادات المنصة (data-brand="app" يتحدّث تلقائيًا إذا وصل الاسم بعد الرسم)
let bip = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; document.dispatchEvent(new Event('apply-installable')); });
const shareIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
const INST_SEEN = 'sonnan-apply-inst-seen';
const appName = () => `<b data-brand="app">${esc(App.brandNames().app)}</b>`;
const closeInstall = () => App.closePwaSheet();
function openInstall(host) {
  const head = `<div class="pwa-head"><img src="icons/icon-192.png" alt="" width="56" height="56"><div><b>ثبّت تطبيق <span data-brand="app">${esc(App.brandNames().app)}</span> لتتابع طلبك</b><p>تفتح طلبك بضغطة من الشاشة الرئيسية، وتصلك عليه إشعارات الخطوات القادمة بإذن الله.</p></div></div>`;
  const later = '<button class="btn ghost block" id="instLater" type="button" style="margin-top:8px">لاحقًا</button>';
  const body = isIOS
    ? `<ol class="pwa-steps"><li>اضغط زر المشاركة ${shareIcon} أسفل سفاري.</li><li>اختر «إضافة إلى الشاشة الرئيسية».</li><li>افتح ${appName()} من الشاشة الرئيسية، واكتب رقم طلبك وجوالك مرة واحدة.</li></ol>
      <p class="hint">التطبيق المثبّت لا يرى ما حُفظ في سفاري، لذا احتفظ برقم طلبك.</p>`
    : '<button class="btn gold block" id="instGo" type="button">تثبيت التطبيق</button>';
  App.pwaSheet(head + body + later, s => {
    $('#instLater', s).onclick = closeInstall;
    const go = $('#instGo', s);
    if (go) go.onclick = async () => {
      if (!bip) return App.toast('افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»');
      const p = bip; bip = null; closeInstall(); p.prompt(); try { await p.userChoice; } catch (e) {} installCard(host);
    };
  });
}
function installCard(host) {
  if (!host || isStandalone() || window.__examOn || !(isIOS || bip || isAndroid)) { if (host) host.innerHTML = ''; return; }
  host.innerHTML = `<button type="button" class="inst-bar" id="instBar"><span class="ib-t">📲 ثبّت تطبيق ${appName()} لتتابع طلبك</span><span class="ib-go">طريقة التثبيت</span></button>`;
  $('#instBar', host).onclick = () => openInstall(host);
  let seen = false; try { seen = !!localStorage.getItem(INST_SEEN); localStorage.setItem(INST_SEEN, '1'); } catch (e) { seen = true; }
  if (!seen) openInstall(host);
}
document.addEventListener('apply-installable', () => { const h = document.getElementById('install'); if (h && h.firstChild) installCard(h); });

const arMsg = e => {
  const m = String(e?.message || e || '');
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'تعذّر الاتصال. تأكد من الإنترنت وأعد المحاولة';
  return /[؀-ۿ]/.test(m) ? m : 'حدث خطأ، أعد المحاولة بعد قليل';
};

window.Apply = { DIAL, dialSelect, phoneOf, toWestern, store, installCard, closeInstall, arMsg, PICK, pickField, pwEyes, norm };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
