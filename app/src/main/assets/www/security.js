/* ================= منظومة الأمان المؤسسية: تشفير التخزين، ربط الجهاز، القفل التلقائي، العلامة المائية،
   صلاحية التصدير، أرشيف المحذوفات، النسخ الاحتياطي المشفر، وسلامة سجل الرقابة ================= */

/* --- 1) معرّف الجهاز --- */
const devId = () => {
  try { if (window.Android && Android.deviceId) return String(Android.deviceId()); } catch (e) {} // نفس معرّف بصمة الحضور
  let d = null; try { d = localStorage.getItem('rs_dev'); } catch (e) {}
  if (!d) { d = 'w:' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); try { localStorage.setItem('rs_dev', d); } catch (e) {} }
  return d;
};
const devInfo = () => { const u = navigator.userAgent; const m = u.match(/Android [\d.]+; ([^;)]+)/) || u.match(/(iPhone|iPad|Macintosh|Windows NT [\d.]+)/); return ((window.Android ? 'تطبيق أندرويد' : 'متصفح') + ' • ' + (m ? m[1] : navigator.platform || '')).slice(0, 80); };
window.devId = devId; window.devInfo = devInfo;

/* --- 2) تشفير التخزين المحلي (AES-256-GCM) — المفتاح غير قابل للاستخراج، ومحمي بمخزن مفاتيح أندرويد في التطبيق --- */
const SEC_KEYS = new Set(['state', 'snap', 'session', 'offlineCreds', 'vaultCreds']);
let SECK = null, SECKP = null;
const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function secKey() {
  if (SECK) return SECK; if (SECKP) return SECKP;
  SECKP = (async () => {
    if (!(window.crypto && crypto.subtle)) return null;
    try {
      if (window.Android && Android.seal && Android.unseal) { // مخزن مفاتيح أندرويد (Keystore)
        let sealed = localStorage.getItem('rs_k'), raw = null;
        if (sealed) { const u = Android.unseal(sealed); raw = u ? b64d(u) : null; }
        if (!raw && !sealed) { const r0 = crypto.getRandomValues(new Uint8Array(32)), sl = Android.seal(b64e(r0)); if (sl) { localStorage.setItem('rs_k', sl); raw = r0; } }
        if (raw) { SECK = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); raw.fill(0); return SECK; }
      }
      let k = await tx('kv', 'readonly', s => s.get('__ck'));
      if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await tx('kv', 'readwrite', s => s.put(k, '__ck')); }
      SECK = k; return SECK;
    } catch (e) { return null; }
  })();
  return SECKP;
}
async function secWrap(k, v) {
  if (!SEC_KEYS.has(k) || v == null) return v;
  const key = await secKey(); if (!key) return v;
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(v))));
  return { __enc: 1, iv: b64e(iv), ct: b64e(ct) };
}
async function secUnwrap(k, v) {
  if (!v || !v.__enc) return v;
  const key = await secKey(); if (!key) return null;
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(v.iv) }, key, b64d(v.ct)))); } catch (e) { return null; }
}
window.secWrap = secWrap; window.secUnwrap = secUnwrap;

