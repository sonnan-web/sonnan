/* «الملتقى»: مساحة نقاش لطلاب خطة أو أكثر، بطريقة تطبيقات المحادثة.
   - العضوية والصلاحيات كلها في الخادم (forum_role / forum_caps)؛ الواجهة تعرض فقط.
   - الاتصال اللحظي (الرسائل، المتواجدون، من يكتب) يُفتح ما دام الملتقى ظاهرًا على الشاشة فقط،
     ويُغلق عند الخروج أو تصغير التطبيق، وإن تعذّر يتحول للتحديث كل 15 ثانية دون أن يلاحظ المستخدم.
   - الرسائل تُحدَّث في مكانها: الصوت أو الفيديو المشغَّل لا يتوقف عند وصول رسالة جديدة. */
(function () {
  'use strict';
  const A = window.App, { db, $, $$, esc, toast, drawer, closeDrawer, confirmBox } = A;
  const TZ = 'Asia/Riyadh';
  const PAGE = 50, POLL_MS = 15000, STATE_MS = 60000, TYPING_MS = 4500;
  const REACTS = ['👍', '❤️', '🤲', '😂', '😮', '😢'];
  // لوحة الرموز: مجموعات مختارة، وتُضاف إليها «الأخيرة» من هذا الجهاز
  const EMO = [
    ['😊', 'وجوه', '😀 😃 😄 😁 😆 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 🤩 ☺️ 🥲 😋 😎 🤓 🧐 🤔 🤗 🤭 🤫 🫡 😌 😴 😪 😐 😶 😬 🙄 😏 😮 😯 😲 😳 🥺 😢 😭 😓 😥 😔 😞 😟 😕 🙁 ☹️ 😩 😫 😖 😤 😠 😡 🤯 😱 😰 😨 🤕 🤒 🤧 😷 🥳'],
    ['👍', 'أيدٍ', '👍 👎 👌 ✌️ 👏 🙌 🤝 🤲 👋 🤚 🖐️ ✋ ☝️ 👆 👇 👉 👈 ✊ 👊 💪 ✍️ 🫶 👀 👂 🧠 👤 👥 🧕 👳 👨‍🏫 👨‍🎓'],
    ['🕌', 'عبادة وعلم', '🕌 🕋 🤲 📿 🌙 ☪️ 📖 📚 📕 📗 📘 📙 📓 📔 📒 📝 ✏️ 🖊️ 🖋️ 📌 📍 📎 🔖 🎓 🏫 🎤 🎧 🔊 💡 🔍 🗂️ 📋 📅 🗓️ ⏰ ⏳ ⌛ 🕐 📊 📈 🎯'],
    ['❤️', 'قلوب وتهنئة', '❤️ 🧡 💛 💚 💙 💜 🤍 🤎 🖤 💖 💝 💐 🌹 🌷 🌸 🌺 🌻 🌼 🎉 🎊 🎁 🎈 🏆 🥇 🥈 🥉 🏅 🎖️ 👑 ⭐ 🌟 ✨ 💫 🔥 💯'],
    ['🌿', 'طبيعة وطعام', '🌿 🍃 🌱 🌳 🌴 🌵 🍀 🍂 ☀️ 🌤️ ⛅ ☁️ 🌧️ ⛈️ 🌈 ❄️ 💧 🌊 🌅 🌄 ⛰️ 🏜️ 🌍 🕊️ 🐪 🐎 🦅 🦋 🐝 🍎 🍊 🍇 🍉 🍓 🍯 🌾 🥛 ☕ 🍵 🍞'],
    ['✅', 'علامات', '✅ ☑️ ✔️ ❌ ❎ ⛔ 🚫 ⚠️ ❗ ❕ ❓ ❔ ‼️ ➕ ➖ ➡️ ⬅️ ⬆️ ⬇️ ↩️ 🔄 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🔔 🔕 📢 📣 💬 🔒 🔓 🔑 🔗 📱 💻 📞 ✉️ 🚗 ✈️ 🏠']];
  const EMO_KEY = 'fm-emo';
  const emoRecent = () => { try { const a = JSON.parse(localStorage.getItem(EMO_KEY) || '[]'), ok = new Set(EMO.flatMap(g => g[2].split(' '))); return Array.isArray(a) ? a.filter(x => ok.has(x)).slice(0, 24) : []; } catch (e) { return []; } };
  const emoUse = e => { try { localStorage.setItem(EMO_KEY, JSON.stringify([e, ...emoRecent().filter(x => x !== e)].slice(0, 24))); } catch (x) {} };
  function emoPanel(onPick) {
    const el = document.createElement('div'); el.className = 'fm-emo';
    const rec = emoRecent(), groups = rec.length ? [['🕘', 'الأخيرة', rec.join(' ')], ...EMO] : EMO;
    el.innerHTML = `<div class="tabs" role="tablist">${groups.map((g, i) => `<button type="button" role="tab" data-g="${i}" aria-selected="${!i}" title="${g[1]}" aria-label="${g[1]}">${g[0]}</button>`).join('')}</div><div class="grid"></div>`;
    const show = i => { $('.grid', el).innerHTML = groups[i][2].split(' ').map(e => `<button type="button" data-e="${e}" aria-label="${e}">${e}</button>`).join(''); $('.grid', el).scrollTop = 0; $$('[data-g]', el).forEach(b => b.setAttribute('aria-selected', +b.dataset.g === i)); };
    el.onmousedown = e => e.preventDefault(); // يبقى المؤشر في مكانه داخل مربع الكتابة
    el.onclick = e => { e.stopPropagation(); const g = e.target.closest('[data-g]'), b = e.target.closest('[data-e]'); if (g) show(+g.dataset.g); else if (b) { emoUse(b.dataset.e); onPick(b.dataset.e); } };
    show(0); return el;
  }
  const MODE_TXT = { open: 'مفتوح', announce: 'إعلانات فقط', closed: 'مغلق' };
  const SLOW_OPTS = [[0, 'بلا حد'], [30, 'كل 30 ثانية'], [60, 'كل دقيقة'], [120, 'كل دقيقتين'], [300, 'كل 5 دقائق'], [600, 'كل 10 دقائق'], [1800, 'كل 30 دقيقة'], [3600, 'كل ساعة']];
  const HIDE_OPTS = [['', 'لا تختفي'], [7, 'بعد 7 أيام'], [14, 'بعد 14 يومًا'], [30, 'بعد 30 يومًا'], [60, 'بعد 60 يومًا'], [90, 'بعد 90 يومًا']];
  const MUTE_OPTS = [[1, 'يوم'], [3, '3 أيام'], [7, 'أسبوع'], [30, 'شهر'], ['', 'دائم (حتى ترفعه)']];
  const RES_TXT = { voters: 'بعد أن يصوّت الطالب', all: 'للجميع دائمًا', mods: 'للمشرفين فقط' };
  const ACCEPT = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip';

  const dayOf = ts => new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ });
  const timeOf = ts => new Date(ts).toLocaleTimeString('ar-SA-u-nu-latn', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
  const whenTxt = ts => { const d = dayOf(ts); return (d === A.todayMakkah() ? 'اليوم' : A.dayName ? A.dayName(d) + ' ' + A.greg(d) : A.greg(d)) + ' ' + timeOf(ts); };
  const untilTxt = ts => ts ? A.hijri(dayOf(ts)) + ' ' + timeOf(ts) + ' بتوقيت مكة' : '';
  const linkHtml = t => A.linkify(t).replace(/(^|[\s>])(www\.[^\s<]+[^\s<.,،؛:!?)])/g, (m, p, u) => `${p}<a href="https://${u}" target="_blank" rel="noopener" style="word-break:break-all">${u}</a>`);
  // تنسيق النص كما في واتساب: *عريض* و_مائل_ و~مشطوب~ و`ثابت`، و«- » لقائمة، و«> » لاقتباس. تعمل ملاصقة للحرف العربي (و*المراجعة*)
  const FMT = [['\\*', 'b'], ['_', 'i'], ['~', 's']].map(([m, t]) => [new RegExp(`(^|[^A-Za-z0-9${m}])${m}([^\\s${m}](?:[^${m}]*[^\\s${m}])?)${m}(?![A-Za-z0-9${m}])`, 'g'), t]);
  const inlineFmt = h => FMT.reduce((x, [re, t]) => x.replace(re, `$1<${t}>$2</${t}>`), h);
  const plain = t => FMT.reduce((x, [re]) => x.replace(re, '$1$2'), String(t || '')).replace(/```([\s\S]+?)```/g, '$1').replace(/`([^`\n]+)`/g, '$1').replace(/^> /gm, '');
  function bodyHtml(t) {
    const keep = [], stash = x => { keep.push(x); return '\uE000' + (keep.length - 1) + '\uE001'; };
    let h = linkHtml(String(t || '').replace(/[\uE000\uE001]/g, '')).replace(/<a [^>]*>[\s\S]*?<\/a>/g, stash);
    h = h.replace(/```([\s\S]+?)```/g, (m, x) => stash(`<code>${x}</code>`)).replace(/`([^`<]+)`/g, (m, x) => stash(`<code>${x}</code>`));
    let out = '', prevBlock = true;
    h.split('<br>').forEach(l => {
      const q = /^&gt; ?(.+)$/.exec(l), li = !q && /^\s*[-•*] (.+)$/.exec(l), block = !!(q || li);
      out += (block || prevBlock ? '' : '<br>') + (q ? `<div class="fm-bq">${inlineFmt(q[1])}</div>` : li ? `<div class="fm-li">${inlineFmt(li[1])}</div>` : inlineFmt(l)); prevBlock = block;
    });
    for (let k = 0; k < 3 && /\uE000/.test(out); k++) out = out.replace(/\uE000(\d+)\uE001/g, (m, n) => keep[+n] || '');
    return out;
  }
  const hasFmt = t => /<(b|i|s|code|div)[ >]/.test(bodyHtml(t));
  const onlyEmoji = t => { const x = String(t || '').trim(); return x.length <= 24 && /^(?:\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?)*\s*){1,3}$/u.test(x); };
  const err = e => toast((e && (e.message || e.error_description)) || 'تعذّر تنفيذ الطلب', true);
  const rpc = async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw error; return data; };
  const fromLocal = v => v ? new Date(v + ':00+03:00').toISOString() : null;
  const toLocal = ts => { if (!ts) return ''; const d = new Date(new Date(ts).getTime() + 3 * 3600e3); return d.toISOString().slice(0, 16); };
  const sizeTxt = b => !b ? '0' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' م.ب' : Math.max(1, Math.round(b / 1024)) + ' ك.ب';
  const durTxt = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const norm = s => (A.norm ? A.norm(s) : String(s || '').toLowerCase());
  const kindOf = t => /^image\//.test(t) ? 'img' : /^video\//.test(t) ? 'video' : /^audio\//.test(t) ? 'audio' : 'file';
  const cnt = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many;
  const leftTxt = ms => { const m = Math.max(1, Math.round(ms / 60000)); const M = x => cnt(x, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'); if (m < 60) return M(m); const h = Math.floor(m / 60); if (h < 48) return cnt(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') + (m % 60 ? ' و' + M(m % 60) : ''); return cnt(Math.round(h / 24), 'يوم', 'يومين', 'أيام', 'يومًا'); };

  let CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    const s = document.createElement('style'); s.id = 'forumCss';
    s.textContent = `
.fm{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:14px;background:#fff;overflow:hidden;height:calc(100dvh - var(--fm-top,150px));min-height:420px;position:relative}
.fm-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--bg,#f6f8f8)}
.fm-top h2{font-size:16px;margin:0;flex:1;min-width:120px;color:var(--primary)}
.fm-top .sub{font-size:11.5px;color:var(--muted);font-weight:400;display:block;margin-top:2px}
.fm-live{font-size:11.5px;color:#0f7a5c;font-weight:500;display:block;margin-top:1px;min-height:16px}
.fm-live button{border:0;background:none;color:inherit;font:inherit;padding:0;cursor:pointer;text-decoration:underline dotted}
.fm-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#fff}
.fm-seg button{border:0;background:none;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer;color:var(--muted)}
.fm-seg button[aria-pressed="true"]{background:var(--primary);color:#fff}
.fm-search{display:flex;gap:6px;padding:6px 10px;border-bottom:1px solid var(--line);background:#fff}
.fm-sres{position:absolute;inset-inline:10px;z-index:5;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.12);max-height:55%;overflow:auto}
.fm-sres div{padding:8px 12px;border-bottom:1px dashed var(--line);cursor:pointer;font-size:13px;line-height:1.7}
.fm-sres div:hover{background:#f3f7f7}
.fm-sres mark{background:#fff0b3;padding:0}
.fm-pins{border-bottom:1px solid var(--line);background:#fffaf0;max-height:30%;overflow:auto}
.fm-pins summary{cursor:pointer;padding:7px 12px;font-size:12.5px;font-weight:700;color:#8a5a00;list-style:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fm-pins summary::-webkit-details-marker{display:none}
.fm-pin{padding:6px 12px;border-top:1px dashed #f0dfb8;font-size:13px;line-height:1.8;cursor:pointer}
.fm-list{flex:1;overflow-y:auto;overflow-x:hidden;padding:10px 10px 4px;display:flex;flex-direction:column;gap:6px;background:#f7f9f9;overscroll-behavior:contain}
.fm-day{align-self:center;font-size:11px;color:var(--muted);background:#fff;border:1px solid var(--line);border-radius:20px;padding:2px 10px;margin:6px 0}
.fm-msg{position:relative;max-width:min(560px,88%);align-self:flex-start;background:#fff;border:1px solid var(--line);border-radius:12px;border-top-right-radius:4px;padding:6px 10px 5px;box-shadow:0 1px 1px rgba(0,0,0,.03);transition:transform .15s}
.fm-msg.mine{align-self:flex-end;background:#e9f6f1;border-color:#cfe9de;border-top-right-radius:12px;border-top-left-radius:4px}
.fm-msg.k-mod{border-color:#c9d8f5}
.fm-msg.ment{box-shadow:inset -3px 0 0 #e0a100}
.fm-msg.wide{max-width:min(640px,96%);align-self:center;width:100%}
.fm-msg.ann{background:linear-gradient(#f3f7ff,#fff);border:1.5px solid #9fb9ea}
.fm-msg.cg{background:linear-gradient(#fff8e6,#fff);border:1.5px solid #e8c66a}
.fm-msg.mt{background:linear-gradient(#eef8f4,#fff);border:1.5px solid #8fcab2}
.fm-msg.pl{background:#fff;border:1.5px solid #b9c3d6}
.fm-tag{font-size:11.5px;font-weight:800;margin-bottom:2px}
.fm-msg.ann .fm-tag{color:#2a56a8}.fm-msg.cg .fm-tag{color:#8a5a00}.fm-msg.mt .fm-tag{color:#0f7a5c}.fm-msg.pl .fm-tag{color:#3d4a66}
.fm-msg.old{opacity:.6}
.fm-msg.flash{animation:fmflash 1.6s}
@keyframes fmflash{0%,40%{background:#fff3c4}}
.fm-h{display:flex;align-items:center;gap:6px;font-size:12px;flex-wrap:wrap}
.fm-h b{color:var(--primary);font-size:12.5px}
.fm-badge{font-size:10.5px;font-weight:800;border-radius:6px;padding:0 6px;line-height:18px}
.fm-badge.mod{background:#2a56a8;color:#fff}.fm-badge.teacher{background:#0f7a5c;color:#fff}
.fm-t{color:var(--muted);font-size:11px;margin-inline-start:auto}
.fm-b{font-size:14px;line-height:1.9;word-wrap:break-word;overflow-wrap:anywhere;margin-top:2px}
.fm-at{color:#2a56a8;font-weight:700}
.fm-b b{font-weight:800}.fm-b i,.fm-pv i{font-style:italic}.fm-b code,.fm-pv code{font-family:ui-monospace,Consolas,monospace;font-size:.92em;background:rgba(0,0,0,.06);border-radius:5px;padding:1px 5px}
.fm-li{padding-inline-start:16px;position:relative}.fm-li:before{content:"•";position:absolute;inset-inline-start:3px;font-weight:800}
.fm-bq{border-inline-start:3px solid #b9c6c8;padding-inline-start:8px;color:#4d5f62;margin:2px 0}
.fm-b.big{font-size:34px;line-height:1.35}
.fm-emo{background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.14);width:min(340px,calc(100vw - 24px));overflow:hidden}
.fm-comp>.fm-emo{position:absolute;bottom:calc(100% + 4px);inset-inline-start:10px;z-index:7}
.fm-emo .tabs{display:flex;border-bottom:1px solid var(--line);background:#fafcfc}
.fm-emo .tabs button{flex:1;border:0;background:none;padding:7px 0;font-size:18px;cursor:pointer;opacity:.55;border-bottom:2px solid transparent}
.fm-emo .tabs button[aria-selected="true"]{opacity:1;border-bottom-color:var(--primary)}
.fm-emo .grid{display:grid;grid-template-columns:repeat(8,1fr);max-height:216px;overflow:auto;padding:6px;overscroll-behavior:contain;align-content:start}
.fm-emo .grid button{border:0;background:none;font-size:23px;line-height:36px;height:38px;padding:0;border-radius:8px;cursor:pointer}
.fm-emo .grid button:hover{background:#eef5f3}
.fm-pick{display:inline-flex;gap:4px;flex-wrap:wrap}.fm-pick-all{flex-basis:100%;margin-top:4px}
.fm-tools{display:flex;gap:2px;align-items:center;margin-bottom:5px}
.fm-tools button{border:0;background:none;min-width:34px;height:32px;border-radius:8px;font:inherit;font-size:15px;color:#46585b;cursor:pointer;padding:0 8px;line-height:1}
.fm-tools button:hover,.fm-tools button.on{background:#eaf2f1;color:var(--primary)}
.fm-tools .sep{width:1px;height:18px;background:var(--line);margin:0 4px}
.fm-pv{font-size:13.5px;line-height:1.8;background:#f5faf8;border:1px dashed #b9d5cc;border-radius:10px;padding:5px 10px;margin-bottom:6px;max-height:130px;overflow:auto;overflow-wrap:anywhere}
.fm-pv>small{color:var(--muted);display:block;font-size:11px}
.fm-ment .hd{font-size:11.5px;color:var(--muted);padding:6px 12px;background:#fafcfc;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:1}
.fm-ment .allb b{color:#2a56a8}
.fm-q{border-inline-start:3px solid #0f7a5c;background:rgba(15,122,92,.06);border-radius:6px;padding:3px 8px;margin:3px 0;font-size:12.5px;line-height:1.7;cursor:pointer;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.fm-q b{color:#0f7a5c;display:block;font-size:12px}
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
.fm-imgs{display:grid;gap:4px;margin-top:4px;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));max-width:420px}
.fm-imgs.one{grid-template-columns:1fr}
.fm-imgs img{width:100%;max-height:320px;object-fit:cover;border-radius:8px;background:#eef2f2;cursor:zoom-in;min-height:80px;display:block}
.fm-msg video{width:100%;max-width:420px;max-height:360px;border-radius:8px;background:#000;margin-top:4px;display:block}
.fm-msg audio{width:100%;max-width:340px;margin-top:4px;display:block;height:40px}
.fm-file{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:7px 10px;margin-top:4px;text-decoration:none;color:inherit;background:#fafcfc;max-width:360px}
.fm-file b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.fm-file span{font-size:11px;color:var(--muted)}
.fm-card-t{font-size:15px;font-weight:800;color:var(--primary);margin:2px 0}
.fm-mt-when{font-size:13px;line-height:1.8}
.fm-mt-cd{font-size:12.5px;font-weight:700;color:#0f7a5c;margin:2px 0 4px}
.fm-poll .opt{display:block;width:100%;text-align:start;position:relative;border:1px solid var(--line);border-radius:9px;background:#fff;padding:7px 10px;margin-top:5px;font:inherit;font-size:13.5px;cursor:pointer;overflow:hidden}
.fm-poll .opt .bar{position:absolute;inset-block:0;inset-inline-start:0;background:#e6eefc;z-index:0}
.fm-poll .opt span{position:relative;z-index:1;display:flex;justify-content:space-between;gap:8px}
.fm-poll .opt.mine{border-color:#5b83d0;font-weight:700}
.fm-poll .opt:disabled{cursor:default}
.fm-poll .foot{font-size:11.5px;color:var(--muted);margin-top:5px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.fm-comp{border-top:1px solid var(--line);padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:#fff;position:relative}
.fm-comp .row1{display:flex;gap:6px;align-items:flex-end}
.fm-comp textarea{flex:1;resize:none;min-height:40px;max-height:160px;border:1px solid var(--line);border-radius:12px;padding:8px 10px;font:inherit;font-size:14px;line-height:1.7}
.fm-icb{flex:none;width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:#fff;font-size:18px;cursor:pointer;display:grid;place-items:center}
.fm-icb.on{background:#fde8e8;border-color:#e99}
.fm-comp .note{font-size:11.5px;color:var(--muted);margin-top:4px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.fm-rbar{display:flex;align-items:center;gap:8px;background:rgba(15,122,92,.06);border-inline-start:3px solid #0f7a5c;border-radius:8px;padding:4px 8px;margin-bottom:6px;font-size:12.5px}
.fm-rbar div{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.fm-rbar button{border:0;background:none;font-size:16px;cursor:pointer;color:var(--muted)}
.fm-pend{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}
.fm-pend span{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:20px;padding:2px 4px 2px 10px;font-size:12px;background:#fafcfc;max-width:220px}
.fm-pend span i{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fm-pend button{border:0;background:none;cursor:pointer;color:var(--muted);font-size:14px}
.fm-menu{position:absolute;bottom:calc(100% + 4px);inset-inline-start:10px;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.12);padding:6px;display:grid;gap:2px;z-index:6;min-width:180px}
.fm-menu button{border:0;background:none;text-align:start;padding:8px 10px;border-radius:8px;font:inherit;font-size:13.5px;cursor:pointer}
.fm-menu button:hover{background:#f3f7f7}
.fm-ment{position:absolute;bottom:calc(100% + 2px);inset-inline:10px;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.12);max-height:240px;overflow:auto;z-index:6}
.fm-ment button{display:flex;gap:8px;align-items:center;width:100%;border:0;background:none;text-align:start;padding:8px 12px;font:inherit;font-size:13.5px;cursor:pointer;border-bottom:1px dashed var(--line)}
.fm-ment button[aria-selected="true"],.fm-ment button:hover{background:#eef5f3}
.fm-block{font-size:13px;color:var(--muted);text-align:center;padding:6px}
.fm-rules{background:#fffaf0;border:1px solid #f0dfb8;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.9}
.fm-cards{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr))}
.fm-cards{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))!important;gap:14px!important}
.fm-card{border:1px solid var(--line);border-radius:16px;background:#fff;padding:0 0 12px;display:grid;gap:8px;overflow:hidden;box-shadow:0 2px 10px rgba(15,47,51,.05);transition:box-shadow .2s,transform .2s}
.fm-card:hover{box-shadow:0 8px 24px rgba(15,47,51,.12);transform:translateY(-1px)}
.fm-card>*{margin-inline:14px}
.fm-card h3{margin:0;padding:14px;margin-inline:0;font-size:15.5px;color:#fff;display:flex;gap:8px;align-items:center;background:linear-gradient(120deg,var(--primary),var(--secondary))}
.fm-card h3:before{content:"💬";font-size:18px}
.fm-card .row:last-child{border-top:1px dashed var(--line);padding-top:10px;margin-top:2px}
.fm-card .nb{background:var(--red);color:#fff;border-radius:10px;font-size:11px;font-weight:800;padding:0 6px;line-height:18px}
.fm-card .m{font-size:12px;color:var(--muted);line-height:1.8}
.fm-form .fs{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:9px}
.fm-form .fs>b{font-size:13px;color:var(--primary)}
.fm-form label.ck,label.ck{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;line-height:1.7}
.fm-form .plans{display:grid;gap:4px;max-height:200px;overflow:auto;padding:4px 2px}
.fm-mem{display:flex;align-items:center;gap:8px;padding:7px 2px;border-bottom:1px dashed var(--soft-line,#e5eaea);font-size:13px}
.fm-mem b{flex:1;font-weight:500}
input[type=datetime-local]{border:1px solid var(--line);background:#fff;border-radius:9px;padding:6px 9px;font-size:13px;max-width:100%}
@media (max-width:700px){.fm{border-radius:0;border-left:0;border-right:0;height:calc(100dvh - var(--fm-top,120px))}.fm-msg{max-width:92%}}
`;
    document.head.appendChild(s);
  }

  // روابط مؤقتة لملفات المخزن الخاص (ساعة)، مع ذاكرة حتى لا تُطلب مرتين
  const URLS = new Map();
  async function signAll(paths) {
    const need = [...new Set(paths)].filter(p => { const c = URLS.get(p); return !c || c.exp < Date.now(); });
    if (need.length) {
      const { data } = await db.storage.from('forum').createSignedUrls(need, 3600);
      (data || []).forEach(x => { if (x.signedUrl) URLS.set(x.path, { url: x.signedUrl, exp: Date.now() + 3300e3 }); });
    }
    return p => URLS.get(p)?.url;
  }

  // ================= عرض الملتقى =================
  // F: صف من forum_list. opts: { me, onBack, onChanged, canManage, plans, onRead, onGone }
  function chat(host, F, opts) {
    css();
    const me = opts.me;
    const isMod = F.my_role === 'mod', isViewer = F.my_role === 'viewer', isStaff = isMod || isViewer;
    const caps = () => F.caps || {};
    let posts = new Map(), PINS = [], oldest = null, chan = null, pollT = null, stateT = null, tickT = null, gone = false, rtOk = false, cooldownT = null, readT = null;
    let people = [], peopleById = {}, reply = null, pending = [], annOn = false, rec = null;
    const pollRes = new Map(), nodes = new Map(), sigs = new Map(), typers = new Map();
    let online = [];
    const selMent = new Map();
    host.innerHTML = `<div class="fm" id="fmRoot">
      <div class="fm-top">
        ${opts.onBack ? `<button class="btn ghost sm" type="button" id="fmBack">رجوع</button>` : ''}
        <h2><span id="fmName"></span><span class="fm-live" id="fmLive"></span></h2>
        <span id="fmModeBox"></span>
        <button class="btn ghost sm" type="button" id="fmSearchBtn" aria-label="بحث في الرسائل">بحث</button>
        ${isStaff ? `<button class="btn ghost sm" type="button" id="fmMembers">الأعضاء</button><button class="btn ghost sm" type="button" id="fmReports">البلاغات <span id="fmRepN"></span></button>` : ''}
        ${opts.canManage ? `<button class="btn ghost sm" type="button" id="fmSettings">الإعدادات</button>` : ''}
        ${!isStaff ? `<button class="btn ghost sm" type="button" id="fmRulesBtn" hidden>القواعد</button>` : ''}
      </div>
      <div class="fm-search" id="fmSearch" hidden><input type="search" id="fmSq" placeholder="ابحث في رسائل الملتقى…" aria-label="بحث"><button class="btn ghost sm" type="button" id="fmSx">إغلاق</button></div>
      <details class="fm-pins" id="fmPins" hidden><summary id="fmPinsSum"></summary><div id="fmPinsList"></div></details>
      <div class="fm-mid"><div class="fm-sres" id="fmSres" hidden></div><div class="fm-list" id="fmList" aria-live="polite"><div class="loading">جارٍ التحميل…</div></div>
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
    // المتواجدون الآن ومن يكتب
    function live() {
      const el = $('#fmLive', host); if (!el) return;
      const now = Date.now();
      [...typers].forEach(([k, v]) => { if (now - v.t > TYPING_MS) typers.delete(k); });
      const ty = [...typers.values()].map(v => v.n.split(' ')[0]);
      if (ty.length) { el.textContent = (ty.length > 2 ? ty.slice(0, 2).join('، ') + ' وآخرون' : ty.join(' و')) + (ty.length > 1 ? ' يكتبون…' : ' يكتب…'); return; }
      const n = online.filter(o => o.id !== me.id).length;
      el.innerHTML = n ? (isStaff ? `<button type="button" id="fmOnline">${n} متواجد الآن</button>` : `${n} متواجد الآن`) : '';
      const b = $('#fmOnline', el);
      if (b) b.onclick = () => drawer('المتواجدون الآن', online.filter(o => o.id !== me.id).map(o => `<div class="fm-mem"><b>${esc(o.n)}</b>${o.k === 'mod' ? '<span class="fm-badge mod">مشرف</span>' : o.k === 'teacher' ? '<span class="fm-badge teacher">معلم</span>' : ''}</div>`).join('') || '<div class="empty">لا أحد</div>');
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
      try { await rpc('forum_set_mode', { p_forum: F.id, p_mode: m, p_until: until }); F.mode = m; F.closed_until = until; await refreshState(true); toast('تغيّر وضع الملتقى: ' + MODE_TXT[m]); opts.onChanged && opts.onChanged(); } catch (e) { err(e); }
    }

    // ---------- عرض الرسالة ----------
    const hiddenForStudents = p => F.hide_after_days && !p.pinned && (Date.now() - new Date(p.created_at)) > F.hide_after_days * 864e5;
    function textHtml(p) {
      let h = bodyHtml(p.body);
      if (p.meta?.all) h = h.split('@الكل').join('<span class="fm-at">@الكل</span>');
      (p.meta?.all ? [] : p.mentions || []).forEach(id => { const n = peopleById[id]?.name || (id === me.id ? me.name : null); if (!n) return; const t = '@' + esc(n); h = h.split(t).join(`<span class="fm-at">${t}</span>`); });
      return h;
    }
    function attHtml(p) {
      const at = p.attachments || []; if (!at.length) return '';
      const imgs = at.filter(a => kindOf(a.type) === 'img'), rest = at.filter(a => kindOf(a.type) !== 'img');
      let h = imgs.length ? `<div class="fm-imgs${imgs.length === 1 ? ' one' : ''}">${imgs.map(a => `<img data-src="${esc(a.path)}" alt="${esc(a.name)}" loading="lazy" data-a="img">`).join('')}</div>` : '';
      rest.forEach(a => {
        const k = kindOf(a.type);
        if (k === 'video') h += `<video controls playsinline preload="metadata" data-src="${esc(a.path)}"></video>`;
        else if (k === 'audio') h += `<audio controls preload="metadata" data-src="${esc(a.path)}"></audio>${a.dur ? `<span class="small muted">🎤 ${durTxt(a.dur)}</span>` : ''}`;
        else h += `<a class="fm-file" data-href="${esc(a.path)}" target="_blank" rel="noopener" download="${esc(a.name)}">📄<b>${esc(a.name)}</b><span>${sizeTxt(a.size || 0)}</span></a>`;
      });
      return h;
    }
    function meetingHtml(p) {
      const m = p.meta || {}; const at = m.at ? new Date(m.at) : null;
      return `<div class="fm-card-t">${esc(m.title || '')}</div>
        ${at ? `<div class="fm-mt-when">🗓 ${esc(A.dayName ? A.dayName(dayOf(m.at)) + ' ' : '')}${esc(A.hijri(dayOf(m.at)))} · ${esc(A.greg(dayOf(m.at)))}<br>🕒 ${esc(timeOf(m.at))} بتوقيت مكة${m.mins ? ' · نحو ' + m.mins + ' دقيقة' : ''}</div>` : ''}
        <div class="fm-mt-cd" data-cd="${esc(m.at || '')}" data-mins="${m.mins || 60}" data-url="${esc(m.url || '')}"></div>
        ${p.body ? `<div class="fm-b">${textHtml(p)}</div>` : ''}`;
    }
    function pollHtml(p) {
      const m = p.meta || {}, R = pollRes.get(p.id);
      const opts2 = m.options || [], mine = new Set((R && R.mine) || []), show = R && R.show, tot = (R && R.total) || 0, closed = R ? R.closed : (m.closes_at && new Date(m.closes_at) <= new Date());
      const can = !isViewer && !closed;
      return `<div class="fm-poll" data-poll="${p.id}"><div class="fm-card-t">${esc(m.q || '')}</div>
        ${opts2.map((o, i) => { const c = show && R.counts ? R.counts[i] : 0, pc = show && tot ? Math.round(c * 100 / tot) : 0;
          return `<button type="button" class="opt${mine.has(i) ? ' mine' : ''}" data-opt="${i}" ${can ? '' : 'disabled'}>${show ? `<i class="bar" style="width:${pc}%"></i>` : ''}<span><span>${m.multi ? (mine.has(i) ? '☑' : '☐') : (mine.has(i) ? '◉' : '○')} ${esc(o)}</span>${show ? `<b>${c} · ${pc}٪</b>` : ''}</span></button>`; }).join('')}
        <div class="foot"><span>${m.multi ? 'اختيار متعدد' : 'اختيار واحد'}${m.anon ? ' · بلا أسماء' : ''}</span><span>${R ? tot + ' صوت' : ''}</span>
          ${m.closes_at ? `<span>${closed ? 'أُغلق' : 'يُغلق ' + esc(untilTxt(m.closes_at))}</span>` : ''}
          ${R && !show && !isStaff ? `<span>${m.results === 'mods' ? 'النتائج للمشرف فقط' : 'تظهر النتائج بعد التصويت'}</span>` : ''}
          ${R && R.voters && R.voters.length ? '<button class="pillbtn" type="button" data-a="voters">المصوّتون</button>' : ''}</div></div>`;
    }
    function msgHtml(p) {
      const mine = p.author_id === me.id, del = !!p.deleted_at, k = del ? 'msg' : p.kind;
      const badge = p.author_kind === 'mod' ? '<span class="fm-badge mod">مشرف</span>' : p.author_kind === 'teacher' ? '<span class="fm-badge teacher">معلم</span>' : '';
      const reacts = p.reacts || {};
      const chips = del ? '' : [...new Set([...REACTS, ...Object.keys(reacts).sort()])].map(e => { const arr = reacts[e] || []; const on = arr.includes(me.id); return arr.length ? `<button class="fm-rc${on ? ' on' : ''}" type="button" data-r="${esc(e)}" aria-pressed="${on}">${esc(e)} ${arr.length}</button>` : ''; }).join('');
      const canAct = !del && !isViewer;
      const cls = ['fm-msg', mine ? 'mine' : '', 'k-' + p.author_kind, k !== 'msg' ? 'wide' : '', { announce: 'ann', congrats: 'cg', meeting: 'mt', poll: 'pl' }[k] || '',
        !mine && (p.mentions || []).includes(me.id) ? 'ment' : '', isStaff && hiddenForStudents(p) ? 'old' : ''].join(' ');
      const tag = { announce: '📢 إعلان', congrats: `🎉 تهنئة${p.meta?.to_name ? ' إلى ' + esc(p.meta.to_name) : ''}`, meeting: '📅 اجتماع', poll: '📊 استبيان' }[k];
      const parent = p.reply_to && posts.get(p.reply_to);
      const q = p.reply_snip ? `<div class="fm-q" data-jump="${p.reply_to || ''}"><b>${esc(p.reply_snip.a)}</b>${parent && parent.deleted_at ? '<i>رسالة محذوفة</i>' : esc(plain(p.reply_snip.b))}</div>` : '';
      let main;
      if (del) main = `<div class="fm-del">${p.deleted_by && p.deleted_by === p.author_id ? 'حذف صاحبها هذه الرسالة' : 'حُذفت هذه الرسالة بواسطة المشرف'}${isStaff ? ' · <button class="pillbtn" type="button" data-a="orig">عرض النص</button>' : ''}</div>`;
      else if (k === 'meeting') main = meetingHtml(p) + attHtml(p);
      else if (k === 'poll') main = pollHtml(p);
      else main = (p.body ? `<div class="fm-b${onlyEmoji(p.body) ? ' big' : ''}">${textHtml(p)}</div>` : '') + attHtml(p);
      return `<div class="${cls}" data-id="${p.id}">
        ${tag ? `<div class="fm-tag">${tag}${p.pinned ? ' · 📌 مثبت' : ''}</div>` : ''}
        <div class="fm-h"><b>${esc(p.author_name)}</b>${badge}${p.pinned && !tag ? '<span title="مثبتة">📌</span>' : ''}<span class="fm-t" title="${esc(whenTxt(p.created_at))}">${timeOf(p.created_at)}${p.edited_at && !del ? ' · عُدّلت' : ''}</span></div>
        ${q}${main}
        ${isStaff && hiddenForStudents(p) ? '<div class="small muted">مخفية عن الطلاب (أقدم من مدة الإخفاء)</div>' : ''}
        ${!del ? `<div class="fm-meta">${chips}${canAct ? `<button class="fm-rc add" type="button" data-a="react" aria-label="تفاعل">☺︎+</button><button class="fm-rc add" type="button" data-a="reply" aria-label="رد">↩ رد</button>` : ''}<button class="fm-more" type="button" data-a="more" aria-label="خيارات الرسالة">⋯</button></div>` : ''}
      </div>`;
    }
    // الرسم: تُعاد كتابة الرسالة التي تغيّرت فقط، وتبقى بقية العناصر (الصوت والفيديو) كما هي
    const sigOf = p => JSON.stringify([p.body, p.deleted_at, p.edited_at, p.pinned, p.reacts, p.attachments, p.meta, p.reply_snip, pollRes.get(p.id) || null, p.mentions, Object.keys(peopleById).length > 0, p.reply_to && posts.get(p.reply_to)?.deleted_at]);
    function draw(keepBottom) {
      const atBottom = keepBottom ?? (list.scrollHeight - list.scrollTop - list.clientHeight < 80);
      const prevH = list.scrollHeight, prevTop = list.scrollTop;
      const arr = [...posts.values()].sort((a, b) => a.created_at < b.created_at ? -1 : 1);
      const out = [];
      if (oldest && arr.length >= PAGE) { const b = document.createElement('button'); b.className = 'btn ghost sm fm-older'; b.type = 'button'; b.textContent = 'رسائل أقدم'; b.onclick = loadOlder; out.push(b); }
      if (!arr.length) { const e = document.createElement('div'); e.className = 'empty'; e.style.margin = 'auto'; e.textContent = 'لا توجد رسائل بعد' + (!isViewer ? '. ابدأ أنت بالسلام' : ''); out.push(e); }
      let lastDay = '';
      const seen = new Set();
      arr.forEach(p => {
        const d = dayOf(p.created_at);
        if (d !== lastDay) { lastDay = d; const s = document.createElement('div'); s.className = 'fm-day'; s.textContent = d === A.todayMakkah() ? 'اليوم' : (A.dayName ? A.dayName(d) + ' ' : '') + A.hijri(d); out.push(s); }
        const sg = sigOf(p); let n = nodes.get(p.id);
        if (!n || sigs.get(p.id) !== sg) {
          const t = document.createElement('div'); t.innerHTML = msgHtml(p).trim(); const nn = t.firstElementChild;
          if (n) { const acts = $('.fm-acts', n); if (acts && !p.deleted_at) nn.appendChild(acts); }
          n = nn; nodes.set(p.id, n); sigs.set(p.id, sg);
        }
        seen.add(p.id); out.push(n);
      });
      [...nodes.keys()].forEach(id => { if (!seen.has(id)) { nodes.delete(id); sigs.delete(id); } });
      list.replaceChildren(...out);
      if (atBottom === 'keep') list.scrollTop = prevTop + (list.scrollHeight - prevH);
      else if (atBottom) list.scrollTop = list.scrollHeight;
      pins(); media(); countdowns(); loadPolls();
    }
    async function media() {
      const els = $$('[data-src]:not([src]), [data-href]:not([href])', list);
      if (!els.length) return;
      const url = await signAll(els.map(e => e.dataset.src || e.dataset.href));
      els.forEach(e => { const u = url(e.dataset.src || e.dataset.href); if (!u) return; if (e.dataset.src) e.src = u; else e.href = u; });
    }
    function countdowns() {
      $$('[data-cd]', list).forEach(el => {
        const at = new Date(el.dataset.cd).getTime(), end = at + (+el.dataset.mins || 60) * 60e3, now = Date.now(), url = el.dataset.url;
        const join = url ? `<a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener" style="margin-inline-start:6px">انضم الآن</a>` : '';
        const linkOnly = url ? `<a class="btn ghost sm" href="${esc(url)}" target="_blank" rel="noopener" style="margin-inline-start:6px">رابط الاجتماع</a>` : '';
        el.innerHTML = !at ? '' : now < at - 15 * 60e3 ? `⏳ يبدأ بعد ${leftTxt(at - now)}${linkOnly}` : now <= end ? `🟢 ${now < at ? 'يبدأ بعد ' + leftTxt(at - now) : 'بدأ الاجتماع'}${join}` : '✓ انتهى الاجتماع';
      });
    }
    async function loadPolls() {
      const ids = [...posts.values()].filter(p => p.kind === 'poll' && !p.deleted_at && !pollRes.has(p.id)).map(p => p.id);
      if (!ids.length) return;
      ids.forEach(id => pollRes.set(id, null));
      const res = await Promise.all(ids.map(id => db.rpc('forum_poll_results', { p_post: id }).then(r => [id, r.data])));
      res.forEach(([id, d]) => { if (d) pollRes.set(id, d); else pollRes.delete(id); });
      draw('keep');
    }
    function pins() {
      const all = [...new Map([...PINS, ...posts.values()].map(p => [p.id, posts.get(p.id) || p])).values()].filter(p => p.pinned && !p.deleted_at).sort((a, b) => a.created_at < b.created_at ? 1 : -1);
      const box = $('#fmPins', host); box.hidden = !all.length;
      if (!all.length) return;
      const label = p => p.kind === 'meeting' ? '📅 ' + (p.meta?.title || '') : p.kind === 'poll' ? '📊 ' + (p.meta?.q || '') : plain(p.body) || '📎 مرفق';
      $('#fmPinsSum', host).textContent = `📌 ${all.length === 1 ? '' : all.length + ' مثبتة: '}${label(all[0])}`;
      $('#fmPinsList', host).innerHTML = all.map(p => `<div class="fm-pin" data-pid="${p.id}"><b class="small">${esc(p.author_name)}</b> · <span class="small muted">${esc(whenTxt(p.created_at))}</span><div>${esc(label(p)).slice(0, 300)}</div></div>`).join('');
      $$('.fm-pin', host).forEach(el => el.onclick = () => { $('#fmPins', host).open = false; jumpTo(el.dataset.pid); });
    }
    async function jumpTo(id) {
      if (!id) return;
      for (let i = 0; i < 20 && !posts.has(id) && oldest; i++) await loadOlder();
      const m = nodes.get(id);
      if (!m || !posts.has(id)) { toast('الرسالة الأصلية لم تعد ظاهرة', true); return; }
      m.scrollIntoView({ block: 'center', behavior: 'smooth' }); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash');
    }

    // ---------- التحميل ----------
    const q = () => db.from('forum_posts').select('*').eq('forum_id', F.id);
    async function loadPeople() {
      const { data } = await db.rpc('forum_people', { p_forum: F.id });
      people = (data || []).sort((a, b) => a.name.localeCompare(b.name, 'ar')); peopleById = Object.fromEntries(people.map(p => [p.user_id, p]));
    }
    async function loadInitial() {
      const [r, pr] = await Promise.all([q().order('created_at', { ascending: false }).limit(PAGE), q().eq('pinned', true).is('deleted_at', null).order('created_at', { ascending: false }).limit(20), loadPeople()]);
      if (r.error) { list.innerHTML = `<div class="error">${esc(r.error.message)}</div>`; return; }
      posts = new Map(); (r.data || []).forEach(p => posts.set(p.id, p)); PINS = pr.data || [];
      const arr = r.data || []; oldest = arr.length ? arr[arr.length - 1].created_at : null;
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
    async function poll() {
      if (gone || document.hidden) return;
      const { data } = await q().order('created_at', { ascending: false }).limit(PAGE);
      if (!data) return;
      let fresh = false;
      data.forEach(p => { const o = posts.get(p.id); if (!o) fresh = true; if (!o || JSON.stringify(o) !== JSON.stringify(p)) posts.set(p.id, p); });
      const ids = new Set(data.map(p => p.id)), cut = data.length ? data[data.length - 1].created_at : null;
      [...posts.values()].forEach(p => { if (cut && p.created_at >= cut && !ids.has(p.id)) posts.delete(p.id); });
      [...pollRes.keys()].forEach(k => pollRes.delete(k)); // نتائج الاستبيانات تُحدَّث مع التحديث الدوري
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

    // ---------- الاتصال اللحظي: قناة خاصة بالملتقى (الرسائل + المتواجدون + من يكتب) ----------
    async function connect() {
      if (chan || gone || document.hidden) return;
      rtOk = false;
      try { const { data: { session } } = await db.auth.getSession(); if (session && db.realtime.setAuth) await db.realtime.setAuth(session.access_token); } catch (e) {}
      if (chan || gone || document.hidden) return;
      chan = db.channel('forum:' + F.id, { config: { private: true, presence: { key: me.id }, broadcast: { self: false } } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_posts', filter: 'forum_id=eq.' + F.id }, ev => {
          if (ev.eventType === 'DELETE') { posts.delete(ev.old.id); arrived(false); return; }
          const p = ev.new, isNew = !posts.has(p.id);
          if (p.pinned && !PINS.some(x => x.id === p.id)) PINS.push(p);
          if (isNew) typers.delete(p.author_id);
          posts.set(p.id, p); arrived(isNew && p.author_id !== me.id); live();
        })
        .on('presence', { event: 'sync' }, () => {
          const st = chan.presenceState(); online = Object.entries(st).map(([id, arr]) => ({ id, n: arr[0]?.n || '', k: arr[0]?.k })); live();
        })
        .on('broadcast', { event: 'vote' }, ({ payload }) => { if (payload && posts.has(payload.post)) { pollRes.delete(payload.post); loadPolls(); } })
        .on('broadcast', { event: 'typing' }, ({ payload }) => { if (payload && payload.id !== me.id) { typers.set(payload.id, { n: payload.n || '', t: Date.now() }); live(); } })
        .subscribe(async st => {
          if (st === 'SUBSCRIBED') { rtOk = true; clearInterval(pollT); pollT = null; try { await chan.track({ n: me.name, k: F.my_role }); } catch (e) {} }
          else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { rtOk = false; startPoll(); }
        });
      setTimeout(() => { if (!rtOk && !gone && !document.hidden) startPoll(); }, 8000);
    }
    let lastTyping = 0;
    function sendTyping() { if (!chan || !rtOk || Date.now() - lastTyping < 2500) return; lastTyping = Date.now(); chan.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, n: me.name } }).catch(() => {}); }
    function startPoll() { if (!pollT && !gone) pollT = setInterval(poll, POLL_MS); }
    function disconnect() { if (chan) { try { chan.untrack(); db.removeChannel(chan); } catch (e) {} chan = null; } rtOk = false; online = []; typers.clear(); live(); clearInterval(pollT); pollT = null; }
    const onVis = () => { if (document.hidden) disconnect(); else if (!gone) { poll(); connect(); refreshState(); } };
    const onHide = () => disconnect();
    document.addEventListener('visibilitychange', onVis); window.addEventListener('pagehide', onHide);
    window.addEventListener('hashchange', stopIfLeft);
    function stopIfLeft() { if (!document.body.contains(root)) stop(); }
    function stop() { gone = true; disconnect(); clearInterval(stateT); clearInterval(cooldownT); clearInterval(tickT); if (rec) try { rec.mr.stop(); } catch (e) {} document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); window.removeEventListener('hashchange', stopIfLeft); window.removeEventListener('resize', fit); }
    async function refreshState(force) {
      if (gone || document.hidden) return;
      if (!document.body.contains(root)) { stop(); return; }
      const { data } = await db.rpc('forum_list');
      const n = (data || []).find(x => x.id === F.id);
      if (!n) { stop(); host.innerHTML = `<div class="empty">لم يعد هذا الملتقى متاحًا لك.</div>`; opts.onGone && opts.onGone(); return; }
      const changed = force || JSON.stringify(n) !== JSON.stringify({ ...n, ...Object.fromEntries(Object.keys(n).filter(k => k in F).map(k => [k, F[k]])) });
      if (changed) { Object.assign(F, n); head(); composer(); draw('keep'); }
    }
    stateT = setInterval(refreshState, STATE_MS);
    tickT = setInterval(() => { countdowns(); live(); }, 30000);

    // ---------- الرد بالسحب على الجوال ----------
    let sw = null;
    list.addEventListener('touchstart', e => { const m = e.target.closest('.fm-msg'); if (!m || isViewer || e.touches.length > 1 || e.target.closest('audio,video,a,button,textarea')) return; sw = { m, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: null }; }, { passive: true });
    list.addEventListener('touchmove', e => {
      if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
      if (sw.lock === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) sw.lock = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y';
      if (sw.lock !== 'x') return; sw.dx = Math.max(-80, Math.min(80, dx)); sw.m.style.transform = `translateX(${sw.dx}px)`;
    }, { passive: true });
    list.addEventListener('touchend', () => {
      if (!sw) return; const s = sw; sw = null; s.m.style.transform = '';
      if (Math.abs(s.dx) >= 60) { const p = posts.get(s.m.dataset.id); if (p && !p.deleted_at) { setReply(p); if (navigator.vibrate) navigator.vibrate(15); } }
    });

    // ---------- خيارات الرسالة ----------
    list.addEventListener('click', async e => {
      const msg = e.target.closest('.fm-msg'); if (!msg) return;
      const p = posts.get(msg.dataset.id); if (!p) return;
      const jump = e.target.closest('[data-jump]'); if (jump) { jumpTo(jump.dataset.jump); return; }
      const opt = e.target.closest('[data-opt]'); if (opt) { vote(p, +opt.dataset.opt); return; }
      const rc = e.target.closest('[data-r]');
      if (rc) { if (isViewer) return; $$('.fm-pick,.fm-pick-all', msg).forEach(x => x.remove()); react(p, rc.dataset.r); return; }
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'img') { const u = e.target.src; if (u) drawer(e.target.alt || 'صورة', `<img src="${esc(u)}" alt="" style="width:100%;border-radius:8px"><a class="btn ghost sm" href="${esc(u)}" target="_blank" rel="noopener" download style="margin-top:8px">فتح بالحجم الكامل / تنزيل</a>`); return; }
      if (a === 'react') { const old = $$('.fm-pick,.fm-pick-all', msg); if (old.length) { old.forEach(x => x.remove()); return; } msg.querySelector('.fm-meta').insertAdjacentHTML('beforeend', `<span class="fm-pick">${REACTS.map(x => `<button class="fm-rc" type="button" data-r="${x}">${x}</button>`).join('')}<button class="fm-rc" type="button" data-a="reactall" aria-label="رموز أخرى" title="رموز أخرى">＋</button></span>`); return; }
      if (a === 'reactall') { if ($('.fm-pick-all', msg)) return; const w = document.createElement('div'); w.className = 'fm-pick-all'; w.append(emoPanel(x => { $$('.fm-pick,.fm-pick-all', msg).forEach(y => y.remove()); react(p, x); })); msg.querySelector('.fm-meta').append(w); w.scrollIntoView({ block: 'nearest' }); return; }
      if (a === 'reply') { setReply(p); return; }
      if (a === 'voters') { const R = pollRes.get(p.id); drawer('المصوّتون', (R.voters || []).map(v => `<div class="fm-mem"><b>${esc(v.n)}</b><span class="small muted">${(v.c || []).map(i => esc(p.meta.options[i] || '')).join('، ')}</span></div>`).join('') || '<div class="empty">لا أصوات</div>'); return; }
      if (a === 'more') {
        const old = $('.fm-acts', msg); if (old) { old.remove(); return; }
        $$('.fm-acts', list).forEach(x => x.remove());
        const mine = p.author_id === me.id, fresh = Date.now() - new Date(p.created_at) < 15 * 60e3;
        const b = [];
        if (!isViewer) b.push('<button class="pillbtn" type="button" data-a="reply">رد</button>');
        if (p.body) b.push('<button class="pillbtn" type="button" data-a="copy">نسخ</button>');
        if (isStaff) b.push('<button class="pillbtn" type="button" data-a="readers">من قرأها</button>');
        if (mine && (isMod || fresh) && p.kind !== 'poll') b.push('<button class="pillbtn" type="button" data-a="edit">تعديل</button>');
        if (mine || isMod) b.push('<button class="pillbtn" type="button" data-a="del">حذف</button>');
        if (isMod) b.push(`<button class="pillbtn" type="button" data-a="pin">${p.pinned ? 'إلغاء التثبيت' : 'تثبيت'}</button>`);
        if (!mine && !isStaff) b.push('<button class="pillbtn" type="button" data-a="report">إبلاغ المشرف</button>');
        if (isMod && !mine && p.author_id && p.author_kind !== 'mod') b.push('<button class="pillbtn" type="button" data-a="mute">كتم الكاتب</button>');
        msg.insertAdjacentHTML('beforeend', `<div class="fm-acts">${b.join('')}</div>`);
        return;
      }
      if (a !== 'orig') $$('.fm-acts', list).forEach(x => x.remove());
      if (a === 'copy') { try { await navigator.clipboard.writeText(p.body); toast('نُسخت الرسالة'); } catch (x) { toast('تعذّر النسخ', true); } return; }
      if (a === 'readers') {
        drawer('من قرأها', '<div class="loading">جارٍ التحميل…</div>', async r => {
          const { data, error } = await db.rpc('forum_post_readers', { p_post: p.id });
          if (error) { r.innerHTML = `<div class="error">${esc(error.message)}</div>`; return; }
          const rd = data.filter(x => x.read_at), un = data.filter(x => !x.read_at);
          const row = x => `<div class="fm-mem"><b>${esc(x.name)}${x.kind === 'teacher' ? ' <span class="fm-badge teacher">معلم</span>' : ''}</b>${x.read_at ? `<span class="small muted">${esc(whenTxt(x.read_at))}</span>` : ''}</div>`;
          r.innerHTML = `<p class="small muted">«قرأها» تعني أنه فتح الملتقى بعد وصولها.</p><details open><summary><b>قرأها (${rd.length})</b></summary>${rd.map(row).join('') || '<div class="empty">لا أحد بعد</div>'}</details>
            <details style="margin-top:8px"><summary><b>لم يقرأها (${un.length})</b></summary>${un.map(row).join('') || '<div class="empty">الكل قرأها</div>'}</details>`;
        });
        return;
      }
      if (a === 'orig') { const { data } = await db.from('forum_deleted').select('body, attachments').eq('post_id', p.id).maybeSingle(); drawer('نص الرسالة المحذوفة', `<p class="small muted">${esc(p.author_name)} · ${esc(whenTxt(p.created_at))}</p><div class="fm-rules" style="background:#f7f7f7;border-color:#ddd">${data ? bodyHtml(data.body) || '—' : 'غير متاح'}</div>${data?.attachments ? `<p class="small muted">كان فيها ${data.attachments.length} مرفق (حُذفت الملفات)</p>` : ''}`); return; }
      if (a === 'del') {
        if (!(await confirmBox(p.author_id === me.id ? 'حذف رسالتك؟' : 'حذف رسالة ' + p.author_name + '؟ تظهر للأعضاء «حُذفت بواسطة المشرف».', 'حذف'))) return;
        try { const files = await rpc('forum_delete', { p_post: p.id }); if (files && files.length) db.storage.from('forum').remove(files.map(f => f.path)).catch(() => {});
          Object.assign(p, { deleted_at: new Date().toISOString(), deleted_by: me.id, body: '', pinned: false, attachments: [], meta: {} }); draw('keep'); toast('حُذفت الرسالة'); } catch (x) { err(x); }
        return;
      }
      if (a === 'pin') { try { await rpc('forum_pin', { p_post: p.id, p_on: !p.pinned }); p.pinned = !p.pinned; if (p.pinned) PINS.push(p); else PINS = PINS.filter(x => x.id !== p.id); draw('keep'); toast(p.pinned ? 'ثُبّتت الرسالة أعلى الملتقى' : 'أُلغي التثبيت'); } catch (x) { err(x); } return; }
      if (a === 'report') {
        drawer('إبلاغ المشرف', `<div class="stack"><p class="small">تصل الرسالة للمشرف ليراجعها. لا يعرف كاتبها أنك أبلغت.</p><div class="fm-rules" style="background:#f7f7f7;border-color:#ddd">${bodyHtml(p.body || p.meta?.title || p.meta?.q || '📎 مرفق')}</div>
          <label class="f">السبب (اختياري)<textarea id="rpWhy" rows="3" maxlength="300"></textarea></label><button class="btn" id="rpGo">إرسال البلاغ</button></div>`, r => {
          $('#rpGo', r).onclick = async () => { try { await rpc('forum_report', { p_post: p.id, p_reason: $('#rpWhy', r).value }); closeDrawer(); toast('وصل البلاغ للمشرف، جزاك الله خيرًا'); } catch (x) { err(x); } };
        });
        return;
      }
      if (a === 'mute') { muteDialog(p.author_id, p.author_name); return; }
      if (a === 'edit') {
        const b = $('.fm-b', msg) || (() => { const d = document.createElement('div'); d.className = 'fm-b'; msg.querySelector('.fm-meta').before(d); return d; })();
        b.innerHTML = `<textarea rows="3" style="width:100%;font:inherit;font-size:14px;border:1px solid var(--line);border-radius:10px;padding:6px 8px">${esc(p.body)}</textarea><div class="row" style="gap:6px;margin-top:4px;justify-content:flex-start"><button class="btn sm" type="button" data-e="ok">حفظ</button><button class="btn ghost sm" type="button" data-e="no">إلغاء</button></div>`;
        const ta = $('textarea', b); ta.focus();
        $('[data-e=no]', b).onclick = () => { sigs.delete(p.id); draw('keep'); };
        $('[data-e=ok]', b).onclick = async () => { try { await rpc('forum_edit', { p_post: p.id, p_body: ta.value }); p.body = ta.value.trim(); p.edited_at = new Date().toISOString(); draw('keep'); } catch (x) { err(x); } };
      }
    });
    async function react(p, e) {
      const arr = (p.reacts ||= {})[e] ||= [];
      const i = arr.indexOf(me.id); if (i >= 0) arr.splice(i, 1); else arr.push(me.id);
      if (!arr.length) delete p.reacts[e];
      p.reacts = { ...p.reacts }; draw('keep');
      try { await rpc('forum_react', { p_post: p.id, p_emoji: e }); } catch (x) { err(x); poll(); }
    }
    async function vote(p, i) {
      const R = pollRes.get(p.id) || {}; const mine = new Set(R.mine || []);
      let ch;
      if (p.meta?.multi) { if (mine.has(i)) mine.delete(i); else mine.add(i); ch = [...mine]; }
      else ch = mine.has(i) && mine.size === 1 ? [] : [i];
      try { const d = await rpc('forum_vote', { p_post: p.id, p_choice: ch }); pollRes.set(p.id, d); draw('keep'); if (chan && rtOk) chan.send({ type: 'broadcast', event: 'vote', payload: { post: p.id } }).catch(() => {}); } catch (x) { err(x); }
    }
    function muteDialog(uid, name, after) {
      drawer('كتم ' + name, `<div class="stack"><p class="small">يقرأ ولا يكتب في هذا الملتقى. لا تتغيّر حالته في الخطة.</p>
        <label class="f">المدة<select id="muD">${MUTE_OPTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label class="f">السبب (يظهر للمشرفين فقط)<input type="text" id="muWhy" maxlength="200"></label><button class="btn danger" id="muGo">كتم</button></div>`, r => {
        $('#muGo', r).onclick = async () => { try { await rpc('forum_mute', { p_forum: F.id, p_user: uid, p_days: $('#muD', r).value ? +$('#muD', r).value : null, p_reason: $('#muWhy', r).value }); closeDrawer(); toast('كُتم ' + name); after && after(); } catch (x) { err(x); } };
      });
    }

    // ---------- البحث ----------
    let sT = null;
    $('#fmSearchBtn', host).onclick = () => { const s = $('#fmSearch', host); s.hidden = !s.hidden; $('#fmSres', host).hidden = true; if (!s.hidden) $('#fmSq', host).focus(); };
    $('#fmSx', host).onclick = () => { $('#fmSearch', host).hidden = true; $('#fmSres', host).hidden = true; $('#fmSq', host).value = ''; };
    $('#fmSq', host).oninput = e => {
      clearTimeout(sT); const v = e.target.value.trim(), box = $('#fmSres', host);
      if (v.length < 2) { box.hidden = true; return; }
      sT = setTimeout(async () => {
        const like = '%' + v.replace(/[%_\\]/g, m => '\\' + m) + '%';
        const { data, error } = await q().is('deleted_at', null).ilike('body', like).order('created_at', { ascending: false }).limit(40);
        if (error) { box.innerHTML = `<div>${esc(error.message)}</div>`; box.hidden = false; return; }
        const mark = t => { const s = esc(t.length > 160 ? t.slice(0, 160) + '…' : t); return s.split(esc(v)).join(`<mark>${esc(v)}</mark>`); };
        box.innerHTML = (data || []).map(p => `<div data-go="${p.id}"><b class="small">${esc(p.author_name)}</b> · <span class="small muted">${esc(whenTxt(p.created_at))}</span><br>${mark(p.body)}</div>`).join('') || '<div>لا نتائج</div>';
        box.hidden = false;
        $$('[data-go]', box).forEach(el => el.onclick = async () => { box.hidden = true; const id = el.dataset.go; if (!posts.has(id)) { const hit = (data || []).find(x => x.id === id); for (let i = 0; i < 20 && oldest && !posts.has(id) && hit && hit.created_at < oldest; i++) await loadOlder(); } jumpTo(id); });
      }, 350);
    };

    // ---------- الأعضاء والبلاغات ----------
    if (isStaff) {
      $('#fmMembers', host).onclick = async () => {
        drawer('أعضاء الملتقى', '<div class="loading">جارٍ التحميل…</div>', async r => {
          const draw2 = async () => {
            const { data, error } = await db.rpc('forum_member_list', { p_forum: F.id });
            if (error) { r.innerHTML = `<div class="error">${esc(error.message)}</div>`; return; }
            const st = data.filter(x => x.kind === 'student'), tc = data.filter(x => x.kind === 'teacher'), mu = data.filter(x => x.muted);
            const on = new Set(online.map(o => o.id));
            r.innerHTML = `<p class="small muted">العضوية تلقائية: كل طالب منتظم في خطط الملتقى وقد بدأت خطته${F.teachers_in ? '، ومعلموهم' : ''}. ${st.length} طالبًا${tc.length ? ' و' + tc.length + ' معلمًا' : ''}${mu.length ? ' · مكتوم ' + mu.length : ''}${on.size ? ' · متواجد الآن ' + [...on].filter(id => id !== me.id).length : ''}.</p>
              <input type="search" id="mmQ" placeholder="بحث بالاسم" style="margin:6px 0">
              <div id="mmL">${data.map(m => `<div class="fm-mem" data-n="${esc(norm(m.name))}"><b>${on.has(m.user_id) ? '🟢 ' : ''}${esc(m.name)}${m.kind === 'teacher' ? ' <span class="fm-badge teacher">معلم</span>' : ''}</b><span class="small muted">${esc(m.plan_name || '')}</span>
                ${m.muted ? `<span class="pill bad">مكتوم${m.muted_until ? ' حتى ' + esc(A.hijri(dayOf(m.muted_until))) : ''}</span>${isMod ? `<button class="pillbtn" type="button" data-un="${m.user_id}">رفع الكتم</button>` : ''}` : isMod ? `<button class="pillbtn" type="button" data-mu="${m.user_id}" data-nm="${esc(m.name)}">كتم</button>` : ''}</div>`).join('') || '<div class="empty">لا أعضاء</div>'}</div>`;
            $('#mmQ', r).oninput = e => { const v = norm(e.target.value); $$('.fm-mem', r).forEach(x => x.hidden = v && !x.dataset.n.includes(v)); };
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
            <div class="fm-rules" style="background:#f7f7f7;border-color:#ddd;margin:6px 0">${bodyHtml(x.body) || '—'}</div>
            <div class="small">أبلغ: ${x.reporters.map(esc).join('، ')}</div>
            ${!x.resolved_at && isMod ? `<div class="row" style="gap:6px;justify-content:flex-start;margin-top:6px">${!x.deleted ? `<button class="btn danger sm" data-del="${x.post_id}">حذف الرسالة</button>` : ''}<button class="btn ghost sm" data-keep="${x.id}">إبقاء وإغلاق البلاغ</button>${x.author_id ? `<button class="btn ghost sm" data-mu="${x.author_id}" data-nm="${esc(x.author_name)}">كتم الكاتب</button>` : ''}</div>` : x.resolved_at ? `<div class="small muted" style="margin-top:4px">أُغلق: ${x.action === 'deleted' ? 'حُذفت' : 'أُبقيت'}</div>` : ''}</div>`;
          r.innerHTML = (open.length ? open.map(card).join('') : '<div class="empty">لا بلاغات مفتوحة</div>') + (done.length ? `<details style="margin-top:10px"><summary class="small">بلاغات مغلقة (${done.length})</summary>${done.map(card).join('')}</details>` : '');
          $$('[data-del]', r).forEach(b => b.onclick = async () => { try { const files = await rpc('forum_delete', { p_post: b.dataset.del }); if (files && files.length) db.storage.from('forum').remove(files.map(f => f.path)).catch(() => {}); toast('حُذفت'); F.open_reports = Math.max(0, (F.open_reports || 1) - 1); head(); draw3(); poll(); } catch (x) { err(x); } });
          $$('[data-keep]', r).forEach(b => b.onclick = async () => { try { await rpc('forum_report_resolve', { p_report: b.dataset.keep, p_action: 'kept' }); F.open_reports = Math.max(0, (F.open_reports || 1) - 1); head(); draw3(); } catch (x) { err(x); } });
          $$('[data-mu]', r).forEach(b => b.onclick = () => muteDialog(b.dataset.mu, b.dataset.nm));
        };
        draw3();
      });
    }
    if (opts.canManage) $('#fmSettings', host).onclick = () => settings(F, { plans: opts.plans,
      onSaved: async () => { await refreshState(true); pollRes.clear(); await loadInitial(); opts.onChanged && opts.onChanged(); },
      onDeleted: () => { stop(); opts.onChanged && opts.onChanged(); if (opts.onBack) opts.onBack(); else if (opts.onGone) opts.onGone(); } });

    // ---------- مربع الكتابة ----------
    function setReply(p) {
      reply = p; renderRbar(); const ta = $('#fmText', host); if (ta) ta.focus();
    }
    function renderRbar() {
      const box = $('#fmRbar', host); if (!box) return;
      if (!reply) { box.innerHTML = ''; return; }
      const t = plain(reply.body) || reply.meta?.title || reply.meta?.q || ((reply.attachments || []).length ? '📎 مرفق' : '');
      box.innerHTML = `<div class="fm-rbar"><div><b>↩ رد على ${esc(reply.author_name)}</b> · ${esc(t.slice(0, 120))}</div><button type="button" id="fmRx" aria-label="إلغاء الرد">✕</button></div>`;
      $('#fmRx', box).onclick = () => { reply = null; renderRbar(); };
    }
    function renderPend() {
      const box = $('#fmPend', host); if (!box) return;
      box.className = pending.length ? 'fm-pend' : '';
      box.innerHTML = pending.map((f, i) => `<span>${kindOf(f.type) === 'img' ? '🖼' : kindOf(f.type) === 'video' ? '🎬' : kindOf(f.type) === 'audio' ? '🎤' : '📄'}<i>${esc(f.name)}</i><small class="muted">${sizeTxt(f.size)}</small><button type="button" data-rm="${i}" aria-label="إزالة">✕</button></span>`).join('');
      $$('[data-rm]', box).forEach(b => b.onclick = () => { pending.splice(+b.dataset.rm, 1); renderPend(); });
    }
    function addFiles(files) {
      const max = (F.max_file_mb || 10) * 1048576;
      [...files].forEach(f => {
        if (f.size > max) { toast(`«${f.name}» أكبر من ${F.max_file_mb} ميجابايت`, true); return; }
        if (pending.length >= 10) { toast('عشرة مرفقات على الأكثر', true); return; }
        pending.push({ blob: f, name: f.name, type: f.type || 'application/octet-stream', size: f.size });
      });
      renderPend();
    }
    async function upload(list2) {
      const out = [];
      for (const f of list2) {
        const ext = (f.name.match(/\.([a-z0-9]{1,6})$/i) || [, (f.type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 6)])[1].toLowerCase();
        const path = `${F.id}/${(crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2))}.${ext}`;
        const { error } = await db.storage.from('forum').upload(path, f.blob, { contentType: f.type, upsert: false });
        if (error) { if (out.length) db.storage.from('forum').remove(out.map(x => x.path)).catch(() => {}); throw new Error('تعذّر رفع «' + f.name + '»: ' + error.message); }
        out.push({ path, name: f.name, type: f.type, ...(f.dur ? { dur: f.dur } : {}) });
      }
      return out;
    }
    async function send(extra) {
      const c = $('#fmComp', host), ta = $('#fmText', c), btn = $('#fmSend', c);
      const body = extra?.body ?? (ta ? ta.value.trim() : '');
      const files = extra ? [] : pending.slice();
      if (!extra && !body && !files.length) return;
      if (btn) btn.disabled = true;
      let atts = [];
      try {
        if (files.length) { if (btn) btn.textContent = 'جارٍ الرفع…'; atts = await upload(files); }
        const all = !!caps().all && body.includes('@الكل');
        const ments = [...selMent].filter(([id, n]) => body.includes('@' + n)).map(([id]) => id);
        const id = await rpc('forum_send', { p_forum: F.id, p: { body, kind: extra?.kind || (annOn ? 'announce' : 'msg'), reply_to: reply?.id || null, mentions: ments, all, attachments: atts, meta: extra?.meta || {}, pin: !!extra?.pin } });
        if (!extra && ta) { ta.value = ''; ta.style.height = ''; }
        pending = []; reply = null; selMent.clear(); annOn = false;
        if (!posts.has(id)) { const { data } = await q().eq('id', id).maybeSingle(); if (data) posts.set(id, data); }
        composer(); draw(true);
        if (caps().obey && F.slow_seconds > 0) cooldown(F.slow_seconds);
        return true;
      } catch (x) {
        if (atts.length) db.storage.from('forum').remove(atts.map(a => a.path)).catch(() => {});
        err(x); if (btn) { btn.disabled = false; btn.textContent = 'إرسال'; }
        const m = /بعد (\d+) (دقيقة|ثانية)/.exec(x.message || ''); if (m) cooldown(+m[1] * (m[2] === 'دقيقة' ? 60 : 1));
        return false;
      }
    }
    // تسجيل صوتي من المتصفح
    async function toggleRec() {
      const b = $('#fmMic', host);
      if (rec) { rec.mr.stop(); return; }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('التسجيل غير مدعوم في هذا المتصفح؛ ارفع ملفًا صوتيًا', true); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) || '';
        const mr = new MediaRecorder(stream, type ? { mimeType: type } : {}); const chunks = []; const t0 = Date.now();
        rec = { mr, t: setInterval(() => { const w = $('#fmWait', host); if (w) w.textContent = '🔴 جارٍ التسجيل ' + durTxt((Date.now() - t0) / 1000); }, 500) };
        mr.ondataavailable = e => e.data.size && chunks.push(e.data);
        mr.onstop = () => {
          stream.getTracks().forEach(t => t.stop()); clearInterval(rec.t); rec = null;
          const w = $('#fmWait', host); if (w) w.textContent = ''; const bb = $('#fmMic', host); if (bb) bb.classList.remove('on');
          const mt = (mr.mimeType || 'audio/webm').split(';')[0], blob = new Blob(chunks, { type: mt }), dur = (Date.now() - t0) / 1000;
          if (dur < 1) return;
          if (blob.size > (F.max_file_mb || 10) * 1048576) { toast('التسجيل أكبر من الحد المسموح', true); return; }
          pending.push({ blob, name: 'تسجيل صوتي ' + durTxt(dur) + '.' + (mt.includes('mp4') ? 'm4a' : mt.split('/')[1]), type: mt, size: blob.size, dur: Math.round(dur) }); renderPend();
        };
        mr.start(); b.classList.add('on');
      } catch (e) { toast('لم يُسمح بالميكروفون', true); }
    }
    // البطاقات
    function cardMenu() {
      const c = $('#fmComp', host); const old = $('.fm-menu', c); if (old) { old.remove(); return; }
      c.insertAdjacentHTML('beforeend', `<div class="fm-menu"><button type="button" data-k="announce">📢 ${annOn ? 'إلغاء الإعلان' : 'إعلان (بطاقة بارزة)'}</button><button type="button" data-k="meeting">📅 اجتماع</button><button type="button" data-k="poll">📊 استبيان</button><button type="button" data-k="congrats">🎉 تهنئة</button></div>`);
      const menu = $('.fm-menu', c);
      $$('[data-k]', menu).forEach(b => b.onclick = () => { menu.remove(); const k = b.dataset.k; if (k === 'announce') { annOn = !annOn; composer(true); } else if (k === 'meeting') meetingDlg(); else if (k === 'poll') pollDlg(); else congratsDlg(); });
      setTimeout(() => document.addEventListener('click', function off(e) { if (!e.target.closest('.fm-menu') && !e.target.closest('#fmCard')) { $('.fm-menu', c)?.remove(); document.removeEventListener('click', off); } }), 0);
    }
    function meetingDlg() {
      drawer('اجتماع', `<div class="stack"><label class="f">العنوان<input type="text" id="mtT" maxlength="150" placeholder="مثال: اللقاء الشهري مع المشرف العام"></label>
        <label class="f">الموعد (بتوقيت مكة)<input type="datetime-local" id="mtAt"></label>
        <label class="f">المدة التقريبية (دقيقة)<input type="number" id="mtM" value="60" min="5" max="600" inputmode="numeric"></label>
        <label class="f">رابط الاجتماع (اختياري)<input type="url" id="mtU" placeholder="https://"></label>
        <label class="f">ملاحظات (اختياري)<textarea id="mtB" rows="3"></textarea></label>
        ${isMod ? '<label class="ck"><input type="checkbox" id="mtP" checked> تثبيت أعلى الملتقى</label>' : ''}
        <p class="small muted">يظهر في البطاقة عدّ تنازلي، ويتفعّل زر «انضم الآن» قبل الموعد بربع ساعة.</p>
        <button class="btn" id="mtGo">نشر الاجتماع</button></div>`, r => {
        $('#mtGo', r).onclick = async () => {
          if (!$('#mtT', r).value.trim() || !$('#mtAt', r).value) { toast('اكتب العنوان والموعد', true); return; }
          const ok = await send({ kind: 'meeting', body: $('#mtB', r).value.trim(), pin: !!$('#mtP', r)?.checked, meta: { title: $('#mtT', r).value.trim(), at: fromLocal($('#mtAt', r).value), url: $('#mtU', r).value.trim(), mins: +$('#mtM', r).value || 60 } });
          if (ok) { closeDrawer(); toast('نُشر الاجتماع'); }
        };
      });
    }
    function pollDlg() {
      drawer('استبيان', `<div class="stack"><label class="f">السؤال<input type="text" id="plQ" maxlength="300"></label>
        <div id="plOpts" class="stack" style="gap:6px">${[1, 2, 3].map(i => `<input type="text" class="plO" maxlength="150" placeholder="الخيار ${i}">`).join('')}</div>
        <button class="btn ghost sm" type="button" id="plAdd" style="justify-self:start">+ خيار</button>
        <label class="ck"><input type="checkbox" id="plM"> يسمح باختيار أكثر من خيار</label>
        <label class="ck"><input type="checkbox" id="plA"> بلا أسماء (لا يظهر من صوّت لماذا، حتى للمشرف)</label>
        <label class="f">النتائج تظهر<select id="plR">${Object.entries(RES_TXT).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        <label class="f">يُغلق في (اختياري، بتوقيت مكة)<input type="datetime-local" id="plC"></label>
        ${isMod ? '<label class="ck"><input type="checkbox" id="plP"> تثبيت أعلى الملتقى</label>' : ''}
        <button class="btn" id="plGo">نشر الاستبيان</button></div>`, r => {
        $('#plAdd', r).onclick = () => { const n = $$('.plO', r).length; if (n >= 12) return; $('#plOpts', r).insertAdjacentHTML('beforeend', `<input type="text" class="plO" maxlength="150" placeholder="الخيار ${n + 1}">`); };
        $('#plGo', r).onclick = async () => {
          const o = $$('.plO', r).map(x => x.value.trim()).filter(Boolean);
          if (!$('#plQ', r).value.trim() || o.length < 2) { toast('اكتب السؤال وخيارين على الأقل', true); return; }
          const ok = await send({ kind: 'poll', body: '', pin: !!$('#plP', r)?.checked, meta: { q: $('#plQ', r).value.trim(), options: o, multi: $('#plM', r).checked, anon: $('#plA', r).checked, results: $('#plR', r).value, closes_at: fromLocal($('#plC', r).value) } });
          if (ok) { closeDrawer(); toast('نُشر الاستبيان'); }
        };
      });
    }
    function congratsDlg() {
      const st = people.filter(p => p.kind === 'student');
      drawer('تهنئة', `<div class="stack"><label class="f">إلى<input type="text" id="cgTo" list="cgList" placeholder="اكتب اسم الطالب"><datalist id="cgList">${st.map(p => `<option value="${esc(p.name)}">`).join('')}</datalist></label>
        <label class="f">نص التهنئة<textarea id="cgB" rows="3" placeholder="مثال: نهنئ أخانا بختم المجلد الأول، بارك الله فيه وزاده علمًا"></textarea></label>
        <p class="small muted">تظهر بطاقة احتفالية في الملتقى، وتصل الإشارة للطالب.</p><button class="btn" id="cgGo">نشر التهنئة</button></div>`, r => {
        $('#cgGo', r).onclick = async () => {
          const nm = $('#cgTo', r).value.trim(); if (!nm) { toast('اكتب اسم من تهنّئه', true); return; }
          const hit = st.find(p => p.name === nm);
          const ok = await send({ kind: 'congrats', body: $('#cgB', r).value.trim(), meta: { to_name: nm, to_id: hit?.user_id || null } });
          if (ok) { closeDrawer(); toast('نُشرت التهنئة'); }
        };
      });
    }
    // الإشارة بـ@
    function mentionBox(ta) {
      const c = $('#fmComp', host); $('.fm-ment', c)?.remove();
      const pos = ta.selectionStart, before = ta.value.slice(0, pos), m = /(^|[\s*_~])@([^@\n]{0,40})$/.exec(before);
      if (!m) return;
      // بعد اختيار الاسم ومسافة: انتهت الإشارة
      if (['الكل', ...selMent.values()].some(n => m[2].startsWith(n + ' '))) return;
      const v = norm(m[2].trim()), canAll = !!caps().all;
      const hits = people.filter(p => p.user_id !== me.id && (!v || norm(p.name).includes(v)));
      if (v) hits.sort((a, b) => norm(b.name).startsWith(v) - norm(a.name).startsWith(v));
      const allRow = canAll && (!v || norm('الكل').startsWith(v));
      if (!hits.length && !allRow) return;
      const rows = [...(allRow ? [`<button type="button" role="option" class="allb" data-u="all"><b>@الكل</b> <span class="small muted">إشارة إلى كل الأعضاء (${people.filter(p => p.user_id !== me.id).length})</span></button>`] : []),
        ...hits.map(p => `<button type="button" role="option" data-u="${p.user_id}">${esc(p.name)}${p.kind === 'mod' ? ' <span class="fm-badge mod">مشرف</span>' : p.kind === 'teacher' ? ' <span class="fm-badge teacher">معلم</span>' : ''}</button>`)];
      c.insertAdjacentHTML('beforeend', `<div class="fm-ment" role="listbox"><div class="hd">${v ? 'النتائج: ' + hits.length : 'الأعضاء: ' + hits.length + ' · اكتب الاسم للبحث'}</div>${rows.join('')}</div>`);
      $$('.fm-ment [data-u]', c).forEach((b, i) => { b.setAttribute('aria-selected', !i); b.onmousedown = e => e.preventDefault(); b.onclick = () => pick(b.dataset.u); });
      function pick(uid) {
        const nm = uid === 'all' ? 'الكل' : peopleById[uid]?.name; if (!nm) return;
        const start = pos - m[2].length - 1;
        ta.value = ta.value.slice(0, start) + '@' + nm + ' ' + ta.value.slice(pos);
        const np = start + nm.length + 2; ta.setSelectionRange(np, np); if (uid !== 'all') selMent.set(uid, nm);
        $('.fm-ment', c)?.remove(); ta.focus(); ta.dispatchEvent(new Event('input'));
      }
      ta._pick = pick;
    }
    // تنسيق المحدد: يُحاط بالعلامة (سطرًا سطرًا)، وإن كان محاطًا بها تُزال
    function insertAt(ta, text, a, b, selA, selB) {
      if (ta.maxLength > 0 && ta.value.length - (b - a) + text.length > ta.maxLength) { toast('وصلت حد طول الرسالة', true); return; }
      ta.setRangeText(text, a, b, 'end'); ta.setSelectionRange(selA ?? a + text.length, selB ?? selA ?? a + text.length);
      if (!A.isMobile) ta.focus(); ta.dispatchEvent(new Event('input'));
    }
    function format(ta, k) {
      let a = ta.selectionStart, b = ta.selectionEnd; const v = ta.value;
      if (k === 'li' || k === 'bq') {
        const mk = k === 'li' ? '- ' : '> '; a = v.lastIndexOf('\n', a - 1) + 1; const e = v.indexOf('\n', b); b = e < 0 ? v.length : e;
        const ls = v.slice(a, b).split('\n'), on = ls.every(l => l.startsWith(mk)), t = ls.map(l => on ? l.slice(2) : mk + l.replace(/^(- |> )/, '')).join('\n');
        insertAt(ta, t, a, b); ta.focus(); return;
      }
      const mk = { b: '*', i: '_', s: '~' }[k];
      if (a === b) { insertAt(ta, mk + mk, a, b, a + 1); ta.focus(); return; }
      if (v[a - 1] === mk && v[b] === mk) { insertAt(ta, v.slice(a, b), a - 1, b + 1, a - 1, b - 1); ta.focus(); return; }
      const t = v.slice(a, b).split('\n').map(l => { const m = /^(\s*(?:- |> )?)([\s\S]*?)(\s*)$/.exec(l); if (!m[2]) return l; const on = m[2].length > 2 && m[2].startsWith(mk) && m[2].endsWith(mk); return m[1] + (on ? m[2].slice(1, -1) : mk + m[2] + mk) + m[3]; }).join('\n');
      insertAt(ta, t, a, b, a, a + t.length); ta.focus();
    }
    function emojiBox(ta) {
      const c = $('#fmComp', host), old = $('.fm-emo', c), bt = $('#fmEmo', c); if (old) { old.remove(); bt.classList.remove('on'); return; }
      $('.fm-menu', c)?.remove(); $('.fm-ment', c)?.remove(); if (A.isMobile) ta.blur();
      c.append(emoPanel(e => insertAt(ta, e, ta.selectionStart, ta.selectionEnd))); bt.classList.add('on');
      setTimeout(() => document.addEventListener('click', function off(e) { if (!c.contains(bt) || (!e.target.closest('.fm-comp .fm-emo') && !e.target.closest('#fmEmo') && !e.target.closest('#fmText'))) { $('.fm-emo', c)?.remove(); bt.classList.remove('on'); document.removeEventListener('click', off); } }), 0);
    }
    function composer(keepText) {
      const c = $('#fmComp', host);
      const old = $('#fmText', c)?.value || '';
      const cp = caps();
      let block = '';
      if (isViewer) block = 'صلاحيتك في الملتقيات مشاهدة فقط';
      else if (!isMod && F.muted) block = 'لا تستطيع الكتابة في الملتقى' + (F.muted_until ? ' حتى ' + untilTxt(F.muted_until) : '');
      else if (cp.obey && F.mode === 'announce') block = 'الملتقى الآن للإعلانات فقط';
      else if (cp.obey && cp.closed) block = 'الملتقى مغلق' + (F.closed_until ? ' حتى ' + untilTxt(F.closed_until) : '');
      if (block) { c.innerHTML = `<div class="fm-block">${esc(block)}</div>`; return; }
      if (F.my_role === 'student' && !F.rules_ok) {
        c.innerHTML = `<div class="fm-rules"><b>قواعد الملتقى</b><div style="margin:4px 0 8px">${bodyHtml(F.rules)}</div><button class="btn sm" type="button" id="fmAgree">قرأت وأوافق</button></div>`;
        $('#fmAgree', c).onclick = async () => { try { await rpc('forum_accept_rules', { p_forum: F.id }); F.rules_ok = true; composer(); $('#fmText', host)?.focus(); } catch (x) { err(x); } };
        return;
      }
      const max = isMod ? 5000 : F.max_len;
      c.innerHTML = `<div id="fmRbar"></div><div id="fmPend"></div><div class="fm-pv" id="fmPv" hidden></div>
        <div class="fm-tools" role="toolbar" aria-label="رموز وتنسيق"><button type="button" id="fmEmo" title="رموز" aria-label="رموز تعبيرية">😊</button><span class="sep"></span>
          <button type="button" data-f="b" title="عريض (Ctrl+B)" aria-label="عريض"><b>ع</b></button><button type="button" data-f="i" title="مائل (Ctrl+I)" aria-label="مائل"><i>م</i></button><button type="button" data-f="s" title="مشطوب" aria-label="مشطوب"><s>ش</s></button>
          <button type="button" data-f="li" title="قائمة نقطية" aria-label="قائمة نقطية">•≡</button><button type="button" data-f="bq" title="اقتباس" aria-label="اقتباس">❝</button></div>
        <div class="row1">
          ${cp.cards ? `<button class="fm-icb" type="button" id="fmCard" aria-label="إعلان أو اجتماع أو استبيان أو تهنئة" title="إعلان، اجتماع، استبيان، تهنئة">＋</button>` : ''}
          ${cp.attach ? `<button class="fm-icb" type="button" id="fmClip" aria-label="إرفاق ملف" title="صورة، فيديو، صوت، ملف">📎</button><input type="file" id="fmFile" multiple accept="${ACCEPT}" hidden>
            <button class="fm-icb" type="button" id="fmMic" aria-label="تسجيل صوتي" title="تسجيل صوتي">🎤</button>` : ''}
          <textarea id="fmText" rows="1" maxlength="${max}" placeholder="${annOn ? 'اكتب الإعلان…' : 'اكتب رسالتك…'}" aria-label="نص الرسالة"></textarea>
          <button class="btn" type="button" id="fmSend">إرسال</button></div>
        <div class="note">${annOn ? '<span class="pill info">📢 سيُنشر كإعلان</span>' : ''}<span id="fmCount"></span><span id="fmWait"></span>${!cp.links ? '<span>الروابط غير مسموحة</span>' : ''}${!isViewer && !A.isMobile ? '<span>@ للإشارة إلى أحد الأعضاء</span>' : ''}</div>`;
      const ta = $('#fmText', c), sendB = $('#fmSend', c);
      if (keepText) ta.value = old;
      const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight + 2) + 'px'; const n = ta.value.length; $('#fmCount', c).textContent = n > max * 0.8 ? n + ' / ' + max : ''; const pv = $('#fmPv', c), on = hasFmt(ta.value); pv.hidden = !on; pv.innerHTML = on ? '<small>هكذا ستظهر:</small>' + bodyHtml(ta.value.trim()) : ''; };
      ta.oninput = () => { grow(); mentionBox(ta); if (ta.value) sendTyping(); };
      $$('[data-f]', c).forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => format(ta, b.dataset.f); });
      $('#fmEmo', c).onmousedown = e => e.preventDefault(); $('#fmEmo', c).onclick = () => emojiBox(ta);
      ta.onkeydown = e => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ['KeyB', 'KeyI'].includes(e.code)) { e.preventDefault(); format(ta, e.code === 'KeyB' ? 'b' : 'i'); return; }
        const mb = $('.fm-ment', c);
        if (mb && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
          const items = $$('[data-u]', mb), i = items.findIndex(x => x.getAttribute('aria-selected') === 'true');
          e.preventDefault();
          if (e.key === 'Escape') { mb.remove(); return; }
          if (e.key === 'Enter' || e.key === 'Tab') { ta._pick && ta._pick(items[Math.max(0, i)].dataset.u); return; }
          const ni = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, k) => x.setAttribute('aria-selected', k === ni)); items[ni].scrollIntoView({ block: 'nearest' }); return;
        }
        if (e.key === 'Enter' && !e.shiftKey && !A.isMobile) { e.preventDefault(); sendB.click(); }
      };
      ta.onblur = () => setTimeout(() => $('.fm-ment', c)?.remove(), 150);
      sendB.onclick = () => send();
      if (cp.attach) {
        $('#fmClip', c).onclick = () => $('#fmFile', c).click();
        $('#fmFile', c).onchange = e => { addFiles(e.target.files); e.target.value = ''; };
        $('#fmMic', c).onclick = toggleRec;
        ta.addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
      }
      if (cp.cards) $('#fmCard', c).onclick = cardMenu;
      renderRbar(); renderPend(); grow();
    }
    function cooldown(sec) {
      const c = $('#fmComp', host), sendB = $('#fmSend', c), w = $('#fmWait', c); if (!sendB) return;
      const end = Date.now() + sec * 1000; sendB.disabled = true; clearInterval(cooldownT);
      const tick = () => { const s = Math.ceil((end - Date.now()) / 1000); if (s <= 0 || !document.body.contains(sendB)) { clearInterval(cooldownT); sendB.disabled = false; if (w) w.textContent = ''; return; } w.textContent = 'تستطيع الإرسال بعد ' + (s >= 60 ? Math.ceil(s / 60) + ' دقيقة' : s + ' ثانية'); };
      tick(); cooldownT = setInterval(tick, 1000);
    }

    head(); composer();
    loadInitial().then(connect);
    return { stop };
  }

  // ================= إعدادات الملتقى =================
  // تبويبات: عام، الأعضاء، الكتابة، المرفقات والرسائل، الإدارة (تصدير، تصفير، حذف)
  function fsCss() {
    if ($('#fsCss')) return;
    const s = document.createElement('style'); s.id = 'fsCss';
    s.textContent = `
.drawer.fs-wide{width:min(760px,100%)}
.fs{display:grid;gap:12px}
.fs-hero{border-radius:16px;padding:16px 18px;color:#fff;background:linear-gradient(120deg,var(--primary),var(--secondary));position:relative;overflow:hidden}
.fs-hero:after{content:"";position:absolute;inset-inline-end:-40px;top:-40px;width:160px;height:160px;border-radius:50%;background:rgba(255,255,255,.07)}
.fs-hero h3{margin:0;font-size:19px;color:#fff;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.fs-hero p{margin:4px 0 0;font-size:12.5px;opacity:.85;line-height:1.8}
.fs-hero .tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.fs-hero .tags span{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);border-radius:20px;padding:2px 10px;font-size:11.5px}
.fs-hero .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-top:12px}
.fs-hero .stats div{background:rgba(0,0,0,.14);border-radius:12px;padding:8px 10px}
.fs-hero .stats b{display:block;font-size:17px}
.fs-hero .stats small{font-size:11px;opacity:.85}
.fs-tabs{display:flex;gap:4px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:4px;overflow-x:auto;position:sticky;top:54px;z-index:3;scrollbar-width:none}
.fs-tabs button{flex:1 0 auto;border:0;background:none;padding:8px 12px;border-radius:10px;font:inherit;font-size:13px;font-weight:700;color:var(--muted);cursor:pointer;white-space:nowrap}
.fs-tabs button[aria-selected="true"]{background:var(--primary);color:#fff}
.fs-tabs button.danger[aria-selected="true"]{background:#b42318}
.fs-pane{display:grid;gap:12px}
.fs-pane[hidden]{display:none}
.fs-card{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.fs-card>h4{margin:0;padding:11px 14px;font-size:13.5px;color:var(--primary);border-bottom:1px solid var(--line);background:#fafcfc;display:flex;gap:8px;align-items:center}
.fs-card>.in{padding:12px 14px;display:grid;gap:10px}
.fs-row{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:10px 14px;border-top:1px solid #eef2f2}
.fs-card>h4+.fs-row{border-top:0}
.fs-row>div{min-width:0}
.fs-row b{font-size:13.5px;display:block}
.fs-row small{font-size:12px;color:var(--muted);line-height:1.7;display:block;margin-top:2px}
.fs-row select,.fs-row input[type=number]{width:auto;min-width:120px;max-width:200px}
.fs-row.sub{padding-inline-start:30px;background:#fcfdfd}
.fs-sw{position:relative;flex:none;width:46px;height:26px;cursor:pointer}
.fs-sw input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.fs-sw i{position:absolute;inset:0;border-radius:20px;background:#cfd8d8;transition:.2s}
.fs-sw i:after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:.2s}
.fs-sw input:checked+i{background:var(--teal,#0f7a5c)}
.fs-sw input:checked+i:after{inset-inline-start:23px}
.fs-sw input:focus-visible+i{outline:2px solid var(--gold);outline-offset:2px}
.fs-modes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.fs-modes label{border:1.5px solid var(--line);border-radius:12px;padding:10px;cursor:pointer;display:grid;gap:3px;background:#fff;text-align:center}
.fs-modes label b{font-size:13.5px}
.fs-modes label small{font-size:11.5px;color:var(--muted);line-height:1.6}
.fs-modes label span{font-size:20px}
.fs-modes input{position:absolute;opacity:0;pointer-events:none}
.fs-modes label:has(input:checked){border-color:var(--primary);background:#eef6f4;box-shadow:0 0 0 2px rgba(15,47,51,.08)}
.fs-plans{display:grid;gap:2px;max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:4px}
.fs-plans label{display:flex;gap:8px;align-items:center;padding:7px 8px;border-radius:8px;font-size:13px;cursor:pointer}
.fs-plans label:hover{background:#f3f7f7}
.fs-plans label:has(input:checked){background:#eef6f4;font-weight:700}
.fs-foot{position:sticky;bottom:0;background:linear-gradient(transparent,var(--bg) 30%);padding:14px 0 4px;display:flex;gap:8px;z-index:3}
.fs-foot .btn{flex:1}
.fs-act{display:flex;gap:14px;align-items:flex-start;padding:14px}
.fs-act .ic{flex:none;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:20px;background:#eef6f4}
.fs-act.red .ic{background:#fdecec}
.fs-act>div{flex:1;min-width:0;display:grid;gap:6px}
.fs-act b{font-size:14px}
.fs-act p{margin:0;font-size:12.5px;color:var(--muted);line-height:1.8}
.fs-card.red{border-color:#f1c4c4}
.fs-card.red>h4{background:#fff6f6;color:#b42318;border-color:#f1c4c4}
.fs-confirm{display:grid;gap:8px;background:#fff6f6;border:1px dashed #e9a3a3;border-radius:12px;padding:10px 12px}
.fs-confirm[hidden]{display:none}
.fs-confirm code{background:#fff;border:1px solid #f1c4c4;border-radius:6px;padding:1px 6px;font-family:inherit;font-weight:800}
.fs-prog{font-size:12.5px;color:var(--muted)}
@media (max-width:600px){.fs-modes{grid-template-columns:1fr}.fs-row{flex-wrap:wrap}.fs-row select,.fs-row input[type=number]{max-width:100%;width:100%}}
`;
    document.head.appendChild(s);
  }
  const sw = (id, on) => `<label class="fs-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></label>`;
  const row = (title, desc, ctl, cls = '') => `<div class="fs-row ${cls}"><div><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>${ctl}</div>`;

  // الملفات تُحذف من التخزين أولًا (لا يمكن حذفها من قاعدة البيانات مباشرة)
  async function removeFiles(fid, onProg) {
    const files = await rpc('forum_files', { p_forum: fid }) || [];
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await db.storage.from('forum').remove(files.slice(i, i + 100).map(f => f.path));
      if (error) throw new Error('تعذّر حذف المرفقات: ' + error.message);
      onProg && onProg(Math.min(files.length, i + 100), files.length);
    }
    return files.length;
  }
  async function exportForum(F, onProg) {
    if (!window.XLSX) throw new Error('أداة الإكسل لم تُحمَّل بعد، أعد المحاولة');
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.rpc('forum_export', { p_forum: F.id }).range(from, from + 999);
      if (error) throw error;
      all.push(...(data || [])); onProg && onProg(all.length);
      if (!data || data.length < 1000) break;
    }
    if (!all.length) throw new Error('لا توجد رسائل لتصديرها');
    const dt = ts => new Date(ts).toLocaleString('en-CA', { timeZone: TZ, hour12: false }).replace(',', '');
    A.exportXlsx(`${F.name} - محادثة الملتقى - ${A.todayMakkah()}`, 'المحادثة', [
      ['التاريخ والوقت (مكة)', r => dt(r.at)], ['الكاتب', r => r.author], ['الصفة', r => r.author_kind], ['النوع', r => r.kind],
      ['النص', r => r.body], ['الحالة', r => r.state], ['ردًّا على', r => r.reply_to], ['المرفقات', r => r.attachments],
      ['التفاعلات', r => r.reactions], ['مثبتة', r => r.pinned ? 'نعم' : ''], ['تفاصيل', r => r.details]], all);
    return all.length;
  }

  function settings(F, { plans = [], onSaved, onDeleted } = {}) {
    css(); fsCss();
    F = F || { name: 'الملتقى', plan_ids: null, active: true, mode: 'open', slow_seconds: 0, max_len: 1000, banned_words: [], teachers_in: false, teachers_links: false, students_links: false, hide_after_days: null, daily_limit: null, teachers_obey_mode: true, teachers_cards: false, teachers_attach: false, max_file_mb: 10 };
    const isNew = !F.id, allPlans = !F.plan_ids;
    const slowKnown = SLOW_OPTS.some(([v]) => v === F.slow_seconds), hideKnown = HIDE_OPTS.some(([v]) => String(v) === String(F.hide_after_days ?? ''));
    const usable = plans.filter(p => p.status !== 'archived' || (F.plan_ids || []).includes(p.id));
    const TABS = [['gen', 'عام'], ['who', 'الأعضاء'], ['write', 'الكتابة'], ['files', 'المرفقات والرسائل'], ...(isNew ? [] : [['admin', 'الإدارة']])];
    const d = drawer(isNew ? 'ملتقى جديد' : 'إعدادات الملتقى', `<div class="fs">
      <div class="fs-hero"><h3 id="fsHName">${esc(F.name)}</h3><p id="fsHDesc">${esc(F.description || (isNew ? 'مساحة نقاش لطلاب خطة أو أكثر' : ''))}</p>
        <div class="tags" id="fsTags"></div>${isNew ? '' : '<div class="stats" id="fsStats"><div><b>…</b><small>رسالة</small></div><div><b>…</b><small>مرفق</small></div><div><b>…</b><small>حجم المرفقات</small></div></div>'}</div>
      <div class="fs-tabs" role="tablist">${TABS.map(([k, l], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${i === 0}" class="${k === 'admin' ? 'danger' : ''}">${l}</button>`).join('')}</div>

      <div class="fs-pane" data-pane="gen">
        <div class="fs-card"><h4>الهوية</h4><div class="in">
          <label class="f">اسم الملتقى<input type="text" id="fsName" value="${esc(F.name)}" maxlength="80"></label>
          <label class="f">وصف قصير <span class="hint">اختياري، يظهر تحت الاسم</span><input type="text" id="fsDesc" value="${esc(F.description || '')}" maxlength="200"></label>
        </div></div>
        <div class="fs-card"><h4>القواعد</h4><div class="in">
          <textarea id="fsRules" rows="5" maxlength="3000" placeholder="مثال: الالتزام بالأدب، عدم نشر الروابط، الكتابة فيما يخص البرنامج فقط">${esc(F.rules || '')}</textarea>
          <small class="hint">يوافق عليها الطالب قبل أول رسالة، ويُطلب منه ذلك من جديد إن عدّلتها.</small></div></div>
        <div class="fs-card">${row('الملتقى فعّال', 'إن أوقفته يختفي عن الطلاب والمعلمين، ويبقى عندك.', sw('fsActive', F.active))}</div>
      </div>

      <div class="fs-pane" data-pane="who" hidden>
        <div class="fs-card"><h4>الطلاب</h4>
          ${row('كل الخطط', 'كل طالب منتظم بدأت خطته. من ينسحب أو يُفصل أو يتوقف أو ينتقل لخطة أخرى يختفي عنه الملتقى فورًا.', sw('fsAll', allPlans))}
          <div class="in" id="fsPlansBox" ${allPlans ? 'hidden' : ''}>
            <input type="search" id="fsPq" placeholder="بحث في الخطط">
            <div class="fs-plans" id="fsPlans">${usable.map(p => `<label data-n="${esc(norm(p.name))}"><input type="checkbox" value="${p.id}" ${F.plan_ids && F.plan_ids.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}${p.status === 'archived' ? ' <span class="small muted">(مؤرشفة)</span>' : ''}</label>`).join('') || '<div class="empty">لا خطط</div>'}</div>
            <small class="hint" id="fsPn"></small></div></div>
        <div class="fs-card"><h4>المعلمون</h4>
          ${row('يدخل المعلمون', 'معلمو طلاب هذه الخطط، وتظهر بجانب أسمائهم شارة «معلم».', sw('fsTch', F.teachers_in))}
          <div id="fsTchBox" ${F.teachers_in ? '' : 'hidden'}>
            ${row('يخضع لوضع الملتقى والإبطاء والحد اليومي', 'مثل الطالب. إن ألغيته يكتب المعلم في كل الأوضاع.', sw('fsTchObey', F.teachers_obey_mode !== false), 'sub')}
            ${row('ينشر إعلانات واجتماعات واستبيانات وتهنئة', '', sw('fsTchCards', F.teachers_cards), 'sub')}
            ${row('يشير إلى الكل (@الكل)', 'المشرف يستطيع دائمًا، والطالب لا يستطيع.', sw('fsTchAll', !!F.caps?.teachers_all), 'sub')}
            ${row('يرسل مرفقات', 'صور، فيديو، صوت، ملفات.', sw('fsTchAtt', F.teachers_attach), 'sub')}
            ${row('يرسل روابط', '', sw('fsTchL', F.teachers_links), 'sub')}
          </div></div>
      </div>

      <div class="fs-pane" data-pane="write" hidden>
        <div class="fs-card"><h4>وضع الملتقى</h4><div class="in">
          <div class="fs-modes">${[['open', '💬', 'مفتوح', 'الجميع يكتب'], ['announce', '📢', 'إعلانات فقط', 'المشرفون فقط يكتبون'], ['closed', '🔒', 'مغلق', 'لا يكتب الطلاب']].map(([k, ic, l, s]) =>
            `<label><input type="radio" name="fsMode" value="${k}" ${F.mode === k ? 'checked' : ''}><span>${ic}</span><b>${l}</b><small>${s}</small></label>`).join('')}</div>
          <label class="f" id="fsUntilL" ${F.mode === 'closed' ? '' : 'hidden'}>مغلق حتى <span class="hint">بتوقيت مكة؛ فارغ = حتى تفتحه بنفسك</span><input type="datetime-local" id="fsUntil" value="${toLocal(F.closed_until)}"></label>
        </div></div>
        <div class="fs-card"><h4>حدود كتابة الطالب</h4>
          ${row('الإبطاء', 'أقل مدة بين رسالتين من نفس الطالب.', `<select id="fsSlow">${SLOW_OPTS.map(([v, l]) => `<option value="${v}" ${F.slow_seconds === v ? 'selected' : ''}>${l}</option>`).join('')}${slowKnown ? '' : `<option value="${F.slow_seconds}" selected>${F.slow_seconds} ثانية</option>`}<option value="c">مدة أخرى…</option></select>`)}
          <div id="fsSlowCL" hidden>${row('المدة بالدقائق', '', '<input type="number" id="fsSlowC" min="1" max="1440" inputmode="numeric">', 'sub')}</div>
          ${row('الحد اليومي لكل طالب', 'أكثر عدد رسائل يرسلها الطالب الواحد في اليوم داخل هذا الملتقى. اتركه فارغًا إن لم ترد حدًا.', `<input type="number" id="fsDaily" min="1" max="500" value="${F.daily_limit ?? ''}" inputmode="numeric" placeholder="بلا حد">`)}
          ${row('أقصى طول للرسالة', 'بالحروف، من 50 إلى 5000.', `<input type="number" id="fsLen" min="50" max="5000" value="${F.max_len}" inputmode="numeric">`)}
          ${row('يُسمح للطلاب بالروابط', 'الطلاب يكتبون نصًّا فقط: لا صور ولا ملفات ولا صوت.', sw('fsLinks', F.students_links))}
        </div>
        <div class="fs-card"><h4>كلمات ممنوعة</h4><div class="in">
          <textarea id="fsWords" rows="3" placeholder="كل كلمة في سطر">${esc((F.banned_words || []).join('\n'))}</textarea>
          <small class="hint">تُرفض رسالة الطالب أو المعلم التي فيها إحداها.</small></div></div>
      </div>

      <div class="fs-pane" data-pane="files" hidden>
        <div class="fs-card"><h4>المرفقات</h4>
          ${row('أقصى حجم للملف الواحد', 'بالميجابايت، حتى 50.', `<input type="number" id="fsMb" min="1" max="50" value="${F.max_file_mb || 10}" inputmode="numeric">`)}
          <div class="in"><small class="hint" id="fsUsed">جارٍ حساب المساحة…</small></div></div>
        <div class="fs-card"><h4>الرسائل القديمة</h4>
          ${row('تختفي عن الطلاب والمعلمين', 'وتبقى عندك في الملتقى. الرسائل المثبتة لا تختفي.', `<select id="fsHide">${HIDE_OPTS.map(([v, l]) => `<option value="${v}" ${String(F.hide_after_days ?? '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}${hideKnown ? '' : `<option value="${F.hide_after_days}" selected>بعد ${F.hide_after_days} يومًا</option>`}<option value="c">مدة أخرى…</option></select>`)}
          <div id="fsHideCL" hidden>${row('عدد الأيام', '', '<input type="number" id="fsHideC" min="1" max="3650" inputmode="numeric">', 'sub')}</div>
        </div>
      </div>

      ${isNew ? '' : `<div class="fs-pane" data-pane="admin" hidden>
        <div class="fs-card"><h4>النسخ والتصدير</h4>
          <div class="fs-act"><div class="ic">📥</div><div><b>تصدير المحادثة إلى Excel</b>
            <p>كل الرسائل بتاريخها وكاتبها وصفته، ومعها نص الرسائل المحذوفة، والردود، وأسماء المرفقات، ونتائج الاستبيانات. المرفقات نفسها لا تُصدَّر.</p>
            <div><button class="btn sm" type="button" id="fsExp">تصدير الآن</button> <span class="fs-prog" id="fsExpP"></span></div></div></div></div>
        <div class="fs-card red"><h4>منطقة الخطر</h4>
          <div class="fs-act red"><div class="ic">🧹</div><div><b>تصفير المحادثة</b>
            <p>يحذف كل الرسائل والمرفقات والتصويت والبلاغات من قاعدة البيانات والتخزين، ويبقى الملتقى بإعداداته وأعضائه والكتم. صدّر المحادثة قبل ذلك إن أردت الاحتفاظ بها.</p>
            <div><button class="btn danger sm" type="button" data-z="clear">تصفير المحادثة…</button></div>
            <div class="fs-confirm" id="fsZclear" hidden></div></div></div>
          <div class="fs-act red" style="border-top:1px solid #f6dede"><div class="ic">🗑️</div><div><b>حذف الملتقى نهائيًا</b>
            <p>يحذف الملتقى وكل ما فيه، ويختفي عن الجميع. لا يمكن التراجع عن ذلك.</p>
            <div><button class="btn danger sm" type="button" data-z="drop">حذف الملتقى…</button></div>
            <div class="fs-confirm" id="fsZdrop" hidden></div></div></div>
        </div>
      </div>`}

      <div class="fs-foot"><button class="btn" type="button" id="fsSave">${isNew ? 'إنشاء الملتقى' : 'حفظ الإعدادات'}</button><button class="btn ghost" type="button" id="fsCancel" style="flex:0 0 auto">إلغاء</button></div>
    </div>`, r => {
      const tags = () => {
        const n = $$('#fsPlans input:checked', r).length;
        $('#fsTags', r).innerHTML = [$('#fsActive', r).checked ? 'فعّال' : 'موقوف', MODE_TXT[$('[name=fsMode]:checked', r)?.value || 'open'],
          $('#fsAll', r).checked ? 'كل الخطط' : n + (n === 1 ? ' خطة' : ' خطط'), $('#fsTch', r).checked ? 'مع المعلمين' : 'الطلاب فقط'].map(t => `<span>${esc(t)}</span>`).join('');
        const pn = $('#fsPn', r); if (pn) pn.textContent = n ? `اخترت ${n} من ${usable.length}` : 'لم تختر خطة بعد';
      };
      tags();
      $$('[data-tab]', r).forEach(b => b.onclick = () => { $$('[data-tab]', r).forEach(x => x.setAttribute('aria-selected', x === b)); $$('[data-pane]', r).forEach(p => p.hidden = p.dataset.pane !== b.dataset.tab); });
      $('#fsName', r).oninput = e => { $('#fsHName', r).textContent = e.target.value || 'الملتقى'; };
      $('#fsDesc', r).oninput = e => { $('#fsHDesc', r).textContent = e.target.value; };
      $('#fsAll', r).onchange = e => { $('#fsPlansBox', r).hidden = e.target.checked; tags(); };
      $('#fsPlans', r).onchange = tags; $('#fsActive', r).onchange = tags;
      $('#fsPq', r).oninput = e => { const v = norm(e.target.value); $$('#fsPlans label', r).forEach(l => l.hidden = v && !l.dataset.n.includes(v)); };
      $('#fsTch', r).onchange = e => { $('#fsTchBox', r).hidden = !e.target.checked; tags(); };
      $$('[name=fsMode]', r).forEach(x => x.onchange = () => { $('#fsUntilL', r).hidden = x.value !== 'closed' || !x.checked; tags(); });
      $('#fsSlow', r).onchange = e => { $('#fsSlowCL', r).hidden = e.target.value !== 'c'; };
      $('#fsHide', r).onchange = e => { $('#fsHideCL', r).hidden = e.target.value !== 'c'; };
      $('#fsCancel', r).onclick = closeDrawer;
      db.rpc('forum_storage_used').then(({ data }) => { if (data) $('#fsUsed', r).textContent = `المستخدم من التخزين: مرفقات كل الملتقيات ${sizeTxt(data.forum || 0)}، وكل المنصة ${sizeTxt(data.all || 0)} من 1024 م.ب في الباقة المجانية.`; });
      if (!isNew) {
        Promise.all([db.from('forum_posts').select('id', { count: 'exact', head: true }).eq('forum_id', F.id), db.rpc('forum_files', { p_forum: F.id })]).then(([p, f]) => {
          const files = f.data || [], st = $('#fsStats', r); if (!st) return;
          st.innerHTML = `<div><b>${p.count ?? '—'}</b><small>رسالة</small></div><div><b>${files.length}</b><small>مرفق</small></div><div><b>${sizeTxt(files.reduce((s, x) => s + (+x.size || 0), 0))}</b><small>حجم المرفقات</small></div>`;
        });
        $('#fsExp', r).onclick = async () => {
          const b = $('#fsExp', r), pr = $('#fsExpP', r); b.disabled = true;
          try { const n = await exportForum(F, k => { pr.textContent = `جارٍ التجهيز… ${k} رسالة`; }); pr.textContent = `صُدّرت ${n} رسالة`; }
          catch (x) { err(x); pr.textContent = ''; } finally { b.disabled = false; }
        };
        $$('[data-z]', r).forEach(b => b.onclick = () => {
          const z = b.dataset.z, box = $('#fsZ' + z, r); if (!box.hidden) { box.hidden = true; return; }
          box.hidden = false;
          box.innerHTML = `<div style="font-size:13px;line-height:1.8">للتأكيد اكتب اسم الملتقى: <code>${esc(F.name)}</code></div>
            <input type="text" data-cf autocomplete="off" placeholder="${esc(F.name)}">
            <div class="row" style="justify-content:flex-start;gap:6px;flex-wrap:wrap"><button class="btn danger sm" type="button" data-go disabled>${z === 'clear' ? 'تصفير المحادثة نهائيًا' : 'حذف الملتقى نهائيًا'}</button>
            <button class="btn ghost sm" type="button" data-exp>تصدير أولًا</button><span class="fs-prog" data-pr></span></div>`;
          const inp = $('[data-cf]', box), go = $('[data-go]', box), pr = $('[data-pr]', box);
          inp.oninput = () => { go.disabled = inp.value.trim() !== String(F.name).trim(); };
          inp.focus();
          $('[data-exp]', box).onclick = async () => { try { const n = await exportForum(F); pr.textContent = `صُدّرت ${n} رسالة`; } catch (x) { err(x); } };
          go.onclick = async () => {
            go.disabled = true; inp.disabled = true;
            try {
              pr.textContent = 'جارٍ حذف المرفقات…';
              const nf = await removeFiles(F.id, (k, n) => { pr.textContent = `جارٍ حذف المرفقات… ${k} من ${n}`; });
              pr.textContent = 'جارٍ حذف الرسائل…';
              if (z === 'clear') {
                const n = await rpc('forum_clear', { p_forum: F.id, p_confirm: inp.value });
                closeDrawer(); toast(`صُفّرت المحادثة: حُذفت ${n} رسالة و${nf} مرفق`); onSaved && onSaved(F.id);
              } else {
                await rpc('forum_drop', { p_forum: F.id, p_confirm: inp.value });
                closeDrawer(); toast('حُذف الملتقى نهائيًا'); (onDeleted || onSaved) && (onDeleted || onSaved)(null);
              }
            } catch (x) { err(x); pr.textContent = ''; go.disabled = false; inp.disabled = false; }
          };
        });
      }
      $('#fsSave', r).onclick = async () => {
        const slow = $('#fsSlow', r).value === 'c' ? Math.round(+$('#fsSlowC', r).value * 60) : +$('#fsSlow', r).value;
        const hide = $('#fsHide', r).value === 'c' ? +$('#fsHideC', r).value || null : $('#fsHide', r).value ? +$('#fsHide', r).value : null;
        if ($('#fsSlow', r).value === 'c' && !(slow > 0)) { toast('اكتب مدة الإبطاء بالدقائق', true); return; }
        const pids = $('#fsAll', r).checked ? null : $$('#fsPlans input:checked', r).map(x => x.value);
        if (pids && !pids.length) { toast('اختر خطة واحدة على الأقل، أو «كل الخطط»', true); $('[data-tab=who]', r).click(); return; }
        if (!$('#fsName', r).value.trim()) { toast('اكتب اسم الملتقى', true); $('[data-tab=gen]', r).click(); return; }
        const mode = $('[name=fsMode]:checked', r)?.value || 'open';
        const body = { id: F.id || null, name: $('#fsName', r).value, description: $('#fsDesc', r).value, rules: $('#fsRules', r).value, active: $('#fsActive', r).checked,
          plan_ids: pids, teachers_in: $('#fsTch', r).checked, teachers_links: $('#fsTchL', r).checked, teachers_obey_mode: $('#fsTchObey', r).checked,
          teachers_cards: $('#fsTchCards', r).checked, teachers_attach: $('#fsTchAtt', r).checked, teachers_all: $('#fsTchAll', r).checked, max_file_mb: +$('#fsMb', r).value || 10, mode,
          closed_until: mode === 'closed' ? fromLocal($('#fsUntil', r).value) : null, slow_seconds: slow,
          daily_limit: $('#fsDaily', r).value ? +$('#fsDaily', r).value : null, max_len: +$('#fsLen', r).value || 1000, students_links: $('#fsLinks', r).checked,
          hide_after_days: hide, banned_words: $('#fsWords', r).value.split(/\n|،|,/).map(s => s.trim()).filter(Boolean) };
        const btn = $('#fsSave', r); btn.disabled = true;
        try { const id = await rpc('forum_save2', { p: body }); closeDrawer(); toast(isNew ? 'أُنشئ الملتقى' : 'حُفظت الإعدادات'); onSaved && onSaved(id); }
        catch (x) { err(x); btn.disabled = false; }
      };
    });
    d.classList.add('fs-wide');
  }

  // ================= قائمة الملتقيات =================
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
          <h3>${esc(F.name)}${F.unread ? `<span class="nb">${F.unread > 99 ? '99+' : F.unread}</span>` : ''}${F.mentions_unread ? '<span class="nb" style="background:#e0a100" title="أُشير إليك">@</span>' : ''}</h3>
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

  // زر الملتقى في أعلى صفحة الطالب والمعلم: يظهر لمن له ملتقى، وعليه عدد غير المقروء (و@ إن أُشير إليه)
  const FORUM_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/></svg>';
  async function topButton(container) {
    if (!container) return;
    const { data } = await db.rpc('forum_list');
    if (!data || !data.length) return;
    const n = data.reduce((s, f) => s + (f.unread || 0), 0), at = data.reduce((s, f) => s + (f.mentions_unread || 0), 0);
    let a = $('#forumBtn', container);
    if (!a) { container.insertAdjacentHTML('afterbegin', `<a class="icbtn" id="forumBtn" href="forum.html" title="الملتقى" aria-label="الملتقى">${FORUM_IC}<span class="dotn" id="forumN" hidden></span></a>`); a = $('#forumBtn', container); }
    const b = $('#forumN', container); b.textContent = at ? '@' : n > 99 ? '99+' : n; b.hidden = !n && !at; b.style.background = at ? '#e0a100' : '';
    a.setAttribute('aria-label', n ? `الملتقى: ${n} رسالة غير مقروءة${at ? '، وأُشير إليك' : ''}` : 'الملتقى');
  }

  window.Forum = { chat, settings, list, topButton, ICON: FORUM_IC };
})();
