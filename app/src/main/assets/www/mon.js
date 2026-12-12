/* ===== المراقبة المباشرة للموظفين: يرسل التطبيق اسم الشاشة المفتوحة كل بضع ثوانٍ (لا صور ولا محتوى). المهندس والمدير العام يرون من متصل وأين وماذا نفّذ ===== */
let MON = { trail: [], last: '', sent: 0, hid: false };
const monLbl = () => { const e = document.querySelector('.hdr-t'); return e ? e.textContent.trim().slice(0, 60) : ''; };
function monTick(force) {
  if (!ME || (typeof TENANT !== 'undefined' && TENANT) || ME.keyMaster) return;
  const l = MON.hid ? '⏸ التطبيق في الخلفية' : monLbl(); if (l && l !== MON.last) { MON.last = l; MON.trail.push({ t: Date.now(), s: l }); }
  if (!navigator.onLine || !MON.last) return; if (!force && Date.now() - MON.sent < 25000) return;
  MON.sent = Date.now(); const tr = MON.trail.splice(0, 20);
  api('presence', { scr: MON.last, trail: tr }).then(r => { if (!r || !r.ok) { if (!(r && r.error === 'unknown_action')) MON.trail = tr.concat(MON.trail).slice(-40); } }).catch(() => { MON.trail = tr.concat(MON.trail).slice(-40); });
}
setInterval(() => monTick(false), 4000);
document.addEventListener('visibilitychange', () => { MON.hid = document.hidden; monTick(true); });
function monNotice() {
  if (!ME || ME.keyMaster || (typeof isGM === 'function' && isGM(ME))) return; let k = 'rs_mon_' + ME.id; try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { return; }
  setTimeout(() => modal('<h2>ℹ تنبيه</h2><p>يُسجَّل نشاطك داخل التطبيق لأغراض العمل والجودة: اسم الشاشة المفتوحة ووقتها، والعمليات التي تنفّذها (إضافة، رفع، تعديل). لا تُسجَّل صور شاشتك ولا بيانات أخرى.</p><button class="btn" onclick="this.closest(\'.modal\').remove()">فهمت</button>'), 2500);
}
monNotice();

/* ---------- شاشة المراقبة ---------- */
const monOk = () => !!(ME && typeof isGM === 'function' && isGM(ME));
const monAgo = ms => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? 'الآن' : s < 3600 ? 'منذ ' + Math.round(s / 60) + ' د' : s < 86400 ? 'منذ ' + Math.round(s / 3600) + ' س' : 'منذ ' + Math.round(s / 86400) + ' يوم'; };
const monSt = last => !last ? ['غير متصل', 'er', '⚫'] : Date.now() - last < 90e3 ? ['متصل الآن', 'ok', '🟢'] : Date.now() - last < 15 * 60e3 ? ['خامل', 'wn', '🟡'] : ['غير متصل', 'er', '⚫'];
let MONU = null, MONT = null;
function liveMonitor() {
  if (!monOk()) return home(); MONU = null;
  $('#app').innerHTML = hdr('المراقبة المباشرة') + `<div class="wrap tn-x ac-wrap"><p class="muted" style="font-size:12px">تتحدّث القائمة كل 10 ثوانٍ. تُظهر اسم الشاشة المفتوحة فقط، وليس محتواها.</p><div id="mon_l"><p class="muted" style="text-align:center">جارٍ التحميل…</p></div></div>`; monLoad();
}
async function monLoad() {
  clearTimeout(MONT); if (!document.getElementById('mon_l') && !document.getElementById('mon_d')) return;
  const r = await api('presenceList', { uid: MONU || '' }).catch(() => null);
  if (!r || !r.ok) { const e = (r && r.error === 'unknown_action') ? 'حدّث الخادم أولاً' : ((r && r.error) || 'تعذّر — تأكد من الاتصال'); const b = document.getElementById('mon_l') || document.getElementById('mon_d'); if (b) b.innerHTML = `<p class="muted" style="text-align:center">${esc(e)}</p>`; return; }
  if (MONU) await monDetail(r.users.find(u => u.uid === MONU)); else monList(r.users);
  MONT = setTimeout(monLoad, 10000);
}
function monList(U) {
  const el = document.getElementById('mon_l'); if (!el) return; U.sort((a, z) => z.last - a.last);
  const on = U.filter(u => Date.now() - u.last < 90e3).length;
  el.innerHTML = `<div class="muted" style="margin:4px 2px">${on} متصل الآن من ${U.length}</div><div class="ac-list">${U.map(u => { const st = monSt(u.last); return `<div class="ac-row" onclick="monOpen('${u.uid}')"><div class="ac-r1"><b>${st[2]} ${esc(u.name)}</b><span class="ac-st ${st[1]}">${st[0]}</span></div><div class="ac-r2">${esc(u.title)}</div><div class="ac-r3"><span>${u.last ? '📱 ' + esc(u.scr || '—') : 'لم يدخل بعد (أو الخادم قديم)'}</span><span class="muted">${u.last ? monAgo(u.last) : ''}</span></div></div>`; }).join('')}</div>`;
}
window.monOpen = uid => { MONU = uid; $('#app').innerHTML = hdr('نشاط موظف') + '<div class="wrap tn-x ac-wrap"><div id="mon_d"><p class="muted" style="text-align:center">جارٍ التحميل…</p></div></div>'; monLoad(); };
async function monDetail(u) {
  const el = document.getElementById('mon_d'); if (!el || !u) return; const st = monSt(u.last), usr = S.users.find(x => x.id === u.uid);
  const a = await api('monAudit', { uid: u.uid, since: Date.now() - 12 * 3600e3 }).catch(() => null), ev = [];
  (u.trail || []).forEach(x => ev.push({ t: x.t, k: 'scr', x: x.s })); ((a && a.rows) || []).forEach(x => ev.push({ t: x.at, k: 'act', x: `${x.action} — ${x.summary || x.type || ''}` }));
  ev.sort((p, q) => q.t - p.t);
  el.innerHTML = `<div class="ac-row"><div class="ac-r1"><b>${st[2]} ${esc(u.name)}</b><span class="ac-st ${st[1]}">${st[0]}</span></div><div class="ac-r2">${esc(u.title)}${u.dev ? ' • ' + esc(u.dev) : ''}</div>
    <div class="ac-r3"><span>الآن: <b>${esc(u.scr || '—')}</b></span><span class="muted">${u.since ? 'منذ ' + monAgo(u.since).replace('منذ ', '') : ''}</span></div></div>
    ${usr ? `<button class="btn sec" onclick="rbPreview('${u.uid}')">👁️ معاينة أقسام شاشته</button>` : ''}
    <h3 style="margin:12px 2px 6px;font-size:14px">سجل الجلسة (آخر 12 ساعة)</h3><div class="ac-list">${ev.map(e => `<div class="ac-row"><div class="ac-r1"><b>${e.k === 'scr' ? '📱 فتح شاشة: ' + esc(e.x) : '✍ ' + esc(e.x)}</b></div><div class="ac-r2">${new Date(e.t).toLocaleTimeString('ar-SA', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div></div>`).join('') || '<p class="muted" style="text-align:center">لا نشاط مسجّل</p>'}</div>`;
}
window.liveMonitor = liveMonitor;