/* --- 3) صلاحيات --- */
const isGM = u => !!(u && (u.keyMaster || u.jobRole === 'gm' || /المدير العام/.test(u.title || '')));
const canExport = () => typeof TENANT !== 'undefined' && TENANT ? true : !!(ME && (isGM(ME) || ME.jobRole === 'director' || (typeof acctOk === 'function' && acctOk()) || /مدير إدارة الأملاك/.test(ME.title || '')));
window.isGM = isGM; window.canExport = canExport;
const secLog = (op, ref, note) => { try { if (typeof SESSION !== 'undefined' && SESSION && navigator.onLine) api('secLog', { op, ref: ref || '', note: note || '' }).catch(() => {}); } catch (e) {} };
window.secLog = secLog;
// منع التصدير والطباعة لغير المدير العام ومدير إدارة الأملاك — ويُسجَّل كل تصدير مسموح
const EXPORT_RE = /printPdf|print\(\)|rpExcel|rpPrint|reportPanel|exportMudad|exportPayDetail|saveCsv|ctTemplate|backupExport/;
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[onclick]'); if (!el) return;
  const code = el.getAttribute('onclick') || ''; if (!EXPORT_RE.test(code) || /backupExport/.test(code) && isGM(ME)) return;
  if (!canExport()) { e.preventDefault(); e.stopImmediatePropagation(); toast('🔒 التصدير والطباعة للمدير العام ومدير إدارة الأملاك فقط', 3500); return; }
  if (!(typeof TENANT !== 'undefined' && TENANT)) secLog(/print/i.test(code) ? 'طباعة كشف' : 'تصدير كشف', (stack[stack.length - 1] || [{}])[0].name || '', (el.textContent || '').trim().slice(0, 60));
}, true);

/* --- 4) العلامة المائية + منع لقطة الشاشة في الشاشات الحساسة --- */
const SENSITIVE = new Set(['contractsCenter', 'contractDoc', 'ctReportView', 'vault', 'fullReport', 'reportView', 'hrCenter', 'rbacCenter', 'collectView', 'hoView', 'auditLog', 'secCenter', 'paySlip', 'myPay', 'acctHub', 'invView', 'acctStatement', 'acctInvoices', 'rptView', 'ejPayments', 'colHub', 'colContract', 'tnAccess']);
let wmOn = false, vaultLogged = false;
function wmRefresh() {
  const top = typeof stack !== 'undefined' && stack[stack.length - 1], name = top && top[0] && top[0].name, on = !!(ME && name && SENSITIVE.has(name));
  let w = document.getElementById('wm');
  if (on) {
    const t = `${ME.name} • ${fmtDT(Date.now()).slice(0, 16)}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="150"><text x="10" y="90" transform="rotate(-24 130 75)" font-family="Tahoma,Arial" font-size="12" fill="rgba(128,128,128,0.11)">${t.replace(/[<&>]/g, '')}</text></svg>`;
    if (!w) { w = document.createElement('div'); w.id = 'wm'; document.body.appendChild(w); }
    w.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    if (!wmOn) { try { A && A.setSecure(true); } catch (e) {} wmOn = true; }
    if (name === 'vault' && !vaultLogged) { vaultLogged = true; secLog('فتح الخزنة', '', ''); }
  } else {
    if (w) w.remove();
    if (wmOn) { try { A && A.setSecure(typeof vaultOpen !== 'undefined' && vaultOpen); } catch (e) {} wmOn = false; }
    if (name !== 'vault') vaultLogged = false;
  }
}
window.wmRefresh = wmRefresh;
window.secFresh = () => { lastAct = Date.now(); try { localStorage.setItem('rs_act', String(lastAct)); } catch (e) {} };
setInterval(() => { if (wmOn) wmRefresh(); }, 60000);

