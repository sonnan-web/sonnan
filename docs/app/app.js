/* منصة سنن — أدوات مشتركة لكل الصفحات */
(function () {
  'use strict';
  // الآيفون المثبّت: قياس الفراغ بين أسفل الصفحة وأسفل الشاشة (انظر html.vgap في app.css)
  (function () {
    const standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    if (!standalone) return;
    const fit = () => {
      const portrait = window.innerHeight > window.innerWidth;
      const gap = portrait ? Math.round(screen.height - window.innerHeight) : 0;
      const el = document.documentElement;
      // فراغ صغير فقط (منطقة الساعة)؛ الفراغ الكبير يعني لوحة المفاتيح فلا يُغيَّر شيء
      if (gap > 0 && gap <= 100) { el.style.setProperty('--vgap', gap + 'px'); el.classList.add('vgap'); }
      else if (gap <= 0) { el.style.removeProperty('--vgap'); el.classList.remove('vgap'); }
    };
    fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 300));
  })();
  // المشروع التجريبي. عند الانتقال لمشروع المنصة يُغيَّر هذان السطران فقط.
  const SUPABASE_URL = 'https://ijkotzbzpduaqykumqtq.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0Ug3AHf8CWHpa4N1Hp9TvA_Ls7NMXaS';
  // مفتاح جلسة خاص بهذه المنصة حتى لا يختلط بجلسة الصفحات القديمة على نفس النطاق
  // انتهاء الجلسة: في الصفحات التي تتطلب الدخول، رفضُ الخادم طلبًا بـ401 يعني أن الجلسة انتهت أو لم تعد صالحة
  // (طلب المستخدم المسجَّل الممنوعُ يُرفض بـ403 لا 401)، فنُظهر رسالة واضحة ونعيده لصفحة الدخول بدل الخطأ التقني
  let guarded = false, expiredShown = false;
  function sessionExpired() {
    if (expiredShown) return; expiredShown = true;
    try { Object.keys(localStorage).filter(k => k.startsWith('sonnan-app-auth') || k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    const top = (() => { try { return window.top.location.origin === location.origin ? window.top : window; } catch (e) { return window; } })();
    const go = () => top.location.replace('index.html?exp=1');
    try {
      const d = document.createElement('div'); d.className = 'sess-exp'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'sessExpT');
      d.innerHTML = '<div class="sess-exp-box"><div class="sess-exp-ic" aria-hidden="true">🔒</div><h2 id="sessExpT">انتهت جلستك</h2><p>انتهت جلسة الدخول على هذا الجهاز، فسجّل الدخول من جديد لتكمل عملك.</p><button class="btn block" type="button">تسجيل الدخول</button><p class="small muted">سيُنقل تلقائيًا إلى صفحة الدخول خلال لحظات…</p></div>';
      d.querySelector('button').onclick = go; document.body.appendChild(d); d.querySelector('button').focus();
      setTimeout(go, 6000);
    } catch (e) { go(); }
  }
  function guardSession() { guarded = true; }
  // وضع المشاهدة (أعضاء الإدارة): يمنع أي كتابة من المتصفح عدا دوال القراءة المسموحة. الحماية الحقيقية في الخادم (السياسات)، وهذا لرسالة واضحة فقط
  let readOnly = null, staffMode = false;
  const READ_RPC = ['plan_metrics', 'plan_timeline_u', 'plan_timeline_j', 'track_stumbles_agg', 'day_states', 'day_states_j', 'plan_recitations_j', 'day_state_counts', 'honor_board', 'user_last_sign_in', 'exam_paper', 'log_activity', 'log_visit', 'log_visit_diag', 'my_access', 'staff_people', 'staff_students', 'admission_rooms_of', 'plan_duties', 'room_seats_left', 'landing_public', 'email_status', 'rule_matches', 'exam_deadline_states', 'exam_open_date', 'sync_stage_holds', 'update_my_name', 'set_my_password', 'forum_list', 'forum_member_list', 'forum_report_list', 'forum_mark_read', 'forum_unread_total'];
  const setReadOnly = on => { staffMode = true; readOnly = on ? new Set(READ_RPC) : null; };
  // عضو الإدارة: رفض الخادم (السياسات أو «للمشرف فقط») يُعرض برسالة عربية واضحة
  const STAFF_DENY = 'ليست لديك صلاحية لهذا الإجراء';
  const staffDeny = async r => {
    if (!staffMode || r.ok || !String(r.url).includes('/rest/v1/')) return r;
    try {
      const j = await r.clone().json();
      if (j?.code === '42501' || /row-level security|permission denied|للمشرف فقط/.test(j?.message || '')) {
        return new Response(JSON.stringify({ ...j, message: STAFF_DENY, code: '42501' }), { status: r.status, headers: { 'content-type': 'application/json' } });
      }
    } catch (e) { }
    return r;
  };
  const fetchGuard = (url, opts) => {
    const u = String(url), m = String(opts?.method || 'GET').toUpperCase();
    if (readOnly && m !== 'GET' && m !== 'HEAD' && /\/(rest|storage)\/v1\//.test(u)) {
      const rpc = (u.match(/\/rest\/v1\/rpc\/([a-z_0-9]+)/) || [])[1];
      if (!rpc || !readOnly.has(rpc)) {
        setTimeout(() => toast('ليست لديك صلاحية التعديل — حسابك للمشاهدة فقط', true), 0);
        return Promise.resolve(new Response(JSON.stringify({ message: 'ليست لديك صلاحية التعديل', code: '42501' }), { status: 403, headers: { 'content-type': 'application/json' } }));
      }
    }
    return fetchBusy(u, m, url, opts).then(staffDeny);
  };
  // قراءة انتهت مهلتها لأن الخادم مشغول: تُعاد مرة واحدة بعد ثوانٍ. الحفظ لا يُعاد تلقائيًا أبدًا
  const RETRY_RPC = new Set(['plan_metrics', 'plan_metrics_split', 'plan_timeline_u', 'plan_timeline_j', 'track_stumbles_agg', 'day_states', 'day_states_j', 'plan_recitations_j', 'day_state_counts', 'honor_board', 'staff_people', 'staff_students', 'landing_public']);
  const fetchBusy = async (u, m, url, opts) => {
    const r = await fetchRaw(url, opts); if (r.status !== 500 || !u.includes('/rest/v1/')) return r;
    const rpc = (u.match(/\/rest\/v1\/rpc\/([a-z_0-9]+)/) || [])[1]; if (rpc ? !RETRY_RPC.has(rpc) : m !== 'GET') return r;
    try { if ((await r.clone().json())?.code !== '57014') return r; } catch (e) { return r; }
    await new Promise(z => setTimeout(z, 2000 + Math.random() * 2000));
    return fetchRaw(url, opts);
  };
  const fetchRaw = (url, opts) => fetch(url, opts).then(r => { if (r.status === 401 && guarded && String(url).includes('/rest/v1/')) sessionExpired(); return r; });
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storage: window.localStorage, storageKey: 'sonnan-app-auth' },
    global: { fetch: fetchGuard }
  });

  // ===== شعار المنصة: يُرفع من «الصفحة التعريفية» ويحل محل مربع «سنن» في كل الصفحات =====
  const BRAND_KEY = 'sonnan-brand-logo', BRAND_SEL = '.mark,.seal,.logo .m';
  let brandUrl = null; try { brandUrl = localStorage.getItem(BRAND_KEY) || null; } catch (e) { }
  const paintBrand = (root = document) => {
    if (!root || !root.querySelectorAll) return;
    const els = [...(root.matches && root.matches(BRAND_SEL) ? [root] : []), ...root.querySelectorAll(BRAND_SEL)];
    els.forEach(el => {
      if (el.dataset.txt == null && !el.dataset.logo) el.dataset.txt = el.textContent;
      if (brandUrl) {
        if (el.dataset.logo === brandUrl) return;
        el.dataset.logo = brandUrl; el.classList.add('has-logo'); el.textContent = '';
        const im = new Image(); im.alt = el.dataset.txt || 'سنن'; im.decoding = 'async';
        im.onerror = () => { el.textContent = el.dataset.txt || 'سنن'; el.classList.remove('has-logo'); delete el.dataset.logo; };
        im.src = brandUrl; el.appendChild(im);
      } else if (el.dataset.logo) { el.textContent = el.dataset.txt || 'سنن'; el.classList.remove('has-logo'); delete el.dataset.logo; }
    });
  };
  // اسم المنصة واسم الجهة: كل عنصر عليه data-brand يأخذ نصه منهما، وعنوان التبويب بعد «—»
  const NAMES_KEY = 'sonnan-brand-names';
  const brandNames = { platform: 'منصة سنن للتعليم عن بعد', org: 'جمعية سنن التعليمية', app: 'حفاظ' };
  try { Object.assign(brandNames, JSON.parse(localStorage.getItem(NAMES_KEY) || '{}')); } catch (e) { }
  const paintNames = (root = document) => {
    if (root && root.querySelectorAll) [...(root.matches && root.matches('[data-brand]') ? [root] : []), ...root.querySelectorAll('[data-brand]')].forEach(el => { const v = brandNames[el.dataset.brand]; if (v && el.textContent !== v) el.textContent = v; });
    const t = document.title, i = t.lastIndexOf(' — '); if (i < 0) return;
    const suf = t.slice(i + 3), kind = /جمعية/.test(suf) || suf === brandNames.org ? 'org' : /منصة|سنن/.test(suf) || suf === brandNames.platform ? 'platform' : null;
    if (kind && suf !== brandNames[kind]) document.title = t.slice(0, i) + ' — ' + brandNames[kind];
  };
  const setBrandNames = (platform, org, app) => { if (platform) brandNames.platform = platform; if (org) brandNames.org = org; if (app) brandNames.app = app; try { localStorage.setItem(NAMES_KEY, JSON.stringify(brandNames)); } catch (e) { } paintNames(); };
  const setBrand = url => { brandUrl = url || null; try { url ? localStorage.setItem(BRAND_KEY, url) : localStorage.removeItem(BRAND_KEY); } catch (e) { } paintBrand(); };
  const startBrand = () => {
    if (!document.getElementById('brandCss')) { const st = document.createElement('style'); st.id = 'brandCss'; st.textContent = '.has-logo{background:#fff!important;border-color:transparent!important;width:auto!important;min-width:0!important;padding:3px 7px!important;overflow:hidden;box-sizing:border-box}.has-logo{display:inline-flex!important;align-items:center;justify-content:center}.has-logo img{height:auto;width:auto;max-height:100%;max-width:170px;object-fit:contain;display:block}.topbar .has-logo,.top .has-logo,.wl-top .has-logo,.ap-top .has-logo{height:38px!important}.letterhead .seal.has-logo{padding:4px 8px!important}'; document.head.appendChild(st); }
    paintBrand(); paintNames();
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { paintBrand(n); paintNames(n); } }))).observe(document.body, { childList: true, subtree: true });
    const tt = document.querySelector('title'); if (tt) new MutationObserver(() => paintNames(null)).observe(tt, { childList: true, characterData: true, subtree: true });
    db.from('site_brand').select('logo_url,platform_name,org_name,app_name').eq('id', 1).maybeSingle().then(({ data, error }) => { if (error || !data) return; if ((data.logo_url || null) !== brandUrl) setBrand(data.logo_url); if (data.platform_name !== brandNames.platform || data.org_name !== brandNames.org || (data.app_name && data.app_name !== brandNames.app)) setBrandNames(data.platform_name, data.org_name, data.app_name); });
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', startBrand) : startBrand();

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').replace(/[\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
  const fmtNum = (n, d = 0) => n == null || isNaN(n) ? '—' : Number(n).toLocaleString('ar-SA-u-nu-latn', { maximumFractionDigits: d, minimumFractionDigits: 0 });

  // التاريخ بتوقيت مكة
  const todayMakkah = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
  const meetHref = u => { u = String(u || '').trim().replace(/\s+/g, ''); return !u ? '' : /^https?:\/\//i.test(u) ? u : 'https://' + u.replace(/^\/+/, ''); };
  const nowMakkahHM = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  const dowMakkah = () => new Date(todayMakkah() + 'T12:00:00Z').getUTCDay();
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
  const hijri = iso => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00:00Z')); } catch (e) { return ''; } };
  const greg = iso => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso + 'T12:00:00Z'));
  const dayName = iso => DAYS[new Date(iso + 'T12:00:00Z').getUTCDay()];
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  // عدد أيام العمل بين تاريخين (شاملًا) حسب أيام الخطة
  function workdaysBetween(from, to, workdays) {
    if (!from || !to || to < from) return 0;
    let n = 0, d = from, guard = 0;
    while (d <= to && guard++ < 4000) { if (workdays.includes(new Date(d + 'T12:00:00Z').getUTCDay())) n++; d = addDays(d, 1); }
    return n;
  }

  const STATUS = {
    present: { label: 'حاضر', cls: 'ok', color: 'var(--green)' },
    makeup: { label: 'تعويض يوم', cls: 'gold', color: 'var(--gold)' },
    catchup: { label: 'استدراك نقص', cls: 'gold', color: 'var(--orange)' },
    review_only: { label: 'ربط ومراجعة فقط', cls: 'info', color: 'var(--blue)' },
    excused: { label: 'مستأذن', cls: 'violet', color: 'var(--violet)' },
    absent: { label: 'غائب', cls: 'bad', color: 'var(--red)' },
    none: { label: 'لم يُرصد', cls: 'plain', color: 'var(--slate)' }
  };
  // r: حالة نصية أو سجل رصد (التعويض بلا يوم = استدراك نقص)
  const recStatus = r => typeof r === 'string' ? r : r?.status === 'makeup' && !r.makes_up_date ? 'catchup' : r?.status;
  const statusPill = s => { const x = STATUS[recStatus(s)] || STATUS.none; return `<span class="pill ${x.cls}">${x.label}</span>`; };
  const STU_STATUS = { active: ['منتظم', 'ok'], paused: ['موقوف', 'warn'], graduated: ['خاتم', 'info'], withdrawn: ['منسحب', 'bad'], dismissed: ['مفصول', 'bad'] };

  let toastT;
  function toast(msg, bad) { if (/statement timeout/i.test(msg)) msg = 'الخادم مشغول الآن فلم تكتمل العملية ولم يُحفظ شيء. انتظر لحظات ثم أعد المحاولة.'; let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); } t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3400); }

  // جلب كل الصفوف رغم حد الألف صف
  // جلب كل الصفوف: الصفحة الأولى، ثم الصفحات التالية خمسًا خمسًا بالتوازي (بدل واحدة بعد واحدة)
  // first: عدد الصفحات التي تُطلب معًا في الدفعة الأولى (للبيانات المعروف أنها كبيرة، فلا تنتظر الصفحة الأولى ثم البقية)
  async function fetchAll(build, size = 1000, first = 1) {
    let out = [];
    const head = await Promise.all(Array.from({ length: first }, (_, i) => build().range(i * size, (i + 1) * size - 1)));
    for (const r of head) { if (r.error) throw r.error; out = out.concat(r.data || []); if (!r.data || r.data.length < size) return out; }
    for (let from = first * size; ; from += 5 * size) {
      const batch = await Promise.all([0, 1, 2, 3, 4].map(i => build().range(from + i * size, from + (i + 1) * size - 1)));
      for (const r of batch) { if (r.error) throw r.error; out = out.concat(r.data || []); if (!r.data || r.data.length < size) return out; }
    }
  }


  // التحقق من الدخول والدور
  const ME_KEY = 'sonnan-me';
  const passMe = me => { try { sessionStorage.setItem(ME_KEY, JSON.stringify({ me, t: Date.now() })); } catch (e) {} };
  async function requireRole(roles) {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { location.replace('index.html'); return null; }
    // صفحة الدخول تمرّر بيانات المستخدم لمرة واحدة (خلال دقيقة) فلا نطلبها ثانية
    let me = null, error = null;
    try { const c = JSON.parse(sessionStorage.getItem(ME_KEY) || 'null'); sessionStorage.removeItem(ME_KEY); if (c && c.me && c.me.id === session.user.id && Date.now() - c.t < 60000) me = c.me; } catch (e) {}
    if (!me) ({ data: me, error } = await db.from('users').select('id, name, email, role').eq('id', session.user.id).maybeSingle());
    if (error || !me) {
      // لا نقول «حسابك غير مفعّل» إن كان السبب جلسة منتهية: نتحقق من الجلسة لدى الخادم أولًا
      const { error: ue } = await db.auth.getUser();
      if (ue) { location.replace('index.html?exp=1'); return null; }
      await db.auth.signOut(); location.replace('index.html?e=1'); return null;
    }
    if (!roles.includes(me.role)) { location.replace(homeOf(me.role)); return null; }
    guardSession();
    // سجل النشاط: فتح الصفحة (لغير الطلاب؛ الخادم يتجاهل الطلاب والمكرر)
    if (me.role !== 'student') logView('page', location.pathname.split('/').pop().replace('.html', '') || 'index');
    return me;
  }
  // عضو الإدارة: يُجلب نطاقه وصلاحياته؛ الموقوف أو المنتهي يخرج، ومن لا يملك القسم يعود للوحة. يُرجع null إن غادر الصفحة
  async function staffGate(me, perm) {
    if (me.role !== 'staff') return { all: true };
    const { data: acc } = await db.rpc('my_access');
    if (!acc || !acc.active) { try { await db.auth.signOut({ scope: 'local' }); } catch (e) {} location.replace('index.html?staff=1'); return null; }
    // perm: قسم الدخول، أو [قسم الدخول، ...أقسام يُعدَّل منها في الصفحة]
    const editKeys = Array.isArray(perm) ? perm : perm ? [perm] : [];
    if (editKeys[0] && !['view', 'edit'].includes(acc.perms?.[editKeys[0]])) { location.replace('admin.html'); return null; }
    // المشاهدة فقط ما لم يملك التعديل في أحد أقسام الصفحة (الخادم يتحقق من كل إجراء بقسمه ونطاقه)
    setReadOnly(!editKeys.some(k => acc.perms?.[k] === 'edit'));
    return acc;
  }
  // سجل النشاط: الدخول وفتح الصفحات والأقسام وملفات الطلاب. لا يؤخر شيئًا ولا يُظهر خطأ
  const logView = (kind, section = null, student = null, summary = null) => { try { db.rpc('log_activity', { p_kind: kind, p_section: section, p_student: student, p_summary: summary }).then(() => {}, () => {}); } catch (e) { } };
  // البريد: حذف المسافات ورموز الاتجاه الخفية التي تُنسخ من الجوال (الخادم ينظّفه أيضًا)
  const cleanEmail = v => String(v || '').replace(/[\s\u00A0\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '').toLowerCase();
  const homeOf = role => role === 'admin' ? 'admin.html' : role === 'teacher' ? 'teacher.html' : role === 'staff' ? 'admin.html' : 'student.html';
  // الخروج يمسح الجلسة من الجهاز دائمًا حتى لو فشل طلب الخادم (مثل جلسة منتهية)، وإلا تعيد صفحة الدخول المستخدم إلى لوحته
  async function logout() {
    try { await Promise.race([db.auth.signOut(), new Promise(r => setTimeout(r, 4000))]); } catch (e) {}
    try { await db.auth.signOut({ scope: 'local' }); } catch (e) {}
    try { Object.keys(localStorage).filter(k => k === 'sonnan-app-auth' || k.startsWith('sonnan-app-auth') || k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    location.replace('index.html?out=1');
  }

  // يحفظ ما اختاره المستخدم في كل جدول (الفرز والبحث والتصفية وعدد الصفوف) ما دام في القسم نفسه، فلا يضيع عند إعادة رسم الصفحة بعد أي إجراء
  const DT_KEEP = new Map();
  const resetTables = () => DT_KEEP.clear();
  let lastPress = null;
  ['click', 'change'].forEach(t => document.addEventListener(t, e => { lastPress = e.target; }, true));
  // يحفظ موضع التمرير وملء الشاشة قبل إعادة الرسم، ويعيد دالة تسترجعهما بعدها.
  // تغيير الفلتر أو فتح شاشة أخرى ليس إجراءً على صف، فلا يُسترجع التمرير بعده
  function keepPlace(old) {
    const sig = h => [...$$('.sec-h > b, .acbar-t', h).map(x => x.textContent), ...$$('[id$="Tbl"]', h).map(x => x.id)].join('|');
    const wraps = h => $$('[id$="Tbl"]', h).map(x => [x.id, $('.tbl-wrap', x)]).filter(x => x[1]);
    const nav = !!lastPress && old.contains(lastPress) && !lastPress.closest('tbody');
    const s = sig(old), y = window.scrollY, inner = wraps(old).map(([id, w]) => [id, w.scrollTop, w.scrollLeft]);
    const full = $('.is-full', old), fy = full ? full.scrollTop : 0;
    if (full) document.body.style.overflow = '';
    const back = h => {
      const card = full && full.id ? $$('[id]', h).find(x => x.id === full.id) : null;
      if (card && !card.classList.contains('is-full')) $('.full-btn', card)?.click();
      if (nav || !s || s !== sig(h)) return false;
      window.scrollTo({ top: y, behavior: 'instant' }); if (card) card.scrollTop = fy;
      const now = Object.fromEntries(wraps(h));
      inner.forEach(([id, t, l]) => { if (now[id]) { now[id].scrollTop = t; now[id].scrollLeft = l; } });
      return true;
    };
    back.nav = nav; return back;
  }

  // جدول قابل للفرز والبحث والتصفية
  // cols: [{key, label, num?, html?(row), val?(row), filter?:true}]
  function dataTable(el, opts) {
    const st = { sortKey: opts.sortKey || null, dir: opts.dir || 1, q: '', filters: {}, shown: opts.pageSize || 100 };
    // جداول النوافذ الجانبية تبدأ جديدة كل مرة
    const keepId = el.id && !el.closest('.drawer') ? el.id : null, was = keepId && DT_KEEP.get(keepId);
    if (was) {
      if (was.sortKey && opts.cols.some(c => c.key === was.sortKey)) { st.sortKey = was.sortKey; st.dir = was.dir; }
      if (was.shown > st.shown) st.shown = was.shown;
      if (!opts.noTools) { st.q = was.q || ''; Object.entries(was.filters || {}).forEach(([k, v]) => { if (v !== '' && opts.cols.some(c => c.key === k && c.filter)) st.filters[k] = v; }); }
    }
    const keep = o => { if (keepId) DT_KEEP.set(keepId, { ...DT_KEEP.get(keepId), ...o }); };
    const valOf = (c, r) => c.val ? c.val(r) : r[c.key];
    function draw() {
      let rows = opts.rows.slice();
      if (st.q) { const q = norm(st.q); rows = rows.filter(r => opts.cols.some(c => norm(valOf(c, r)).includes(q))); }
      // كل قائمة تعرض ما يوافق البحث والمختار في بقية القوائم فقط
      const base = rows, onF = Object.entries(st.filters).filter(([, v]) => v !== '').map(([k, v]) => [k, v, opts.cols.find(c => c.key === k)]);
      const pass = skip => { const F = onF.filter(([k]) => k !== skip); return F.length ? base.filter(r => F.every(([, v, c]) => String(valOf(c, r) ?? '') === v)) : base; };
      rows = pass().slice();
      st.last = rows;
      if (st.sortKey) { const c = opts.cols.find(c => c.key === st.sortKey) || { key: st.sortKey, num: true }; rows.sort((a, b) => { let x = valOf(c, a), y = valOf(c, b); if (x == null || x === '') return 1; if (y == null || y === '') return -1; return (c.num ? (x - y) : String(x).localeCompare(String(y), 'ar')) * st.dir; }); }
      const filterCols = opts.cols.filter(c => c.filter);
      el.innerHTML = `<div class="tbl-tools"${opts.noTools ? ' hidden' : ''}>
          <input type="search" placeholder="بحث…" value="${esc(st.q)}" data-q aria-label="بحث">
          ${filterCols.map(c => { const cur = st.filters[c.key], all = pass(c.key).map(r => valOf(c, r)); if (cur && !all.some(v => String(v ?? '') === cur)) all.push(cur); const vals = [...new Set(all.filter(v => v != null && v !== ''))].sort((a, b) => String(a).localeCompare(String(b), 'ar')); return `<select data-f="${c.key}" aria-label="${esc(c.label)}"><option value="">${esc(c.label)}: الكل</option>${vals.map(v => `<option value="${esc(v)}"${st.filters[c.key] === String(v) ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`; }).join('')}
          ${onF.length ? '<button class="btn ghost sm" type="button" data-fclr>إلغاء التصفية</button>' : ''}${opts.tools || ''}
        </div>
        <div class="tbl-wrap"><table><thead>${opts.cols.some(c => c.group) ? `<tr class="grp-row">${opts.cols.reduce((a, c) => { const g = c.group || ''; if (a.length && a[a.length - 1].g === g) a[a.length - 1].n++; else a.push({ g, n: 1 }); return a; }, []).map(x => `<th colspan="${x.n}" class="${x.g ? 'tgrp' : ''}">${esc(x.g)}</th>`).join('')}</tr>` : ''}<tr>${opts.cols.map(c => `<th class="sortable${c.num ? ' num' : ''}" data-s="${c.key}">${esc(c.label)}${st.sortKey === c.key ? `<span class="arr">${st.dir > 0 ? '▲' : '▼'}</span>` : ''}</th>`).join('')}</tr></thead>
        <tbody>${rows.slice(0, st.shown).map((r, i) => `<tr${opts.onRow ? ' class="click"' : ''} data-i="${opts.rows.indexOf(r)}">${opts.cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.html ? c.html(r) : esc(valOf(c, r) ?? '—')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${opts.cols.length}" class="muted" style="text-align:center;padding:18px">لا توجد نتائج</td></tr>`}</tbody></table></div>
        <div class="tbl-foot"><span>${rows.length} من ${opts.rows.length}</span>${rows.length > st.shown ? `<button class="btn ghost sm" data-more>عرض المزيد</button>` : ''}</div>`;
      $('[data-q]', el).addEventListener('input', e => { st.q = e.target.value; keep({ q: st.q }); const pos = e.target.selectionStart; draw(); const i = $('[data-q]', el); i.focus(); i.setSelectionRange(pos, pos); });
      $$('[data-f]', el).forEach(s => s.onchange = () => { st.filters[s.dataset.f] = s.value; keep({ filters: { ...st.filters } }); draw(); });
      const fx = $('[data-fclr]', el); if (fx) fx.onclick = () => { st.filters = {}; keep({ filters: {} }); draw(); };
      $$('th[data-s]', el).forEach(th => th.onclick = () => { const k = th.dataset.s; if (st.sortKey === k) st.dir *= -1; else { st.sortKey = k; st.dir = opts.cols.find(c => c.key === k).num ? -1 : 1; } keep({ sortKey: st.sortKey, dir: st.dir }); draw(); });
      const m = $('[data-more]', el); if (m) m.onclick = () => { st.shown += opts.pageSize || 100; keep({ shown: st.shown }); draw(); };
      if (opts.onRow) $$('tbody tr[data-i]', el).forEach(tr => tr.addEventListener('click', e => { if (e.target.closest('button,a,input,select')) return; opts.onRow(opts.rows[+tr.dataset.i]); }));
      if (opts.after) opts.after(el);
    }
    draw();
    const api = { redraw: draw, setRows(r) { opts.rows = r; draw(); }, getRows: () => st.last || opts.rows,
      showAll(on) { if (on) { st.keep = st.shown; st.shown = Infinity; } else if (st.keep) { st.shown = st.keep; st.keep = 0; } draw(); } };
    el._dt = api;
    return api;
  }

  // تصدير صفوف إلى ملف إكسل: cols = [[العنوان, دالة القيمة], ...]
  function exportXlsx(fileName, sheetName, cols, rows) {
    if (!window.XLSX) return toast('أداة الإكسل لم تُحمَّل بعد، أعد المحاولة', true);
    const aoa = [cols.map(c => c[0]), ...rows.map(r => cols.map(c => { const v = c[1](r); return v == null ? '' : v; }))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = cols.map(c => ({ wch: Math.max(10, String(c[0]).length + 4) }));
    ws['!views'] = [{ RTL: true }];
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, fileName + '.xlsx');
    toast('صُدّر ' + rows.length + ' صف');
  }
  // زر ملء الشاشة لبطاقة
  function fullscreenBtn(card) {
    const b = document.createElement('button'); b.className = 'full-btn'; b.type = 'button'; b.textContent = 'ملء الشاشة';
    b.onclick = () => { const on = !card.classList.contains('is-full'); card.classList.toggle('is-full', on); b.textContent = on ? 'إغلاق ملء الشاشة' : 'ملء الشاشة'; document.body.style.overflow = on ? 'hidden' : ''; };
    return b;
  }

  // نافذة جانبية
  function drawer(title, html, onMount) {
    closeDrawer();
    const back = document.createElement('div'); back.className = 'drawer-back'; back.id = 'drawerBack';
    const d = document.createElement('aside'); d.className = 'drawer'; d.id = 'drawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', title);
    d.innerHTML = `<div class="dh"><b>${esc(title)}</b><button class="pillbtn" type="button" id="drawerClose">إغلاق</button></div><div class="db">${html}</div>`;
    document.body.append(back, d);
    back.onclick = closeDrawer; $('#drawerClose').onclick = closeDrawer;
    if (onMount) onMount($('.db', d));
    return d;
  }
  function closeDrawer() { $('#drawer')?.remove(); $('#drawerBack')?.remove(); }
  // نص إلى الحافظة؛ ولمتصفح يمنعها: يُحدَّد النص في العنصر ليُنسخ يدويًا
  async function copyText(txt, el) {
    try { await navigator.clipboard.writeText(txt); toast('نُسخت الرسالة'); return true; } catch (e) { /* البديل أدناه */ }
    let ok = false;
    if (el) { const r = document.createRange(), g = getSelection(); r.selectNodeContents(el); g.removeAllRanges(); g.addRange(r); try { ok = document.execCommand('copy'); } catch (e) { ok = false; } }
    toast(ok ? 'نُسخت الرسالة' : 'تعذّر النسخ: النص محدَّد، فانسخه يدويًا', !ok); return ok;
  }
  // نافذة ما بعد التسجيل، واحدة في كل المنصة (الإجراءات وقبول الطلبات): ما تم، ثم الرسالة مع «فتح واتساب» و«نسخ الرسالة».
  // o = { title, done: [['ok'|'bad'|'warn', نص]], phone, msg }
  function waBox(o) {
    const num = String(o.phone || '').replace(/\D/g, '').replace(/^00/, ''), C = { ok: '#1f7a4d', bad: '#b42318', warn: '#9a6a00' };
    drawer(o.title, `<div class="stack" id="waBox">
      ${(o.done || []).map(([k, t]) => `<div style="font-weight:700;color:${C[k]}">${k === 'ok' ? '✔' : '!'} ${esc(t)}</div>`).join('')}
      ${num && o.msg ? `<div class="card c-green" style="padding:10px 12px"><b class="small">رسالة الواتساب</b> <span class="hint">لم تُرسل بعد، ترسلها أنت من المحادثة <span dir="ltr">+${esc(num)}</span></span>
        <div id="waMsg" class="small" style="white-space:pre-line;margin-top:8px;padding:8px 10px;border-radius:8px;background:#f3f7f7;max-height:45vh;overflow:auto">${esc(o.msg)}</div>
        <div class="row" style="justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-top:10px"><a class="btn" id="waOpen" target="_blank" rel="noopener" href="https://wa.me/${num}?text=${encodeURIComponent(o.msg)}">فتح واتساب</a><button class="btn ghost" type="button" id="waCopy">نسخ الرسالة</button></div></div>` : ''}
      <button class="btn ghost" type="button" id="waClose">إغلاق</button></div>`, r => {
      $('#waClose', r).onclick = closeDrawer; const c = $('#waCopy', r); if (c) c.onclick = () => copyText(o.msg, $('#waMsg', r)); });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); $$('.is-full').forEach(c => c.querySelector('.full-btn')?.click()); } });

  // تأكيد داخل الصفحة (المتصفح المضمَّن قد يمنع confirm)
  function confirmBox(msg, okLabel = 'تأكيد', danger = true) {
    return new Promise(res => {
      drawer('تأكيد', `<p style="font-size:14px;line-height:1.8">${esc(msg)}</p><div class="row" style="justify-content:flex-start"><button class="btn ${danger ? 'danger' : ''}" id="cbOk">${esc(okLabel)}</button><button class="btn ghost" id="cbNo">إلغاء</button></div>`, root => {
        $('#cbOk', root).onclick = () => { closeDrawer(); res(true); };
        $('#cbNo', root).onclick = () => { closeDrawer(); res(false); };
      });
    });
  }

  // قبل بدء الاختبار الإلكتروني: تعليمات وتحذير، ولا يبدأ حتى يُقرّ بقراءتها
  const qWord = n => n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n <= 10 ? n + ' أسئلة' : n + ' سؤالًا';
  const minWord = n => n === 1 ? 'دقيقة واحدة' : n === 2 ? 'دقيقتان' : n <= 10 ? n + ' دقائق' : n + ' دقيقة';
  function examIntro(info = {}) {
    return new Promise(res => {
      const meta = [info.questions ? `<li>عدد الأسئلة: <b>${qWord(+info.questions)}</b></li>` : '',
        `<li>المدة: <b>${info.minutes ? minWord(+info.minutes) + '</b>، تبدأ من ضغطك «ابدأ الاختبار» ولا تتوقف' : 'بلا وقت محدد</b>'}</li>`,
        info.max ? `<li>المحاولة: <b>${info.attemptNo || 1} من ${info.max}</b></li>` : '',
        info.pass != null ? `<li>درجة النجاح: <b>${+info.pass}٪</b></li>` : ''].join('');
      drawer('قبل أن تبدأ الاختبار', `<div style="display:grid;gap:12px;font-size:14px;line-height:1.9">
        ${info.title ? `<b style="font-size:16px">${esc(info.title)}</b>` : ''}
        <ul style="margin:0;padding-inline-start:20px">${meta}</ul>
        <div role="alert" style="border:2px solid #b42318;background:#fde8e6;color:#7a1a12;border-radius:12px;padding:10px 12px">
          <b>تنبيه مهم</b>
          <ul style="margin:6px 0 0;padding-inline-start:20px">
            <li>بمجرد ضغطك «ابدأ الاختبار» تُحتسب لك محاولة.</li>
            <li>لا تخرج من صفحة الاختبار حتى تسلّم: لا تبدّل التطبيق، ولا تفتح إشعارًا أو رسالة، ولا تقفل الشاشة، ولا تحدّث الصفحة ولا ترجع.</li>
            <li><b>أي خروج من الصفحة يسلّم اختبارك فورًا بما أجبت عنه</b>، ويُصحَّح، وما لم تُجب عنه لا درجة له.</li>
            <li>قبل البدء: فعّل وضع «عدم الإزعاج»، وتأكد من الإنترنت وشحن جهازك.</li>
          </ul></div>
        ${info.instructions ? `<p style="white-space:pre-line;margin:0">${esc(info.instructions)}</p>` : ''}
        <label style="display:flex;gap:8px;align-items:center;font-weight:800;cursor:pointer"><input type="checkbox" id="exAgree" style="width:20px;height:20px"> قرأت التعليمات وفهمتها</label>
        <div class="row" style="justify-content:flex-start;gap:8px"><button class="btn" type="button" id="exGo" disabled>ابدأ الاختبار</button><button class="btn ghost" type="button" id="exNo">ليس الآن</button></div></div>`, root => {
        $('#exAgree', root).onchange = e => { $('#exGo', root).disabled = !e.target.checked; };
        $('#exGo', root).onclick = () => { closeDrawer(); res(true); };
        $('#exNo', root).onclick = () => { closeDrawer(); res(false); };
        const cl = $('#drawerClose'), bk = $('#drawerBack');
        if (cl) cl.onclick = () => { closeDrawer(); res(false); };
        if (bk) bk.onclick = () => { closeDrawer(); res(false); };
      });
    });
  }
  // طلب يصل ولو أُغلقت الصفحة (keepalive): للتسليم عند الخروج من الاختبار
  function rpcBeacon(fn, args, token) {
    const h = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return fetch(SUPABASE_URL + '/rest/v1/rpc/' + fn, { method: 'POST', keepalive: true, headers: h, body: JSON.stringify(args) })
      .then(r => r.ok ? r.json() : null).catch(() => null);
  }
  // مراقبة الخروج من صفحة الاختبار: إخفاء الصفحة، أو مغادرتها، أو تغيير القسم، أو ترك نافذتها ثانية كاملة
  function examGuard(onLeave) {
    let fired = false, bt = null;
    window.__examOn = true;
    const fire = why => { if (fired) return; fired = true; off(); onLeave(why); };
    const vis = () => { if (document.visibilityState === 'hidden') fire('hidden'); };
    const hide = () => fire('pagehide');
    const hash = () => fire('hash');
    const blur = () => { clearTimeout(bt); bt = setTimeout(() => { if (!document.hasFocus() && document.visibilityState !== 'hidden') fire('blur'); }, 1000); };
    const focus = () => clearTimeout(bt);
    const off = () => { window.__examOn = false; clearTimeout(bt); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', hide);
      window.removeEventListener('hashchange', hash); window.removeEventListener('blur', blur); window.removeEventListener('focus', focus); window.onbeforeunload = null; };
    document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', hide);
    window.addEventListener('hashchange', hash); window.addEventListener('blur', blur); window.addEventListener('focus', focus);
    window.onbeforeunload = e => { e.preventDefault(); e.returnValue = ''; };
    return { off, get fired() { return fired; } };
  }
  // شريط التنبيه أثناء الاختبار
  // شريط ثابت أثناء الاختبار: التنبيه بسطر واحد والعدّاد بجانبه، يبقى ظاهرًا مع النزول
  // top: مقدار المسافة من أعلى الشاشة (تحت الشريط العلوي إن وُجد)
  const examBar = (hasDeadline, top = 0) => `<div class="exam-bar" role="alert" style="top:${+top || 0}px"><span class="eb-msg">⚠️ الخروج من الصفحة ينهي الاختبار</span><b id="tmr" class="eb-tmr">${hasDeadline ? '' : 'بلا وقت'}</b></div>`;
  // قبل التسليم: الأسئلة التي لم يُجب عنها بأرقامها، مع الرجوع إلى أولها أو التسليم
  // cards: بطاقات الأسئلة بترتيبها في الصفحة. يرجع true للتسليم
  const examEmpty = v => v == null || v === '' || (Array.isArray(v) && !v.length);
  function examSubmitCheck(questions, ans, cards) {
    const miss = questions.map((q, i) => examEmpty(ans[q.id]) ? i + 1 : 0).filter(Boolean);
    cards = [...(cards || [])];
    cards.forEach((c, i) => c.classList.toggle('q-miss', miss.includes(i + 1)));
    if (!miss.length) return confirmBox('تسليم الاختبار الآن؟ لا يمكن التعديل بعد التسليم.', 'تسليم', false);
    const msg = miss.length === 1 ? `لم تُجب عن السؤال رقم <b>${miss[0]}</b>.` : `لم تُجب عن هذه الأسئلة: <b>${miss.join('، ')}</b>.`;
    return new Promise(res => {
      drawer('أسئلة بلا إجابة', `<p style="font-size:14px;line-height:1.9">${msg} ما لم تُجب عنه لا درجة له. هل تريد التسليم؟</p>
        <div class="row" style="justify-content:flex-start;gap:8px"><button class="btn" id="cbBack">ارجع للسؤال ${miss[0]}</button><button class="btn ghost" id="cbOk">سلّم الآن</button></div>`, root => {
        $('#cbOk', root).onclick = () => { closeDrawer(); res(true); };
        $('#cbBack', root).onclick = () => { closeDrawer(); res(false); const c = cards[miss[0] - 1]; if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); const f = c.querySelector('input,textarea'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 400); } };
      });
    });
  }
  // تزول علامة «بلا إجابة» عن السؤال حين يُجاب عنه
  const examMissClear = form => form.addEventListener('input', ev => { const c = ev.target.closest('.q-miss'); if (c) c.classList.remove('q-miss'); });

  // اتحاد نطاقات الحفظ (يقبل الكسور، لا يعد المكرر مرتين)
  function unionCount(ranges) {
    const rs = ranges.filter(r => r[0] != null && r[1] != null && r[0] > 0).map(([a, b]) => [Math.min(a, b) - 0.5, Math.max(a, b) + 0.5]).sort((a, b) => a[0] - b[0]);
    let total = 0, cur = null;
    for (const r of rs) { if (!cur || r[0] > cur[1]) { if (cur) total += cur[1] - cur[0]; cur = r.slice(); } else cur[1] = Math.max(cur[1], r[1]); }
    if (cur) total += cur[1] - cur[0];
    return total;
  }

  // يوم الخطة الحالي للطالب
  // أيام التوقف للاختبار (assign.holds) لا تُقدّم الخطة
  // مسار الطالب حسب التنفيذ الفعلي (plan_timeline): صف لكل يوم عمل فيه يوم الخطة الذي كان عليه، وكم تقدّم، وما بلغه في المهمة الأساسية
  // صفوف المسار: لطالب واحد صفًا صفًا، ولكل الطلاب في رد واحد (كل صفحة كانت تعيد الحساب كاملًا في الخادم)
  const TL_COLS = ['student_id', 'plan_id', 'dt', 'day_n', 'adv', 'cov0', 'cov1', 'kind', 'stumble', 'has_main', 't_day_n', 't_adv', 't_cov0', 't_cov1'];
  const timelineRows = async studentId => {
    if (studentId) return fetchAll(() => db.rpc('plan_timeline_u', { p_student: studentId, p_plan: null }).order('student_id').order('dt'));
    const { data, error } = await db.rpc('plan_timeline_j', { p_student: null, p_plan: null }); if (error) throw error;
    return (data || []).map(r => Object.fromEntries(TL_COLS.map((k, i) => [k, r[i]])));
  };
  // rowsP: وعد صفوف بدأ تحميلها مسبقًا (حتى تُحمَّل بالتوازي مع بقية البيانات)
  async function loadTimeline(assigns, studentId, rowsP) {
    const list = (assigns || []).filter(Boolean); if (!list.length) { if (rowsP) rowsP.catch(() => {}); return; }
    const rows = await (rowsP || timelineRows(studentId));
    const by = {}; (rows || []).forEach(r => (by[r.student_id] ||= []).push(r));
    list.forEach(a => { a.tl = by[a.student_id] || []; a.tlMap = Object.fromEntries(a.tl.map(r => [r.dt, r])); });
  }
  // صف المسار لليوم d، أو آخر صف قبله
  function tlAt(assign, d) {
    if (!assign?.tl?.length) return null;
    if (assign.tlMap?.[d]) return assign.tlMap[d];
    let lo = 0, hi = assign.tl.length - 1, best = null;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (assign.tl[m].dt <= d) { best = assign.tl[m]; lo = m + 1; } else hi = m - 1; }
    return best;
  }
  // «مستقلان»: للطالب مؤشر يتقدم بتعليمه، وللمعلم مؤشر يتقدم برصد التسميع (side = 't')
  const sepMode = plan => plan?.pointer_mode === 'separate';
  const tView = (r, plan, side) => r && side === 't' && sepMode(plan) ? { ...r, day_n: r.t_day_n ?? r.day_n, adv: r.t_adv ?? r.adv, cov0: r.t_cov0 ?? r.cov0, cov1: r.t_cov1 ?? r.cov1 } : r;
  // أيام تجاوزها يوم الطالب لأنه سمّعها عند معلمه (اللحاق بالتسميع): لم ينفّذها، ولا تُحسب عليه
  const jumpedDays = assign => { const out = new Set(); let p = null; (assign?.tl || []).forEach(r => { if (p) for (let n = p.day_n + p.adv; n < r.day_n; n++) out.add(n); p = r; }); return out; };
  // جانب الإنجاز والختم وتوقف المرحلة: التسميع (افتراضيًا) أو التنفيذ
  const measureSide = plan => sepMode(plan) && plan.measure_by !== 'execution' ? 't' : 's';
  // after: بعد رصد ذلك اليوم (لنموذج المعلم)، وإلا فيوم الخطة في بدايته
  function planDayFor(assign, plan, daysCount, onDate, after, side) {
    if (!assign || !plan) return null;
    const d = onDate || todayMakkah(), wd = plan.workdays || [0, 1, 2, 3, 4];
    if (assign.tl) {
      const r = tView(tlAt(assign, d), plan, side), cap = daysCount || 1;
      if (!r) return Math.min(Math.max(1, assign.start_day || 1), cap);
      return Math.min(Math.max(1, r.dt === d && !after ? r.day_n : r.day_n + r.adv), cap);
    }
    let n = workdaysBetween(assign.start_date, d, wd);
    (assign.holds || []).forEach(h => { const a = h.hold_from > assign.start_date ? h.hold_from : assign.start_date; const e = h.hold_to ? addDays(h.hold_to, -1) : d; const b = e < d ? e : d; if (a <= b) n -= workdaysBetween(a, b, wd); });
    return Math.min(Math.max(1, (assign.start_day || 1) + n - 1), daysCount || 1);
  }
  // مقدار المهمة الأساسية المطلوب في يوم: يبدأ بعد آخر ما رُصد له، فيُضاف الباقي من الأيام السابقة لواجب اليوم
  function dueRange(assign, P, dayN, d, after, side) {
    const mc = (P?.cols || []).find(c => c.is_progress && !c.detail_of && ['start', 'single'].includes(c.range_role));
    if (!mc || mc.range_role !== 'start' || !assign?.tl) return null;
    const mp = (P.cols || []).find(c => c.id === mc.pair_column_id), v = P.days?.[dayN]?.vals || {};
    const num = x => x != null && x !== '' && !isNaN(+x) ? +x : null, f = num(v[mc.id]), t = mp ? num(v[mp.id]) : f;
    if (f == null || t == null) return null;
    const r = tView(tlAt(assign, d || todayMakkah()), P, side); if (!r) return { mc, mp, from: f, to: t, carry: 0, planFrom: f };
    const cov = +(r.dt === (d || todayMakkah()) && !after ? r.cov0 : r.cov1);
    const from = cov + 1 <= t ? cov + 1 : f;
    // انتهت أيام الخطة: المؤشر تقدّم من آخر يوم سابقًا، فالمطلوب الباقي من المهمة الأساسية فقط
    const nd = Math.max(0, ...Object.keys(P.days || {}).map(Number)), dd = d || todayMakkah();
    const beyond = dayN >= nd && (assign.tl || []).some(x => x.dt < dd && x.kind === 'work' && (v2 => v2.day_n === nd && v2.adv > 0)(tView(x, P, side)));
    const fin = beyond ? Math.max(t, ...Object.values(P.days || {}).map(x => num(x.vals?.[(mp || mc).id])).filter(x => x != null)) : t;
    if (beyond) return { mc, mp, from: cov + 1, to: fin, planFrom: cov + 1, carry: 0, ahead: 0, cov, beyond: true, done: cov >= fin, unit: (String(mc.header).match(/(?:من|إلى)\s+([^\s\d]+)/) || [])[1] || '' };
    return { mc, mp, from, to: t, planFrom: f, carry: Math.max(0, f - from), ahead: Math.max(0, from - f), cov, covered: cov >= t, unit: (String(mc.header).match(/(?:من|إلى)\s+([^\s\d]+)/) || [])[1] || '' };
  }
  // قيم واجب اليوم بعد القواعد: المحفوظ مسبقًا لا يُطلب، والربط والمراجعة لا يتجاوزان ما حفظه، وبعد آخر يوم يُطلب الباقي فقط
  function capDue(P, vals, due) {
    const out = { ...(vals || {}) }, notes = {};
    if (!due || due.cov == null) return { vals: out, notes };
    const num = x => x != null && x !== '' && !isNaN(+x) ? +x : null, cov = due.cov, u = due.unit ? ' ' + due.unit : '';
    if (due.covered || due.done) { delete out[due.mc.id]; if (due.mp) delete out[due.mp.id]; }
    (P.cols || []).filter(c => c.range_role === 'start' && c.pair_column_id && !c.is_progress && !c.detail_of && c.value_type === 'number').forEach(c => {
      const f = num(out[c.id]), t = num(out[c.pair_column_id]); if (f == null || t == null) return;
      if (due.beyond) { delete out[c.id]; delete out[c.pair_column_id]; notes[c.id] = 'انتهت أيام الخطة: المطلوب إكمال الباقي فقط، ويمكن رصد هذه المهمة إن سمّعها.'; }
      else if (f > cov) { delete out[c.id]; delete out[c.pair_column_id]; notes[c.id] = `لا تُطلب اليوم: مقررها (${f}–${t}) لم يحفظه بعد، فهو حافظ حتى ${cov}${u}.`; }
      else if (t > cov) { out[c.pair_column_id] = cov; notes[c.id] = `قُصرت على ما حفظه: حتى ${cov} بدل ${t}.`; }
    });
    return { vals: out, notes };
  }
  // هل الطالب متوقف للاختبار في هذا اليوم؟
  const holdOn = (assign, d) => (assign?.holds || []).find(h => d >= h.hold_from && (!h.hold_to || d < h.hold_to)) || null;
  // يوم نهاية المرحلة ويوم التوقف من أيام الخطة (P.days بالرقم)
  function stageBounds(P, st) {
    const days = Object.values(P.days || {}).sort((a, b) => a.day_number - b.day_number);
    const num = v => v != null && v !== '' && !isNaN(+v) ? +v : null;
    const e = st.end_column_id && num(st.end_value) != null ? days.find(d => num(d.vals?.[st.end_column_id]) != null && num(d.vals[st.end_column_id]) >= +st.end_value) : null;
    if (!e) return { end_day: null, stop_day: null };
    if (st.hold_enabled === false) return { end_day: e.day_number, stop_day: null };
    const sc = st.stop_column_id || st.end_column_id;
    const s = st.stop_value != null && st.stop_value !== '' ? days.find(d => num(d.vals?.[sc]) != null && num(d.vals[sc]) >= +st.stop_value)
      : days.find(d => d.day_number > e.day_number && d.vals?.[sc] != null && d.vals[sc] !== '' && d.vals[sc] !== false);
    // آخر مرحلة: لا يوم بعدها، فيُفتح اختبارها بعد آخر يوم في الخطة
    const fromVal = st.stop_value != null && st.stop_value !== '', last = days[days.length - 1].day_number + 1;
    return { end_day: e.day_number, stop_day: s ? s.day_number : fromVal ? null : last };
  }
  // حالة كل مرحلة لطالب: كم باقٍ لإنهائها (حسب أساسها: أيام الخطة، أو ما سمّعه، أو ما نفّذه)، وهل ينتظر الاختبار، ودرجته
  // X = { P (cols, days), stages, exams (بالمرحلة), attempts, assign (holds), recs, progress: Set(plan_day_id|column_id) }
  function stageStatus(X) {
    const { P, assign } = X; if (!P || !assign || !(X.stages || []).length) return [];
    const nDays = Object.keys(P.days || {}).length, dayN = planDayFor(assign, P, nDays, todayMakkah(), true, measureSide(P));
    const days = Object.values(P.days || {}).sort((a, b) => a.day_number - b.day_number);
    const num = v => v != null && v !== '' && !isNaN(+v) ? +v : null;
    const out = []; let from = 0;
    X.stages.forEach(st => {
      const b = stageBounds(P, st), col = (P.cols || []).find(c => c.id === st.end_column_id);
      if (!b.end_day || !col) return;
      const pair = col.pair_column_id;
      let cur = null;
      if (st.basis === 'recitation') (X.recs || []).forEach(r => { if (!['present', 'makeup', 'review_only'].includes(r.status)) return; [col.id, pair].forEach(k => { const v = num(r.vals?.[k]); if (v != null && (cur == null || v > cur)) cur = v; }); });
      else if (st.basis === 'execution') days.forEach(d => { if (d.day_number > dayN) return; if ([col.id, pair].some(k => X.progress?.has(d.id + '|' + k))) { const v = num(d.vals?.[col.id]); if (v != null && (cur == null || v > cur)) cur = v; } });
      else if (assign.tl?.length && col.is_progress) cur = +assign.tl[assign.tl.length - 1].cov1 || null;  // ما بلغه فعلًا في المهمة الأساسية
      else for (let k = dayN - 1; k >= 1 && cur == null; k--) cur = num(P.days[k]?.vals?.[col.id]);
      const to = +st.end_value, c = cur ?? from;
      const e = X.exams?.[st.id], mine = e ? (X.attempts || []).filter(a => a.exam_id === e.id) : [], best = mine.filter(a => a.status === 'graded').sort((a, b) => (+b.score || 0) - (+a.score || 0))[0];
      const hold = (assign.holds || []).find(h => h.stage_id === st.id);
      const passed = mine.some(a => a.passed);
      const state = passed ? 'passed' : hold && !hold.hold_to ? (mine.some(a => a.status === 'submitted') ? 'grading' : 'hold') : c >= to ? 'done' : 'progress';
      const unit = (String(col.header).match(/(?:من|إلى)\s+([^\s\d]+)/) || [])[1] || '';
      out.push({ st, b, e, unit, from, to, cur: c, remaining: Math.max(0, to - c), pct: Math.min(100, Math.max(0, Math.round((c - from) / ((to - from) || 1) * 100))), state, best, tries: mine.length, hold });
      from = to;
    });
    return out;
  }
  // مهمة ما قبل الاختبار: المرحلة تطلب تنفيذ مهمة محددة عددًا من الأيام بعد إتمامها، يوزَّع نطاقها على الأيام
  // stages: مراحل الخطة. تُرجع { st, i, n, from, to, colId } لليوم d، أو null
  function preTaskFor(a, stages, d) {
    const row = (a?.tl || []).find(r => r.dt === d);
    if (!row || !['pretask', 'leave', 'vacation'].includes(row.kind)) return null;
    const h = (a.holds || []).find(h => h.hold_from <= d && (!h.hold_to || d < h.hold_to)); if (!h) return null;
    const st = (stages || []).find(x => x.id === h.stage_id); if (!st || st.pre_mode !== 'task' || !st.pre_task || !(+st.pre_days > 0)) return null;
    // يوم الاستئذان والإجازة لا يُحسب من أيام المهمة: ترتيب اليوم = أيام المهمة قبله + 1
    const i = (a.tl || []).filter(r => r.dt >= h.hold_from && r.dt < d && r.kind === 'pretask').length + 1, n = +st.pre_days; if (i > n) return null;
    const sorted = (stages || []).slice().sort((x, y) => x.seq - y.seq), prev = sorted[sorted.indexOf(st) - 1];
    const from = st.pre_from != null ? +st.pre_from : prev?.end_value != null ? +prev.end_value + 1 : 1, to = st.pre_to != null ? +st.pre_to : +st.end_value;
    const full = st.pre_split === 'full', chunk = Math.max(1, Math.ceil((to - from + 1) / n)), f = from + (i - 1) * chunk;
    return { st, i, n, full, allFrom: from, allTo: to, from: full ? from : Math.min(f, to), to: full ? to : Math.min(to, f + chunk - 1), colId: st.pre_task, kind: row.kind };
  }
  // نص مطلوب اليوم في أيام ما قبل الاختبار: مع المدى الكامل دائمًا
  // يوم واحد: النطاق فقط. مقسّم على أيام: نصيب اليوم مع النطاق كله. كاملًا كل يوم: النطاق مع أنه يُعاد كل يوم
  const daysN = n => n === 2 ? 'يومين' : n > 2 && n < 11 ? n + ' أيام' : n + ' يومًا';
  const preRange = pre => pre.n <= 1 ? `${fmtNum(pre.from)} إلى ${fmtNum(pre.to)}`
    : pre.full ? `${fmtNum(pre.from)} إلى ${fmtNum(pre.to)} كاملة (تُعاد كاملة كل يوم، على ${daysN(pre.n)})`
    : `${fmtNum(pre.from)} إلى ${fmtNum(pre.to)}${pre.allFrom !== pre.from || pre.allTo !== pre.to ? ` (النطاق كله ${fmtNum(pre.allFrom)}–${fmtNum(pre.allTo)} مقسّم على ${daysN(pre.n)})` : ''}`;
  // شرح أيام ما قبل الاختبار للمعلم: يتغير حسب عدد الأيام وطريقة التوزيع وحال الطالب اليوم
  const preNote = (pre, taskName, dayN) => { const one = pre.n <= 1, off = pre.kind === 'leave' || pre.kind === 'vacation';
    return `<b>قبل اختبار «${esc(pre.st.name)}» — ${one ? 'يوم واحد' : `يوم ${fmtNum(pre.i)} من ${fmtNum(pre.n)}`}</b><br>
      المطلوب اليوم: <b>${esc(taskName || 'المهمة')}</b> ${preRange(pre)}<br>
      <span class="small">${one ? 'هذا اليوم لا يُحسب' : 'هذه الأيام لا تُحسب'} من أيام الخطة، فيبقى الطالب على <b>اليوم ${fmtNum(dayN)}</b> حتى ${one ? 'ينتهي منه' : 'ينتهي منها'}.
      ${off ? `والطالب اليوم ${pre.kind === 'leave' ? 'مستأذن' : 'في إجازة'}، فلا يُحسب عليه تعثر.` : `ويُرصد ${one ? 'فيه' : 'فيها'} الحضور كالمعتاد، ومن لم يسمّع يُحسب عليه تعثر.`}</span>`; };
  // الاختبار عند المعلم: يرى الأسئلة وإجاباتها الصحيحة، ويرصد صح أو خطأ لكل سؤال فتُحسب الدرجة
  // خانة درجة السؤال: كاملة، ‎+‎، الرقم، −، صفر — تبدأ فارغة حتى يحدد المصحح الدرجة
  function markStepper(q, val) {
    const max = +q.points || 0, v = val == null || val === '' ? '' : +val;
    return `<div class="mstep" data-ms="${q.id}"><button type="button" class="ms-full" data-mset="${max}">كاملة</button><button type="button" class="ms-b" data-mstep="1" aria-label="زيادة نصف درجة">+</button>`
      + `<input type="number" inputmode="decimal" data-mk="${q.id}" min="0" max="${max}" step="0.25" value="${v}" placeholder="—" aria-label="درجة السؤال من ${max}"><button type="button" class="ms-b" data-mstep="-1" aria-label="نقص نصف درجة">−</button>`
      + `<button type="button" class="ms-zero" data-mset="0">صفر</button><span class="hint">من ${max}</span></div>`;
  }
  function wireSteppers(root, onChange) {
    $$('.mstep', root).forEach(box => {
      const inp = $('[data-mk]', box), max = +inp.max, clamp = x => Math.min(max, Math.max(0, Math.round(x * 4) / 4));
      const set = x => { inp.value = x === '' ? '' : clamp(x); box.classList.toggle('done', inp.value !== ''); onChange && onChange(inp.dataset.mk, inp.value === '' ? null : +inp.value); };
      $$('[data-mstep]', box).forEach(b => b.onclick = () => { const d = +b.dataset.mstep * 0.5; set(inp.value === '' ? (d > 0 ? d : max + d) : +inp.value + d); });
      $$('[data-mset]', box).forEach(b => b.onclick = () => set(+b.dataset.mset));
      inp.onchange = () => set(inp.value === '' ? '' : +inp.value);
      box.classList.toggle('done', inp.value !== '');
    });
  }
  // stu.appId: متقدم (اختبار القبول عند المعلم) بدل طالب
  async function oralExam(stu, exam, onDone) {
    const { data: paper, error } = stu.appId ? await db.rpc('start_app_oral_exam', { p_app: stu.appId }) : await db.rpc('start_oral_exam', { p_exam: exam.id, p_student: stu.id });
    if (error) return toast(error.message, true);
    const qs = paper.questions || [], mk = {};
    Object.entries(paper.marks || {}).forEach(([k, v]) => mk[k] = v);
    const isOk = (q, k) => Array.isArray(q.answer) ? q.answer.includes(k) : k === q.answer;
    const ansTxt = q => q.kind === 'mcq' ? (q.options || [])[q.answer] : q.kind === 'tf' ? (q.answer === true ? 'صح' : q.answer === false ? 'خطأ' : '') : q.answer;
    drawer(`${paper.title}: ${stu.name}`, `<div class="stack">
      <div class="hintbox">المحاولة ${paper.attempt_no} من ${paper.max_attempts}${paper.form ? ' · النموذج ' + formName(paper.form) : ''} · النجاح من ${+paper.pass_score}٪. ${stu.appId ? 'من نجح يُقبل تلقائيًا في فترته. اسأل المتقدم' : 'اسأل الطالب'}، ثم حدّد درجة كل سؤال: «كاملة» أو «صفر» أو جزء منها بـ+ و−.</div>
      ${qs.map((q, i) => `<div class="hist" data-q="${q.id}"><b class="ml">${i + 1}. ${esc(q.text)}</b> <span class="hint">(${+q.points} درجة)</span>
        ${q.kind === 'mcq' || q.kind === 'multi' ? `${q.kind === 'multi' ? `<div class="hint">أكثر من إجابة صحيحة · التصحيح ${q.grading === 'all' ? 'الكل أو لا شيء' : 'جزئي'}</div>` : ''}<div class="small">${(ml => (q.options || []).map((o, k) => `<span class="ml" style="${ml ? 'display:block;padding:3px 0;border-top:1px dashed var(--soft-line);' : ''}${isOk(q, k) ? 'color:var(--green);font-weight:700' : ''}">${isOk(q, k) ? '✓ ' : ''}${esc(o)}</span>`).join(ml ? '' : ' · '))((q.options || []).some(o => String(o).includes('\n')))}</div>` : ansTxt(q) ? `<div class="small ml" style="color:var(--green);font-weight:700">الإجابة: ${esc(ansTxt(q))}</div>` : '<div class="small muted">إجابة مفتوحة يقدّرها المعلم</div>'}
        ${markStepper(q, mk[q.id])}</div>`).join('') || '<div class="empty">لا توجد أسئلة في هذا الاختبار.</div>'}
      <div class="row"><span>الدرجة</span><b id="oxS">—</b></div>
      <label class="f">ملاحظات<textarea id="oxN"></textarea></label>
      <button class="btn" id="oxGo" type="button">اعتماد النتيجة</button></div>`, root => {
      const total = qs.reduce((x, q) => x + (+q.points || 0), 0);
      const upd = () => { const got = qs.reduce((x, q) => x + (+mk[q.id] || 0), 0); $('#oxS', root).textContent = Object.keys(mk).length ? fmtNum(total ? got / total * 100 : 0, 1) + '٪' : '—'; };
      wireSteppers(root, (id, v) => { if (v == null) delete mk[id]; else mk[id] = v; upd(); });
      upd();
      $('#oxGo', root).onclick = async () => {
        if (qs.some(q => mk[q.id] == null)) return toast('حدّد درجة كل سؤال', true);
        const { error } = await db.rpc('grade_attempt', { p_attempt: paper.attempt, p_marks: mk, p_notes: $('#oxN', root).value.trim() || null }); if (error) return toast(error.message, true);
        if (stu.appId) { const got = qs.reduce((x, q) => x + (+mk[q.id] || 0), 0), ok = total && got / total * 100 >= +paper.pass_score;
          toast(ok ? 'نجح المتقدم، ويُقبل تلقائيًا في فترته' : 'سُجّلت النتيجة: غير مجتاز'); closeDrawer(); onDone && onDone(); return; }
        const { data: r2 } = await db.from('exam_attempts').select('score, passed').eq('id', paper.attempt).single();
        // إشعار الطالب بالنتيجة يُرسل من الخادم داخل grade_attempt
        toast(r2?.passed ? 'اجتاز الطالب الاختبار' : 'سُجّلت النتيجة: غير مجتاز'); closeDrawer(); onDone && onDone();
      };
    });
  }
  const formName = n => ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'][n - 1] || String(n);
  const BASIS = { plan: 'حسب التنفيذ الفعلي', recitation: 'حسب ما سمّعه للمعلم', execution: 'حسب ما نفّذه الطالب' };
  // الختم المتوقع بسرعة الطالب الفعلية: أيام الإنجاز الباقية ÷ (أيام منجزة لكل يوم خطة مضى)
  function finishDate(m, P) {
    if (!m || !m.ach_total) return null;
    if (!m.ach_left) return { done: true };
    const rate = m.elapsed ? m.ach_days / m.elapsed : 0; if (!rate) return { never: true };
    let need = Math.ceil(m.ach_left / rate), d = todayMakkah(), g = 0; const wd = P?.workdays || [0, 1, 2, 3, 4];
    while (need > 0 && g++ < 4000) { d = addDays(d, 1); if (wd.includes(new Date(d + 'T12:00:00Z').getUTCDay())) need--; }
    return { date: d, rate };
  }
  const finishText = f => !f ? '—' : f.done ? 'ختم الخطة' : f.never ? 'لم يبدأ الإنجاز' : greg(f.date);
  // ===== نظام التنبيهات والإنذارات =====
  // لكل مسار (التسميع عند المعلم، التنفيذ عند الطالب إن كان يُحتسب) سُلّم: كل [n] تعثر ← تنبيه، كل [n] تنبيه ← إنذار، [n] إنذار ← فصل
  // ويُعدّ في «مدة العدّ» (البرنامج كاملًا، أو كل شهر، أو كل عدد أيام) ويبدأ من جديد في كل مدة
  const ORD = ['أول', 'ثانٍ', 'ثالث', 'رابع', 'خامس', 'سادس', 'سابع', 'ثامن', 'تاسع', 'عاشر'];
  const ordinal = n => ORD[n - 1] || ('رقم ' + n);
  // المستويات: قائمة تحددها في الضوابط لكل مسار، الأول يُحسب من أيام التعثر وكل مستوى بعده من الذي قبله
  // (توافق مع الضوابط القديمة: تنبيه/إنذار/الفصل)
  function discRules(P) {
    const R = P?.discipline_rules || {}, num = v => v == null || v === '' || isNaN(+v) ? null : +v, tracks = [];
    const legacy = pre => { const a = num(R[pre + '_alert'] ?? (pre === 'rec' ? R.alert_after : null)), w = num(R[pre + '_warn']), d = num(R[pre + '_dismiss'] ?? (pre === 'rec' ? R.escalate_after : null)), L = [];
      if (a) L.push({ name: 'تنبيه', every: a }); if (a && w) L.push({ name: 'إنذار', every: w }); if (a && w && d) L.push({ name: 'الفصل', every: d }); return L; };
    const lv = k => (Array.isArray(R.levels?.[k]) ? R.levels[k] : legacy(k === 'recitation' ? 'rec' : 'exe')).filter(x => x && String(x.name || '').trim() && +x.every > 0).map(x => ({ name: String(x.name).trim(), every: +x.every }));
    if (P && P.recitation_mode !== 'none') tracks.push({ key: 'recitation', label: 'التسميع', who: 'المعلم', levels: lv('recitation') });
    if (P && P.student_execution === 'counts') tracks.push({ key: 'execution', label: 'التنفيذ', who: 'الطالب', levels: lv('execution') });
    tracks.forEach(t => t.configured = t.levels.length > 0);
    return { period: R.period || 'month', days: num(R.period_days) || 7, start: null, leaveMax: num(R.leave_max ?? R.leave_max_month), execLeaveMax: num(R.exec_leave_max), makeup: num(R.makeup_within_days), leaveMakeup: num(R.leave_makeup_days), keepStumble: R.makeup_keeps_stumble === 'true', tracks };
  }
  const MONTH_FMT = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  // المدة التي يقع فيها اليوم d، أو مدة سابقة (offset سالب)
  function periodFor(rules, start, d, offset) {
    d = d || todayMakkah(); offset = offset || 0;
    if (rules.period === 'program') return { key: 'all', from: start || '2000-01-01', to: d, label: 'البرنامج كاملًا', canPrev: false };
    if (rules.period === 'days') {
      const n = rules.days || 7, anchor = rules.start || start || d, idx = Math.floor(daysBetween(anchor, d) / n) + offset;
      const from = addDays(anchor, idx * n), to = addDays(from, n - 1);
      return { key: String(idx), from, to, label: `${greg(from)} – ${greg(to)}`, canPrev: idx > 0 };
    }
    const dt = new Date(d.slice(0, 7) + '-01T12:00:00Z'); dt.setUTCMonth(dt.getUTCMonth() + offset);
    const from = dt.toISOString().slice(0, 10), e = new Date(dt); e.setUTCMonth(e.getUTCMonth() + 1); e.setUTCDate(0);
    return { key: from.slice(0, 7), from, to: e.toISOString().slice(0, 10), label: MONTH_FMT.format(dt), canPrev: !start || from > start };
  }
  // «مستحق إنذار لواجب التسميع | وتنبيه لواجب التنفيذ في نوفمبر 2026» حسب مستويات الخطة ومدتها ومساراتها
  function duePhrase(sb) {
    let first = true;
    const parts = (sb.tracks || []).filter(t => t.n).map(t => {
      if (t.top < 0) return `متعثر في واجب ${t.name}`;
      const nm = t.levels[t.top].name, c = t.counts[t.top], lv = c > 1 ? nm + ' ' + ordinal(c) : nm, pre = first && !/^مستحق/.test(lv) ? 'مستحق ' : ''; first = false;
      return pre + lv + ' لواجب ' + t.name; });
    return parts.map((x, i) => (i ? 'و' : '') + x).join(' | ') + (sb.window ? ' في ' + sb.window : '');
  }
  const daysAr = n => n === 1 ? 'يومًا واحدًا' : n === 2 ? 'يومين' : n > 2 && n < 11 ? n + ' أيام' : n + ' يومًا';
  const periodName = r => r.period === 'program' ? 'البرنامج كاملًا' : r.period === 'days' ? `كل ${r.days} ${r.days > 2 && r.days < 11 ? 'أيام' : 'يومًا'}` : 'كل شهر';
  // السُّلّم: عدد كل مستوى، وأعلى مستوى بلغه الطالب
  function ladder(n, levels) {
    const counts = []; let prev = n;
    (levels || []).forEach(L => { const c = Math.floor(prev / L.every); counts.push(c); prev = c; });
    let top = -1; counts.forEach((c, i) => { if (c > 0) top = i; });
    const last = levels?.length > 1 && top === levels.length - 1;
    const label = top < 0 ? (n ? 'متعثر' : 'منتظم') : last ? (/^مستحق/.test(levels[top].name) ? levels[top].name : levels[top].name + ' (مستحق)') : levels[top].name + ' ' + ordinal(counts[top]);
    return { n, counts, top, label, sev: top < 0 ? (n ? 1 : 0) : last ? 9 : top + 2 };
  }
  const LEGACY_KIND = { alert: 0, warning: 1, dismissal: 2 };
  // حالة الطالب في مدة: لكل مسار أيام التعثر والمستحق وما صدر فعلًا وما ينتظر الاعتماد
  function discStatus(P, start, byTrack, events, offset) {
    const R = discRules(P), per = periodFor(R, start, todayMakkah(), offset), inP = x => x >= per.from && x <= per.to;
    const all = new Set();
    const tracks = R.tracks.map(t => {
      const dates = (byTrack?.[t.key] || []).filter(inP); dates.forEach(x => all.add(x));
      const l = ladder(dates.length, t.levels), ev = (events || []).filter(e => (e.track || 'recitation') === t.key && e.status !== 'revoked' && inP(e.event_date));
      const lvOf = e => e.level != null ? e.level : /^L\d+$/.test(e.kind) ? +e.kind.slice(1) : LEGACY_KIND[e.kind] ?? 0;
      const issuedAt = i => Math.max(0, ...ev.filter(e => lvOf(e) === i).map(e => e.seq || 1));
      // يُعرض للإصدار أعلى مستوى استُحق ولم يصدر
      const pending = [];
      for (let i = l.counts.length - 1; i >= 0; i--) if (l.counts[i] > issuedAt(i)) {
        const last = t.levels.length > 1 && i === t.levels.length - 1;
        pending.push({ kind: 'L' + i, level: i, seq: l.counts[i], label: last ? t.levels[i].name : t.levels[i].name + ' ' + ordinal(l.counts[i]), track: t.key }); break; }
      const issued = t.levels.map((L, i) => issuedAt(i) ? (t.levels.length > 1 && i === t.levels.length - 1 ? L.name : L.name + ' ' + ordinal(issuedAt(i))) : null).filter(Boolean).join(' · ');
      return { ...t, name: t.label, ...l, dates, issued, pending };
    });
    const sev = Math.max(0, ...tracks.map(t => t.sev)), hit = tracks.filter(t => t.n);
    const label = !hit.length ? 'منتظم' : hit.map(t => t.label + (tracks.length > 1 ? ' (' + t.name + ')' : '')).join(' · ');
    return { rules: R, per, tracks, inWin: all.size, sev, label, pending: tracks.flatMap(t => t.pending) };
  }
  // جملة المثال لمستويات مسار
  // لغة ألوان المستويات: من الأخف (أصفر) إلى الأشد (أحمر داكن) حسب ترتيب المستوى من عددها
  const LV_SCALE = [[242, 201, 76], [224, 123, 79], [214, 69, 80], [142, 27, 42]];
  function levelColor(i, n) {
    const t = n > 1 ? Math.min(1, Math.max(0, i / (n - 1))) : 0, x = t * (LV_SCALE.length - 1), k = Math.min(LV_SCALE.length - 2, Math.floor(x)), f = x - k;
    const c = LV_SCALE[k].map((v, j) => Math.round(v + (LV_SCALE[k + 1][j] - v) * f)), rgb = `rgb(${c.join(',')})`;
    return { c: rgb, bg: `color-mix(in srgb,${rgb} 14%,#fff)`, bd: `color-mix(in srgb,${rgb} 45%,#fff)`, fg: t > .55 ? rgb : `color-mix(in srgb,${rgb} 70%,#3a2a00)` };
  }
  const levelPill = (i, n, text) => { const L = levelColor(i, n); return `<span class="pill" style="color:${L.fg};background:${L.bg};border-color:${L.bd}">${text}</span>`; };
  function ladderExample(levels) {
    if (!levels?.length) return '';
    let need = 1; const parts = [];
    levels.forEach((L, i) => { need *= L.every; const last = levels.length > 1 && i === levels.length - 1;
      parts.push(i === 0 ? `كل ${L.every} ${L.every > 2 && L.every < 11 ? 'أيام' : 'يوم'} تعثر ← ${L.name}` : `كل ${L.every} من «${levels[i - 1].name}» ← ${last ? 'مستحق: ' : ''}${L.name}`);
      if (i > 0) parts[parts.length - 1] += ` (بعد ${need} ${need > 2 && need < 11 ? 'أيام' : 'يومًا'} تعثر في المدة)`; });
    return 'مثال: ' + parts.join('، ثم ') + '.';
  }
  // للأقسام الأخرى: m من plan_metrics، وbyTrack (اختياري) من track_stumbles
  function stumbleInfo(m, P, opts) {
    opts = opts || {}; const R = discRules(P);
    const byTrack = opts.byTrack || Object.fromEntries(R.tracks.map(t => [t.key, m?.stumble_dates || []]));
    const st = discStatus(P, opts.start, byTrack, opts.events, 0);
    return { ...st, total: m?.stumbles || 0, window: st.per.label, last: (m?.stumble_dates || [])[0] || null };
  }
  // الاستئذان في المدة: من أيام المسار (استئذان مقبول أو مستأذن عند المعلم)
  // رسالة الإجراء الجاهزة: قالب لكل خطة في «نظام الانضباط» بمتغيرات بين قوسين {…}
  const ACT_MSG_VARS = [['الاسم', 'الاسم الأول للطالب'], ['البرنامج', 'اسم الخطة'], ['المعلم', 'اسم معلمه'], ['التعثر', 'مثل: تعثر 3 أيام في التسميع'], ['الفترة', 'من أول المدة حتى يوم الإجراء'], ['المستحق', 'من سُلّم الانضباط، مثل: إنذار أول'], ['الاستئذان', 'عدد مرات الاستئذان في المدة، مثل: 3 من 4']];
  const ACT_MSG_DEFAULT = 'السلام عليكم ورحمة الله {الاسم}،\nلاحظنا {التعثر} {الفترة}.\nوبحسب نظام الانضباط في البرنامج يترتب على ذلك: {المستحق}.\nنسأل الله أن يعينك ويبارك في وقتك وجهدك.\nما الذي يعيقك عن مواصلة الخطة؟\n\nإدارة برنامج {البرنامج}';
  // السطر الذي فيه متغير فارغ يُحذف كله، فلا تظهر جملة ناقصة
  function fillActMsg(tpl, vals) {
    return String(tpl || ACT_MSG_DEFAULT).split('\n').filter(line => { const ks = [...line.matchAll(/\{([^{}]+)\}/g)].map(m => m[1].trim()); return !ks.some(k => k in vals && !String(vals[k] ?? '').trim()); })
      .map(line => line.replace(/\{([^{}]+)\}/g, (m, k) => (k.trim() in vals ? String(vals[k.trim()]) : m))).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function leaveInfo(assign, P, per) {
    const R = discRules(P), used = (assign?.tl || []).filter(r => r.kind === 'leave' && r.dt >= per.from && r.dt <= per.to).length;
    return { used, max: R.leaveMax, over: R.leaveMax != null ? Math.max(0, used - R.leaveMax) : 0 };
  }
  // لوحة الطالب عند اختياره للرصد (المعلم والمشرف): الالتزام التراكمي والضبط ومراحل خطته
  async function studentPanel(box, stu, assign, P) {
    if (!box) return; box.innerHTML = '';
    if (!assign || !P) return;
    const [{ data: pc }, { data: st }, { data: rc }] = await Promise.all([
      db.rpc('plan_metrics', { p_plan: assign.plan_id, p_from: null, p_to: null, p_student: stu.id }),
      db.from('plan_stages').select('*').eq('plan_id', assign.plan_id).order('seq'),
      db.from('plan_recitations').select('status, vals').eq('student_id', stu.id).is('superseded_by', null)]);
    const stages = st || [];
    let exams = {}, attempts = [], progress = new Set(), holds = assign.holds;
    if (stages.length) {
      const [{ data: ex }, { data: at }, { data: hs }, pr] = await Promise.all([
        db.from('exams').select('*').in('stage_id', stages.map(x => x.id)),
        db.from('exam_attempts').select('exam_id, status, score, passed').eq('student_id', stu.id),
        db.from('stage_holds').select('*').eq('student_id', stu.id),
        stages.some(x => x.basis === 'execution') ? db.from('plan_progress').select('plan_day_id, column_id').eq('student_id', stu.id) : Promise.resolve({ data: [] })]);
      (ex || []).forEach(e => exams[e.stage_id] = e); attempts = at || []; holds = hs || holds; (pr.data || []).forEach(x => progress.add(x.plan_day_id + '|' + x.column_id));
    }
    if (!box.isConnected) return;
    const list = stageStatus({ P, stages, exams, attempts, assign: { ...assign, holds }, recs: rc || [], progress });
    const m = (pc || [])[0] || { iltizam: null, dabt: null };
    box.innerHTML = stagePanelHtml(list, m, P);
    // إشارة للمعلم: استأذن الطالب اليوم من صفحته عن التنفيذ (التسميع على حاله)
    if (P.student_execution === 'counts') db.from('exec_leaves').select('id').eq('student_id', stu.id).eq('leave_date', todayMakkah()).is('cancelled_at', null).limit(1).then(({ data }) => {
      if (data?.length && box.isConnected) box.insertAdjacentHTML('afterbegin', '<div class="note" style="border-inline-start:3px solid var(--violet);margin-bottom:8px">الطالب مستأذن اليوم عن <b>التنفيذ</b> من صفحته. الاستئذان عن التسميع منفصل، ويسجّله المعلم «مستأذن» إن رأى ذلك.</div>');
    }, () => {});
    $$('[data-oral]', box).forEach(b => b.onclick = () => { const x = list.find(y => y.e?.id === b.dataset.oral); if (x) oralExam(stu, x.e, () => studentPanel(box, stu, assign, P)); });
  }
  // لوحة مراحل الطالب (للمعلم والمشرف عند اختياره للرصد)
  function stagePanelHtml(list, commit, P) {
    const fin = P && commit?.ach_total ? finishDate(commit, P) : null, sb = P && commit ? stumbleInfo(commit, P) : null;
    const S = { progress: ['', ''], done: ['أنهى المرحلة', 'info'], hold: ['بانتظار الاختبار', 'warn'], grading: ['بانتظار التصحيح', 'violet'], passed: ['اجتاز', 'ok'] };
    return `<div class="card" style="--a:var(--gold);padding:10px 12px;margin-bottom:10px">
      ${commit ? `<div class="row small" style="margin-bottom:${list.length ? 6 : 0}px;flex-wrap:wrap;gap:4px 12px"><span>الالتزام اليومي <b style="font-size:15px">${commit.iltizam == null ? '—' : Math.round(+commit.iltizam) + '٪'}</b></span><span>الضبط <b style="font-size:15px">${commit.dabt == null ? '—' : Math.round(+commit.dabt) + '٪'}</b></span>${commit.ach != null ? `<span title="${commit.ach_days} من ${commit.ach_due} مستحق حتى أمس">الإنجاز <b style="font-size:15px">${Math.round(+commit.ach)}٪</b></span>` : ''}${fin ? `<span>الختم المتوقع <b>${finishText(fin)}</b></span>` : ''}${sb && sb.inWin ? `<span class="pill ${sb.sev >= 3 ? 'bad' : 'warn'}" title="تعثر ${daysAr(sb.inWin)}">${esc(duePhrase(sb))}</span>` : ''}</div>` : ''}
      ${(() => { const row = (x, n) => `<div style="padding:5px 0;border-top:1px dashed var(--line,#e5e5e5)"><div class="row small"><b>${esc(x.st.name)}${n ? ` <span class="hint" style="font-weight:400">(${list.indexOf(x) + 1} من ${list.length})</span>` : ''}</b><span>${x.state === 'progress' ? `باقي <b>${fmtNum(x.remaining)}</b> ${esc(x.unit)}` : `<span class="pill ${S[x.state][1]}">${S[x.state][0]}</span>`}${x.best ? ` · الاختبار <b>${fmtNum(x.best.score, 1)}٪</b>${x.state !== 'passed' ? ` (${x.tries} من ${x.e.max_attempts})` : ''}` : ''}</span></div>
        ${x.state === 'hold' && x.e?.mode === 'oral' ? `<div class="row" style="margin-top:4px;justify-content:flex-start;gap:6px"><button class="btn sm gold" type="button" data-oral="${x.e.id}">اختبار الطالب الآن</button><span class="hint">يُختبر عندك: تظهر لك الأسئلة وإجاباتها</span></div>` : ''}
        ${x.state === 'progress' ? `<div style="height:6px;border-radius:5px;background:#eef2f2;margin-top:4px;overflow:hidden"><div style="height:100%;width:${x.pct}%;background:linear-gradient(90deg,#CBB994,#0F2F33)"></div></div>` : ''}</div>`;
        if (list.length <= 1) return list.map(x => row(x, false)).join('');
        let ci = list.findIndex(x => x.state !== 'passed' && x.state !== 'done'); if (ci < 0) ci = list.length - 1;
        return row(list[ci], true) + `<details style="margin-top:4px" ontoggle="this.previousElementSibling.hidden = this.open"><summary class="small" style="cursor:pointer;color:var(--muted,#6b7b7e)">عرض كل المراحل (${list.length})</summary>${list.map(x => row(x, true)).join('')}</details>`; })()}</div>`;
  }
  const isRecitationDay = (plan, iso) => { if (!plan || plan.recitation_mode === 'none') return false; const d = new Date(iso + 'T12:00:00Z').getUTCDay(); return plan.recitation_mode === 'daily' ? plan.workdays.includes(d) : plan.recitation_days.includes(d); };
  const TASKS = { memo: 'حفظ', link: 'ربط', review: 'مراجعة', repeat: 'تكرار', explain: 'شرح', listen: 'سماع', custom: 'مهمة' };
  const taskName = c => c.task === 'custom' ? (c.task_label || 'مهمة أخرى') : TASKS[c.task];
  // وحدة العمود من اسمه («حفظ من حديث» ← حديث)
  const unitOf = c => ((String(c?.header || '').match(/(?:من|إلى)\s+([^\s\d]+)/) || [])[1] || '');
  // المهمة الأساسية في الخطة: عمودها وزوجه واسمها ووحدتها (بها يُعدّ «المنجز» في لوحة الشرف والتقارير)
  function mainTask(P) {
    const cols = (P?.cols || []).slice().sort((a, b) => (a.seq || 0) - (b.seq || 0));
    const mc = cols.find(c => c.is_progress && !c.detail_of && ['start', 'single'].includes(c.range_role)); if (!mc) return null;
    const mp = cols.find(c => c.id === mc.pair_column_id) || null;
    return { mc, mp, name: taskName(mc) || mc.header, unit: unitOf(mc) || unitOf(mp) };
  }
  // يجمع العمودين المرتبطين في مهمة واحدة
  // عمود «تفاصيل لمهمة» (detail_of) لا يكون مهمة مستقلة: يُعرض داخل بطاقة مهمته
  const detailOf = (c, cols) => c.detail_of || (c.pair_column_id && cols.find(x => x.id === c.pair_column_id)?.detail_of) || null;
  function buildTask(c, cols, used) {
    if (c.pair_column_id) { const o = cols.find(x => x.id === c.pair_column_id); if (o) { used[o.id] = 1; const [a, b] = c.range_role === 'start' ? [c, o] : [o, c]; return { key: a.id, name: taskName(a), from: a, to: b, cols: [a, b], task: a.task, executor: a.executor }; } }
    return { key: c.id, name: taskName(c), single: c, cols: [c], task: c.task, executor: c.executor };
  }
  function groupTasks(cols, filterFn) {
    const out = [], used = {}, det = [], dUsed = {};
    cols.forEach(c => {
      if (used[c.id] || !filterFn(c)) return;
      if (detailOf(c, cols)) { if (!dUsed[c.id]) det.push(buildTask(c, cols, dUsed)); return; }
      out.push(buildTask(c, cols, used));
    });
    det.forEach(d => { const parent = out.find(t => t.cols.some(c => c.id === detailOf(d.cols[0], cols))); if (parent) (parent.details ||= []).push(d); });
    return out;
  }
  // قيم تفاصيل المهمة لعرضها داخل بطاقتها: [[اسم، قيمة]]
  const taskDetails = (t, vals) => (t.details || []).map(d => { const v = d.single ? vals?.[d.single.id] : null; const a = d.from ? vals?.[d.from.id] : null, b = d.to ? vals?.[d.to.id] : null;
    const txt = d.single ? (v == null || v === '' ? null : String(v)) : (a == null && b == null ? null : (d.from.value_type === 'text' ? `${a ?? '؟'} ← ${b ?? '؟'}` : fmtRange(d.from, a, b)));
    return txt == null ? null : [String((d.single || d.from).header).replace(/\s*(من|إلى)\s*$/, '').replace(/\s+(من|إلى)\s+/, ' ').trim(), txt]; }).filter(Boolean);

  // ===== الأوزان والتقييم =====
  // الوزن الفارغ يأخذ الباقي من 100 بالتساوي؛ والنتيجة نِسَب مجموعها 1
  function normWeights(ws) {
    const has = w => w != null && w !== '' && !isNaN(+w);
    const given = ws.filter(has).reduce((a, w) => a + +w, 0), free = ws.filter(w => !has(w)).length, rest = Math.max(0, 100 - given);
    const out = ws.map(w => has(w) ? +w : (free ? rest / free : 0)); const tot = out.reduce((a, b) => a + b, 0);
    return tot ? out.map(w => w / tot) : ws.map(() => 1 / (ws.length || 1));
  }
  const taskWeight = t => { const c = t.cols.find(c => c.weight != null && c.weight !== ''); return c ? +c.weight : null; };
  const isViewOnly = t => t.executor === 'info' || t.single?.value_type === 'url';
  // المهام التي يقيّمها المعلم بالأخطاء: المعلّمة «تقييم الضبط» وتظهر له، ونسبتها grade_weight
  const gradedTasks = P => groupTasks(P.cols, c => c.executor === 'teacher' || c.executor === 'both').filter(t => t.cols.some(c => c.graded));
  const gradeWeight = t => { const c = t.cols.find(c => c.grade_weight != null && c.grade_weight !== ''); return c ? +c.grade_weight : null; };
  // نصيب الطالب والمعلم من الالتزام حسب «القواعد»
  const commitParties = P => P.recitation_mode === 'none' ? { s: 1, t: 0 } : P.student_execution === 'counts' ? (() => { const e = +(P.execution_weight ?? 50), r = +(P.recitation_weight ?? 50); return { s: e / ((e + r) || 1), t: r / ((e + r) || 1) }; })() : { s: 0, t: 1 };
  // مهام الالتزام: المعلّمة «عليها درجة» فقط، ودرجتها weight
  const commitTasks = P => groupTasks(P.cols, c => !['none', 'info'].includes(c.executor)).filter(t => t.cols.some(c => c.counts) && !isViewOnly(t));
  // درجات مهام الالتزام المطلوبة في يوم (من 100)
  const dayDegrees = (P, vals) => { const req = commitTasks(P).filter(t => fmtTaskVal(t, vals) != null); const w = normWeights(req.map(taskWeight)); return Object.fromEntries(req.map((t, i) => [t.key, Math.round(w[i] * 100)])); };
  // مهام الطالب التي يُحسب بها التزامه: المعلّمة «في التقييم»، وإن لم يُعلَّم شيء فكل مهامه
  function execTasks(P) { const all = groupTasks(P.cols, c => c.executor === 'student' || c.executor === 'both').filter(t => !isViewOnly(t)); const g = all.filter(t => t.cols.some(c => c.counts)); return g.length ? g : all; }
  // تنفيذ يوم: مجموع أوزان ما أنجزه ÷ مجموع أوزان المطلوب
  function dayExec(tasks, dayVals, done) {
    const req = tasks.filter(t => fmtTaskVal(t, dayVals) != null); if (!req.length) return null;
    const w = normWeights(req.map(taskWeight)); let got = 0, n = 0;
    req.forEach((t, i) => { if (t.cols.some(c => done.has(c.id))) { got += w[i]; n++; } });
    return { need: req.length, done: n, ratio: got };
  }
  // هل اليوم يوم دراسة مطلوب من الطالب؟ (بلا إجازة ولا استئذان ولا عطلة ولا توقف للاختبار)
  const dueOn = (assign, d) => !assign?.tl?.length || assign.tlMap?.[d]?.kind === 'work';
  // الإنجاز الكلي: نسب المهام بأوزانها في خطط الطلاب. الزائد في مهمة لا يغطي نقص غيرها
  // plans: خطة لكل طالب، M: مفتاح المهمة -> { need, done }
  function achTotal(plans, M, tasksOf, keyOf) {
    const memo = {}, W = {};
    plans.forEach(P => { const ws = memo[P.id] ||= (() => { const all = tasksOf(P), g = all.filter(t => t.cols.some(c => c.counts)), tk = g.length ? g : all, w = normWeights(tk.map(taskWeight)); return tk.map((t, i) => [keyOf(t), w[i]]); })(); ws.forEach(([k, w]) => W[k] = (W[k] || 0) + w); });
    let a = 0, b = 0; Object.entries(W).forEach(([k, w]) => { const x = M[k]; if (!x?.need) return; a += w * Math.min(1, x.done / x.need); b += w; });
    return b ? Math.round(a / b * 100) : null;
  }
  // درجة الجلسة من أخطاء المهام المقيّمة (أو من أخطاء الجلسة كلها في الخطط القديمة)
  function sessionScore(P, ded) {
    const R = P.score_rules || { max: 10, deductions: [] }, max = +(R.max || 0);
    const one = d => Math.max(0, max - (R.deductions || []).reduce((x, k) => x + (+(d?.[k.key]) || 0) * (+k.value || 0), 0));
    const g = gradedTasks(P);
    if (!g.length || !ded?.tasks) return one(ded);
    const w = normWeights(g.map(gradeWeight));
    return g.reduce((a, t, i) => a + w[i] * one(ded.tasks[t.key]), 0);
  }
  // مقدار النطاق الذي يعرضه عمود نعم/لا (مثل «من 10 إلى 11» لمقدار الحفظ)، يحتاج أعمدة الخطة
  function taskAmount(t, vals, cols) {
    const sc = t.single?.shows_column_id && cols?.find(c => c.id === t.single.shows_column_id); if (!sc) return null;
    const ec = cols.find(c => c.id === sc.pair_column_id); const a = vals?.[sc.id], b = ec ? vals?.[ec.id] : null;
    return a == null && b == null ? null : fmtRange(sc, a, b);
  }
  // وحدة النطاق من اسم العمود: «مراجعة من حديث» ← «حديث»، «حفظ من صفحة» ← «صفحة»
  const rangeUnit = c => (String(c?.header || '').match(/من\s+([^\s\d]+)/) || [])[1] || '';
  const fmtRange = (c, a, b) => { const u = c?.value_type === 'number' ? rangeUnit(c) : ''; return u ? `من ${u} ${a ?? '؟'} إلى ${u} ${b ?? '؟'}` : `من ${a ?? '؟'} إلى ${b ?? '؟'}`; };
  function fmtTaskVal(t, vals) {
    if (t.single) { const v = vals?.[t.single.id]; if (v == null || v === '') return null; if (t.single.value_type === 'bool') return v ? 'نعم' : null; if (t.single.value_type === 'url') return 'رابط'; return String(v); }
    const a = vals?.[t.from.id], b = vals?.[t.to.id];
    if (a == null && b == null) return null;
    return fmtRange(t.from, a, b);
  }

  const icon = name => ({
    home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 11h.01M12 11h.01M15.5 11h.01',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a6 6 0 0 1 4 7',
    leave: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    alert: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    exam: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
    award: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 14l-1.5 7 5-3 5 3-1.5-7',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    plan: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M9 7h6M9 11h6',
    teacher: 'M12 3L2 8l10 5 10-5-10-5zM6 10v5c0 2 3 4 6 4s6-2 6-4v-5',
    room: 'M3 18v-6a9 9 0 0 1 18 0v6M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z',
    bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
    report: 'M3 3v18h18M7 15l4-4 3 3 5-6',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    calendar: 'M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
    file: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
    key: 'M15 3a6 6 0 1 1-5.3 8.8L3 18.5V21h3v-2h2v-2h2l1.2-1.2A6 6 0 0 1 15 3zM16.5 7.5h.01',
    archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
    restore: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5'
  }[name] || '');
  const svg = name => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icon(name)}"/></svg>`;

  // ===== رسوم مشتركة =====
  const PALETTE = ['var(--teal)', 'var(--gold)', 'var(--blue)', 'var(--violet)', 'var(--green)', 'var(--orange)', 'var(--red)', 'var(--slate)'];
  function donut(parts, centerLabel) {
    parts = parts.filter(p => p[1] > 0);
    const total = parts.reduce((a, p) => a + p[1], 0);
    let acc = 0;
    const grad = total ? parts.map(([, v, c], i) => { const a = acc / total * 360; acc += v; return `${c || PALETTE[i % PALETTE.length]} ${a}deg ${acc / total * 360}deg`; }).join(',') : 'var(--track) 0deg 360deg';
    return `<div class="donut-wrap"><div class="donut" style="background:conic-gradient(${grad})"><div class="mid"><b>${fmtNum(total)}</b><span>${esc(centerLabel)}</span></div></div>
      <div class="legend">${parts.map(([l, v, c], i) => `<div class="lg"><i style="background:${c || PALETTE[i % PALETTE.length]}"></i><em title="${esc(l)}">${esc(l)}</em><span class="n">${fmtNum(v)}</span><span class="p">${total ? Math.round(v / total * 100) : 0}٪</span></div>`).join('') || '<div class="muted small">لا توجد بيانات</div>'}</div></div>`;
  }
  // يجمع القيم ويُبقي الأكثر تكرارًا ويضم الباقي في «أخرى»
  function tally(values, keep = 6, emptyLabel = 'غير محدد') {
    const m = {}; values.forEach(v => { const k = (v == null || String(v).trim() === '') ? emptyLabel : String(v).trim(); m[k] = (m[k] || 0) + 1; });
    const arr = Object.entries(m).sort((a, b) => b[1] - a[1]);
    if (arr.length <= keep + 1) return arr;
    const top = arr.slice(0, keep), rest = arr.slice(keep).reduce((a, x) => a + x[1], 0);
    return [...top, ['أخرى', rest]];
  }

  // ===== أيقونات الشريط العلوي: الملف الشخصي، الإشعارات، الخروج =====
  const ICON = {
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M14 4v16"/><path d="M10 12H3"/><path d="M6 9l-3 3 3 3"/></svg>'
  };
  // صندوق المستخدم نفسه فقط (المشرف يملك قراءة كل الإشعارات)، والمجدول لا يظهر قبل موعده
  const myUid = async () => (await db.auth.getSession()).data.session?.user?.id;
  const myInbox = (q, uid) => q.eq('channel', 'inbox').eq('recipient_user_id', uid).in('status', ['sent', 'queued']);
  async function unreadCount() { const uid = await myUid(); if (!uid) return 0; const { count } = await myInbox(db.from('notifications').select('id', { count: 'exact', head: true }), uid).is('read_at', null); return count || 0; }
  // النص مع الروابط قابلة للضغط
  const linkify = t => esc(t || '').replace(/(https?:\/\/[^\s<]+[^\s<.,،؛:!?)])/g, u => `<a href="${u}" target="_blank" rel="noopener" style="word-break:break-all">${u}</a>`).replace(/\n/g, '<br>');
  async function topIcons(container, { profileHash = 'profile' } = {}) {
    container.innerHTML = `<a class="icbtn" href="#${profileHash}" title="ملفي الشخصي" aria-label="ملفي الشخصي">${ICON.user}</a>
      <button class="icbtn" type="button" id="bellBtn" title="الإشعارات" aria-label="الإشعارات">${ICON.bell}<span class="dotn" id="bellN" hidden></span></button>
      <button class="icbtn" type="button" id="outBtn" title="تسجيل الخروج" aria-label="تسجيل الخروج">${ICON.logout}</button>`;
    $('#outBtn', container).onclick = logout;
    $('#bellBtn', container).onclick = () => openInbox();
    refreshBell();
  }
  async function refreshBell() { const n = await unreadCount(); const b = $('#bellN'); if (b) { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; } }
  // صندوق الإشعارات: نافذة منبثقة تحت رمز الجرس، تُغلق بالضغط خارجها
  async function openInbox() {
    if ($('#inboxPop')) { closeInbox(); return; }
    const uid = await myUid(); const { data } = await myInbox(db.from('notifications').select('*'), uid).order('created_at', { ascending: false }).limit(150);
    const bell = $('#bellBtn'), r = bell ? bell.getBoundingClientRect() : { left: 10, bottom: 56, width: 0 };
    const shade = document.createElement('div'); shade.className = 'inbox-shade'; shade.id = 'inboxShade'; shade.onclick = closeInbox;
    const pop = document.createElement('div'); pop.className = 'inbox-pop'; pop.id = 'inboxPop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'الإشعارات');
    const w = Math.min(380, window.innerWidth - 20), left = Math.max(10, Math.min(r.left + r.width / 2 - 24, window.innerWidth - w - 10));
    pop.style.top = (r.bottom + 10) + 'px'; pop.style.left = left + 'px'; pop.style.setProperty('--ax', Math.max(12, r.left + r.width / 2 - left - 6) + 'px');
    pop.innerHTML = `<div class="ih"><b>الإشعارات</b><span class="row" style="gap:6px">${(data || []).some(n => !n.read_at) ? '<button class="pillbtn" type="button" id="inAll">تعليم الكل كمقروء</button>' : ''}<button class="pillbtn" type="button" id="inClose" aria-label="إغلاق">✕</button></span></div>
      <div class="ib">${(data || []).map(n => `<div class="inbox-item${n.read_at ? ' read' : ''}" data-id="${n.id}"><span class="dot"></span><div style="min-width:0"><div class="row"><b>${esc(n.title)}</b><span class="small muted">${greg(n.created_at.slice(0, 10))}</span></div><p class="small" style="margin-top:3px;line-height:1.8">${linkify(n.body)}</p>${n.link ? (/enable=1/.test(n.link) ? `<button class="btn sm enable-go" type="button" style="margin-top:4px">فعّل الآن</button>` : `<a class="btn ghost sm" href="${esc(n.link)}" target="_blank" rel="noopener" style="margin-top:4px">فتح الرابط</a>`) : ''}</div></div>`).join('') || '<div class="empty" style="margin:12px 0">لا توجد إشعارات</div>'}</div>`;
    document.body.append(shade, pop);
    const mark = async ids => { if (!ids.length) return; await db.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids); ids.forEach(id => $(`.inbox-item[data-id="${id}"]`, pop)?.classList.add('read')); refreshBell(); };
    $$('.inbox-item:not(.read)', pop).forEach(i => i.onclick = e => { if (e.target.closest('a')) return; mark([i.dataset.id]); });
    $$('.enable-go', pop).forEach(b => b.addEventListener('click', () => closeInbox()));
    $('#inAll', pop) && ($('#inAll', pop).onclick = () => mark((data || []).filter(n => !n.read_at).map(n => n.id)));
    $('#inClose', pop).onclick = closeInbox;
    document.addEventListener('keydown', escInbox);
  }
  const escInbox = e => { if (e.key === 'Escape') closeInbox(); };
  function closeInbox() { $('#inboxPop')?.remove(); $('#inboxShade')?.remove(); document.removeEventListener('keydown', escInbox); }


  // ===== الملف الشخصي مع الصورة (للمعلم والطالب) =====
  const GENDERS = ['ذكر', 'أنثى'];
  // ===== نوع الإثبات ورقمه: خانتان موحدتان في التسجيل وملف الطالب والمعلم. النوع يحدد ما يُكتب في الشهادة =====
  const ID_TYPES = ['هوية وطنية', 'إقامة', 'جواز سفر', 'زيارة', 'بطاقة شخصية', 'شهادة ميلاد', 'أخرى'];
  const ID_NUM = { 'هوية وطنية': 'رقم الهوية الوطنية', 'إقامة': 'رقم الإقامة', 'جواز سفر': 'رقم جواز السفر', 'زيارة': 'رقم تأشيرة الزيارة', 'بطاقة شخصية': 'رقم البطاقة الشخصية', 'شهادة ميلاد': 'رقم شهادة الميلاد' };
  // يوحّد ما كُتب قديمًا بصيغ مختلفة («الهوية الوطنية»، «اقامة»…)
  const idCanon = t => { const x = String(t || '').trim().toLowerCase(); if (!x) return ''; if (/\d{4}|[٠-٩]{4}/.test(x)) return 'أخرى';
    return /جواز|passport/.test(x) ? 'جواز سفر' : /زيار|تأشير|تاشير|visit|visa/.test(x) ? 'زيارة' : /قام|قاك|مقيم|iqama|residen/.test(x) ? 'إقامة' : /ميلاد|birth/.test(x) ? 'شهادة ميلاد' : /شخصي/.test(x) ? 'بطاقة شخصية' : /وطني|national|\bnin\b/.test(x) ? 'هوية وطنية' : 'أخرى'; };
  const idFields = (p, type, number, { req = false, hint = '' } = {}) => { const c = idCanon(type), own = c === 'أخرى' && !/^(أخرى|اخرى)$/.test(String(type).trim()) ? type : '';
    return `<label class="f" for="${p}T">نوع الإثبات${req ? ' *' : ''}<select id="${p}T"><option value="">اختر النوع</option>${ID_TYPES.map(t => `<option${t === c ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="f" for="${p}O" id="${p}OW"${c === 'أخرى' ? '' : ' hidden'}>اكتب نوع الإثبات<input id="${p}O" type="text" maxlength="40" value="${esc(own)}" placeholder="مثال: رخصة قيادة"></label>
      <label class="f" for="${p}N"><span><span data-idl>${ID_NUM[c] || 'رقم الإثبات'}</span>${req ? ' *' : ''}${hint ? ` <span class="hint">${hint}</span>` : ''}</span><input id="${p}N" type="text" dir="ltr" maxlength="30" autocomplete="off" value="${esc(number || '')}"></label>`; };
  const idWire = (root, p) => { const s = $('#' + p + 'T', root); if (s) s.onchange = () => { const o = s.value === 'أخرى'; $('#' + p + 'OW', root).hidden = !o; $('[data-idl]', $('#' + p + 'N', root).closest('label')).textContent = ID_NUM[s.value] || 'رقم الإثبات'; if (o) $('#' + p + 'O', root).focus(); }; };
  const idSet = (root, p, type, number) => { const s = $('#' + p + 'T', root); if (!s) return; s.value = idCanon(type); s.onchange?.(); $('#' + p + 'O', root).value = s.value === 'أخرى' && type !== 'أخرى' ? type : ''; $('#' + p + 'N', root).value = number || ''; };
  const idVal = (root, p) => { const t = $('#' + p + 'T', root)?.value || '', o = $('#' + p + 'O', root)?.value.trim() || ''; return { type: t === 'أخرى' ? o || t : t, number: ($('#' + p + 'N', root)?.value || '').trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)) }; };
  const idBad = ({ type, number }, req) => { if (!req && !type && !number) return ''; if (!type) return 'اختر نوع الإثبات.'; if (type === 'أخرى') return 'اكتب نوع الإثبات.'; if (!number) return `اكتب ${ID_NUM[type] || 'رقم الإثبات'}.`; return /^[A-Za-z0-9 \/.-]{5,30}$/.test(number) && number.replace(/\D/g, '').length >= 3 ? '' : 'رقم الإثبات غير صحيح: اكتبه بالأرقام والحروف الإنجليزية كما في الوثيقة.'; };
  // بطاقة في رئيسية الطالب لمن لا رقم إثبات له، تختفي بعد الحفظ
  async function identCard(el) {
    const { data: i, error } = await db.rpc('my_ident'); if (error || !i?.ask) { el.innerHTML = ''; return; }
    el.innerHTML = `<section class="card c-gold"><div class="head"><h3>أكمل بيانات الإثبات</h3></div><p class="hint">يُكتب نوع الإثبات ورقمه في شهادتك عند الختم. لا يراه إلا أنت وإدارة البرنامج.</p><div class="g2" style="margin-top:8px">${idFields('hi', '', '')}</div><button class="btn" type="button" id="hiGo" style="margin-top:10px;justify-self:start">حفظ</button></section>`;
    idWire(el, 'hi'); $('#hiGo', el).onclick = async e => { const v = idVal(el, 'hi'), m = idBad(v, true); if (m) return toast(m, true); e.target.disabled = true; const r = await db.rpc('my_ident_save', { p_type: v.type, p_number: v.number }); if (r.error) { e.target.disabled = false; return toast(r.error.message, true); } el.innerHTML = ''; toast('حُفظت بيانات الإثبات'); };
  }
  async function resizeImage(file, max = 320) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    } finally { URL.revokeObjectURL(url); }
  }
  // seed: قيم أولية من سجل الطالب عند خلو الملف
  async function profileSection(el, me, { seed = {}, extra = false } = {}) {
    const { data: p0 } = await db.from('user_profiles').select('*').eq('id', me.id).maybeSingle();
    const stI = me.role === 'student' ? (await db.rpc('my_ident')).data : null;
    const p = Object.assign({}, seed, Object.fromEntries(Object.entries(p0 || {}).filter(([, v]) => v != null && v !== '')));
    // صورة المعلم مخفية حاليًا: لا يرفع المعلم صورة
    const noAv = me.role === 'teacher';
    const f = (id, label, val, type = 'text', more = '') => `<label class="f" for="${id}">${label}<input id="${id}" type="${type}" value="${esc(val ?? '')}" ${more}></label>`;
    el.innerHTML = `<div class="sec-h" style="--c:var(--gold)"><b>ملفي الشخصي</b><span>${esc(me.email)}</span></div>
      <div class="grid">
        <div class="card span4" style="align-items:center;text-align:center;gap:10px">
          <div class="avatar-lg" id="avBox">${p.avatar_url && !noAv ? `<img src="${esc(p.avatar_url)}" alt="صورتي">` : esc((me.name || '؟').trim().charAt(0))}</div>
          <b>${esc(me.name)}</b><span class="hint">${me.role === 'teacher' ? 'معلم' : 'طالب'}</span>
          ${noAv ? '' : `<label class="btn ghost sm" for="avFile" style="cursor:pointer">${p.avatar_url ? 'تغيير الصورة' : 'إضافة صورة'}</label><input id="avFile" type="file" accept="image/*" hidden>
          ${p.avatar_url ? '<button class="btn danger sm" id="avDel" type="button">حذف الصورة</button>' : ''}`}
          <p class="hint" style="margin:0">تسجّل المنصة يوم دخولك ومدة استعمالك ونوع جهازك ومنطقتك الزمنية، وهل ثبّتّ التطبيق وفعّلت الإشعارات، لمتابعة البرنامج فقط.</p>
        </div>
        <div class="card span8"><div class="head"><h3>بياناتي</h3><span class="hint">تستطيع تعديلها متى شئت</span></div>
          <div class="g2">
            ${f('pfName', 'الاسم', me.name)}${f('pfEmail', 'البريد الإلكتروني <span class="hint">يغيّره المشرف</span>', me.email, 'email', 'dir="ltr" disabled')}
            ${f('pfPhone', 'رقم الجوال', p.phone, 'tel', 'dir="ltr"')}
            <label class="f" for="pfGender">الجنس<select id="pfGender"><option value="">—</option>${GENDERS.map(g => `<option${p.gender === g ? ' selected' : ''}>${g}</option>`).join('')}</select></label>
            ${f('pfNat', 'الجنسية', p.nationality)}${f('pfRes', 'مكان الإقامة', p.residence)}
            ${stI && !stI.can_edit ? f('pfIdR', esc(stI.label) + ' <span class="hint">لتعديله تواصل مع الإدارة</span>', stI.number, 'text', 'dir="ltr" disabled') : stI ? idFields('pfId', stI.number ? 'أخرى' : '', stI.number) : idFields('pfId', p.id_type, p.id_number)}
            ${f('pfBirth', 'تاريخ الميلاد', p.birth_date, 'date')}${f('pfEdu', 'التعليم', p.education)}
            ${f('pfQ', 'حفظ القرآن', p.quran_memorization, 'text', 'placeholder="مثال: 15 جزءًا"')}
            ${extra ? f('pfQual', 'المؤهل', p.qualifications) + f('pfWork', 'جهة العمل', p.workplace) : ''}
          </div>
          ${extra ? `<label class="f" for="pfBio" style="margin-top:8px">نبذة<textarea id="pfBio">${esc(p.bio ?? '')}</textarea></label>` : ''}
          <button class="btn" id="pfSave" style="margin-top:10px">حفظ البيانات</button></div>
        <div class="card span12 c-red"><div class="head"><h3>تغيير كلمة المرور</h3></div><div class="g2"><label class="f" for="pfPw">كلمة المرور الجديدة <span class="hint">4 على الأقل</span><input id="pfPw" type="password" dir="ltr" autocomplete="new-password"></label></div><button class="btn" id="pfPwGo" style="margin-top:10px;justify-self:start">تغيير</button></div>
        <div class="card span12 c-blue"><div class="head"><h3>معلومات الجهاز</h3></div><p class="small">صوّر هذه البطاقة وأرسلها للإدارة إن واجهتك مشكلة في الإشعارات أو العرض.</p>
          <ul class="small" style="margin:8px 0 0;padding-inline-start:18px;line-height:1.9"><li>المتصفح: <b>${browserName()}</b> (${devicePlatform()})</li><li>التطبيق مثبّت: <b>${isStandalone() ? 'نعم' : 'لا'}</b></li>
          <li>إذن الإشعارات: <b>${{ granted: 'مسموح', denied: 'مرفوض', default: 'لم يُحدَّد', 'needs-install': 'يحتاج تثبيت التطبيق', unsupported: 'غير مدعوم' }[pushState()] || pushState()}</b></li>
          <li>الوضع الليلي في الجوال: <b>${darkPref() ? 'مفعّل' : 'غير مفعّل'}</b></li><li>نسخة المنصة: <b dir="ltr">${APP_VER || '-'}</b></li></ul></div>
      </div>`;
    idWire(el, 'pfId');
    if (me.role === 'teacher') myUsageCard(el).catch(() => {});
    const v = id => $('#' + id, el)?.value.trim() || null;
    $('#pfSave', el).onclick = async () => {
      const b = $('#pfSave', el), idv = idVal(el, 'pfId'), idm = $('#pfIdT', el) && !(stI?.number && idv.type === 'أخرى' && idv.number === stI.number) ? idBad(idv, false) : '';
      if (idm) return toast(idm, true); b.disabled = true;
      try {
        const name = v('pfName');
        if (name && name !== me.name) { const { error } = await db.rpc('update_my_name', { p_name: name }); if (error) throw error; me.name = name; }
        const row = { id: me.id, phone: v('pfPhone'), gender: v('pfGender'), nationality: v('pfNat'), residence: v('pfRes'), birth_date: v('pfBirth'), education: v('pfEdu'), quran_memorization: v('pfQ'), updated_at: new Date().toISOString() };
        if (!stI) Object.assign(row, { id_type: idv.type || null, id_number: idv.number || null });
        else if (stI.can_edit && idv.type && idv.type !== 'أخرى') { const r = await db.rpc('my_ident_save', { p_type: idv.type, p_number: idv.number }); if (r.error) throw r.error; }
        if (extra) Object.assign(row, { qualifications: v('pfQual'), workplace: v('pfWork'), bio: v('pfBio') });
        const { error } = await db.from('user_profiles').upsert(row); if (error) throw error;
        toast('حُفظت بياناتك');
      } catch (e) { toast(e.message || String(e), true); }
      b.disabled = false;
    };
    $('#pfPwGo', el).onclick = async () => { const pw = $('#pfPw', el).value; if (pw.length < 4) return toast('4 على الأقل', true); const { error } = await db.rpc('set_my_password', { p_password: pw }); if (error) return toast(error.message, true); $('#pfPw', el).value = ''; toast('تغيّرت كلمة المرور'); };
    if ($('#avFile', el)) $('#avFile', el).onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const blob = await resizeImage(file);
        const path = `${me.id}/avatar-${Date.now()}.jpg`;
        const up = await db.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true }); if (up.error) throw up.error;
        const url = db.storage.from('avatars').getPublicUrl(path).data.publicUrl;
        const { error } = await db.from('user_profiles').upsert({ id: me.id, avatar_url: url, updated_at: new Date().toISOString() }); if (error) throw error;
        if (p.avatar_url) { const old = p.avatar_url.split('/avatars/')[1]; if (old) db.storage.from('avatars').remove([old]); }
        toast('حُفظت الصورة'); profileSection(el, me, { seed, extra });
      } catch (err) { toast('لم تُرفع الصورة: ' + (err.message || err), true); }
    };
    $('#avDel', el) && ($('#avDel', el).onclick = async () => { const old = p.avatar_url.split('/avatars/')[1]; if (old) await db.storage.from('avatars').remove([old]); await db.from('user_profiles').upsert({ id: me.id, avatar_url: null }); toast('حُذفت الصورة'); profileSection(el, me, { seed, extra }); });
  }

  // ===== نموذج رصد جلسة التسميع (مشترك: صفحة المعلم، نافذة الغرف، لوحة المشرف) =====
  // ctx: { stu:{id,name}, assign, P:{...plan, cols:[], days:{n:day}}, roomId, roomName, teacherId, meId,
  //        teachers?:[{id,name}] (للمشرف: من رصد), canEdit(r), teacherName(id), onSaved(), layout:'wide'|'stack' }
  function recordWidget(container, ctx) {
    const S = { status: 'present', ded: {}, editing: null, makeup: null, draft: null, notes: null, hist: [], shown: 5, teacherId: ctx.teacherId || null };
    // ctx.date: رصد عن يوم سابق (من المتابعة اليومية)؛ يعمل النموذج كأن ذلك اليوم هو اليوم
    const TODAY = ctx.date && ctx.date < todayMakkah() ? ctx.date : todayMakkah();
    container.innerHTML = `<div class="rw ${ctx.layout === 'stack' ? 'rw-stack' : ''}"><div class="rw-form"></div><div class="rw-hist"></div></div>`;
    const fa = $('.rw-form', container), ha = $('.rw-hist', container);
    async function loadHist() {
      const { data } = await db.from('plan_recitations').select('*').eq('student_id', ctx.stu.id).is('superseded_by', null).order('rec_date', { ascending: false }).order('created_at', { ascending: false }).limit(60);
      S.hist = data || [];
      // مهمة ما قبل الاختبار اليوم
      S.pre = null;
      const a = ctx.assign;
      // صفحة فُتحت في يوم سابق: مسار الطالب لا يعرف اليوم، فيُعاد تحميله له وحده قبل تحديد مطلوب اليوم
      // وعند كل فتح للطالب: مساره وتوقفاته من قاعدة البيانات، فأي تعديل من المشرف يظهر للمعلم فورًا
      if (a) { try { const [, hq] = await Promise.all([loadTimeline([a], ctx.stu.id), db.from('stage_holds').select('*').eq('student_id', ctx.stu.id)]); if (hq.data) a.holds = hq.data;
        // متوقف للاختبار: يُراجع سبب توقفه الآن قبل أن يُمنع رصده
        if (holdOn(a, TODAY) && !holdOn(a, TODAY).hold_to) { await db.rpc('sync_stage_holds', { p_student: ctx.stu.id });
          const [, h2] = await Promise.all([loadTimeline([a], ctx.stu.id), db.from('stage_holds').select('*').eq('student_id', ctx.stu.id)]); if (h2.data) a.holds = h2.data; } } catch (e) {} }
      S.wait = null;
      const hw = !a?.tl?.some(r => r.dt === TODAY && r.kind === 'pretask') ? holdOn(a, TODAY) : null;
      if (hw && !hw.hold_to) {
        const [{ data: stg }, { data: ex }, { data: at }] = await Promise.all([
          db.from('plan_stages').select('*').eq('id', hw.stage_id).maybeSingle(),
          db.from('exams').select('*').eq('stage_id', hw.stage_id).eq('active', true).limit(1),
          db.from('exam_attempts').select('exam_id, status, score, passed, started_at, submitted_at').eq('student_id', ctx.stu.id).order('started_at', { ascending: false })]);
        const e = (ex || [])[0] || null, mine = e ? (at || []).filter(x => x.exam_id === e.id) : [];
        let open = null; if (e && e.mode !== 'oral') { const { data: od } = await db.rpc('exam_open_date', { p_student: ctx.stu.id, p_exam: e.id }); open = od || null; }
        const { data: dls } = e ? await db.rpc('exam_deadline_states', { p_student: ctx.stu.id }) : { data: null };
        S.wait = { hold: hw, st: stg, e, mine, open, dl: (dls || []).find(x => x.stage_id === hw.stage_id) || null };
      }
      if (a?.tl?.some(r => r.dt === TODAY && r.kind === 'pretask')) { const { data: sts } = await db.from('plan_stages').select('*').eq('plan_id', a.plan_id); S.pre = preTaskFor(a, sts || [], TODAY); }
    }
    function drawHist() {
      const list = S.hist.slice(0, S.shown);
      ha.innerHTML = `<div class="card c-blue"><div class="head"><h3>آخر ما رُصد للطالب</h3><span class="hint">${S.hist.length ? S.hist.length + (S.hist.length >= 60 ? '+' : '') + ' سجل' : ''}</span></div>
        ${list.length ? list.map(r => `<div class="hist">
          <div class="row"><b>${dayName(r.rec_date)} ${greg(r.rec_date)}</b>${statusPill(r)}</div>
          <div class="small muted">${r.memo_from ? 'الحفظ: ' + +r.memo_from + '–' + +r.memo_to + ' · ' : ''}${r.score != null ? 'الدرجة: ' + fmtNum(r.score, 2) : ''}${r.makes_up_date ? ' · تعويض عن ' + greg(r.makes_up_date) : ''}${ctx.teacherName ? ' · ' + esc(ctx.teacherName(r.teacher_id) || '') : ''}${r.notes ? ' · ' + esc(r.notes) : ''}</div>
          ${ctx.canEdit(r) ? `<div class="row" style="justify-content:flex-start;gap:6px"><button class="btn ghost sm" data-edit="${r.id}" type="button">تعديل</button>${ctx.canDelete ? `<button class="btn danger sm" data-del="${r.id}" type="button">حذف</button>` : ''}</div>` : `<div class="hint">${esc(ctx.lockReason?.(r) || 'رصده معلم آخر')}</div>`}</div>`).join('') : '<div class="empty">لا يوجد رصد سابق</div>'}
        ${S.hist.length > S.shown ? `<button class="btn ghost block sm" id="rwMore" type="button" style="margin-top:8px">إظهار المزيد</button>` : ''}</div>`;
      $$('[data-edit]', ha).forEach(b => b.onclick = () => startEdit(b.dataset.edit));
      $$('[data-del]', ha).forEach(b => b.onclick = () => ctx.onDelete && ctx.onDelete(S.hist.find(x => x.id === b.dataset.del), async () => { await loadHist(); drawHist(); }));
      $('#rwMore', ha) && ($('#rwMore', ha).onclick = () => { S.shown += 5; drawHist(); });
    }
    function startEdit(id) {
      const r = S.hist.find(x => x.id === id); if (!r) return;
      S.editing = r; S.status = r.status === 'makeup' && !r.makes_up_date ? 'catchup' : ['review_only', 'absent'].includes(r.status) ? 'present' : r.status; S.skip = new Set(); S.ded = JSON.parse(JSON.stringify(r.deductions || {}));
      // رصد قديم أخطاؤه للجلسة كلها: تُنسب لأول مهمة مقيّمة
      const g0 = ctx.P ? gradedTasks(ctx.P) : []; if (g0.length && !S.ded.tasks) S.ded = { tasks: Object.keys(S.ded).length ? { [g0[0].key]: S.ded } : {} };
      S.makeup = r.makes_up_date; S.draft = null; S.notes = null; S.teacherId = r.teacher_id || S.teacherId;
      drawForm(); fa.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    // بطاقة أيام انتظار اختبار المرحلة: لا تسميع ولا تعثر حتى يجتاز
    // مهلة الاختبار كما تظهر للمعلم والمشرف في بطاقة الانتظار
    const dlLine = x => !x || !['in', 'late'].includes(x.state) ? '' : x.state === 'in'
      ? `<p class="small">آخر يوم في مهلة الاختبار: <b>${dayName(x.last_on)} ${greg(x.last_on)}</b>${x.left_days === 1 ? ' (اليوم)' : ''}.</p>`
      : `<p class="small" style="color:var(--red)"><b>انتهت مهلة الاختبار ${dayName(x.last_on)} ${greg(x.last_on)}</b>، وما زال الاختبار متاحًا.</p>`;
    function waitCard(dayN) {
      const { stu, P } = ctx, W = S.wait, e = W.e, st = W.st || {};
      const done = W.mine.filter(x => x.status === 'graded').length, sub = W.mine.some(x => x.status === 'submitted');
      const last = W.mine[0], left = e ? Math.max(0, (e.max_attempts || 1) - W.mine.length) : 0;
      const retry = e && last?.status === 'graded' && !last.passed && e.retry_wait_days ? addDays((last.submitted_at || last.started_at).slice(0, 10), e.retry_wait_days) : null;
      const pd = st.pre_mode === 'task' && +st.pre_days > 0 ? +st.pre_days : 0;
      let who, act = '';
      if (!e) who = '<p class="small">لم يُجهَّز اختبار لهذه المرحلة بعد. راجع مشرف الخطة.</p>';
      else if (e.mode === 'oral') {
        who = '<p class="small"><b>الاختبار شفهي يجريه المعلم.</b> يظهر للطالب أنه بانتظار اختبار معلمه.</p>';
        act = sub ? '<div class="hintbox" style="margin-top:8px">اختبار الطالب بانتظار التصحيح.</div>'
          : left <= 0 ? '<div class="hintbox" style="margin-top:8px">استنفد الطالب محاولاته. يُرجع فيه إلى مشرف الخطة.</div>'
          : retry && TODAY < retry ? `<div class="hintbox" style="margin-top:8px">يمكن إعادة اختباره يوم <b>${dayName(retry)} ${greg(retry)}</b>.</div>`
          : '<div class="row" style="margin-top:10px;justify-content:flex-start"><button class="btn gold" type="button" data-oral-now>اختبار الطالب الآن</button></div>';
      } else {
        who = '<p class="small"><b>الاختبار عند الطالب:</b> يؤدّيه بنفسه من صفحته في المنصة، ولا يحتاج إجراءً منك.</p>';
        act = sub ? '<div class="hintbox" style="margin-top:8px">أدّى الطالب الاختبار، وهو بانتظار التصحيح.</div>'
          : left <= 0 ? '<div class="hintbox" style="margin-top:8px">استنفد الطالب محاولاته. يُرجع فيه إلى مشرف الخطة.</div>'
          : retry && TODAY < retry ? `<div class="hintbox" style="margin-top:8px">لم يجتز المحاولة السابقة، ويمكنه الإعادة يوم <b>${dayName(retry)} ${greg(retry)}</b>.</div>`
          : W.open && TODAY < W.open ? `<div class="hintbox" style="margin-top:8px">يُفتح الاختبار للطالب يوم <b>${dayName(W.open)} ${greg(W.open)}</b>.</div>`
          : '<div class="hintbox" style="margin-top:8px">الاختبار مفتوح للطالب الآن. ذكّره بأدائه.</div>';
      }
      return `<div class="card c-teal">
        <div class="row"><div><h2>${esc(stu.name)}</h2><p class="small muted">${esc(P.name)}${ctx.roomName ? ' · الفترة: ' + esc(ctx.roomName) : ''}</p></div>
          <div style="text-align:left"><span class="pill gold">اليوم ${dayN} من الخطة</span></div></div>
        <div class="notice" style="margin-top:10px;line-height:1.9">
          <b>${pd ? `انتهت أيام ${pd > 1 ? 'ما قبل الاختبار (' + pd + ' أيام)' : 'ما قبل الاختبار'}، والطالب` : 'الطالب'} ينتظر ${esc(e?.title || 'اختبار «' + (st.name || 'المرحلة') + '»')}</b>
          ${who}${dlLine(W.dl)}
          ${e ? `<p class="small">المحاولات: ${W.mine.length} من ${e.max_attempts || 1}${done ? '' : ''} · درجة الاجتياز ${e.pass_score ?? '—'}٪</p>` : ''}
          <p class="small">لا يُرصد له تسميع حتى يجتاز الاختبار، ${W.dl?.stumble && ['in', 'late', 'wait'].includes(W.dl.state) ? 'وتُحسب عليه أيام التأخر بعد المهلة تعثرًا' : 'ولا يُحسب عليه تعثر في هذه الأيام'}.</p>
        </div>${act}</div>`;
    }
    function drawForm() {
      const { stu, assign: a, P } = ctx;
      if (!a || !P) { fa.innerHTML = '<div class="card c-red"><div class="error" style="margin:0">لم تُسند للطالب خطة بعد، فلا يظهر نموذج الرصد. اطلب من المشرف إسناد خطة له.</div></div>'; return; }
      if (P.recitation_mode === 'none') { fa.innerHTML = `<div class="card"><div class="hintbox">خطة الطالب «${esc(P.name)}» بلا تسميع، فلا يُرصد له تسميع.</div></div>`; return; }
      const nDays = Object.keys(P.days).length;
      const dayN = planDayFor(a, P, nDays, TODAY, true, 't');
      if (S.wait && !S.editing) { fa.innerHTML = waitCard(dayN); const ob = $('[data-oral-now]', fa);
        if (ob) ob.onclick = () => oralExam(stu, S.wait.e, async () => { await loadHist(); drawForm(); drawHist(); }); return; }
      const recDay = isRecitationDay(P, TODAY);
      const recDays = P.recitation_mode === 'daily' ? P.workdays : P.recitation_days;
      const DR = P.discipline_rules || {}, mkWin = DR.makeup_within_days ?? 14, lvWin = DR.leave_makeup_days ?? null;
      const recD = new Set(S.hist.filter(r => ['present', 'makeup', 'review_only'].includes(r.status)).map(r => r.rec_date)), madeUp = new Set(S.hist.filter(r => r.makes_up_date && r.id !== S.editing?.id).map(r => r.makes_up_date));
      // أيام يمكن تعويضها: يوم تعثر خلال مهلة التعويض، ويوم استئذان خلال مهلة تعويض الاستئذان (أو مهلة التعويض إن لم تُحدَّد)
      const missed = [];
      if (a.tl) a.tl.filter(r => r.dt < TODAY && !madeUp.has(r.dt) && isRecitationDay(P, r.dt)).forEach(r => { const age = daysBetween(r.dt, TODAY);
        if ((r.kind === 'leave' || r.kind === 'vacation') && age <= (lvWin ?? mkWin)) missed.push({ d: r.dt, kind: r.kind });
        else if ((r.kind === 'work' || r.kind === 'pretask') && !recD.has(r.dt) && age <= mkWin) missed.push({ d: r.dt, kind: 'stumble' }); });
      else for (let i = 1, d = addDays(TODAY, -1); i <= Math.max(mkWin, 1) && d >= a.start_date; i++, d = addDays(d, -1)) if (isRecitationDay(P, d) && !recD.has(d) && !madeUp.has(d)) missed.push({ d, kind: 'stumble' });
      missed.sort((x, y) => x.d < y.d ? 1 : -1);
      if (S.editing?.makes_up_date && !missed.some(m => m.d === S.editing.makes_up_date)) missed.unshift({ d: S.editing.makes_up_date, kind: 'stumble' });
      const MK = { leave: 'استئذان', vacation: 'إجازة', stumble: 'تعثر' };
      const ed = S.editing, st = S.status;
      const targetDayN = a.tl ? dayN : st === 'makeup' && S.makeup ? planDayFor(a, P, nDays, S.makeup, false, 't') : dayN;
      const day = P.days[targetDayN];
      const pre = !ed ? S.pre : null;
      const due0 = !ed && !pre ? dueRange(a, P, targetDayN, TODAY, true, 't') : null;
      // استدراك النقص: النطاق هو النقص المتراكم فقط (ما قبل واجب اليوم)
      const debt = due0 && due0.carry > 0 ? { ...due0, to: due0.planFrom - 1, carry: 0 } : null;
      const due = st === 'catchup' ? debt : due0;
      S.skip ||= new Set();
      const cap = !ed && due && st !== 'catchup' ? capDue(P, Object.assign({}, day?.vals || {}, { [due.mc.id]: due.from, ...(due.mp ? { [due.mp.id]: due.to } : {}) }), due) : null, CAPN = cap?.notes || {};
      const vals = Object.assign({}, cap ? cap.vals : Object.assign({}, ed ? (ed.vals || {}) : (day?.vals || {}), due ? { [due.mc.id]: due.from, ...(due.mp ? { [due.mp.id]: due.to } : {}) } : {}), S.draft || {});
      const tTasks0 = groupTasks(P.cols, c => c.executor === 'teacher' || c.executor === 'both');
      const preT = pre ? groupTasks(P.cols, () => true).find(t => t.cols.some(c => c.id === pre.colId)) : null;
      const tTasks = preT ? [preT] : tTasks0;
      if (preT && !S.draft) { if (preT.from) { vals[preT.from.id] = pre.from; vals[preT.to.id] = pre.to; } else if (preT.single) vals[preT.single.id] = pre.to; }
      const refTasks = groupTasks(P.cols, c => c.executor === 'info');
      S.skipCol = new Set(tTasks.filter(t => S.skip.has(t.key)).flatMap(t => t.cols.map(c => c.id)));
      const showFields = ['present', 'makeup', 'catchup'].includes(st) && !(st === 'catchup' && !debt && !ed);
      const reviewOnly = false;
      const R = P.score_rules || { max: 10, deductions: [] };
      // التقييم لكل مهمة معلّمة «في التقييم»؛ وإن لم تُعلَّم مهمة فالأخطاء للجلسة كلها
      const graded = gradedTasks(P), perTask = graded.length > 0;
      if (perTask) S.ded.tasks ||= {};
      const gW = perTask ? normWeights(graded.map(gradeWeight)) : [];
      const tScore = key => Math.max(0, (R.max || 0) - (R.deductions || []).reduce((x, d) => x + ((S.ded.tasks?.[key] || {})[d.key] || 0) * (+d.value || 0), 0));
      const score = sessionScore(P, S.ded);
      const dedBox = (key, title) => `<div class="card" style="--a:var(--violet);margin-top:8px;padding:8px 12px"><b>${title}</b>
          ${R.deductions.map(d => { const n = key ? ((S.ded.tasks[key] || {})[d.key] || 0) : (S.ded[d.key] || 0); return `<div class="ded"><span>${esc(d.label || 'خطأ')} <span class="hint">(−${d.value})</span></span><span class="ctl"><button type="button" data-d="${esc(d.key)}"${key ? ` data-t="${key}"` : ''} data-v="-1" aria-label="إنقاص">−</button><b>${n}</b><button type="button" data-d="${esc(d.key)}"${key ? ` data-t="${key}"` : ''} data-v="1" aria-label="زيادة">+</button></span></div>`; }).join('')}
          ${key ? `<div class="row" style="margin-top:6px"><span>درجة المهمة</span><span class="score">${fmtNum(tScore(key), 2)} <span class="hint">من ${R.max}</span></span></div>` : ''}</div>`;
      // كل نطاق في سطر: «حديث: من [ ] إلى [ ]»، والأعمدة المفردة بعده
      const rangeRows = t => {
        const used = new Set(), out = [];
        t.cols.forEach(c => {
          if (used.has(c.id)) return;
          const e = c.range_role === 'start' && c.pair_column_id ? t.cols.find(x => x.id === c.pair_column_id) : null;
          if (e && !S.skipCol?.has(c.id)) {
            used.add(c.id); used.add(e.id);
            const lbl = (c.header.replace(/(^|\s)من(\s|$)/, ' ').replace(/\s+/g, ' ').trim()) || c.header;
            const inp = x => `<input data-c="${x.id}" type="${x.value_type === 'number' ? 'number' : 'text'}" ${x.value_type === 'number' ? 'step="0.5" inputmode="decimal"' : ''} value="${esc(vals[x.id] ?? '')}" aria-label="${esc(x.header)}">`;
            out.push(`<div class="rng"><span class="small">${esc(lbl)}</span><span class="hint">من</span>${inp(c)}<span class="hint">إلى</span>${inp(e)}</div>`);
          } else { used.add(c.id); out.push(field(c)); }
        });
        return out.join('');
      };
      const field = c => {
        const v = vals[c.id];
        if (c.value_type === 'bool') return `<label class="chips"><label><input type="checkbox" data-c="${c.id}"${v ? ' checked' : ''}>${esc(c.header)}</label></label>`;
        if (S.skipCol?.has(c.id)) return `<label class="f small">${esc(c.header)}<input type="text" value="لم ينفّذ" disabled></label>`;
        if (c.counter) return `<div class="f small"><span>${esc(c.header)}</span><span class="ctr"><button type="button" data-cnt="${c.id}" data-v="-1" aria-label="إنقاص">−</button><input data-c="${c.id}" type="number" min="0" inputmode="numeric" value="${esc(v ?? 0)}" aria-label="${esc(c.header)}"><button type="button" data-cnt="${c.id}" data-v="1" aria-label="زيادة">+</button></span></div>`;
        return `<label class="f small">${esc(c.header)}<input data-c="${c.id}" type="${c.value_type === 'number' ? 'number' : 'text'}" ${c.value_type === 'number' ? 'step="0.5" inputmode="decimal"' : ''} value="${esc(v ?? '')}"></label>`;
      };
      fa.innerHTML = `<div class="card c-teal">
        <div class="row"><div><h2>${esc(stu.name)}</h2><p class="small muted">${esc(P.name)}${ctx.roomName ? ' · الفترة: ' + esc(ctx.roomName) : ''}</p></div>
          <div style="text-align:left"><span class="pill gold">اليوم ${dayN} من الخطة</span><div class="hint" style="margin-top:3px">${recDay ? 'اليوم يوم تسميع' : 'اليوم ليس من أيام التسميع (' + recDays.map(i => DAYS[i]).join('، ') + ')'}</div></div></div>
        ${pre ? `<div class="notice" style="margin-top:8px;line-height:1.9">${preNote(pre, preT?.name, dayN)}</div>`
          : holdOn(a, TODAY) ? '<div class="hintbox" style="margin-top:8px">الطالب متوقف بانتظار اختبار المرحلة، فلا يتقدّم في الخطة حتى يجتازه.</div>' : ''}
        ${ed ? `<div class="hintbox" style="margin-top:8px">تعدّل رصد يوم ${greg(ed.rec_date)}. يُحفظ التعديل سجلًا جديدًا ويبقى القديم في التاريخ. <button class="btn ghost sm" id="rwCancelEdit" type="button">إلغاء التعديل</button></div>` : ''}
        ${ctx.teachers ? `<label class="f" for="rwT" style="margin-top:10px">المعلم الذي سمّع<select id="rwT">${ctx.teachers.map(t => `<option value="${t.id}"${t.id === S.teacherId ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>` : ''}
        <div style="margin-top:10px"><b class="small">حالة الطالب</b><div class="seg" style="margin-top:6px">${['present', 'makeup', 'catchup', 'excused'].map(k => `<button type="button" data-st="${k}" aria-pressed="${st === k}">${STATUS[k].label}</button>`).join('')}</div>
          <div class="hint" style="margin-top:4px">${st === 'present' ? 'سمّع اليوم. إذا لم ينفّذ مهمة اضغط «لم ينفّذ» بجانبها، وإذا لم يُكمل المقدار اكتب ما سمّعه فقط.' : st === 'makeup' ? 'يعوّض يومًا فاته بتعثر أو استئذان، فيُلغى تعثر ذلك اليوم.' : st === 'catchup' ? 'يسدّ النقص المتراكم من أيام سمّع فيها أقل من المقدار. غير مرتبط بيوم، ولا يُقدّم يوم الخطة.' : 'استئذان لهذا اليوم: لا يُحسب تعثرًا.'} الطالب الذي لا يُرصد له شيء في يوم التسميع يُحسب متعثرًا تلقائيًا.</div></div>
        ${st === 'catchup' && !ed ? (debt ? `<div class="notice" style="margin-top:8px">على الطالب نقص ${fmtNum(debt.to - debt.from + 1)} ${esc(debt.unit || '')}: من ${fmtNum(debt.from)} إلى ${fmtNum(debt.to)}.</div>` : '<div class="hintbox" style="margin-top:8px">لا يوجد على الطالب نقص متراكم الآن.</div>') : ''}
        ${st === 'makeup' ? `<label class="f" for="rwMk" style="margin-top:10px">تعويض عن يوم <span class="hint">أيام التعثر خلال ${mkWin} يومًا${lvWin != null ? '، وأيام الاستئذان خلال ' + lvWin + ' يومًا' : ''}، ولم تُعوَّض</span><select id="rwMk">${missed.map(m => `<option value="${m.d}"${S.makeup === m.d ? ' selected' : ''}>${dayName(m.d)} ${greg(m.d)} (${MK[m.kind]})</option>`).join('') || '<option value="">لا توجد أيام فائتة</option>'}</select></label>` : ''}
        ${showFields ? `<div class="stack" style="margin-top:12px">
          ${tTasks.filter(t => st !== 'catchup' || !due || t.cols.some(c => c.id === due.mc.id)).map(t => { const gi = graded.findIndex(g => g.key === t.key), det = taskDetails(t, day?.vals), dDeg = dayDegrees(P, day?.vals);
            const tParty = commitParties(P).t, deg = dDeg[t.key] == null ? null : Math.round(dDeg[t.key] * tParty);
            return `<div class="task-f${gi >= 0 ? ' graded' : ''}"${gi >= 0 ? ' title="الضبط مقترن بهذه المهمة"' : ''}><div class="row"><b>${esc(t.name)}${perTask ? (gi >= 0 ? ` <span class="pill violet">الضبط${graded.length > 1 ? ' ' + Math.round(gW[gi] * 100) + '٪' : ''}</span>` : '') : ''}${deg != null && tParty ? ` <span class="pill gold" title="رصدك لهذه المهمة يحسب للطالب في الالتزام اليومي">${deg} درجة</span>` : ''}${gi < 0 && deg == null ? ' <span class="pill plain">رصد فقط</span>' : ''}</b>${st !== 'catchup' ? `<label class="small" style="white-space:nowrap"><input type="checkbox" data-skip="${t.key}"${S.skip.has(t.key) ? ' checked' : ''}> لم ينفّذ</label>` : ''}<span class="hint">المقرر: ${esc((pre && t === preT ? fmtTaskVal(t, preT.from ? { [preT.from.id]: pre.from, [preT.to.id]: pre.to } : preT.single ? { [preT.single.id]: pre.to } : {}) : fmtTaskVal(t, due ? { ...(day?.vals || {}), [due.mc.id]: due.from, ...(due.mp ? { [due.mp.id]: due.to } : {}) } : day?.vals)) ?? '—')}</span></div>
              ${det.length ? `<div class="hint" style="margin:2px 0 4px">${det.map(([n, v]) => esc(n) + ': ' + esc(v)).join(' · ')}</div>` : ''}
              ${t.cols.map(c => CAPN[c.id]).filter(Boolean).map(n => `<div class="notice" style="margin:4px 0;font-size:12px">${esc(n)}</div>`).join('')}
              ${due && t.cols.some(c => c.id === due.mc.id) && (due.covered || due.beyond) ? `<div class="notice gold" style="margin:4px 0;font-size:12px">${due.beyond ? (due.done ? 'أكمل الطالب المهمة الأساسية كلها، فلا يُطلب منه شيء.' : `انتهت أيام الخطة: المطلوب إكمال الباقي ${fmtNum(due.from)}–${fmtNum(due.to)}، ولا يُحسب عليه تعثر ما دام يسمّع.`) : `مقرر اليوم محفوظ مسبقًا (حافظ حتى ${fmtNum(due.cov)}): لا يُطلب حفظ جديد، ويمكن رصده إن سمّع.`}</div>` : ''}
              ${due && t.cols.some(c => c.id === due.mc.id) ? `${due.carry ? `<div class="notice" style="margin:4px 0;font-size:12px">أُضيف لواجب اليوم ${fmtNum(due.carry)} ${esc(due.unit || '')} لم تُسمَّع سابقًا: من ${fmtNum(due.from)} بدل ${fmtNum(due.planFrom)}</div>` : ''}<div id="rwShort" class="small" style="color:var(--red);margin:2px 0;display:none"></div>` : ''}
              <div class="small" data-far="${esc(t.key)}" style="color:var(--red);font-weight:700;margin:2px 0;display:none"></div><div class="rng-rows">${rangeRows(t)}</div>${perTask && gi >= 0 && !reviewOnly && (R.deductions || []).length ? dedBox(t.key, 'أخطاء ' + esc(t.name)) : ''}</div>`; }).join('') || '<div class="hint">لا توجد أعمدة يرصدها المعلم في هذه الخطة.</div>'}
          ${refTasks.map(t => { const v = fmtTaskVal(t, day?.vals); return v == null ? '' : `<div class="task-f ref"><b>${esc(t.name)} <span class="hint">للعرض</span></b><span class="small">${t.cols[0].value_type === 'url' ? `<a href="${esc(day.vals[t.cols[0].id])}" target="_blank" rel="noopener">فتح الرابط</a>` : esc(v)}</span></div>`; }).join('')}
        </div>
        ${!reviewOnly && (R.deductions || []).length ? (perTask
          ? `<div class="card" style="--a:var(--violet);margin-top:12px;padding:8px 12px"><div class="row"><b>درجة الجلسة</b><span class="score">${fmtNum(score, 2)} <span class="hint">من ${R.max}</span></span></div>${graded.length > 1 ? `<div class="hint">متوسط درجات المهام المقيّمة حسب أوزانها.</div>` : ''}</div>`
          : `${dedBox(null, 'الأخطاء')}<div class="row" style="margin-top:6px"><span>الدرجة</span><span class="score">${fmtNum(score, 2)} <span class="hint">من ${R.max}</span></span></div>`) : ''}`
        : `<div class="hintbox" style="margin-top:10px">${st === 'excused' ? 'يُسجَّل الطالب مستأذنًا لهذا اليوم، ولا يُحسب غيابًا.' : 'يُسجَّل الطالب غائبًا لهذا اليوم، ويُحسب عليه تعثرًا في نظام انضباط خطته.'}</div>`}
        <label class="f" for="rwNotes" style="margin-top:10px">ملاحظات على الطالب <span class="hint">اختياري</span><textarea id="rwNotes">${esc(S.notes ?? ed?.notes ?? '')}</textarea></label>
        ${ed ? `<label class="f" for="rwReason" style="margin-top:8px">سبب التعديل<input id="rwReason" type="text"></label>` : ''}
        <button class="btn block" id="rwSave" type="button" style="margin-top:12px">${ed ? 'حفظ التعديل' : 'رصد الجلسة'}</button>
      </div>`;
      const keep = () => { S.draft = {}; $$('[data-c]', fa).forEach(i => { S.draft[i.dataset.c] = i.type === 'checkbox' ? i.checked : (i.value === '' ? null : (i.type === 'number' ? Number(i.value) : i.value)); }); S.notes = $('#rwNotes', fa).value; if ($('#rwT', fa)) S.teacherId = $('#rwT', fa).value; };
      // تنبيه أحمر إذا رُصد أقل من الواجب
      const shortCheck = () => { const box = $('#rwShort', fa); if (!box || !due) return; if (due.covered || due.done) { box.style.display = 'none'; return; } const fi = $(`[data-c="${due.mc.id}"]`, fa), ti = due.mp ? $(`[data-c="${due.mp.id}"]`, fa) : fi;
        const f = fi && fi.value !== '' ? +fi.value : null, t = ti && ti.value !== '' ? +ti.value : null;
        const got = f != null && t != null && t >= f ? t - Math.max(f, due.from) + 1 : 0, need = due.to - due.from + 1, miss = Math.max(0, need - Math.max(0, got));
        box.style.display = f != null && miss > 0 ? '' : 'none'; box.textContent = `أقل من الواجب بـ ${fmtNum(miss)} ${due.unit || ''} (الواجب ${fmtNum(due.from)}–${fmtNum(due.to)}). يُضاف الباقي لواجبه القادم.`; };
      if (due) { $$(`[data-c="${due.mc.id}"]${due.mp ? `, [data-c="${due.mp.id}"]` : ''}`, fa).forEach(i => i.addEventListener('input', shortCheck)); shortCheck(); }
      // تنبيه أحمر (لا يمنع الحفظ) إذا كان المقدار المكتوب أكبر من معتاد الطالب نفسه في المهمة: متوسط آخر 10 جلسات، بلا علاقة بأيام الخطة
      const amtRule = { on: true, x: 2, ...(R.amount_alert || {}) }, amtX = Math.max(1, +amtRule.x || 2);
      const num = x => x != null && x !== '' && typeof x !== 'boolean' && !isNaN(+x) ? +x : null;
      const isCount = t => t.single && t.single.value_type === 'number' && (t.single.counter || t.task === 'repeat');
      const amtOf = (t, get) => {
        if (t.from && t.to && t.from.value_type === 'number') { const a = num(get(t.from.id)), b = num(get(t.to.id)); return a != null && b != null && a > 0 && b >= a ? b - a + 1 : null; }
        if (isCount(t)) { const v = num(get(t.single.id)); return v > 0 ? v : null; }
        return null;
      };
      const pastRecs = S.hist.filter(r => r.plan_id === P.id && r.id !== ed?.id && (!ed || r.rec_date <= ed.rec_date) && (r.status === 'present' || (r.status === 'makeup' && r.makes_up_date)));
      const usual = {};
      tTasks.forEach(t => { const l = pastRecs.map(r => amtOf(t, id => r.vals?.[id])).filter(x => x != null).slice(0, 10); if (l.length >= 3) usual[t.key] = l.reduce((a, b) => a + b, 0) / l.length; });
      const farCheck = () => $$('[data-far]', fa).forEach(box => {
        const t = tTasks.find(x => x.key === box.dataset.far), u = t && usual[t.key]; let msg = '';
        if (t && u && amtRule.on !== false && !pre && st !== 'catchup') {
          const get = id => $(`[data-c="${id}"]`, fa)?.value, v = amtOf(t, get);
          if (v != null && v > u * amtX && v - u >= 5) {
            const rng = t.from ? `من ${unitOf(t.from)} ${fmtNum(num(get(t.from.id)))} إلى ${fmtNum(num(get(t.to.id)))}، أي بمقدار ${fmtNum(v)}`.replace(/\s+/g, ' ') : `العدد ${fmtNum(v)}`;
            msg = `انتبه: المقدار أكبر من المعتاد. كتبت في «${t.name}» ${rng}، ومعتاد هذا الطالب نحو ${fmtNum(Math.round(u))} في الجلسة. إن كان صحيحًا فاحفظ الرصد، وإلا فصحّح الرقم.`;
          }
        }
        box.textContent = msg; box.style.display = msg ? '' : 'none';
      });
      $$('[data-c]', fa).forEach(i => i.addEventListener('input', farCheck)); farCheck();
      $$('[data-st]', fa).forEach(b => b.onclick = () => { keep(); S.status = b.dataset.st; S.draft = null; if (S.status === 'makeup' && !S.makeup) S.makeup = missed[0]?.d || null; drawForm(); });
      $$('[data-skip]', fa).forEach(c => c.onchange = () => { keep(); c.checked ? S.skip.add(c.dataset.skip) : S.skip.delete(c.dataset.skip); drawForm(); });
      $$('[data-cnt]', fa).forEach(b => b.onclick = () => { const i = $(`[data-c="${b.dataset.cnt}"]`, fa); i.value = Math.max(0, (+i.value || 0) + +b.dataset.v); i.dispatchEvent(new Event('input', { bubbles: true })); });
      $('#rwMk', fa) && ($('#rwMk', fa).onchange = e => { S.makeup = e.target.value; S.draft = null; drawForm(); });
      $$('[data-d]', fa).forEach(b => b.onclick = () => { keep(); const k = b.dataset.d, t = b.dataset.t; const box = t ? (S.ded.tasks[t] ||= {}) : S.ded; box[k] = Math.max(0, (box[k] || 0) + +b.dataset.v); drawForm(); });
      $('#rwCancelEdit', fa) && ($('#rwCancelEdit', fa).onclick = () => { S.editing = null; S.ded = {}; S.status = 'present'; S.draft = null; S.notes = null; S.makeup = null; drawForm(); });
      $('#rwSave', fa).onclick = () => save(P, day, score);
    }
    async function save(P, day, score) {
      const st = S.status, ed = S.editing, btn = $('#rwSave', fa);
      if ($('#rwT', fa)) S.teacherId = $('#rwT', fa).value;
      if (st === 'makeup' && !S.makeup) return toast('لا يوجد يوم فائت للتعويض عنه', true);
      if (ed && !$('#rwReason', fa).value.trim()) return toast('اكتب سبب التعديل', true);
      const vals = {};
      $$('[data-c]', fa).forEach(i => { const c = P.cols.find(x => x.id === i.dataset.c); if (!c) return; if (c.value_type === 'bool') vals[c.id] = i.checked; else if (i.value !== '') vals[c.id] = c.value_type === 'number' ? Number(i.value) : i.value; });
      for (const c of P.cols.filter(c => c.range_role === 'start' && c.value_type === 'number')) { const e = P.cols.find(x => x.id === c.pair_column_id); if (e && vals[c.id] != null && vals[e.id] != null && vals[c.id] > vals[e.id]) return toast(`«${c.header}» أكبر من «${e.header}»`, true); }
      // «المنجز» يُحفظ من المهمة الأساسية في الخطة (أيًّا كان نوعها ووحدتها)
      const MT0 = mainTask(P), MT = MT0 && MT0.mc.range_role === 'start' && MT0.mc.value_type === 'number' ? MT0 : null, mF = MT?.mc || null, mT = MT?.mp || null;
      const withScore = ['present', 'makeup', 'catchup'].includes(st);
      if (st === 'catchup' && !Object.keys(vals).length) return toast('اكتب ما استدركه الطالب', true);
      if (st !== 'excused' && !Object.keys(vals).some(k => vals[k] != null && vals[k] !== false)) return toast('لم تكتب شيئًا مما سمّعه. إذا لم يحضر فلا ترصد له شيئًا، ويُحسب متعثرًا تلقائيًا.', true);
      const row = {
        student_id: ctx.stu.id, teacher_id: S.teacherId, plan_id: P.id, plan_day_id: (ed && ed.plan_day_id) || day?.id || null, // تصحيح الرصد يبقى على يومه الأصلي في الخطة
        rec_date: ed ? ed.rec_date : TODAY, status: st === 'catchup' ? 'makeup' : st, makes_up_date: st === 'makeup' ? S.makeup : null,
        vals: ['present', 'makeup', 'catchup'].includes(st) ? vals : {}, deductions: withScore ? S.ded : {},
        score: withScore ? score : null, errors_total: withScore ? (S.ded.tasks ? Object.values(S.ded.tasks).flatMap(o => Object.values(o)) : Object.values(S.ded)).reduce((x, y) => x + (+y || 0), 0) : null,
        memo_from: withScore && mF ? (vals[mF.id] ?? null) : null, memo_to: withScore && mT ? (vals[mT.id] ?? null) : null,
        notes: $('#rwNotes', fa).value.trim() || null, room_id: ctx.roomId || null, created_by: ctx.meId
      };
      btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
      const { data: ins, error } = await db.from('plan_recitations').insert(row).select('id').single();
      if (error) { btn.disabled = false; btn.textContent = ed ? 'حفظ التعديل' : 'رصد الجلسة'; return toast('لم يُحفظ: ' + error.message, true); }
      if (ed) {
        const { error: e2 } = await db.from('plan_recitations').update({ superseded_by: ins.id, edit_reason: $('#rwReason', fa).value.trim() }).eq('id', ed.id);
        if (e2) toast('حُفظ الرصد الجديد لكن تعذّر ربطه بالقديم: ' + e2.message, true);
      }
      toast(ed ? 'حُفظ التعديل' : 'رُصدت الجلسة');
      S.editing = null; S.ded = {}; S.draft = null; S.notes = null; S.status = 'present'; S.makeup = null; S.skip = new Set();
      await loadHist(); drawForm(); drawHist();
      ctx.onSaved && ctx.onSaved(); document.dispatchEvent(new Event('rec-saved'));
    }
    fa.innerHTML = '<div class="loading">جارٍ التحميل…</div>';
    loadHist().then(async () => {
      if (ctx.editId) {
        if (!S.hist.some(r => r.id === ctx.editId)) { const { data } = await db.from('plan_recitations').select('*').eq('id', ctx.editId).maybeSingle(); if (data) S.hist.push(data); }
        drawHist(); startEdit(ctx.editId); return;
      }
      drawForm(); drawHist();
    });
    return { reload: async () => { await loadHist(); drawForm(); drawHist(); } };
  }
  // تحميل خطط بأعمدتها وأيامها
  async function loadPlansFull(planIds) {
    const PLANS = {};
    if (!planIds.length) return PLANS;
    const [p, c, d] = await Promise.all([
      db.from('program_plans').select('*').in('id', planIds),
      db.from('plan_columns').select('*').in('plan_id', planIds).order('seq'),
      fetchAll(() => db.from('plan_days').select('id, plan_id, day_number, vals').in('plan_id', planIds).order('id'))
    ]);
    (p.data || []).forEach(x => PLANS[x.id] = { ...x, cols: [], days: {} });
    (c.data || []).forEach(x => PLANS[x.plan_id]?.cols.push(x));
    d.forEach(x => { if (PLANS[x.plan_id]) PLANS[x.plan_id].days[x.day_number] = x; });
    return PLANS;
  }

  // ===== التثبيت على الجوال وإشعارات الجوال =====
  const VAPID_PUBLIC = 'BGOb1JtomPyxrCk3SiqluCzs97TDuGXRXnScFMYgIrpGYAEhT1NbFUPNhDk01h2VZw3DSvwAXbQ405jF7Z-aNws';
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIOS || isAndroid;
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // اسم المتصفح ونسخة المنصة: للتشخيص وبطاقة «معلومات الجهاز»
  const browserName = () => /SamsungBrowser/i.test(ua) ? 'متصفح سامسونج' : /EdgA|Edg\//i.test(ua) ? 'Edge' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /MiuiBrowser/i.test(ua) ? 'متصفح شاومي' : /HuaweiBrowser/i.test(ua) ? 'متصفح هواوي' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /CriOS|Chrome/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'سفاري' : 'غير معروف';
  const isSamsung = /SamsungBrowser/i.test(ua);
  const APP_VER = (document.querySelector('script[src*="app.js"]')?.src.match(/[?&]v=([^&]+)/) || [])[1] || '';
  const darkPref = () => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } };
  const logDiag = err => { try { db.rpc('log_visit_diag', { p_ua: ua + (darkPref() ? ' | dark' : ''), p_err: err ?? null, p_ver: APP_VER }).then(() => {}, () => {}); } catch (e) {} };
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; document.dispatchEvent(new Event('sonnan-installable')); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; closeSheet(); toast('ثُبّت التطبيق على جهازك'); });
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const snoozed = k => { const t = +ls.get(k) || 0; return Date.now() - t < 3 * 864e5; };
  const b64ToU8 = s => { const p = '='.repeat((4 - s.length % 4) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map(c => c.charCodeAt(0))); };
  async function registerSW() { if (!('serviceWorker' in navigator)) return null; try { return await navigator.serviceWorker.register('sw.js'); } catch (e) { return null; } }

  function closeSheet() { $('#pwaSheet')?.remove(); $('#pwaBack')?.remove(); }
  function sheet(html, onMount) {
    closeSheet();
    const back = document.createElement('div'); back.id = 'pwaBack'; back.className = 'drawer-back';
    const s = document.createElement('div'); s.id = 'pwaSheet'; s.className = 'pwa-sheet'; s.setAttribute('role', 'dialog');
    s.innerHTML = `<div class="pwa-grip"></div>${html}`;
    document.body.append(back, s);
    back.onclick = closeSheet;
    onMount && onMount(s);
  }
  const shareIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-4px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  const addIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="vertical-align:-4px"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function installSheet() {
    const head = `<div class="pwa-head"><img src="icons/icon-192.png" alt="" width="56" height="56"><div><b>ثبّت تطبيق ${esc(brandNames.app)} على جوالك</b><p>يفتح بضغطة من الشاشة الرئيسية، وتصلك عليه الإشعارات.</p></div></div>`;
    if (isIOS) {
      sheet(`${head}<ol class="pwa-steps"><li>اضغط زر المشاركة ${shareIcon} أسفل المتصفح (في سفاري).</li><li>اختر «إضافة إلى الشاشة الرئيسية» ${addIcon}</li><li>اضغط «إضافة»، ثم افتح ${esc(brandNames.app)} من الشاشة الرئيسية وسجّل دخولك.</li></ol>
        <p class="hint">على الآيفون لا تعمل الإشعارات إلا بعد التثبيت بهذه الطريقة.</p><button class="btn ghost block" id="pwaLater">لاحقًا</button>`, s => { $('#pwaLater', s).onclick = () => { ls.set('sonnan-install-snooze', Date.now()); closeSheet(); }; });
    } else if (deferredPrompt) {
      sheet(`${head}<button class="btn block" id="pwaGo">تثبيت التطبيق</button><button class="btn ghost block" id="pwaLater" style="margin-top:8px">لاحقًا</button>`, s => {
        $('#pwaGo', s).onclick = async () => { const p = deferredPrompt; deferredPrompt = null; p.prompt(); const r = await p.userChoice; closeSheet(); if (r.outcome !== 'accepted') ls.set('sonnan-install-snooze', Date.now()); };
        $('#pwaLater', s).onclick = () => { ls.set('sonnan-install-snooze', Date.now()); closeSheet(); };
      });
    } else {
      sheet(`${head}<ol class="pwa-steps"><li>افتح قائمة المتصفح (⋮) أعلى الشاشة.</li><li>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li></ol><button class="btn ghost block" id="pwaLater">لاحقًا</button>`, s => { $('#pwaLater', s).onclick = () => { ls.set('sonnan-install-snooze', Date.now()); closeSheet(); }; });
    }
  }
  // يحفظ اشتراك هذا الجهاز للمستخدم الحالي
  async function saveSubscription(reg) {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await withTimeout(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC) }), 12e3, 'تعذّر تسجيل الجهاز للإشعارات، تأكد من الاتصال وحاول مرة أخرى');
    const j = sub.toJSON();
    const { data: { user } } = await db.auth.getUser();
    const { data: me } = await db.from('users').select('id').eq('id', user.id).maybeSingle();
    await db.from('push_subscriptions').delete().eq('endpoint', j.endpoint);
    const { error } = await db.from('push_subscriptions').insert({ user_id: me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: ua.slice(0, 250) });
    // 23505: الجهاز نفسه مسجل لحساب آخر سجّل الدخول عليه سابقًا
    if (error && error.code !== '23505') throw error;
  }
  // وعد بمهلة: لا يبقى زر التفعيل معلّقًا إن لم يُجب الجوال
  const withTimeout = (pr, ms, msg) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error(msg), { code: 'timeout' })), ms))]);
  async function enablePush() {
    const reg = await registerSW();
    if (!reg || !pushSupported()) throw new Error('هذا المتصفح لا يدعم الإشعارات');
    let perm;
    try { perm = await withTimeout(Notification.requestPermission(), 12e3, 'noprompt'); }
    catch (e) { if (e.code === 'timeout') perm = 'noprompt'; else throw e; }
    if (perm !== 'granted') throw Object.assign(new Error(perm === 'denied' ? 'رُفض الإذن' : 'لم يُمنح الإذن'), { code: perm === 'denied' ? 'denied' : 'noprompt' });
    await withTimeout(navigator.serviceWorker.ready, 12e3, 'تعذّر تجهيز الإشعارات، أغلق التطبيق وافتحه ثم حاول مرة أخرى');
    await saveSubscription(reg);
  }
  // يحاول التفعيل ويعرض النافذة المناسبة إن لم يُمنح الإذن
  async function tryEnable(b) {
    const txt = b.textContent; b.disabled = true; b.textContent = 'جارٍ التفعيل…';
    try { await enablePush(); closeSheet(); toast('فُعّلت الإشعارات على هذا الجهاز'); document.dispatchEvent(new Event('sonnan-push')); }
    catch (e) {
      b.disabled = false; b.textContent = txt;
      logDiag(new Date().toISOString().slice(11, 16) + ' ' + (e.code || '') + ' ' + (e.message || e) + ' | perm=' + (window.Notification ? Notification.permission : '-'));
      if (e.code === 'denied' || Notification.permission === 'denied') return deniedSheet();
      if (e.code === 'noprompt') return noPromptSheet();
      toast(e.message, true);
    }
  }
  // طلب الإذن لم يظهر أو أُغلق دون اختيار
  function noPromptSheet() {
    const steps = isIOS
      ? `<li>افتح «الإعدادات» في الآيفون، ثم «الإشعارات» ثم «${esc(brandNames.app)}».</li><li>فعّل «السماح بالإشعارات»، ثم ارجع إلى ${esc(brandNames.app)}.</li>`
      : isSamsung
      ? `<li>افتح تطبيق «Samsung Internet» (متصفح سامسونج).</li><li>اضغط القائمة (☰) أسفل الشاشة ← «الإعدادات» ← «المواقع والتنزيلات» ← «الإشعارات».</li><li>فعّل السماح بالإشعارات، وإن وجدت موقع المنصة في قائمة «محظور» فاسمح له.</li><li>وتأكد أن إشعارات «Samsung Internet» مفعّلة من إعدادات الجوال ← التطبيقات.</li><li>ارجع إلى ${esc(brandNames.app)} واضغط «حاول مرة أخرى».</li>`
      : `<li>افتح تطبيق Chrome ← القائمة (⋮) ← «الإعدادات» ← «إعدادات المواقع» ← «الإشعارات».</li><li>فعّل «السماح للمواقع بطلب الإذن»، وأوقف «استخدام رسائل أهدأ» إن وُجد.</li><li>وإن وجدت موقع المنصة في قائمة «محظور» فاسمح له.</li><li>وتأكد أن إشعارات تطبيق Chrome مفعّلة من إعدادات الجوال ← التطبيقات ← Chrome.</li><li>ارجع إلى ${esc(brandNames.app)} واضغط «حاول مرة أخرى».</li>`;
    sheet(`<div class="pwa-head"><div class="pwa-bell">${ICON.bell}</div><div><b>لم يظهر طلب الإذن؟</b><p>اضغط «حاول مرة أخرى» واختر «سماح». وإن لم يظهر الطلب، فعّلها من إعدادات الجوال:</p></div></div>
      <ol class="pwa-steps">${steps}</ol><button class="btn block" id="pushGo">حاول مرة أخرى</button><button class="btn ghost block" id="pushLater" style="margin-top:8px">لاحقًا</button>`, s => {
      $('#pushGo', s).onclick = () => tryEnable($('#pushGo', s));
      $('#pushLater', s).onclick = () => { ls.set('sonnan-push-snooze', Date.now()); closeSheet(); };
    });
  }
  // عاد من الإعدادات بعد السماح: نحفظ الاشتراك ونخفي الشريط
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !pushSupported() || Notification.permission !== 'granted' || !$('.enable-bar,#pushGo')) return;
    try { const reg = await registerSW(); if (!reg) return; await saveSubscription(reg); closeSheet(); document.dispatchEvent(new Event('sonnan-push')); toast('فُعّلت الإشعارات على هذا الجهاز'); } catch (e) {}
  });
  function pushSheet() {
    sheet(`<div class="pwa-head"><div class="pwa-bell">${ICON.bell}</div><div><b>فعّل الإشعارات</b><p>تصلك رسائل المعلم والإدارة، وقرارات الاستئذان، والتنبيهات، حتى والتطبيق مغلق.</p></div></div>
      <button class="btn block" id="pushGo">تفعيل الإشعارات</button><button class="btn ghost block" id="pushLater" style="margin-top:8px">لاحقًا</button>`, s => {
      $('#pushGo', s).onclick = () => tryEnable($('#pushGo', s));
      $('#pushLater', s).onclick = () => { ls.set('sonnan-push-snooze', Date.now()); closeSheet(); };
    });
  }
  const pushState = () => !pushSupported() ? (isIOS && !isStandalone() ? 'needs-install' : 'unsupported') : Notification.permission;
  // رُفض الإذن: المتصفح لا يسمح بطلبه مرة أخرى، فنشرح التفعيل من إعدادات الجوال
  function deniedSheet() {
    const steps = isIOS
      ? `<li>افتح «الإعدادات» في الآيفون.</li><li>اختر «الإشعارات» ثم «${esc(brandNames.app)}».</li><li>فعّل «السماح بالإشعارات».</li><li>أغلق ${esc(brandNames.app)} وافتحه من جديد.</li>`
      : `<li>اضغط مطولًا على أيقونة ${esc(brandNames.app)} في الشاشة الرئيسية، ثم «معلومات التطبيق» (ⓘ).</li><li>اختر «الإشعارات» وفعّل «السماح».</li><li>إن كنت تفتح المنصة من المتصفح: اضغط رمز القفل بجانب الرابط ← الأذونات ← الإشعارات ← سماح.</li><li>أغلق ${esc(brandNames.app)} وافتحه من جديد.</li>`;
    sheet(`<div class="pwa-head"><div class="pwa-bell">${ICON.bell}</div><div><b>الإشعارات مرفوضة على هذا الجهاز</b><p>لا تستطيع المنصة طلب الإذن مرة أخرى، فعّلها من الإعدادات بهذه الخطوات:</p></div></div>
      <ol class="pwa-steps">${steps}</ol><button class="btn ghost block" id="pwaLater">حسنًا</button>`, s => { $('#pwaLater', s).onclick = closeSheet; });
  }
  // يفتح الخطوة المناسبة للجهاز: التثبيت، أو طلب الإذن، أو شرح التفعيل من الإعدادات
  function enableFlow() {
    const st = pushState();
    if (st === 'needs-install') return installSheet();
    if (st === 'default') return pushSheet();
    if (st === 'denied') return deniedSheet();
    if (st === 'granted' && isMobile && !isStandalone()) return installSheet();
    toast(st === 'granted' ? 'الإشعارات مفعّلة على هذا الجهاز' : 'افتح المنصة من جوالك لتفعيل الإشعارات');
  }
  // شريط ثابت في صفحة الطالب والمعلم لمن لم يفعّل الإشعارات (على الجوال فقط)
  function enableBanner() {
    const st = pushState();
    if (!isMobile || st === 'granted' || st === 'unsupported') return '';
    const [msg, btn] = st === 'needs-install' ? [`ثبّت تطبيق ${esc(brandNames.app)} على جوالك لتصلك الإشعارات.`, 'تثبيت']
      : st === 'denied' ? ['الإشعارات مرفوضة على جهازك، فلا تصلك رسائل المعلم والإدارة.', 'طريقة التفعيل']
      : ['فعّل الإشعارات لتصلك رسائل المعلم والإدارة.', 'تفعيل'];
    return `<div class="notice blue enable-bar"><span>${msg}</span><button class="btn sm enable-go" type="button">${btn}</button></div>`;
  }
  document.addEventListener('click', e => { if (e.target.closest('.enable-go')) enableFlow(); });
  document.addEventListener('sonnan-push', () => $$('.enable-bar').forEach(b => b.remove()));
  // نشاط المستخدم: يوم الدخول، وهل المنصة مثبّتة، وحالة الإشعارات، ونوع الجهاز، والمنطقة الزمنية (لا موقع ولا IP)
  const devicePlatform = () => isIOS ? 'iOS' : isAndroid ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'أخرى';
  let lastVisit = 0;
  async function trackVisit() {
    if (Date.now() - lastVisit < 30 * 60e3) return; lastVisit = Date.now();
    try { let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
      await db.rpc('log_visit', { p_standalone: isStandalone(), p_push: pushState(), p_platform: devicePlatform(), p_tz: tz }); logDiag(null); } catch (e) {}
  }
  function startTracking() { trackVisit(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') trackVisit(); }); countUsage(); }
  // دقائق الاستعمال: تُحسب ما دامت الصفحة ظاهرة ولم تمضِ مدة الخمول بلا حركة، وتُرسل مجمّعة كل 3 دقائق وعند مغادرة الصفحة
  const USE_KEY = 'sonnan-use', USE_IDLE = 'sonnan-use-idle';
  let useOn = false;
  function countUsage() {
    if (useOn) return; useOn = true;
    const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
    let uid = null, idle = Math.max(1, +get(USE_IDLE) || 5), secs = 0, of = day(), last = Date.now(), moved = Date.now(), sent = Date.now(), busy = false, stop = false, timer = null;
    // بقية لم تُرسل من صفحة سابقة لصاحب الحساب نفسه
    const take = () => { let o = null; try { o = JSON.parse(get(USE_KEY) || 'null'); } catch (e) {} if (!o || o.u !== uid) return; put(USE_KEY, null); if (o.d === of) secs += o.s; else if (o.s >= 20) db.rpc('log_active', { p_secs: Math.round(o.s), p_day: o.d }).then(() => {}, () => {}); };
    const save = () => { if (uid && secs >= 1) { take(); put(USE_KEY, JSON.stringify({ u: uid, d: of, s: Math.round(secs) })); secs = 0; } };
    async function send() {
      if (busy || stop || !uid || secs < 20) return;
      const n = Math.min(900, Math.round(secs)), d = of; secs -= n; busy = true; sent = Date.now();
      try { const { data, error } = await db.rpc('log_active', { p_secs: n, p_day: d }); if (error) throw error;
        if (data && data.on === false) { stop = true; clearInterval(timer); } else if (data?.idle) { idle = data.idle; put(USE_IDLE, idle); } }
      catch (e) { if (d === of) secs += n; }
      busy = false;
    }
    function tick() {
      const now = Date.now(), gap = (now - last) / 1000; last = now;
      if (stop || document.visibilityState !== 'visible') return;
      const d = day(); if (d !== of) { send(); of = d; secs = 0; }
      if (now - moved < idle * 60e3) secs += Math.min(gap, 20);  // فجوة أطول = الجهاز كان نائمًا
      if (now - sent > 180e3) send();
    }
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input'].forEach(t => addEventListener(t, () => { moved = Date.now(); }, { passive: true, capture: true }));
    addEventListener('scroll', () => { moved = Date.now(); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { last = moved = Date.now(); take(); return; }
      const now = Date.now(); if (!stop && now - moved < idle * 60e3) secs += Math.min((now - last) / 1000, 20); last = now;
      if (secs >= 60) send().then(save); else save();
    });
    addEventListener('pagehide', save);
    db.auth.getSession().then(({ data }) => { uid = data?.session?.user?.id || null; if (!uid) return; take(); timer = setInterval(tick, 15e3); }).catch(() => {});
  }
  // «دقائقي» للمعلم في ملفه الشخصي، إن سمحت الإدارة من «نشاط المستخدمين»
  const durTxt = s => { if (s == null) return '—'; const m = Math.round(s / 60); return s > 0 && m < 1 ? 'أقل من دقيقة' : m < 60 ? m + ' د' : Math.floor(m / 60) + ' س' + (m % 60 ? ' ' + m % 60 + ' د' : ''); };
  async function myUsageCard(el) {
    const to = todayMakkah(), from = addDays(to, -6), { data: u } = await db.rpc('my_usage', { p_from: from, p_to: to });
    if (!u || !$('.grid', el)) return;
    const S = Object.fromEntries(u.days.map(d => [d.day, d.secs])), R = {};
    u.spans.forEach(x => { const o = R[x.day] ||= { s: null, n: 0 }; if (x.secs != null) o.s = (o.s || 0) + x.secs; o.n += x.students; });
    const c = document.createElement('div'); c.className = 'card span12 c-teal';
    c.innerHTML = `<div class="head"><h3>دقائقي على المنصة</h3><span class="hint">آخر 7 أيام، ويراها المعلم نفسه والإدارة</span></div><div class="tbl-wrap"><table><thead><tr><th>اليوم</th><th>على المنصة</th><th>مدة الرصد</th><th>الطلاب</th></tr></thead><tbody>${Array.from({ length: 7 }, (_, i) => addDays(to, -i)).map(d => `<tr><td>${esc(dayName(d))} ${greg(d)}</td><td>${d in S ? durTxt(S[d]) : 'لم تدخل'}</td><td>${durTxt(R[d]?.s)}</td><td>${R[d]?.n || '—'}</td></tr>`).join('')}</tbody></table></div><p class="hint" style="margin:8px 0 0">مدة الرصد من أول رصد إلى آخر رصد داخل وقت الفترة، وهي تقريبية.</p>`;
    $('.grid', el).append(c);
  }

  // ===== التحديث التلقائي =====
  // عند الرجوع للتطبيق: إن نُشرت نسخة أحدث، أو طال الغياب (staleMin دقيقة) فالبيانات قديمة، تُعاد الصفحة بهدوء.
  // لا يحدث هذا أبدًا أثناء الاختبار، ولا والمستخدم يكتب، ولا مع نافذة مفتوحة أو تعديل غير محفوظ؛ حينها يظهر شريط «يتوفر تحديث» فقط.
  // التكلفة: طلب ملف نصي صغير (version.txt) عند الرجوع للتطبيق وكل 3 دقائق والصفحة ظاهرة، لا شيء في الخلفية.
  function autoFresh({ staleMin = null, busy = null } = {}) {
    if (window.__autoFresh) return; window.__autoFresh = true;
    const CUR = APP_VER; if (!CUR) return;
    let newV = null, lastChk = 0, hiddenAt = document.visibilityState === 'hidden' ? Date.now() : 0, snoozeTill = 0;
    const isBusy = () => {
      if (window.__examOn || /^#exam/.test(location.hash)) return true;
      if (window.adminLeaveGuard) return true;
      if (document.querySelector('#drawer, #pwaSheet')) return true;
      const a = document.activeElement;
      if (a && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range|color|file)$/.test(a.type)) || a.isContentEditable)) return true;
      try { if (busy && busy()) return true; } catch (e) { return true; }
      return false;
    };
    const check = async force => {
      if (!force && Date.now() - lastChk < 30e3) return newV;
      lastChk = Date.now();
      try { const t = (await (await fetch('version.txt?' + lastChk, { cache: 'no-store' })).text()).trim(); if (t && t.length <= 20 && t !== CUR) newV = t; } catch (e) {}
      return newV;
    };
    const reload = why => {
      // حارس الحلقة: لا نعيد التحميل لنفس النسخة الهدف أكثر من مرة خلال 10 دقائق
      if (why === 'ver') { try { const k = 'sonnan-fresh', t = JSON.parse(sessionStorage.getItem(k) || '{}'); if (t.v === newV && Date.now() - t.at < 10 * 60e3) return false; sessionStorage.setItem(k, JSON.stringify({ v: newV, at: Date.now() })); } catch (e) {} }
      const u = new URL(location.href); if (why === 'ver') u.searchParams.set('_v', newV); location.replace(u.toString()); return true;
    };
    const bar = () => {
      if ($('#freshBar') || Date.now() < snoozeTill) return;
      const tb = document.querySelector('.tabbar'), b = document.createElement('div');
      b.id = 'freshBar'; b.setAttribute('role', 'status'); b.setAttribute('aria-live', 'polite');
      b.style.cssText = `position:fixed;left:12px;right:12px;bottom:calc(${tb ? tb.offsetHeight + 10 : 14}px + env(safe-area-inset-bottom,0px));z-index:60;max-width:520px;margin:0 auto;background:#0F2F33;color:#fff;border-radius:14px;padding:10px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);font-size:13.5px`;
      b.innerHTML = `<span style="flex:1;font-weight:700">يتوفر تحديث جديد للمنصة</span><button type="button" class="btn gold sm" id="freshGo" style="min-height:36px">حدّث الآن</button><button type="button" class="btn ghost sm" id="freshNo" style="min-height:36px;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4)">لاحقًا</button>`;
      document.body.appendChild(b);
      $('#freshGo', b).onclick = () => { if (window.__examOn || /^#exam/.test(location.hash)) { toast('سلّم الاختبار أولًا'); return; } b.remove(); if (!reload('ver')) location.reload(); };
      $('#freshNo', b).onclick = () => { b.remove(); snoozeTill = Date.now() + 10 * 60e3; };
    };
    const onReturn = async () => {
      const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
      await check(true);
      if (document.visibilityState !== 'visible') return;
      const stale = staleMin != null && away >= staleMin * 60e3;
      if ((newV || stale) && !isBusy() && reload(newV ? 'ver' : 'data')) return;
      if (newV) bar();
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hiddenAt = Date.now(); else onReturn(); });
    window.addEventListener('pageshow', e => { if (e.persisted) onReturn(); });
    window.addEventListener('online', () => check(true).then(v => v && bar()));
    setInterval(() => { if (document.visibilityState === 'visible') check().then(v => v && bar()); }, 3 * 60e3);
  }
  // الدولة التقريبية من المنطقة الزمنية
  const TZ_COUNTRY = { 'Asia/Riyadh': 'السعودية', 'Asia/Aden': 'اليمن', 'Asia/Kuwait': 'الكويت', 'Asia/Bahrain': 'البحرين', 'Asia/Qatar': 'قطر', 'Asia/Dubai': 'الإمارات', 'Asia/Muscat': 'عُمان',
    'Asia/Baghdad': 'العراق', 'Asia/Damascus': 'سوريا', 'Asia/Amman': 'الأردن', 'Asia/Beirut': 'لبنان', 'Asia/Jerusalem': 'فلسطين', 'Asia/Gaza': 'فلسطين', 'Asia/Hebron': 'فلسطين', 'Africa/Cairo': 'مصر',
    'Africa/Khartoum': 'السودان', 'Africa/Tripoli': 'ليبيا', 'Africa/Tunis': 'تونس', 'Africa/Algiers': 'الجزائر', 'Africa/Casablanca': 'المغرب', 'Africa/Nouakchott': 'موريتانيا', 'Africa/Mogadishu': 'الصومال',
    'Africa/Djibouti': 'جيبوتي', 'Indian/Comoro': 'جزر القمر', 'Europe/Istanbul': 'تركيا', 'Asia/Istanbul': 'تركيا', 'Asia/Tehran': 'إيران', 'Asia/Karachi': 'باكستان', 'Asia/Kolkata': 'الهند', 'Asia/Calcutta': 'الهند',
    'Asia/Dhaka': 'بنغلاديش', 'Asia/Kabul': 'أفغانستان', 'Asia/Tashkent': 'أوزبكستان', 'Asia/Kuala_Lumpur': 'ماليزيا', 'Asia/Jakarta': 'إندونيسيا', 'Asia/Singapore': 'سنغافورة', 'Asia/Manila': 'الفلبين',
    'Africa/Lagos': 'نيجيريا', 'Africa/Nairobi': 'كينيا', 'Africa/Addis_Ababa': 'إثيوبيا', 'Africa/Dakar': 'السنغال', 'Africa/Johannesburg': 'جنوب أفريقيا', 'Africa/Ndjamena': 'تشاد', 'Africa/Bamako': 'مالي',
    'Europe/London': 'بريطانيا', 'Europe/Berlin': 'ألمانيا', 'Europe/Paris': 'فرنسا', 'Europe/Brussels': 'بلجيكا', 'Europe/Amsterdam': 'هولندا', 'Europe/Stockholm': 'السويد', 'Europe/Oslo': 'النرويج',
    'Europe/Copenhagen': 'الدنمارك', 'Europe/Vienna': 'النمسا', 'Europe/Rome': 'إيطاليا', 'Europe/Madrid': 'إسبانيا', 'Europe/Athens': 'اليونان', 'Europe/Moscow': 'روسيا', 'Europe/Sarajevo': 'البوسنة',
    'America/New_York': 'أمريكا', 'America/Chicago': 'أمريكا', 'America/Denver': 'أمريكا', 'America/Los_Angeles': 'أمريكا', 'America/Toronto': 'كندا', 'America/Vancouver': 'كندا', 'Australia/Sydney': 'أستراليا', 'Australia/Melbourne': 'أستراليا' };
  const zoneCountry = tz => !tz ? '' : TZ_COUNTRY[tz] || tz.split('/').pop().replace(/_/g, ' ');
  // يُستدعى عند فتح صفحة الطالب أو المعلم
  async function setupPWA({ ask = true } = {}) {
    // صفحة بقيت مفتوحة من يوم سابق: تُحدَّث عند العودة إليها حتى لا تعرض مطلوب الأمس
    const day0 = todayMakkah();
    const fresh = () => { if (!document.hidden && todayMakkah() !== day0 && !document.getElementById('drawer')) location.reload(); };
    document.addEventListener('visibilitychange', fresh); window.addEventListener('focus', fresh);
    const reg = await registerSW();
    // جهاز سبق أن سمح بالإشعارات: نتأكد أن اشتراكه محفوظ
    if (reg && pushSupported() && Notification.permission === 'granted') { try { await saveSubscription(reg); } catch (e) {} }
    // رابط التذكير من المشرف (?enable=1): نفتح خطوة التفعيل مباشرة ولو سبق «لاحقًا»
    const qp = new URLSearchParams(location.search);
    if (qp.has('enable')) { qp.delete('enable'); history.replaceState(null, '', location.pathname + (qp.toString() ? '?' + qp : '') + location.hash); setTimeout(enableFlow, 600); return; }
    if (!ask || !isMobile) return;
    if (!isStandalone() && !snoozed('sonnan-install-snooze')) {
      if (isAndroid && !deferredPrompt) {
        // ننتظر قليلًا حتى يعلن المتصفح أن التطبيق قابل للتثبيت
        const t = setTimeout(installSheet, 2500);
        document.addEventListener('sonnan-installable', () => { clearTimeout(t); installSheet(); }, { once: true });
      } else installSheet();
      return;
    }
    if (pushSupported() && Notification.permission === 'default' && !snoozed('sonnan-push-snooze')) pushSheet();
  }

  // حقول الجنسية: قائمة اقتراحات بالأسماء الموحدة (قاعدة البيانات توحّد أي صيغة عند الحفظ أيضًا)
  let natLoaded = false;
  document.addEventListener('focusin', async e => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || !/^(pf|sf|tf)Nat$/.test(el.id)) return;
    el.setAttribute('list', 'natList'); el.autocomplete = 'off';
    if (natLoaded) return; natLoaded = true;
    const { data } = await db.from('nationality_names').select('canonical');
    const dl = document.createElement('datalist'); dl.id = 'natList';
    [...new Set((data || []).map(x => x.canonical))].sort((a, b) => a.localeCompare(b, 'ar')).forEach(v => { const o = document.createElement('option'); o.value = v; dl.appendChild(o); });
    document.body.appendChild(dl);
  });

  // سبب تعذّر الدخول الحقيقي: لا تُكشف حالة الحساب إلا لمن كتب كلمة مروره الصحيحة
  async function loginWhy(client, error, email, pw) {
    const st = +error?.status || 0, NET = 'تعذّر الاتصال بالمنصة. تأكد من الإنترنت ثم أعد المحاولة.', MANY = 'محاولات كثيرة خلال وقت قصير. انتظر عشر دقائق ثم أعد المحاولة.', BUSY = 'الخادم مشغول الآن. انتظر لحظات ثم أعد المحاولة.';
    const net = e => /fetch|network|load failed/i.test(e?.message || '');
    if (st === 429) return { text: MANY };
    if (st >= 500) return { text: BUSY };
    if (!st || net(error)) return { text: NET };
    let r; try { r = await client.rpc('account_check', { p_email: email, p_password: pw }); } catch (e) { return { text: NET }; }
    if (r.error || !r.data) return { text: net(r.error) ? NET : BUSY };
    const d = r.data, day = x => `${hijri(x)} (${greg(x)})`;
    if (d.state === 'many') return { text: MANY };
    if (d.state === 'inactive') return { text: 'حسابك موقوف أو انتهت مدته. تواصل مع إدارة المنصة لتفعيله.' };
    if (d.state === 'ok') return { text: 'بياناتك صحيحة لكن تعذّر الدخول الآن. أعد المحاولة بعد لحظات، فإن تكرر فتواصل مع الإدارة.' };
    if (d.state === 'ended') {
      const how = { dismissed: 'بالفصل', withdrawn: 'بالانسحاب' }[d.status] || '';
      return { text: `حسابك موقوف لانتهاء اشتراكك${d.plan ? ` في «${d.plan}»` : ''}${how ? ' ' + how : ''}${d.ended_on ? ` بتاريخ ${day(d.ended_on)}` : ''}. ${d.from ? `يمكنك التسجيل من جديد ابتداءً من ${day(d.from)}، أو التواصل مع الإدارة.` : 'يمكنك التسجيل من جديد ببريدك وكلمة مرورك نفسها، أو التواصل مع الإدارة.'}`, register: !d.from };
    }
    return { text: 'البريد الإلكتروني أو كلمة المرور غير صحيحة. راجعهما، وإن نسيت كلمة المرور فتواصل مع الإدارة لتعيين كلمة جديدة.' };
  }

  window.App = { durTxt, idFields, idWire, idSet, idVal, idBad, identCard, loginWhy, SUPABASE_URL, SUPABASE_KEY, setBrand, paintBrand, brandUrl: () => brandUrl, setBrandNames, brandNames: () => ({ ...brandNames }), exportXlsx, recordWidget, loadPlansFull, setupPWA, installSheet, pushSheet, enableFlow, enableBanner, enablePush, pushState, isIOS, isAndroid, isMobile, isStandalone, donut, tally, PALETTE, topIcons, refreshBell, openInbox, profileSection, ICON, db, $, $$, esc, norm, fmtNum, todayMakkah, nowMakkahHM, meetHref, dowMakkah, addDays, daysBetween, hijri, greg, dayName, DAYS, workdaysBetween,
    STATUS, statusPill, recStatus, STU_STATUS, toast, setReadOnly, staffGate, cleanEmail, fetchAll, requireRole, guardSession, sessionExpired, passMe, homeOf, logout, dataTable, resetTables, keepPlace, fullscreenBtn, drawer, closeDrawer, copyText, waBox, confirmBox, examIntro, examGuard, rpcBeacon, logView, examBar, examSubmitCheck, examMissClear, pwaSheet: sheet, closePwaSheet: closeSheet,
    linkify, markStepper, wireSteppers, unionCount, planDayFor, loadTimeline, timelineRows, tlAt, tView, sepMode, jumpedDays, dueOn, achTotal, measureSide, dueRange, capDue, holdOn, stageBounds, stageStatus, stagePanelHtml, daysAr, duePhrase, levelColor, levelPill, preTaskFor, preRange, preNote, oralExam, formName, studentPanel, finishDate, finishText, stumbleInfo, discRules, periodFor, periodName, ladder, ladderExample, discStatus, leaveInfo, ordinal, ACT_MSG_VARS, ACT_MSG_DEFAULT, fillActMsg, trackVisit, startTracking, autoFresh, zoneCountry, devicePlatform, BASIS, isRecitationDay, TASKS, taskName, unitOf, mainTask, groupTasks, fmtTaskVal, taskAmount, taskDetails, normWeights, taskWeight, gradeWeight, isViewOnly, gradedTasks, commitParties, commitTasks, dayDegrees, execTasks, dayExec, sessionScore, svg };
})();
