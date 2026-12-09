// أدوات مشتركة لصفحتَي التسجيل («apply.html») ومتابعة الطلب («request.html») — للمتقدمين بلا حساب
(() => {
'use strict';
const { $, esc, isIOS, isAndroid, isStandalone } = App;

// مفاتيح الدول الأكثر ورودًا (والجوال يُحفظ أرقامًا فقط مع المفتاح، مثل المسار الحالي)
const DIAL = [
  ['966', 'السعودية'], ['967', 'اليمن'], ['20', 'مصر'], ['971', 'الإمارات'], ['965', 'الكويت'], ['974', 'قطر'], ['973', 'البحرين'], ['968', 'عُمان'],
  ['962', 'الأردن'], ['963', 'سوريا'], ['961', 'لبنان'], ['970', 'فلسطين'], ['964', 'العراق'], ['249', 'السودان'], ['218', 'ليبيا'], ['216', 'تونس'],
  ['213', 'الجزائر'], ['212', 'المغرب'], ['222', 'موريتانيا'], ['252', 'الصومال'], ['253', 'جيبوتي'], ['269', 'جزر القمر'], ['90', 'تركيا'],
  ['92', 'باكستان'], ['91', 'الهند'], ['880', 'بنغلاديش'], ['93', 'أفغانستان'], ['60', 'ماليزيا'], ['62', 'إندونيسيا'], ['234', 'نيجيريا'],
  ['251', 'إثيوبيا'], ['254', 'كينيا'], ['221', 'السنغال'], ['235', 'تشاد'], ['44', 'بريطانيا'], ['49', 'ألمانيا'], ['33', 'فرنسا'],
  ['32', 'بلجيكا'], ['31', 'هولندا'], ['46', 'السويد'], ['47', 'النرويج'], ['45', 'الدنمارك'], ['43', 'النمسا'], ['39', 'إيطاليا'],
  ['34', 'إسبانيا'], ['7', 'روسيا'], ['1', 'أمريكا وكندا'], ['61', 'أستراليا']
];
const toWestern = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const dialSelect = (id, sel = '966') => `<select id="${id}" class="dial" aria-label="مفتاح الدولة">${DIAL.map(([c, n]) => `<option value="${c}"${c === sel ? ' selected' : ''}>+${c} ${esc(n)}</option>`).join('')}</select>`;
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

// بطاقة «ثبّت التطبيق» لمتابعة الطلب (بعد التسجيل)
let bip = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; document.dispatchEvent(new Event('apply-installable')); });
const shareIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
function installCard(host) {
  if (!host || isStandalone()) { if (host) host.innerHTML = ''; return; }
  const head = `<b>ثبّت تطبيق سنن لتتابع طلبك</b><p>تفتح طلبك بضغطة من الشاشة الرئيسية، وتصلك عليه إشعارات الخطوات القادمة بإذن الله.</p>`;
  if (isIOS) {
    host.innerHTML = `<section class="ap-card inst">${head}<ol><li>اضغط زر المشاركة ${shareIcon} أسفل سفاري.</li><li>اختر «إضافة إلى الشاشة الرئيسية».</li><li>افتح سنن من الشاشة الرئيسية، واكتب رقم طلبك وجوالك مرة واحدة.</li></ol>
      <p class="hint">التطبيق المثبّت لا يرى ما حُفظ في سفاري، لذا احتفظ برقم طلبك.</p></section>`;
  } else if (bip || isAndroid) {
    host.innerHTML = `<section class="ap-card inst">${head}<button class="btn gold block" id="instGo" type="button">تثبيت التطبيق</button></section>`;
    $('#instGo', host).onclick = async () => {
      if (!bip) return App.toast('افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»');
      const p = bip; bip = null; p.prompt(); try { await p.userChoice; } catch (e) {} installCard(host);
    };
  } else host.innerHTML = '';
}
document.addEventListener('apply-installable', () => { const h = document.getElementById('install'); if (h) installCard(h); });

const arMsg = e => {
  const m = String(e?.message || e || '');
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'تعذّر الاتصال. تأكد من الإنترنت وأعد المحاولة';
  return /[؀-ۿ]/.test(m) ? m : 'حدث خطأ، أعد المحاولة بعد قليل';
};

window.Apply = { DIAL, dialSelect, phoneOf, toWestern, store, installCard, arMsg };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