/* --- 5) القفل التلقائي بعد 5 دقائق دون استخدام --- */
const LOCK_MS = 5 * 60 * 1000;
let lastAct = +(localStorage.getItem('rs_act') || 0) || Date.now(), locked = false, lockFails = 0;
const touchAct = () => { if (locked) return; lastAct = Date.now(); };
['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(ev => document.addEventListener(ev, touchAct, { passive: true, capture: true }));
setInterval(() => { try { localStorage.setItem('rs_act', String(lastAct)); } catch (e) {} }, 15000);
const lockEligible = () => !!(typeof ME !== 'undefined' && ME && typeof SESSION !== 'undefined' && SESSION && SESSION.kind === 'staff' && !(typeof TENANT !== 'undefined' && TENANT));
function lockCheck(force) {
  if (locked || !lockEligible()) return;
  const busy = document.getElementById('overlay') && document.getElementById('overlay').style.display === 'block';
  if (busy) { lastAct = Date.now(); return; } // أثناء التصوير أو التحقق بالوجه
  if (force || Date.now() - lastAct > LOCK_MS) lockNow();
}
setInterval(() => lockCheck(), 20000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { localStorage.setItem('rs_act', String(lastAct)); } catch (e) {} } else lockCheck(); });
window.lockCheck = lockCheck;
function lockNow() {
  locked = true; lockFails = 0;
  let L = document.getElementById('lockov'); if (!L) { L = document.createElement('div'); L.id = 'lockov'; document.body.appendChild(L); }
  const bio = window.Android && Android.biometricAvailable && Android.biometricAvailable();
  L.innerHTML = `<div class="lk-box">${BrandLogo('login')}<b>🔒 التطبيق مقفل لحماية البيانات</b><small>${esc(ME.name)} • لم يُستخدم منذ أكثر من 5 دقائق</small>
    <input id="lkpw" type="password" placeholder="الرمز السري" autocomplete="current-password" onkeydown="if(event.key==='Enter')lockTry()">
    <button class="btn" onclick="lockTry()">فتح</button>${bio ? '<button class="btn sec" onclick="lockBio()">☝️ فتح بالبصمة</button>' : ''}
    <button class="tn-link" onclick="lockOut()">تسجيل الخروج</button></div>`;
  L.style.display = 'flex'; try { A && A.setSecure(true); } catch (e) {}
  setTimeout(() => { const i = document.getElementById('lkpw'); if (i && !bio) i.focus(); }, 200);
}
function unlockDone() { locked = false; lastAct = Date.now(); const L = document.getElementById('lockov'); if (L) L.remove(); try { A && A.setSecure(wmOn || (typeof vaultOpen !== 'undefined' && vaultOpen)); } catch (e) {} }
window.lockTry = async () => {
  const pw = (document.getElementById('lkpw') || {}).value || ''; if (!pw) return;
  const key = String(ME.user || '').toLowerCase(), off = (await kvGet('offlineCreds')) || {}, c = off[key];
  let ok = c && c.h === await sha(key + ':' + pw);
  if (!c && navigator.onLine) { try { const r = await api('login', { user: key, pin: pw, deviceId: devId(), device: devInfo() }); ok = r && r.ok; } catch (e) {} }
  if (ok) return unlockDone();
  lockFails++; document.getElementById('lkpw').value = '';
  if (lockFails >= 5) { secLog('قفل تلقائي — فشل الفتح', ME.id, '5 محاولات'); toast('5 محاولات خاطئة — تم تسجيل الخروج', 4000); return lockOut(); }
  toast(`الرمز غير صحيح (${lockFails}/5)`);
};
window.lockBio = () => { window.onBiometricResult = ok => ok ? unlockDone() : toast('لم يتم التحقق بالبصمة'); Android.authenticate('فتح التطبيق'); };
window.lockOut = () => { const L = document.getElementById('lockov'); if (L) L.remove(); locked = false; logout(); };

