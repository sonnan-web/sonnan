/* «الملتقى»: مساحة نقاش لطلاب خطة أو أكثر.
   - العضوية والصلاحيات كلها في الخادم (forum_role)؛ الواجهة تعرض فقط.
   - الاتصال اللحظي يُفتح ما دام الملتقى ظاهرًا على الشاشة فقط، ويُغلق عند الخروج أو تصغير التطبيق،
     وإن تعذّر (امتلأ حد الباقة مثلًا) يتحول للتحديث كل 15 ثانية دون أن يلاحظ المستخدم. */
(function () {
  'use strict';
  const A = window.App, { db, $, $$, esc, toast, drawer, closeDrawer, confirmBox } = A;
  const TZ = 'Asia/Riyadh';
  const PAGE = 50, POLL_MS = 15000, STATE_MS = 60000;
  const REACTS = ['👍', '❤️', '🤲'];
  const MODE_TXT = { open: 'مفتوح', announce: 'إعلانات فقط', closed: 'مغلق' };
  const SLOW_OPTS = [[0, 'بلا حد'], [30, 'كل 30 ثانية'], [60, 'كل دقيقة'], [120, 'كل دقيقتين'], [300, 'كل 5 دقائق'], [600, 'كل 10 دقائق'], [1800, 'كل 30 دقيقة'], [3600, 'كل ساعة']];
  const HIDE_OPTS = [['', 'لا تختفي'], [7, 'بعد 7 أيام'], [14, 'بعد 14 يومًا'], [30, 'بعد 30 يومًا'], [60, 'بعد 60 يومًا'], [90, 'بعد 90 يومًا']];
  const MUTE_OPTS = [[1, 'يوم'], [3, '3 أيام'], [7, 'أسبوع'], [30, 'شهر'], ['', 'دائم (حتى ترفعه)']];

  const dayOf = ts => new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ });
  const timeOf = ts => new Date(ts).toLocaleTimeString('ar-SA-u-nu-latn', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
  const whenTxt = ts => { const d = dayOf(ts); return (d === A.todayMakkah() ? 'اليوم' : A.dayName ? A.dayName(d) + ' ' + A.greg(d) : A.greg(d)) + ' ' + timeOf(ts); };
  const untilTxt = ts => ts ? A.hijri(dayOf(ts)) + ' ' + timeOf(ts) + ' بتوقيت مكة' : '';
  // نص الرسالة: روابط قابلة للضغط وأسطر محفوظة
  const bodyHtml = t => A.linkify(t).replace(/(^|[\s>])(www\.[^\s<]+[^\s<.,،؛:!?)])/g, (m, p, u) => `${p}<a href="https://${u}" target="_blank" rel="noopener" style="word-break:break-all">${u}</a>`);
  const err = e => toast((e && (e.message || e.error_description)) || 'تعذّر تنفيذ الطلب', true);
  const rpc = async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw error; return data; };
  // وقت مكة من حقل التاريخ والوقت
  const fromLocal = v => v ? new Date(v + ':00+03:00').toISOString() : null;
  const toLocal = ts => { if (!ts) return ''; const d = new Date(new Date(ts).getTime() + 3 * 3600e3); return d.toISOString().slice(0, 16); };

  let CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    const s = document.createElement('style'); s.id = 'forumCss';
    s.textContent = `
.fm{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:14px;background:#fff;overflow:hidden;height:calc(100dvh - var(--fm-top,150px));min-height:420px}
.fm-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--bg,#f6f8f8)}
.fm-top h2{font-size:16px;margin:0;flex:1;min-width:120px;color:var(--primary)}
.fm-top .sub{font-size:11.5px;color:var(--muted);font-weight:400;display:block;margin-top:2px}
.fm-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#fff}
.fm-seg button{border:0;background:none;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer;color:var(--muted)}
.fm-seg button[aria-pressed="true"]{background:var(--primary);color:#fff}
.fm-pins{border-bottom:1px solid var(--line);background:#fffaf0;max-height:30%;overflow:auto}
.fm-pins summary{cursor:pointer;padding:7px 12px;font-size:12.5px;font-weight:700;color:#8a5a00;list-style:none}
.fm-pins summary::-webkit-details-marker{display:none}
.fm-pin{padding:6px 12px;border-top:1px dashed #f0dfb8;font-size:13px;line-height:1.8;cursor:pointer}
.fm-list{flex:1;overflow-y:auto;padding:10px 10px 4px;display:flex;flex-direction:column;gap:6px;background:#f7f9f9;overscroll-behavior:contain}
.fm-day{align-self:center;font-size:11px;color:var(--muted);background:#fff;border:1px solid var(--line);border-radius:20px;padding:2px 10px;margin:6px 0}
.fm-msg{position:relative;max-width:min(560px,88%);align-self:flex-start;background:#fff;border:1px solid var(--line);border-radius:12px;border-top-right-radius:4px;padding:6px 10px 5px;box-shadow:0 1px 1px rgba(0,0,0,.03)}
.fm-msg.mine{align-self:flex-end;background:#e9f6f1;border-color:#cfe9de;border-top-right-radius:12px;border-top-left-radius:4px}
.fm-msg.k-mod{border-color:#c9d8f5}
.fm-msg.ann{max-width:min(640px,96%);align-self:center;width:100%;background:linear-gradient(#f3f7ff,#fff);border:1.5px solid #9fb9ea;border-radius:12px}
.fm-msg.ann .fm-ann{font-size:11.5px;font-weight:800;color:#2a56a8;margin-bottom:2px}
.fm-msg.old{opacity:.6}
.fm-h{display:flex;align-items:center;gap:6px;font-size:12px;flex-wrap:wrap}
.fm-h b{color:var(--primary);font-size:12.5px}
.fm-badge{font-size:10.5px;font-weight:800;border-radius:6px;padding:0 6px;line-height:18px}
.fm-badge.mod{background:#2a56a8;color:#fff}.fm-badge.teacher{background:#0f7a5c;color:#fff}
.fm-t{color:var(--muted);font-size:11px;margin-inline-start:auto}
.fm-b{font-size:14px;line-height:1.9;white-space:normal;word-wrap:break-word;overflow-wrap:anywhere;margin-top:2px}
.fm-del{font-size:12.5px;color:var(--muted);font-style:italic}
.fm-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:3px}
.fm-rc{border:1px solid var(--line);background:#fff;border-radius:20px;padding:0 7px;font-size:12px;line-height:22px;cursor:pointer}
.fm-rc.on{background:#e3efff;border-color:#9fb9ea}
.fm-rc.add{opacity:.55}.fm-rc.add:hover{opacity:1}
.fm-more{border:0;background:none;color:var(--muted);cursor:pointer;font-size:16px;line-height:1;padding:0 4px;margin-inline-start:auto}
.fm-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;padding-top:5px;border-top:1px dashed var(--line)}
.fm-acts button{font-size:12px}
.fm-older{align-self:center}
.fm-new{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);z-index:2}
.fm-mid{position:relative;flex:1;display:flex;flex-direction:column;min-height:0}
.fm-comp{border-top:1px solid var(--line);padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:#fff}
.fm-comp .row1{display:flex;gap:8px;align-items:flex-end}
.fm-comp textarea{flex:1;resize:none;min-height:40px;max-height:160px;border:1px solid var(--line);border-radius:12px;padding:8px 10px;font:inherit;font-size:14px;line-height:1.7}
.fm-comp .note{font-size:11.5px;color:var(--muted);margin-top:4px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.fm-block{font-size:13px;color:var(--muted);text-align:center;padding:6px}
.fm-rules{background:#fffaf0;border:1px solid #f0dfb8;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.9}
.fm-cards{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr))}
.fm-card{border:1px solid var(--line);border-radius:14px;background:#fff;padding:12px 14px;display:grid;gap:6px}
.fm-card h3{margin:0;font-size:15px;color:var(--primary);display:flex;gap:8px;align-items:center}
.fm-card .nb{background:var(--red);color:#fff;border-radius:10px;font-size:11px;font-weight:800;padding:0 6px;line-height:18px}
.fm-card .m{font-size:12px;color:var(--muted);line-height:1.8}
.fm-form .fs{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:9px}
.fm-form .fs>b{font-size:13px;color:var(--primary)}
.fm-form label.ck{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;line-height:1.7}
.fm-form .plans{display:grid;gap:4px;max-height:200px;overflow:auto;padding:4px 2px}
.fm-mem{display:flex;align-items:center;gap:8px;padding:7px 2px;border-bottom:1px dashed var(--soft-line,#e5eaea);font-size:13px}
.fm-mem b{flex:1;font-weight:500}
input[type=datetime-local]{border:1px solid var(--line);background:#fff;border-radius:9px;padding:6px 9px;font-size:13px;max-width:100%}
.fm-comp textarea{min-height:40px}
@media (max-width:700px){.fm{border-radius:0;border-left:0;border-right:0;height:calc(100dvh - var(--fm-top,120px))}.fm-msg{max-width:92%}}
`;
    document.head.appendChild(s);
  }

  // ================= عرض الملتقى =================
  // F: صف من forum_list. opts: { me, onBack, onChanged, canManage, plans }
  function chat(host, F, opts) {
    css();
    const me = opts.me;
    const isMod = F.my_role === 'mod', isViewer = F.my_role === 'viewer', isStaff = isMod || isViewer;
    let posts = new Map(), oldest = null, newest = null, chan = null, pollT = null, stateT = null, gone = false, rtOk = false, cooldownT = null, readT = null;
    host.innerHTML = `<div class="fm" id="fmRoot">
      <div class="fm-top">
        ${opts.onBack ? `<button class="btn ghost sm" type="button" id="fmBack">رجوع</button>` : ''}
        <h2 id="fmName"></h2>
        <span id="fmModeBox"></span>
        ${isStaff ? `<button class="btn ghost sm" type="button" id="fmMembers">الأعضاء</button><button class="btn ghost sm" type="button" id="fmReports">البلاغات <span id="fmRepN"></span></button>` : ''}
        ${opts.canManage ? `<button class="btn ghost sm" type="button" id="fmSettings">الإعدادات</button>` : ''}
        ${!isStaff ? `<button class="btn ghost sm" type="button" id="fmRulesBtn" hidden>القواعد</button>` : ''}
      </div>
      <details class="fm-pins" id="fmPins" hidden><summary id="fmPinsSum"></summary><div id="fmPinsList"></div></details>
      <div class="fm-mid"><div class="fm-list" id="fmList" aria-live="polite"><div class="loading">جارٍ التحميل…</div></div>
        <button class="btn sm fm-new" type="button" id="fmNew" hidden>رسائل جديدة ↓</button></div>
      <div class="fm-comp" id="fmComp"></div>
    </div>`;
    const root = $('#fmRoot', host), list = $('#fmList', host);
    const fit = () => { const r = root.getBoundingClientRect(); root.style.setProperty('--fm-top', Math.max(60, r.top + window.scrollY) + 12 + 'px'); };
    fit(); window.addEventListener('resize', fit);
    if (opts.onBack) $('#fmBack', host).onclick = () => { stop(); opts.onBack(); };

    function head() {
      $('#fmName', host).innerHTML = `${esc(F.name)}${F.description ? `<span class="sub">${esc(F.description)}</span>` : ''}`;
      const mb = $('#fmModeBox', host);
      if (isMod) {
        mb.innerHTML = `<span class="fm-seg" role="group" aria-label="وضع الكتابة">${['open', 'announce', 'closed'].map(m => `<button type="button" data-m="${m}" aria-pressed="${F.mode === m}">${MODE_TXT[m]}</button>`).join('')}</span>`;
        $$('[data-m]', mb).forEach(b => b.onclick = () => setMode(b.dataset.m));
      } else mb.innerHTML = F.mode !== 'open' ? `<span class="pill ${F.mode === 'closed' ? 'bad' : 'warn'}">${MODE_TXT[F.mode]}${F.mode === 'closed' && F.closed_until ? ' حتى ' + esc(untilTxt(F.closed_until)) : ''}</span>` : '';
      if (!F.active) mb.insertAdjacentHTML('beforeend', ' <span class="pill bad">موقوف</span>');
      const rn = $('#fmRepN', host); if (rn) rn.innerHTML = F.open_reports ? `<span class="pill bad">${F.open_reports}</span>` : '';
      const rb = $('#fmRulesBtn', host); if (rb) { rb.hidden = !F.rules; rb.onclick = () => drawer('قواعد الملتقى', `<div class="fm-rules">${bodyHtml(F.rules)}</div>`); }
    }
    async function setMode(m) {
      let until = null;
      if (m === 'closed') {
        const v = await new Promise(res => drawer('إغلاق الملتقى', `<div class="stack"><p class="small">لا يكتب الطلاب حتى يُفتح. المشرفون يكتبون دائمًا.</p>
          <label class="ck"><input type="radio" name="cu" value="" checked> حتى أفتحه بنفسي</label>
          <label class="ck"><input type="radio" name="cu" value="t"> حتى وقت محدد (بتوقيت مكة): <input type="datetime-local" id="cuAt"></label>
          <div class="row" style="justify-content:flex-start"><button class="btn" id="cuOk">إغلاق</button><button class="btn ghost" id="cuNo">إلغاء</button></div></div>`, r => {
            $('#cuAt', r).onfocus = () => { $('[name=cu][value=t]', r).checked = true; };
            $('#cuOk', r).onclick = () => { const t = $('[name=cu]:checked', r).value; if (t && !$('#cuAt', r).value) { toast('اختر الوقت', true); return; } closeDrawer(); res({ until: t ? fromLocal($('#cuAt', r).value) : null }); };
            $('#cuNo', r).onclick = () => { closeDrawer(); res(null); };
          }));
        if (!v) return; until = v.until;
      }
      try { await rpc('forum_set_mode', { p_forum: F.id, p_mode: m, p_until: until }); F.mode = m; F.closed_until = until; head(); composer(); toast('تغيّر وضع الملتقى: ' + MODE_TXT[m]); opts.onChanged && opts.onChanged(); } catch (e) { err(e); }
    }

    // ---------- الرسائل ----------
    const hiddenForStudents = p => F.hide_after_days && !p.pinned && (Date.now() - new Date(p.created_at)) > F.hide_after_days * 864e5;
    function msgHtml(p) {
      const mine = p.author_id === me.id, del = !!p.deleted_at;
      const badge = p.author_kind === 'mod' ? '<span class="fm-badge mod">مشرف</span>' : p.author_kind === 'teacher' ? '<span class="fm-badge teacher">معلم</span>' : '';
      const reacts = p.reacts || {};
      const chips = del ? '' : REACTS.map(e => { const arr = reacts[e] || []; const on = arr.includes(me.id); return arr.length ? `<button class="fm-rc${on ? ' on' : ''}" type="button" data-r="${e}" aria-pressed="${on}">${e} ${arr.length}</button>` : ''; }).join('');
      const canReact = !del && !isViewer;
      const cls = ['fm-msg', mine ? 'mine' : '', 'k-' + p.author_kind, p.kind === 'announce' && !del ? 'ann' : '', isStaff && hiddenForStudents(p) ? 'old' : ''].join(' ');
      return `<div class="${cls}" data-id="${p.id}">
        ${p.kind === 'announce' && !del ? `<div class="fm-ann">📢 إعلان${p.pinned ? ' · 📌 مثبت' : ''}</div>` : ''}
        <div class="fm-h"><b>${esc(p.author_name)}</b>${badge}${p.pinned && p.kind !== 'announce' ? '<span title="مثبتة">📌</span>' : ''}<span class="fm-t" title="${esc(whenTxt(p.created_at))}">${timeOf(p.created_at)}${p.edited_at && !del ? ' · عُدّلت' : ''}</span></div>
        ${del ? `<div class="fm-del">${p.deleted_by && p.deleted_by === p.author_id ? 'حذف صاحبها هذه الرسالة' : 'حُذفت هذه الرسالة بواسطة المشرف'}${isStaff ? ' · <button class="pillbtn" type="button" data-a="orig">عرض النص</button>' : ''}</div>` : `<div class="fm-b">${bodyHtml(p.body)}</div>`}
        ${isStaff && hiddenForStudents(p) ? '<div class="small muted">مخفية عن الطلاب (أقدم من مدة الإخفاء)</div>' : ''}
        ${!del ? `<div class="fm-meta">${chips}${canReact ? `<button class="fm-rc add" type="button" data-a="react" aria-label="تفاعل">☺︎+</button>` : ''}${!isViewer ? `<button class="fm-more" type="button" data-a="more" aria-label="خيارات الرسالة">⋯</button>` : ''}</div>` : ''}
      </div>`;
    }
    function draw(keepBottom) {
      const atBottom = keepBottom ?? (list.scrollHeight - list.scrollTop - list.clientHeight < 80);
      const prevH = list.scrollHeight, prevTop = list.scrollTop;
      const arr = [...posts.values()].sort((a, b) => a.created_at < b.created_at ? -1 : 1);
      let lastDay = '', html = oldest && arr.length >= PAGE ? '<button class="btn ghost sm fm-older" type="button" id="fmOlder">رسائل أقدم</button>' : '';
      if (!arr.length) html += `<div class="empty" style="margin:auto">لا توجد رسائل بعد${!isViewer ? '. ابدأ أنت بالسلام' : ''}</div>`;
      arr.forEach(p => { const d = dayOf(p.created_at); if (d !== lastDay) { lastDay = d; html += `<div class="fm-day">${d === A.todayMakkah() ? 'اليوم' : esc((A.dayName ? A.dayName(d) + ' ' : '') + A.hijri(d))}</div>`; } html += msgHtml(p); });
      list.innerHTML = html;
      $('#fmOlder', list) && ($('#fmOlder', list).onclick = loadOlder);
      if (atBottom === 'keep') list.scrollTop = prevTop + (list.scrollHeight - prevH);
      else if (atBottom) list.scrollTop = list.scrollHeight;
      pins();
    }
    function pins() {
      const arr = [...posts.values()].filter(p => p.pinned && !p.deleted_at).sort((a, b) => a.created_at < b.created_at ? 1 : -1);
      const box = $('#fmPins', host);
      const all = [...new Map([...PINS, ...arr].map(p => [p.id, posts.get(p.id) || p])).values()].filter(p => p.pinned && !p.deleted_at);
      box.hidden = !all.length;
      $('#fmPinsSum', host).textContent = `📌 ${all.length === 1 ? 'رسالة مثبتة' : all.length + ' رسائل مثبتة'}: ${(all[0]?.body || '').slice(0, 70)}${(all[0]?.body || '').length > 70 ? '…' : ''}`;
      $('#fmPinsList', host).innerHTML = all.map(p => `<div class="fm-pin" data-pid="${p.id}"><b class="small">${esc(p.author_name)}</b> · <span class="small muted">${esc(whenTxt(p.created_at))}</span><div>${bodyHtml(p.body)}</div></div>`).join('');
      $$('.fm-pin', host).forEach(el => el.onclick = e => { if (e.target.closest('a')) return; const m = $(`.fm-msg[data-id="${el.dataset.pid}"]`, list); if (m) { m.scrollIntoView({ block: 'center', behavior: 'smooth' }); m.animate([{ background: '#fff3c4' }, { background: '' }], 1500); } });
    }
    let PINS = [];
    const q = () => db.from('forum_posts').select('*').eq('forum_id', F.id);
    async function loadInitial() {
      const [r, pr] = await Promise.all([q().order('created_at', { ascending: false }).limit(PAGE), q().eq('pinned', true).is('deleted_at', null).order('created_at', { ascending: false }).limit(20)]);
      if (r.error) { list.innerHTML = `<div class="error">${esc(r.error.message)}</div>`; return; }
      posts = new Map(); (r.data || []).forEach(p => posts.set(p.id, p)); PINS = pr.data || [];
      const arr = r.data || []; oldest = arr.length ? arr[arr.length - 1].created_at : null; newest = arr.length ? arr[0].created_at : null;
      draw(true); markRead();
    }
    async function loadOlder() {
      if (!oldest) return;
      const { data, error } = await q().lt('created_at', oldest).order('created_at', { ascending: false }).limit(PAGE);
      if (error) return err(error);
      (data || []).forEach(p => posts.set(p.id, p));
      oldest = data && data.length === PAGE ? data[data.length - 1].created_at : null;
      draw('keep');
    }
    // التحديث الدوري (بديل الاتصال اللحظي): آخر الرسائل مع تعديلاتها وحذفها
    async function poll() {
      if (gone || document.hidden) return;
      const { data } = await q().order('created_at', { ascending: false }).limit(PAGE);
      if (!data) return;
      let fresh = false;
      data.forEach(p => { const o = posts.get(p.id); if (!o) fresh = true; if (!o || JSON.stringify(o) !== JSON.stringify(p)) posts.set(p.id, p); });
      const ids = new Set(data.map(p => p.id)), cut = data.length ? data[data.length - 1].created_at : null;
      [...posts.values()].forEach(p => { if (cut && p.created_at >= cut && !ids.has(p.id)) posts.delete(p.id); }); // اختفى عنه (إخفاء القديم أو فقد العضوية)
      if (data[0]) newest = data[0].created_at;
      arrived(fresh);
    }
    function arrived(fresh) {
      const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      draw(nearBottom ? true : 'keep');
      if (fresh) { if (nearBottom) markRead(); else $('#fmNew', host).hidden = false; }
    }
    $('#fmNew', host).onclick = () => { list.scrollTop = list.scrollHeight; $('#fmNew', host).hidden = true; markRead(); };
    list.addEventListener('scroll', () => { if (list.scrollHeight - list.scrollTop - list.clientHeight < 40 && !$('#fmNew', host).hidden) { $('#fmNew', host).hidden = true; markRead(); } }, { passive: true });
    function markRead() { clearTimeout(readT); readT = setTimeout(() => { if (!document.hidden && !gone) db.rpc('forum_mark_read', { p_forum: F.id }).then(() => opts.onRead && opts.onRead()); }, 800); }

    // ---------- الاتصال اللحظي: يُفتح وهو ظاهر فقط ----------
    function connect() {
      if (chan || gone || document.hidden) return;
      rtOk = false;
      chan = db.channel('forum:' + F.id + ':' + Math.random().toString(36).slice(2, 8))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_posts', filter: 'forum_id=eq.' + F.id }, ev => {
          if (ev.eventType === 'DELETE') { posts.delete(ev.old.id); arrived(false); return; }
          const p = ev.new, isNew = !posts.has(p.id);
          if (p.pinned && !PINS.some(x => x.id === p.id)) PINS.push(p);
          posts.set(p.id, p); arrived(isNew && p.author_id !== me.id);
        })
        .subscribe(st => {
          if (st === 'SUBSCRIBED') { rtOk = true; clearInterval(pollT); pollT = null; }
          else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { rtOk = false; startPoll(); }
        });
      // إن لم يكتمل الاتصال خلال 8 ثوانٍ نبدأ التحديث الدوري احتياطًا
      setTimeout(() => { if (!rtOk && !gone && !document.hidden) startPoll(); }, 8000);
    }
    function startPoll() { if (!pollT && !gone) pollT = setInterval(poll, POLL_MS); }
    function disconnect() { if (chan) { try { db.removeChannel(chan); } catch (e) {} chan = null; } rtOk = false; clearInterval(pollT); pollT = null; }
    const onVis = () => { if (document.hidden) disconnect(); else if (!gone) { poll(); connect(); refreshState(); } };
    const onHide = () => disconnect();
    document.addEventListener('visibilitychange', onVis); window.addEventListener('pagehide', onHide);
    window.addEventListener('hashchange', stopIfLeft);
    function stopIfLeft() { if (!document.body.contains(root)) stop(); }
    function stop() { gone = true; disconnect(); clearInterval(stateT); clearInterval(cooldownT); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); window.removeEventListener('hashchange', stopIfLeft); window.removeEventListener('resize', fit); }
    // حالة الملتقى (الوضع، الكتم، العضوية) تُراجع كل دقيقة
    async function refreshState() {
      if (gone || document.hidden) return;
      if (!document.body.contains(root)) { stop(); return; }
      const { data } = await db.rpc('forum_list');
      const n = (data || []).find(x => x.id === F.id);
      if (!n) { stop(); host.innerHTML = `<div class="empty">لم يعد هذا الملتقى متاحًا لك.</div>`; opts.onGone && opts.onGone(); return; }
      const changed = ['mode', 'closed_until', 'muted', 'muted_until', 'active', 'rules_ok', 'rules_version', 'slow_seconds', 'max_len', 'open_reports', 'name', 'description', 'hide_after_days'].some(k => JSON.stringify(n[k]) !== JSON.stringify(F[k]));
      if (changed) { Object.assign(F, n); head(); composer(); }
    }
    stateT = setInterval(refreshState, STATE_MS);

    // ---------- خيارات الرسالة ----------
    list.addEventListener('click', async e => {
      const msg = e.target.closest('.fm-msg'); if (!msg) return;
      const p = posts.get(msg.dataset.id); if (!p) return;
      const rc = e.target.closest('[data-r]');
      if (rc) { if (isViewer) return; react(p, rc.dataset.r); return; }
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'react') { const old = $('.fm-pick', msg); if (old) { old.remove(); return; } msg.querySelector('.fm-meta').insertAdjacentHTML('beforeend', `<span class="fm-pick">${REACTS.map(x => `<button class="fm-rc" type="button" data-r="${x}">${x}</button>`).join('')}</span>`); return; }
      if (a === 'more') {
        const old = $('.fm-acts', msg); if (old) { old.remove(); return; }
        $$('.fm-acts', list).forEach(x => x.remove());
        const mine = p.author_id === me.id, fresh = Date.now() - new Date(p.created_at) < 15 * 60e3;
        const b = [];
        if (mine && (isMod || fresh)) b.push('<button class="pillbtn" type="button" data-a="edit">تعديل</button>');
        if (mine || isMod) b.push('<button class="pillbtn" type="button" data-a="del">حذف</button>');
        if (isMod) b.push(`<button class="pillbtn" type="button" data-a="pin">${p.pinned ? 'إلغاء التثبيت' : 'تثبيت'}</button>`);
        if (!mine) b.push('<button class="pillbtn" type="button" data-a="copy">نسخ</button>');
        if (!mine && !isStaff) b.push('<button class="pillbtn" type="button" data-a="report">إبلاغ المشرف</button>');
        if (isMod && !mine && p.author_id && p.author_kind !== 'mod') b.push('<button class="pillbtn" type="button" data-a="mute">كتم الكاتب</button>');
        if (mine) b.push('<button class="pillbtn" type="button" data-a="copy">نسخ</button>');
        msg.insertAdjacentHTML('beforeend', `<div class="fm-acts">${b.join('')}</div>`);
        return;
      }
      if (a !== 'orig') $$('.fm-acts', list).forEach(x => x.remove());
      if (a === 'copy') { try { await navigator.clipboard.writeText(p.body); toast('نُسخت الرسالة'); } catch (x) { toast('تعذّر النسخ', true); } return; }
      if (a === 'orig') { const { data } = await db.from('forum_deleted').select('body, deleted_at').eq('post_id', p.id).maybeSingle(); drawer('نص الرسالة المحذوفة', `<p class="small muted">${esc(p.author_name)} · ${esc(whenTxt(p.created_at))}</p><div class="fm-rules" style="background:#f7f7f7;border-color:#ddd">${data ? bodyHtml(data.body) : 'غير متاح'}</div>`); return; }
      if (a === 'del') { if (!(await confirmBox(p.author_id === me.id ? 'حذف رسالتك؟' : 'حذف رسالة ' + p.author_name + '؟ تظهر للأعضاء «حُذفت بواسطة المشرف».', 'حذف'))) return; try { await rpc('forum_delete', { p_post: p.id }); p.deleted_at = new Date().toISOString(); p.deleted_by = me.id; p.body = ''; p.pinned = false; draw('keep'); toast('حُذفت الرسالة'); } catch (x) { err(x); } return; }
      if (a === 'pin') { try { await rpc('forum_pin', { p_post: p.id, p_on: !p.pinned }); p.pinned = !p.pinned; if (p.pinned) PINS.push(p); else PINS = PINS.filter(x => x.id !== p.id); draw('keep'); toast(p.pinned ? 'ثُبّتت الرسالة أعلى الملتقى' : 'أُلغي التثبيت'); } catch (x) { err(x); } return; }
      if (a === 'report') {
        drawer('إبلاغ المشرف', `<div class="stack"><p class="small">تصل الرسالة للمشرف ليراجعها. لا يعرف كاتبها أنك أبلغت.</p><div class="fm-rules" style="background:#f7f7f7;border-color:#ddd">${bodyHtml(p.body)}</div>
          <label class="f">السبب (اختياري)<textarea id="rpWhy" rows="3" maxlength="300"></textarea></label><button class="btn" id="rpGo">إرسال البلاغ</button></div>`, r => {
          $('#rpGo', r).onclick = async () => { try { await rpc('forum_report', { p_post: p.id, p_reason: $('#rpWhy', r).value }); closeDrawer(); toast('وصل البلاغ للمشرف، جزاك الله خيرًا'); } catch (x) { err(x); } };
        });
        return;
      }
      if (a === 'mute') { muteDialog(p.author_id, p.author_name); return; }
      if (a === 'edit') {
        const b = $('.fm-b', msg); $$('.fm-acts', msg).forEach(x => x.remove());
        b.innerHTML = `<textarea rows="3" style="width:100%;font:inherit;font-size:14px;border:1px solid var(--line);border-radius:10px;padding:6px 8px">${esc(p.body)}</textarea><div class="row" style="gap:6px;margin-top:4px;justify-content:flex-start"><button class="btn sm" type="button" data-e="ok">حفظ</button><button class="btn ghost sm" type="button" data-e="no">إلغاء</button></div>`;
        const ta = $('textarea', b); ta.focus();
        $('[data-e=no]', b).onclick = () => draw('keep');
        $('[data-e=ok]', b).onclick = async () => { try { await rpc('forum_edit', { p_post: p.id, p_body: ta.value }); p.body = ta.value.trim(); p.edited_at = new Date().toISOString(); draw('keep'); } catch (x) { err(x); } };
      }
    });
    async function react(p, e) {
      const arr = (p.reacts ||= {})[e] ||= [];
      const i = arr.indexOf(me.id); if (i >= 0) arr.splice(i, 1); else arr.push(me.id);
      if (!arr.length) delete p.reacts[e];
      draw('keep');
      try { await rpc('forum_react', { p_post: p.id, p_emoji: e }); } catch (x) { err(x); poll(); }
    }
    function muteDialog(uid, name, after) {
      drawer('كتم ' + name, `<div class="stack"><p class="small">يقرأ ولا يكتب في هذا الملتقى. لا تتغيّر حالته في الخطة.</p>
        <label class="f">المدة<select id="muD">${MUTE_OPTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label class="f">السبب (يظهر للمشرفين فقط)<input type="text" id="muWhy" maxlength="200"></label><button class="btn danger" id="muGo">كتم</button></div>`, r => {
        $('#muGo', r).onclick = async () => { try { await rpc('forum_mute', { p_forum: F.id, p_user: uid, p_days: $('#muD', r).value ? +$('#muD', r).value : null, p_reason: $('#muWhy', r).value }); closeDrawer(); toast('كُتم ' + name); after && after(); } catch (x) { err(x); } };
      });
    }

    // ---------- الأعضاء والبلاغات ----------
    if (isStaff) {
      $('#fmMembers', host).onclick = async () => {
        drawer('أعضاء الملتقى', '<div class="loading">جارٍ التحميل…</div>', async r => {
          const draw2 = async () => {
            const { data, error } = await db.rpc('forum_member_list', { p_forum: F.id });
            if (error) { r.innerHTML = `<div class="error">${esc(error.message)}</div>`; return; }
            const st = data.filter(x => x.kind === 'student'), tc = data.filter(x => x.kind === 'teacher'), mu = data.filter(x => x.muted);
            r.innerHTML = `<p class="small muted">العضوية تلقائية: كل طالب منتظم في خطط الملتقى وقد بدأت خطته${F.teachers_in ? '، ومعلموهم' : ''}. ${st.length} طالبًا${tc.length ? ' و' + tc.length + ' معلمًا' : ''}${mu.length ? ' · مكتوم ' + mu.length : ''}.</p>
              <input type="text" id="mmQ" placeholder="بحث بالاسم" style="margin:6px 0">
              <div id="mmL">${data.map(m => `<div class="fm-mem" data-n="${esc(A.norm ? A.norm(m.name) : m.name)}"><b>${esc(m.name)}${m.kind === 'teacher' ? ' <span class="fm-badge teacher">معلم</span>' : ''}</b><span class="small muted">${esc(m.plan_name || '')}</span>
                ${m.muted ? `<span class="pill bad">مكتوم${m.muted_until ? ' حتى ' + esc(A.hijri(dayOf(m.muted_until))) : ''}</span>${isMod ? `<button class="pillbtn" type="button" data-un="${m.user_id}">رفع الكتم</button>` : ''}` : isMod ? `<button class="pillbtn" type="button" data-mu="${m.user_id}" data-nm="${esc(m.name)}">كتم</button>` : ''}</div>`).join('') || '<div class="empty">لا أعضاء</div>'}</div>`;
            $('#mmQ', r).oninput = e => { const v = A.norm ? A.norm(e.target.value) : e.target.value; $$('.fm-mem', r).forEach(x => x.hidden = v && !x.dataset.n.includes(v)); };
            $$('[data-un]', r).forEach(b => b.onclick = async () => { try { await rpc('forum_unmute', { p_forum: F.id, p_user: b.dataset.un }); toast('رُفع الكتم'); draw2(); } catch (x) { err(x); } });
            $$('[data-mu]', r).forEach(b => b.onclick = () => muteDialog(b.dataset.mu, b.dataset.nm, () => $('#fmMembers', host).click()));
          };
          draw2();
        });
      };
      $('#fmReports', host).onclick = () => drawer('البلاغات', '<div class="loading">جارٍ التحميل…</div>', async r => {
        const draw3 = async () => {
          const { data, error } = await db.rpc('forum_report_list', { p_forum: F.id });
          if (error) { r.innerHTML = `<div class="error">${esc(error.message)}</div>`; return; }
          const byPost = new Map(); data.forEach(x => { const g = byPost.get(x.post_id) || { ...x, reporters: [] }; g.reporters.push(x.reporter + (x.reason ? ': ' + x.reason : '')); byPost.set(x.post_id, g); });
          const open = [...byPost.values()].filter(x => !x.resolved_at), done = [...byPost.values()].filter(x => x.resolved_at);
          const card = x => `<div class="card" style="padding:10px;margin-bottom:8px"><div class="small muted">${esc(x.author_name)} · ${esc(whenTxt(x.post_at))}${x.deleted ? ' · <span class="pill bad">محذوفة</span>' : ''}</div>
            <div class="fm-rules" style="background:#f7f7f7;border-color:#ddd;margin:6px 0">${bodyHtml(x.body)}</div>
            <div class="small">أبلغ: ${x.reporters.map(esc).join('، ')}</div>
            ${!x.resolved_at && isMod ? `<div class="row" style="gap:6px;justify-content:flex-start;margin-top:6px">${!x.deleted ? `<button class="btn danger sm" data-del="${x.post_id}">حذف الرسالة</button>` : ''}<button class="btn ghost sm" data-keep="${x.id}">إبقاء وإغلاق البلاغ</button>${x.author_id ? `<button class="btn ghost sm" data-mu="${x.author_id}" data-nm="${esc(x.author_name)}">كتم الكاتب</button>` : ''}</div>` : x.resolved_at ? `<div class="small muted" style="margin-top:4px">أُغلق: ${x.action === 'deleted' ? 'حُذفت' : 'أُبقيت'}</div>` : ''}</div>`;
          r.innerHTML = (open.length ? open.map(card).join('') : '<div class="empty">لا بلاغات مفتوحة</div>') + (done.length ? `<details style="margin-top:10px"><summary class="small">بلاغات مغلقة (${done.length})</summary>${done.map(card).join('')}</details>` : '');
          $$('[data-del]', r).forEach(b => b.onclick = async () => { try { await rpc('forum_delete', { p_post: b.dataset.del }); toast('حُذفت'); F.open_reports = Math.max(0, (F.open_reports || 1) - 1); head(); draw3(); poll(); } catch (x) { err(x); } });
          $$('[data-keep]', r).forEach(b => b.onclick = async () => { try { await rpc('forum_report_resolve', { p_report: b.dataset.keep, p_action: 'kept' }); F.open_reports = Math.max(0, (F.open_reports || 1) - 1); head(); draw3(); } catch (x) { err(x); } });
          $$('[data-mu]', r).forEach(b => b.onclick = () => muteDialog(b.dataset.mu, b.dataset.nm));
        };
        draw3();
      });
    }
    if (opts.canManage) $('#fmSettings', host).onclick = () => settings(F, { plans: opts.plans, onSaved: async () => { await refreshState(); opts.onChanged && opts.onChanged(); } });

    // ---------- مربع الكتابة ----------
    function composer() {
      const c = $('#fmComp', host);
      const closed = F.mode === 'closed' && (!F.closed_until || new Date(F.closed_until) > new Date());
      let block = '';
      if (isViewer) block = 'صلاحيتك في الملتقيات مشاهدة فقط';
      else if (!isMod && F.muted) block = 'لا تستطيع الكتابة في الملتقى' + (F.muted_until ? ' حتى ' + untilTxt(F.muted_until) : '');
      else if (F.my_role === 'student' && F.mode === 'announce') block = 'الملتقى الآن للإعلانات فقط';
      else if (F.my_role === 'student' && closed) block = 'الملتقى مغلق' + (F.closed_until ? ' حتى ' + untilTxt(F.closed_until) : '');
      if (block) { c.innerHTML = `<div class="fm-block">${esc(block)}</div>`; return; }
      if (F.my_role === 'student' && !F.rules_ok) {
        c.innerHTML = `<div class="fm-rules"><b>قواعد الملتقى</b><div style="margin:4px 0 8px">${bodyHtml(F.rules)}</div><button class="btn sm" type="button" id="fmAgree">قرأت وأوافق</button></div>`;
        $('#fmAgree', c).onclick = async () => { try { await rpc('forum_accept_rules', { p_forum: F.id }); F.rules_ok = true; composer(); $('#fmText', host)?.focus(); } catch (x) { err(x); } };
        return;
      }
      const max = isMod ? 5000 : F.max_len;
      c.innerHTML = `<div class="row1"><textarea id="fmText" rows="1" maxlength="${max}" placeholder="اكتب رسالتك…" aria-label="نص الرسالة"></textarea><button class="btn" type="button" id="fmSend">إرسال</button></div>
        <div class="note">${isMod ? '<label class="ck" style="font-size:12px"><input type="checkbox" id="fmAnn"> إعلان (بطاقة بارزة)</label>' : ''}<span id="fmCount"></span><span id="fmWait"></span>${F.my_role === 'student' && !F.students_links || F.my_role === 'teacher' && !F.teachers_links ? '<span>الروابط غير مسموحة</span>' : ''}</div>`;
      const ta = $('#fmText', c), send = $('#fmSend', c);
      const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight + 2) + 'px'; const n = ta.value.length; $('#fmCount', c).textContent = n > max * 0.8 ? n + ' / ' + max : ''; };
      ta.oninput = grow;
      ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !A.isMobile) { e.preventDefault(); send.click(); } };
      send.onclick = async () => {
        const t = ta.value.trim(); if (!t || send.disabled) return;
        send.disabled = true;
        try {
          const id = await rpc('forum_post', { p_forum: F.id, p_body: t, p_announce: !!$('#fmAnn', c)?.checked });
          ta.value = ''; grow(); if ($('#fmAnn', c)) $('#fmAnn', c).checked = false;
          if (!posts.has(id)) { const { data } = await q().eq('id', id).maybeSingle(); if (data) posts.set(id, data); }
          draw(true);
          if (F.my_role === 'student' && F.slow_seconds > 0) cooldown(F.slow_seconds); else send.disabled = false;
        } catch (x) {
          err(x); send.disabled = false;
          const m = /بعد (\d+) (دقيقة|ثانية)/.exec(x.message || ''); if (m) cooldown(+m[1] * (m[2] === 'دقيقة' ? 60 : 1));
        }
      };
      grow();
    }
    function cooldown(sec) {
      const c = $('#fmComp', host), send = $('#fmSend', c), w = $('#fmWait', c); if (!send) return;
      const end = Date.now() + sec * 1000; send.disabled = true; clearInterval(cooldownT);
      const tick = () => { const s = Math.ceil((end - Date.now()) / 1000); if (s <= 0 || !document.body.contains(send)) { clearInterval(cooldownT); send.disabled = false; if (w) w.textContent = ''; return; } w.textContent = 'تستطيع الإرسال بعد ' + (s >= 60 ? Math.ceil(s / 60) + ' دقيقة' : s + ' ثانية'); };
      tick(); cooldownT = setInterval(tick, 1000);
    }

    head(); composer();
    loadInitial().then(connect);
    return { stop };
  }

  // ================= إعدادات الملتقى =================
  function settings(F, { plans = [], onSaved } = {}) {
    css();
    F = F || { name: 'الملتقى', plan_ids: null, active: true, mode: 'open', slow_seconds: 0, max_len: 1000, banned_words: [], teachers_in: false, teachers_links: false, students_links: false, hide_after_days: null, daily_limit: null };
    const isNew = !F.id, allPlans = !F.plan_ids;
    const slowKnown = SLOW_OPTS.some(([v]) => v === F.slow_seconds), hideKnown = HIDE_OPTS.some(([v]) => String(v) === String(F.hide_after_days ?? ''));
    drawer(isNew ? 'ملتقى جديد' : 'إعدادات الملتقى', `<div class="stack fm-form">
      <div class="fs"><b>الهوية</b>
        <label class="f">الاسم<input type="text" id="fsName" value="${esc(F.name)}" maxlength="80"></label>
        <label class="f">وصف قصير (اختياري)<input type="text" id="fsDesc" value="${esc(F.description || '')}" maxlength="200"></label>
        <label class="f">قواعد الملتقى (يوافق عليها الطالب قبل أول رسالة، ويُطلب منه ذلك من جديد إن عدّلتها)<textarea id="fsRules" rows="4" maxlength="3000">${esc(F.rules || '')}</textarea></label>
        <label class="ck"><input type="checkbox" id="fsActive" ${F.active ? 'checked' : ''}> الملتقى فعّال (إن أوقفته يختفي عن الطلاب والمعلمين)</label>
      </div>
      <div class="fs"><b>من يدخله</b>
        <p class="small muted" style="margin:0">كل طالب منتظم خطته الحالية من الخطط المختارة وقد بدأت. من ينسحب أو يُفصل أو يتوقف أو ينتقل لخطة أخرى يختفي عنه الملتقى فورًا.</p>
        <label class="ck"><input type="checkbox" id="fsAll" ${allPlans ? 'checked' : ''}> كل الخطط</label>
        <div class="plans" id="fsPlans" ${allPlans ? 'hidden' : ''}>${plans.map(p => `<label class="ck"><input type="checkbox" value="${p.id}" ${F.plan_ids && F.plan_ids.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}${p.status && p.status !== 'active' ? ' <span class="small muted">(' + esc(p.status === 'archived' ? 'مؤرشفة' : p.status) + ')</span>' : ''}</label>`).join('')}</div>
        <label class="ck"><input type="checkbox" id="fsTch" ${F.teachers_in ? 'checked' : ''}> يدخله معلمو طلاب هذه الخطط (بشارة «معلم»، ويكتبون في كل الأوضاع)</label>
        <label class="ck" style="padding-inline-start:22px"><input type="checkbox" id="fsTchL" ${F.teachers_links ? 'checked' : ''}> يُسمح للمعلمين بالروابط</label>
      </div>
      <div class="fs"><b>كتابة الطلاب</b>
        <label class="f">الوضع<select id="fsMode">${Object.entries(MODE_TXT).map(([k, l]) => `<option value="${k}" ${F.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f" id="fsUntilL" ${F.mode === 'closed' ? '' : 'hidden'}>مغلق حتى (بتوقيت مكة، اتركه فارغًا ليبقى مغلقًا حتى تفتحه)<input type="datetime-local" id="fsUntil" value="${toLocal(F.closed_until)}"></label>
        <label class="f">الإبطاء: أقل مدة بين رسالتين من نفس الطالب<select id="fsSlow">${SLOW_OPTS.map(([v, l]) => `<option value="${v}" ${F.slow_seconds === v ? 'selected' : ''}>${l}</option>`).join('')}${slowKnown ? '' : `<option value="${F.slow_seconds}" selected>${F.slow_seconds} ثانية</option>`}<option value="c">مدة أخرى…</option></select></label>
        <label class="f" id="fsSlowCL" hidden>المدة بالدقائق<input type="number" id="fsSlowC" min="1" max="1440" inputmode="numeric"></label>
        <label class="f">الحد اليومي لرسائل الطالب (فارغ = بلا حد)<input type="number" id="fsDaily" min="1" max="500" value="${F.daily_limit ?? ''}" inputmode="numeric"></label>
        <label class="f">أقصى طول للرسالة (حرف)<input type="number" id="fsLen" min="50" max="5000" value="${F.max_len}" inputmode="numeric"></label>
        <label class="ck"><input type="checkbox" id="fsLinks" ${F.students_links ? 'checked' : ''}> يُسمح للطلاب بالروابط</label>
        <label class="f">كلمات ممنوعة (كل كلمة في سطر؛ تُرفض الرسالة التي فيها إحداها)<textarea id="fsWords" rows="3">${esc((F.banned_words || []).join('\n'))}</textarea></label>
      </div>
      <div class="fs"><b>الرسائل القديمة</b>
        <label class="f">تختفي عن الطلاب والمعلمين (وتبقى عندك في الملتقى)<select id="fsHide">${HIDE_OPTS.map(([v, l]) => `<option value="${v}" ${String(F.hide_after_days ?? '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}${hideKnown ? '' : `<option value="${F.hide_after_days}" selected>بعد ${F.hide_after_days} يومًا</option>`}<option value="c">مدة أخرى…</option></select></label>
        <label class="f" id="fsHideCL" hidden>عدد الأيام<input type="number" id="fsHideC" min="1" max="3650" inputmode="numeric"></label>
        <p class="small muted" style="margin:0">الرسائل المثبتة لا تختفي.</p>
      </div>
      <button class="btn" id="fsSave">${isNew ? 'إنشاء الملتقى' : 'حفظ'}</button>
    </div>`, r => {
      $('#fsAll', r).onchange = e => { $('#fsPlans', r).hidden = e.target.checked; };
      $('#fsMode', r).onchange = e => { $('#fsUntilL', r).hidden = e.target.value !== 'closed'; };
      $('#fsSlow', r).onchange = e => { $('#fsSlowCL', r).hidden = e.target.value !== 'c'; };
      $('#fsHide', r).onchange = e => { $('#fsHideCL', r).hidden = e.target.value !== 'c'; };
      $('#fsSave', r).onclick = async () => {
        const slow = $('#fsSlow', r).value === 'c' ? Math.round(+$('#fsSlowC', r).value * 60) : +$('#fsSlow', r).value;
        const hide = $('#fsHide', r).value === 'c' ? +$('#fsHideC', r).value || null : $('#fsHide', r).value ? +$('#fsHide', r).value : null;
        if ($('#fsSlow', r).value === 'c' && !(slow > 0)) { toast('اكتب مدة الإبطاء بالدقائق', true); return; }
        const pids = $('#fsAll', r).checked ? null : $$('#fsPlans input:checked', r).map(x => x.value);
        if (pids && !pids.length) { toast('اختر خطة واحدة على الأقل، أو «كل الخطط»', true); return; }
        const body = { id: F.id || null, name: $('#fsName', r).value, description: $('#fsDesc', r).value, rules: $('#fsRules', r).value, active: $('#fsActive', r).checked,
          plan_ids: pids, teachers_in: $('#fsTch', r).checked, teachers_links: $('#fsTchL', r).checked, mode: $('#fsMode', r).value,
          closed_until: $('#fsMode', r).value === 'closed' ? fromLocal($('#fsUntil', r).value) : null, slow_seconds: slow,
          daily_limit: $('#fsDaily', r).value ? +$('#fsDaily', r).value : null, max_len: +$('#fsLen', r).value || 1000, students_links: $('#fsLinks', r).checked,
          hide_after_days: hide, banned_words: $('#fsWords', r).value.split(/\n|،|,/).map(s => s.trim()).filter(Boolean) };
        const btn = $('#fsSave', r); btn.disabled = true;
        try { const id = await rpc('forum_save', { p: body }); closeDrawer(); toast(isNew ? 'أُنشئ الملتقى' : 'حُفظت الإعدادات'); onSaved && onSaved(id); }
        catch (x) { err(x); btn.disabled = false; }
      };
    });
  }

  // ================= قائمة الملتقيات =================
  // للطالب والمعلم: صفحة forum.html. للمشرف: قسم «الملتقيات» في اللوحة
  async function list(host, opts) {
    css();
    const isAdminPage = !!opts.admin;
    host.innerHTML = isAdminPage ? `${opts.head || ''}<div id="fmHost"><div class="loading">جارٍ التحميل…</div></div>` : '<div id="fmHost"><div class="loading">جارٍ التحميل…</div></div>';
    const box = $('#fmHost', host);
    const { data, error } = await db.rpc('forum_list');
    if (error) { box.innerHTML = `<div class="error">${esc(error.message)}</div>`; return; }
    const rows = data || [];
    const planName = id => (opts.plans || []).find(p => p.id === id)?.name || '—';
    const open = (F, single) => chat(box, F, { me: opts.me, canManage: opts.canManage, plans: opts.plans, onRead: opts.onRead, onChanged: opts.onChanged,
      onBack: single ? null : () => list(host, opts), onGone: () => setTimeout(() => list(host, opts), 2500) });
    const want = new URLSearchParams(location.search).get('f');
    if (!isAdminPage && (rows.length === 1 || (want && rows.find(r => r.id === want)))) { open(rows.length === 1 ? rows[0] : rows.find(r => r.id === want), rows.length === 1); return; }
    if (!rows.length) {
      box.innerHTML = `<div class="empty">${isAdminPage ? 'لا توجد ملتقيات بعد.' : 'لا يوجد ملتقى متاح لك الآن.'}</div>${opts.canManage ? '<button class="btn" type="button" id="fmNewF" style="margin-top:10px">+ ملتقى جديد</button>' : ''}`;
    } else {
      box.innerHTML = `${opts.canManage ? '<div class="row" style="justify-content:flex-start;margin-bottom:10px"><button class="btn" type="button" id="fmNewF">+ ملتقى جديد</button></div>' : ''}
        <div class="fm-cards">${rows.map(F => `<div class="fm-card">
          <h3>${esc(F.name)}${F.unread ? `<span class="nb">${F.unread > 99 ? '99+' : F.unread}</span>` : ''}</h3>
          ${F.description ? `<div class="m">${esc(F.description)}</div>` : ''}
          ${isAdminPage ? `<div class="m">${F.plan_ids ? F.plan_ids.map(planName).map(esc).join('، ') : 'كل الخطط'}${F.teachers_in ? ' · مع المعلمين' : ''}</div>
          <div class="row" style="gap:6px;justify-content:flex-start">${!F.active ? '<span class="pill bad">موقوف</span>' : ''}<span class="pill ${F.mode === 'open' ? 'ok' : F.mode === 'closed' ? 'bad' : 'warn'}">${MODE_TXT[F.mode]}</span>${F.open_reports ? `<span class="pill bad">${F.open_reports} بلاغ</span>` : ''}</div>` : ''}
          <div class="m">${F.last_at ? 'آخر رسالة: ' + esc(whenTxt(F.last_at)) : 'لا رسائل بعد'}</div>
          <div class="row" style="gap:6px;justify-content:flex-start"><button class="btn sm" type="button" data-open="${F.id}">فتح</button>${opts.canManage ? `<button class="btn ghost sm" type="button" data-set="${F.id}">الإعدادات</button>` : ''}</div>
        </div>`).join('')}</div>`;
    }
    $$('[data-open]', box).forEach(b => b.onclick = () => open(rows.find(r => r.id === b.dataset.open), false));
    $$('[data-set]', box).forEach(b => b.onclick = () => settings(rows.find(r => r.id === b.dataset.set), { plans: opts.plans, onSaved: () => list(host, opts) }));
    $('#fmNewF', box) && ($('#fmNewF', box).onclick = () => settings(null, { plans: opts.plans, onSaved: () => list(host, opts) }));
  }

  // زر الملتقى في أعلى صفحة الطالب والمعلم: يظهر لمن له ملتقى، وعليه عدد غير المقروء
  const FORUM_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/></svg>';
  async function topButton(container) {
    if (!container) return;
    const { data } = await db.rpc('forum_list');
    if (!data || !data.length) return;
    const n = data.reduce((s, f) => s + (f.unread || 0), 0);
    let a = $('#forumBtn', container);
    if (!a) { container.insertAdjacentHTML('afterbegin', `<a class="icbtn" id="forumBtn" href="forum.html" title="الملتقى" aria-label="الملتقى">${FORUM_IC}<span class="dotn" id="forumN" hidden></span></a>`); a = $('#forumBtn', container); }
    const b = $('#forumN', container); b.textContent = n > 99 ? '99+' : n; b.hidden = !n;
    a.setAttribute('aria-label', n ? `الملتقى: ${n} رسالة غير مقروءة` : 'الملتقى');
  }

  window.Forum = { chat, settings, list, topButton, ICON: FORUM_IC };
})();