/* --- 6) مركز الأمان والحماية (المهندس والمدير العام) --- */
let secTab = 'dev', TRASH = null, trF = 'all';
const TR_T = { buildings: 'عمارة', units: 'وحدة', inspections: 'مطابقة/جرد', tickets: 'بلاغ', contracts: 'عقد', users: 'مستخدم', marketers: 'موظف ميداني', hrProfiles: 'ملف وظيفي', sites: 'موقع عمل', handovers: 'محضر', leads: 'عميل', attRequests: 'طلب موظف', payAdjust: 'تعديل راتب', config: 'إعدادات' };
function secCenter(tab) {
  if (!ME || !isGM(ME)) return home();
  if (tab) secTab = tab; if (secTab === 'dev' && !ME.keyMaster) secTab = 'trash';
  const T = (k, l) => `<button class="${secTab === k ? 'on' : ''}" onclick="secCenter('${k}')">${l}</button>`;
  const pend = S.users.filter(u => u.pendingDevice && !u.disabled).length;
  $('#app').innerHTML = hdr('مركز الأمان والحماية') + `<div class="wrap tn-x">
    <div class="ct-tabs">${ME.keyMaster ? T('dev', `📱 الأجهزة${pend ? ` (${pend})` : ''}`) : ''}${T('trash', '🗑️ أرشيف المحذوفات')}${T('bk', '💾 النسخ الاحتياطي')}${T('pol', '🛡️ السياسات والسجل')}</div><div id="secBody"></div></div>`;
  ({ dev: secDev, trash: secTrash, bk: secBackup, pol: secPolicy })[secTab]();
}
window.secCenter = secCenter;
function secDev() {
  const P = S.users.filter(u => u.pendingDevice && !u.disabled), B = S.users.filter(u => !u.disabled && !u.keyMaster);
  $('#secBody').innerHTML = `<div class="ho-box"><div class="ho-sec">أجهزة جديدة بانتظار موافقتك (${P.length})</div>
    ${P.map(u => `<div class="sec-row"><div class="sp"><b>${esc(u.name)}</b><small>${esc(u.pendingDevice.info || '')} • ${fmtDT(u.pendingDevice.at)}</small><small class="bad">الجهاز الحالي: ${esc(u.deviceInfo || u.deviceId || '—')}</small></div>
      <div class="sec-acts"><button class="btn sm grn" onclick="devDecide('${u.id}',1)">اعتماد</button><button class="btn sm red" onclick="devDecide('${u.id}',0)">رفض</button></div></div>`).join('') || '<p class="tn-mut">لا توجد طلبات — كل الحسابات على أجهزتها المعتمدة.</p>'}</div>
    <div class="ho-box"><div class="ho-sec">الأجهزة المربوطة (${B.filter(u => u.deviceId).length} من ${B.length})</div>
    ${B.map(u => `<div class="sec-row"><div class="sp"><b>${esc(u.name)}</b><small>${u.deviceId ? `📱 ${esc(u.deviceInfo || 'جهاز مربوط')} • ${String(u.deviceId).slice(-6)}${u.deviceAt ? ' • منذ ' + fmtD(u.deviceAt) : ''}` : '<span class="warn">لم يُربط بعد — يُربط تلقائياً عند أول دخول</span>'}</small></div>
      ${u.deviceId ? `<button class="btn sm sec" onclick="devReset('${u.id}')">فك الربط</button>` : ''}</div>`).join('')}</div>
    <p class="tn-mut">🔐 أول دخول لأي موظف يربط حسابه بجهازه. أي دخول من جهاز آخر يُرفض ويصلك طلبه هنا. حساب المهندس مستثنى حتى لا يُقفل النظام.</p>`;
}
window.devDecide = async (id, ok) => {
  if (!navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت');
  const r = await api('deviceDecide', { userId: id, approve: !!ok }).catch(() => null);
  if (!r || !r.ok) return toast((r && r.error) || 'تعذّر التنفيذ');
  const i = S.users.findIndex(u => u.id === id); if (i >= 0) { S.users[i] = r.user; SNAP['users|' + id] = JSON.stringify(cleanRec('users', r.user)); await kvSet('state', S); await kvSet('snap', SNAP); }
  toast(ok ? 'تم اعتماد الجهاز ✅' : 'تم رفض الجهاز'); secCenter('dev');
};
window.devReset = id => confirmBox('فك ربط الجهاز', 'سيُطلب من الموظف ربط جهازه من جديد عند الدخول التالي.', '', async () => {
  const r = await api('resetDevice', { userId: id }).catch(() => null); if (!r || !r.ok) return toast((r && r.error) || 'تعذّر');
  const i = S.users.findIndex(u => u.id === id); if (i >= 0) { S.users[i] = r.user; SNAP['users|' + id] = JSON.stringify(cleanRec('users', r.user)); await kvSet('state', S); await kvSet('snap', SNAP); }
  toast('تم فك الربط'); secCenter('dev');
});
const trLabel = it => { const d = it.data || {}; return it.type === 'units' ? unitLabel(d) : it.type === 'contracts' ? `عقد ${d.no || ''} — ${d.tenant || ''}` : d.name || d.title || d.tenant || d.no || it.id; };
async function secTrash(reload) {
  const box = $('#secBody'); box.innerHTML = '<p class="tn-mut" style="text-align:center">⏳ جاري جلب الأرشيف…</p>';
  if (!TRASH || reload) { if (!navigator.onLine) { box.innerHTML = '<p class="tn-mut">الأرشيف في الخادم — يحتاج اتصالاً بالإنترنت</p>'; return; }
    const r = await api('trashList', {}).catch(() => null); if (!r || !r.ok) { box.innerHTML = `<p class="tn-mut">${esc((r && r.error) || 'تعذّر الجلب')}${r && r.error === 'unknown_action' ? ' — حدّث الخادم' : ''}</p>`; return; } TRASH = r.items; }
  const types = [...new Set(TRASH.map(x => x.type))], L = TRASH.filter(x => trF === 'all' || x.type === trF);
  box.innerHTML = `<p class="tn-mut">🛡️ لا يوجد حذف نهائي في النظام: كل ما يُحذف ينتقل هنا ويمكن استرجاعه بضغطة. مرئي للمهندس والمدير العام فقط.</p>
    <div class="au-f"><button class="${trF === 'all' ? 'on' : ''}" onclick="trF='all';secTrash()">الكل (${TRASH.length})</button>${types.map(t => `<button class="${trF === t ? 'on' : ''}" onclick="trF='${t}';secTrash()">${TR_T[t] || t} (${TRASH.filter(x => x.type === t).length})</button>`).join('')}</div>
    ${L.slice(0, 200).map(it => `<div class="sec-row"><div class="sp"><b>${esc(trLabel(it))}</b><small>${TR_T[it.type] || it.type} • حُذف ${fmtDT(it.at)}</small></div><button class="btn sm" onclick="trRestore('${it.type}','${it.id}')">↩ استرجاع</button></div>`).join('') || '<p class="tn-mut" style="text-align:center">الأرشيف فارغ</p>'}`;
}
window.secTrash = secTrash;
window.trRestore = async (type, id) => {
  const r = await api('trashRestore', { type, id }).catch(() => null); if (!r || !r.ok) return toast((r && r.error) || 'تعذّر الاسترجاع');
  const arr = S[type]; if (Array.isArray(arr)) { const i = arr.findIndex(x => x.id === id); if (i >= 0) arr[i] = r.record.data; else arr.push(r.record.data); SNAP[type + '|' + id] = JSON.stringify(cleanRec(type, r.record.data)); await kvSet('state', S); await kvSet('snap', SNAP); }
  TRASH = TRASH.filter(x => !(x.type === type && x.id === id)); toast('تم الاسترجاع ✅'); secTrash();
};
/* النسخ الاحتياطي المشفر (AES-256-GCM + PBKDF2 بـ 250 ألف تكرار) */
async function bkKey(pw, salt) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
function secBackup() {
  const last = +(localStorage.getItem('rs_lastbk') || 0), days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  $('#secBody').innerHTML = `<div class="ho-box"><div class="ho-sec">💾 نسخة احتياطية كاملة مشفّرة</div>
    <p class="tn-mut">تشمل كل العمائر والوحدات والعقود والأقساط والجرد والبلاغات والموظفين والرواتب والمحذوفات. تُشفّر بكلمة مرور تختارها (AES-256) قبل حفظها، ولا يمكن فتحها بدونها.</p>
    <div class="sec-st ${days == null || days > 7 ? 'bad' : 'ok'}">${days == null ? '⚠ لم تُؤخذ نسخة من هذا الجهاز بعد' : days > 7 ? `⚠ آخر نسخة منذ ${days} يوماً — يُنصح بنسخة أسبوعية` : `✔ آخر نسخة منذ ${days || 'أقل من'} ${days ? 'يوم' : 'يوم'}`}</div>
    <label class="ct-l">كلمة مرور النسخة (8 خانات على الأقل)</label><input id="bkpw" type="password" class="tn-in" autocomplete="new-password"><input id="bkpw2" type="password" class="tn-in" placeholder="تأكيد كلمة المرور" autocomplete="new-password">
    <button class="tn-gold" onclick="backupExport()">⬇ إنشاء نسخة احتياطية مشفّرة وحفظها</button>
    <p class="tn-mut" style="font-size:11px">احفظ الملف خارج الجوال (Google Drive أو إيميلك) واحفظ كلمة المرور في مكان آمن — لا يمكن استرجاعها.</p></div>
    <div class="ho-box"><div class="ho-sec">🤖 النسخ الآلي</div><p class="tn-mut">الخادم يأخذ نسخة أسبوعية آلية من قاعدة البيانات في Google Drive (مجلد «نسخ احتياطية — الرصيص»، آخر 8 نسخ)، ويرسل للمهندس إيميل تذكير إذا مرّ أسبوع دون نسخة خارجية مشفّرة.</p></div>
    ${ME.keyMaster ? `<div class="ho-box"><div class="ho-sec">♻️ استرجاع من نسخة احتياطية</div><p class="tn-mut">يُعيد السجلات المفقودة أو المحذوفة فقط، ولا يمسح أي بيانات أحدث.</p>
    <label class="btn sec" style="margin:0">📂 اختيار ملف النسخة (.rsbak)<input type="file" accept=".rsbak,application/json" hidden onchange="backupOpen(this)"></label></div>` : ''}`;
}
window.backupExport = async () => {
  const pw = $('#bkpw').value, pw2 = $('#bkpw2').value;
  if (pw.length < 8) return toast('كلمة المرور 8 خانات على الأقل'); if (pw !== pw2) return toast('كلمتا المرور غير متطابقتين');
  if (!navigator.onLine) return toast('النسخة الكاملة تُسحب من الخادم — يحتاج اتصالاً');
  toast('جاري تجهيز النسخة…', 6000);
  const r = await api('backupExport', {}).catch(() => null); if (!r || !r.ok) return toast((r && r.error) || 'تعذّر سحب النسخة من الخادم');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await bkKey(pw, salt);
  const plain = new TextEncoder().encode(JSON.stringify({ app: 'alrusais-pro', at: r.at, by: ME.name, server: r.version, records: r.records }));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  const file = JSON.stringify({ format: 'rsbak', v: 1, alg: 'AES-256-GCM/PBKDF2-SHA256-250k', at: r.at, count: r.records.length, salt: b64e(salt), iv: b64e(iv), data: b64e(ct) });
  await saveBlob(`نسخة-الرصيص-${todayStr()}.rsbak`, new Blob([file], { type: 'application/octet-stream' }));
  localStorage.setItem('rs_lastbk', String(Date.now())); toast(`✔ نسخة مشفّرة (${r.records.length} سجل)`); secBackup();
};
window.backupOpen = async inp => {
  const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
  let B; try { B = JSON.parse(await f.text()); if (B.format !== 'rsbak') throw 0; } catch (e) { return toast('ملف غير صالح'); }
  const m = modal(`<h2>♻️ فتح النسخة الاحتياطية</h2><p class="muted">${esc(f.name)} • ${B.count} سجل • ${fmtDT(B.at)}</p><label>كلمة مرور النسخة</label><input id="rspw" type="password"><button class="btn" id="rsgo">فك التشفير والمعاينة</button>`);
  m.querySelector('#rsgo').onclick = async () => {
    let D; try { const key = await bkKey(m.querySelector('#rspw').value, b64d(B.salt)); D = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(B.iv) }, key, b64d(B.data)))); } catch (e) { return toast('كلمة المرور غير صحيحة أو الملف تالف'); }
    const live = D.records.filter(x => !x.deleted), cnt = {}; live.forEach(x => cnt[x.type] = (cnt[x.type] || 0) + 1);
    m.remove(); window._rsD = D;
    modal(`<h2>♻️ استرجاع النسخة</h2><p>${Object.entries(cnt).map(([t, n]) => `${TR_T[t] || t}: <b>${n}</b>`).join(' • ')}</p><p class="muted">يُعاد فقط ما هو مفقود أو محذوف حالياً — لا يُستبدل أي سجل موجود.</p><button class="btn" onclick="backupRestore()">✔ استرجاع المفقود</button>`);
  };
};
window.backupRestore = async () => {
  const D = window._rsD; if (!D) return; document.querySelectorAll('.modal').forEach(x => x.remove()); toast('جاري الاسترجاع…', 8000);
  const recs = D.records.filter(x => !x.deleted); let n = 0;
  for (let i = 0; i < recs.length; i += 300) { const r = await api('backupRestore', { records: recs.slice(i, i + 300) }).catch(() => null); if (!r || !r.ok) return toast((r && r.error) || 'تعذّر الاسترجاع'); n += r.restored; }
  window._rsD = null; await sync(true); toast(`✔ استُرجع ${n} سجل`, 5000);
};
async function secPolicy() {
  const box = $('#secBody');
  box.innerHTML = `<div class="ho-box"><div class="ho-sec">🛡️ السياسات المفعّلة</div><div class="sec-pol">
    <div>✔ <b>حذف ناعم فقط</b> — لا حذف نهائي، وكل محذوف في الأرشيف قابل للاسترجاع</div>
    <div>✔ <b>ربط الحساب بالجهاز</b> — دخول جهاز جديد يتطلب موافقة المهندس</div>
    <div>✔ <b>قفل تلقائي</b> بعد 5 دقائق دون استخدام (رمز سري أو بصمة)</div>
    <div>✔ <b>علامة مائية</b> باسم الموظف والوقت + <b>منع لقطة الشاشة</b> في العقود والخزنة والموارد البشرية والتحصيل</div>
    <div>✔ <b>تشفير التخزين على الجهاز</b> (AES-256-GCM${window.Android && Android.seal ? '، المفتاح في مخزن أندرويد الآمن' : ''})</div>
    <div>✔ <b>تشفير الهويات والآيبان والرواتب</b> داخل قاعدة البيانات في الخادم، والرموز السرية مخزّنة كبصمات (Hash) لا تُعكس</div>
    <div>✔ <b>التصدير والطباعة</b> للمدير العام ومدير إدارة الأملاك فقط، وكل تصدير يُسجَّل</div></div></div>
    <div class="ho-box"><div class="ho-sec">🔗 سلامة سجل الرقابة</div><div id="chainSt" class="tn-mut">⏳ جاري الفحص…</div><button class="btn sec" style="margin-top:8px" onclick="view(auditLog)">فتح سجل الرقابة</button></div>`;
  if (!navigator.onLine) return $('#chainSt').textContent = 'يحتاج اتصالاً';
  const r = await api('auditList', { limit: 50 }).catch(() => null), c = r && r.chain;
  $('#chainSt').innerHTML = !c ? 'متاح للمهندس فقط أو الخادم يحتاج تحديثاً' : c.ok ? `<span class="ok">✔ السجل سليم — ${c.n} عملية في سلسلة بصمات متصلة، لم يُعدَّل أو يُحذف منها شيء</span>` : c.ok === false ? `<span class="bad">⚠ انقطاع في السلسلة عند السطر ${c.row} — يدل على تعديل أو حذف يدوي في جدول السجل</span>` : 'تعذّر الفحص';
}
