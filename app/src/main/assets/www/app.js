/* شركة منصور الرصيص — نظام الجرد وإدارة الأملاك
 * شركة منصور عبدالمحسن الرصيص العقارية
 * يعمل أوفلاين بالكامل؛ البيانات والصور محفوظة على الجهاز (IndexedDB). */
'use strict';
const A = window.Android || null;           // جسر أندرويد (غير موجود عند الفتح في متصفح)
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtDT = d => { d = new Date(d); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const fmtD = d => d ? fmtDT(d).slice(0, 10) : '—';
const numLoc = () => typeof LANG === 'undefined' || LANG === 'ar' ? 'ar-SA' : 'en-US';
const money = n => (Math.round(n || 0)).toLocaleString(numLoc()) + (typeof LANG === 'undefined' || LANG === 'ar' ? ' ر.س' : LANG === 'ur' ? ' ریال' : ' SAR');
function toast(m, ms) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); t._h = setTimeout(() => t.style.display = 'none', ms || 2000); }
window.toast = toast;

/* ================= التخزين ================= */
let db;
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('alrusais', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('photos'); };
    r.onsuccess = () => { db = r.result; res(); };
    r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => { const t = db.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); });
// القيم الحساسة (البيانات، الجلسة، بصمات الرموز) تُشفَّر قبل التخزين على الجهاز — security.js
const kvGet = async k => secUnwrap(k, await tx('kv', 'readonly', s => s.get(k)));
const kvSet = async (k, v) => { const w = await secWrap(k, v); return tx('kv', 'readwrite', s => s.put(w, k)); };
const photoSet = (id, data) => tx('photos', 'readwrite', s => s.put(data, id));
const photoGetLocal = id => tx('photos', 'readonly', s => s.get(id));
let S;

/* ================= الخادم السحابي (Google Apps Script) ================= */
const APP_VERSION = '3.31 — الكشوفات والطباعة الرسمية';
const API = 'https://script.google.com/macros/s/AKfycbz_OAeAC1ekxOWDgp4o0I-Gil0U5_-O2dx5pbhNP481kMZOtUx2qpos5pFLUOHyNroR/exec';
const CLOUD = !!API;
const COLS = ['buildings', 'units', 'inspections', 'tickets', 'contracts', 'users', 'marketers', 'visits'];
const MERGE_COLS = COLS.concat(['attendance', 'attReports', 'attRequests', 'sites', 'hrProfiles', 'payAdjust', 'spotChecks', 'handovers', 'leads', 'invoices', 'payments']); // الحضور لا يُرفع إلا مباشرة ولا يُعدّل
let SESSION = null, SNAP = {}, syncing = false, syncTimer = null, pendingPhotos = [], lastSyncOk = 0;

let TIME_ANCHOR = null; // مرساة وقت الخادم (ساعة رتيبة لا يغيّرها المستخدم)
async function api(action, data = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 60000);
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, token: SESSION && SESSION.token }, data)), signal: ctl.signal, redirect: 'follow' });
    const j = await res.json();
    if (j && j.now) TIME_ANCHOR = { server: j.now, perf: performance.now() };
    if (j && j.error === 'auth' && SESSION) { SESSION = null; await kvSet('session', null); toast('انتهت الجلسة — سجّل الدخول من جديد'); logout(); }
    return j;
  } finally { clearTimeout(t); }
}
async function sha(txt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
}
function cleanRec(t, r) { if (t === 'users') { const x = Object.assign({}, r); delete x.pin; delete x.vaultPin; return x; } return r; }
function snapshotMap() {
  const m = {};
  COLS.forEach(t => (S[t] || []).forEach(r => { if (r && r.id) m[t + '|' + r.id] = JSON.stringify(cleanRec(t, r)); }));
  m['config|main'] = JSON.stringify({ custody: S.custody, prices: S.prices, vaultLimit: S.vaultLimit || 3 });
  return m;
}
function diffCount() {
  if (!CLOUD || !SESSION) return 0;
  const cur = snapshotMap(); let n = 0;
  for (const k in cur) if (SNAP[k] !== cur[k]) n++;
  for (const k in SNAP) if (!(k in cur)) n++;
  return n + pendingPhotos.length;
}
function mergeRemote(recs, skip) {
  for (const r of recs) {
    const key = r.type + '|' + r.id;
    if (skip && skip.has(key)) continue;
    if (r.type === 'config' && r.id === 'hr') { if (!r.deleted && r.data) S.hrCfg = r.data.hr || r.data; continue; }
    if (r.type === 'config') { if (!r.deleted && r.data) { if (r.data.custody) S.custody = r.data.custody; if (r.data.prices) S.prices = r.data.prices; if (r.data.vaultLimit) S.vaultLimit = r.data.vaultLimit; } continue; }
    if (!MERGE_COLS.includes(r.type)) continue;
    const arr = S[r.type] || (S[r.type] = []); const i = arr.findIndex(x => x.id === r.id);
    if (r.deleted) { if (i >= 0) arr.splice(i, 1); }
    else if (i >= 0) arr[i] = r.data; else arr.push(r.data);
  }
  if (ME && ME.id) { const u = S.users.find(x => x.id === ME.id); if (u) ME = u; }
  // سجلات الحضور وكشوفه لا تبقى إلا عند مسؤول الحضور
  if (ME && !ME.attManager) {
    S.attReports = []; if (ME.role !== 'marketing') S.attendance = [];
    if (!isApprover(ME)) { S.attRequests = (S.attRequests || []).filter(r => r.userId === ME.id); S.spotChecks = (S.spotChecks || []).filter(r => r.userId === ME.id); }
  }
  if (ME && !(ME.keyMaster || ME.payroll)) { S.hrProfiles = (S.hrProfiles || []).filter(r => r.id === ME.id); S.payAdjust = (S.payAdjust || []).filter(r => r.userId === ME.id); }
  if (TENANT) { const c = S.contracts.find(x => x.id === TENANT.id); if (c) TENANT = c; }
}
async function sync(force) {
  if (!CLOUD || !SESSION || syncing) return false;
  if (!navigator.onLine) { renderHeaderSync(); return false; }
  syncing = true; renderHeaderSync();
  try {
    if (ME && ME.role === 'marketing') await flushOffline();
    r2Flush();
    // ١) رفع الصور المعلّقة
    for (const id of pendingPhotos.slice()) {
      const data = await photoGetLocal(id);
      if (!data) { pendingPhotos = pendingPhotos.filter(x => x !== id); continue; }
      const r = await api('upPhoto', { id, data });
      if (r && r.ok) { pendingPhotos = pendingPhotos.filter(x => x !== id); await kvSet('pendingPhotos', pendingPhotos); }
      else break;
    }
    // ٢) رفع التعديلات
    const start = snapshotMap(), changes = [];
    for (const k in start) if (SNAP[k] !== start[k]) { const [type, id] = k.split('|'); changes.push({ type, id, data: JSON.parse(start[k]) }); }
    for (const k in SNAP) if (!(k in start)) { const [type, id] = k.split('|'); changes.push({ type, id, deleted: true }); }
    if (changes.length) {
      const r = await api('push', { records: changes });
      if (!r || !r.ok) throw new Error(r && r.error || 'push');
    }
    // ٣) جلب تعديلات الآخرين
    const r = await api('pull', { since: Math.max(0, (S._since || 0) - 3000) });
    if (!r || !r.ok) throw new Error(r && r.error || 'pull');
    const now = snapshotMap(), skip = new Set();
    for (const k in now) if (now[k] !== start[k]) skip.add(k);
    mergeRemote(r.records || [], skip);
    attAlerts(); spotAlerts();
    S._since = r.now;
    SNAP = snapshotMap(); skip.forEach(k => { if (k in start) SNAP[k] = start[k]; else delete SNAP[k]; });
    await kvSet('snap', SNAP); await kvSet('state', S);
    lastSyncOk = Date.now();
    return true;
  } catch (e) {
    if (force) toast('تعذّرت المزامنة — ستُعاد تلقائياً');
    return false;
  } finally { syncing = false; renderHeaderSync(); }
}
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), 1500); }
async function photoGet(id) {
  if (!id) return null;
  let d = await photoGetLocal(id);
  if (d || !CLOUD || !SESSION || !navigator.onLine) return d;
  try { const r = await api('getPhotos', { ids: [id] }); d = r && r.ok && r.photos[id]; if (d) await photoSet(id, d); } catch (e) {}
  return d || null;
}
async function save() { await kvSet('state', S); renderHeaderSync(); if (CLOUD && SESSION) scheduleSync(); }

const STEPS = ['باب الشقة برقمها', 'عداد الكهرباء', 'الصالة', 'الغرف', 'المطبخ', 'دورة المياه'];
const STATUS = { rented: 'مؤجرة', vacant_ready: 'شاغرة جاهزة', vacant_check: 'شاغرة تحتاج مطابقة', maint: 'تحت الصيانة' };
const ROLES = { admin: 'مدير (صلاحية كاملة)', inspector: 'مراقب جرد', tech: 'فني صيانة', marketing: 'موظف (حضور وانصراف)' };

/* ================= أيقونات الهوية (خطوط ذهبية بإطار سداسي) ================= */
const IC = {
  field: '<path d="M5 21V8l5-3v16M10 21V3l6 3v15M3 21h18M7 11h1M7 14h1M12 9h2M12 12h2M12 15h2"/><path d="M19 9.5a2.5 2.5 0 0 0-5 0c0 2 2.5 4.5 2.5 4.5s2.5-2.5 2.5-4.5z"/>',
  vault: '<path d="M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z"/><rect x="8.5" y="11" width="7" height="5.5" rx="1"/><path d="M10 11V9.3a2 2 0 0 1 4 0V11M12 13.2v1.4"/>',
  maint: '<path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L3.8 17.2a1.6 1.6 0 0 0 2.3 2.3l5.7-5.7a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.1-.4-.4-2.1z"/><path d="M18 15l3 3M16.5 16.5l3 3"/>',
  lease: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><circle cx="10" cy="15" r="2"/><path d="M12 15h5M15 15v2"/>',
  units: '<path d="M4 21V5l6-2v18M10 21V8h8v13M2 21h20M6.5 8h1M6.5 12h1M6.5 16h1M13 11h2M13 14h2M13 17h2"/>',
  ready: '<path d="M6 21V3h12v18M3 21h18"/><circle cx="14.5" cy="12" r=".9"/><path d="M8.5 9.5l1.6 1.6 3-3"/>',
  tools: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  pending: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4"/><circle cx="12" cy="13" r="4"/><path d="M12 11v2l1.3 1.3"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.3 1.5A3.8 3.8 0 0 1 17.5 18z"/>',
  cloudOk: '<path d="M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.3 1.5A3.8 3.8 0 0 1 17.5 18z"/><path d="M9.5 13.5l1.8 1.8 3.4-3.4"/>',
  offline: '<path d="M7 18a4.5 4.5 0 0 1-.5-9M10 5.6A6 6 0 0 1 17.8 10.5 3.8 3.8 0 0 1 19.6 16.8M3 3l18 18"/>',
  logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 8l-4 4 4 4M5 12h10"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
  settings: '<path d="M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z"/><circle cx="12" cy="12" r="3"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  excel: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
  pdf: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
  check: '<path d="M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z"/><path d="M8.5 12l2.4 2.4 4.6-4.6"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.9.3 5 2.6 5 5.8"/>',
  share: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1-.4-1.6-1-2-2l1-1-1-2z"/>'
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="url(#gold)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ''}</svg>`;
const hexIc = (n, dark) => `<span class="hx ${dark ? 'dark' : ''}"><svg viewBox="0 0 64 64" class="hxf"><path d="M32 3l25 14.5v29L32 61 7 46.5v-29z" fill="none" stroke="${dark ? '#0B1730' : 'url(#gold)'}" stroke-width="1.6"/><path d="M32 9l20 11.5v23L32 55 12 43.5v-23z" fill="${dark ? 'rgba(11,23,48,.12)' : 'rgba(201,164,92,.08)'}"/></svg>${ic(n)}</span>`;
/* الشعار الموحد (BrandLogo): مصدر واحد لكل الشاشات والوثائق — login / header / doc */
const LOGO_SRC = 'logo-ma.png', CO_NAME = 'شركة منصور عبدالمحسن الرصيص العقارية';
const BrandLogo = (v = 'header', cls = '') => `<img src="${LOGO_SRC}" class="brand-logo bl-${v} ${cls}" alt="${CO_NAME}" decoding="async">`;
const LOGO = cls => BrandLogo(cls === 'blogo' ? 'login' : cls === 'pp-logo' ? 'doc' : 'header', cls);
// الترويسة الرسمية الموحدة للوثائق المطبوعة (العقود، المحاضر، التقارير، القسائم)
const docHead = (title, sub, ejarNo) => `<div class="pp-head doc-head"><div class="pp-co">${BrandLogo('doc')}<div><b>${CO_NAME}</b><small>${title ? esc(title) + (sub ? ' • ' + esc(sub) : '') : 'إدارة الأملاك والتأجير • الرياض'}</small></div></div>${ejarNo ? `<div class="pp-ej"><small>رقم عقد منصة إيجار</small><b>${esc(ejarNo)}</b></div>` : ''}</div>`;
window.BrandLogo = BrandLogo; window.docHead = docHead;

function seed() {
  const buildings = [], units = [];
  return {
    v: 1, pending: 0,
    users: [
      { id: uid(), name: 'الشيخ منصور عبدالمحسن الرصيص', user: 'mansour', pin: '', role: 'admin', title: 'المدير العام', vault: true, vaultPin: '', mustChange: false, deviceId: null },
      { id: uid(), name: 'المهندس عبدالرؤوف حسن', user: 'abdulraoof', pin: '1234', role: 'admin', vault: true, vaultPin: '', mustChange: true, keyMaster: true, deviceId: null },
      { id: uid(), name: 'الشيخ سلطان بن منصور الرصيص', user: 'sultan', pin: '', role: 'admin', vault: true, vaultPin: '', mustChange: false, deviceId: null }
    ],
    buildings, units, inspections: [], tickets: [], contracts: [],
    custody: ['الباب الرئيسي', 'المفاتيح', 'المكيفات', 'السخان', 'الإنارة', 'الأفياش والمفاتيح', 'أبواب الغرف', 'دواليب المطبخ', 'المغاسل والخلاطات', 'كرسي الحمام', 'النوافذ والزجاج', 'الدهان والجدران'],
    prices: { 'الباب الرئيسي': 1200, 'المفاتيح': 150, 'المكيفات': 1800, 'السخان': 650, 'الإنارة': 120, 'الأفياش والمفاتيح': 60, 'أبواب الغرف': 450, 'دواليب المطبخ': 900, 'المغاسل والخلاطات': 350, 'كرسي الحمام': 500, 'النوافذ والزجاج': 300, 'الدهان والجدران': 800 },
    notifRead: []
  };
}

/* ================= الموقع GPS ================= */
let GPS = null;
function startGPS() {
  if (!navigator.geolocation) return;
  navigator.geolocation.watchPosition(p => { GPS = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; },
    () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
function getFix() {
  return new Promise(res => {
    if (GPS && Date.now() - GPS.t < 15000) return res(GPS);
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => { GPS = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; res(GPS); },
      () => res(GPS), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}
function dist(a, b) { const R = 6371000, r = x => x * Math.PI / 180; const dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }

/* ================= الكاميرا الحية + الختم ================= */
let camStream = null;
async function openCamStream(facing) {
  // نجرّب عدة إعدادات حتى تفتح الكاميرا على أي جهاز
  const tries = [
    { video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
    { video: { facingMode: facing }, audio: false },
    { video: true, audio: false }
  ];
  let err = null;
  for (const c of tries) {
    try { return await navigator.mediaDevices.getUserMedia(c); }
    catch (e) { err = e; if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) break; }
  }
  throw err || new Error('no camera');
}
function liveCamera(title, stampLines, facing = 'environment') {
  return new Promise((resolve) => {
    const ov = $('#overlay');
    ov.innerHTML = `<video autoplay playsinline muted></video><div class="camtop">📷 ${esc(title)}</div>
      <div class="camwait" id="camwait">جاري فتح الكاميرا…</div>
      <div class="camui"><div class="muted" style="color:#ddd">التصوير مباشر فقط — الاستيراد من المعرض ممنوع</div>
      <button class="shut" id="shut" disabled></button><button class="btn sec sm" id="camx" style="margin-top:8px">إلغاء</button></div>`;
    ov.style.display = 'block';
    const v = ov.querySelector('video');
    let closed = false;
    const close = r => { if (closed) return; closed = true; if (camStream) camStream.getTracks().forEach(t => t.stop()); camStream = null; ov.style.display = 'none'; ov.innerHTML = ''; resolve(r); };
    $('#camx').onclick = () => close(null);
    const fixP = getFix(); // الموقع يُقرأ بالتوازي ولا يؤخر فتح الكاميرا
    const start = async () => {
      const w = $('#camwait'); if (w) w.textContent = 'جاري فتح الكاميرا…';
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('unsupported');
        camStream = await openCamStream(facing);
        if (closed) { camStream.getTracks().forEach(t => t.stop()); camStream = null; return; }
        v.srcObject = camStream;
        try { await v.play(); } catch (e) {}
        const ww = $('#camwait'); if (ww) ww.remove();
        $('#shut').disabled = false;
      } catch (e) {
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        const ww = $('#camwait'); if (!ww) return;
        ww.innerHTML = `<div style="margin-bottom:12px">${denied ? 'صلاحية الكاميرا غير مفعّلة للتطبيق' : 'تعذّر فتح الكاميرا'}</div>
          <button class="btn sm" id="camretry">إعادة المحاولة</button>${A ? ' <button class="btn sec sm" id="camset">فتح الإعدادات</button>' : ''}
          ${denied && A ? '<div class="muted" style="color:#ddd;margin-top:10px">الإعدادات ← الأذونات ← الكاميرا ← السماح</div>' : ''}`;
        $('#camretry').onclick = start;
        if ($('#camset')) $('#camset').onclick = () => A.openSettings();
      }
    };
    start();
    $('#shut').onclick = async () => {
      if (!v.videoWidth) return;
      $('#shut').disabled = true;
      const fix = await Promise.race([fixP, new Promise(r => setTimeout(() => r(GPS && Date.now() - GPS.t < 60000 ? GPS : null), 2500))]);
      const w = v.videoWidth, h = v.videoHeight, sc = Math.min(1, 1600 / Math.max(w, h));
      const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
      const g = c.getContext('2d'); g.drawImage(v, 0, 0, c.width, c.height);
      const lines = [fmtDT(Date.now()), fix ? `GPS: ${fix.lat.toFixed(6)}, ${fix.lng.toFixed(6)} (±${Math.round(fix.acc)}م)` : 'GPS: غير متوفر', ...stampLines];
      const fs = Math.max(16, Math.round(c.width / 45)), bh = (lines.length + .6) * fs * 1.35;
      g.fillStyle = 'rgba(11,23,48,.72)'; g.fillRect(0, c.height - bh, c.width, bh);
      g.fillStyle = '#C9A45C'; g.fillRect(0, c.height - bh, c.width, 3);
      g.font = `bold ${fs}px Tahoma, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'right'; g.direction = 'rtl';
      lines.forEach((l, i) => g.fillText(l, c.width - fs * .6, c.height - bh + fs * 1.35 * (i + 1)));
      const data = c.toDataURL('image/jpeg', .72);
      close({ data, gps: fix, at: Date.now() });
    };
  });
}
async function storePhoto(p, kind, ref) { const id = 'p_' + uid(); await photoSet(id, p.data); if (CLOUD) { pendingPhotos.push(id); await kvSet('pendingPhotos', pendingPhotos); } if (kind) r2Queue(id, kind, ref); return id; }
// ═══ التخزين السحابي: صور الجرد والتسليم والصيانة تُرفع إلى Cloudflare R2، وتُنسخ كل ليلة إلى Google Drive ═══
const R2_UP = 'https://alrusais-r2-upload.alrusais.workers.dev/upload';
let R2Q = null, r2Busy = false;
async function r2Queue(id, kind, ref) {
  if (!R2Q) R2Q = (await kvGet('r2Queue')) || [];
  R2Q.push({ id, kind, ref: String(ref || '').slice(0, 60) }); await kvSet('r2Queue', R2Q); r2Flush();
}
async function r2Flush() {
  if (r2Busy || !navigator.onLine || !SESSION || !SESSION.token) return;
  if (!R2Q) R2Q = (await kvGet('r2Queue')) || [];
  if (!R2Q.length) return;
  r2Busy = true;
  try {
    for (const q of R2Q.slice()) {
      const data = await photoGetLocal(q.id);
      if (data) {
        const blob = await (await fetch(data)).blob();
        const r = await fetch(`${R2_UP}?kind=${encodeURIComponent(q.kind)}&ref=${encodeURIComponent(q.ref || 'general')}&id=${encodeURIComponent(q.id)}`,
          { method: 'POST', headers: { 'X-App-Token': SESSION.token, 'Content-Type': blob.type || 'image/jpeg' }, body: blob }).catch(() => null);
        if (!r || !r.ok) { if (r && (r.status === 413 || r.status === 415)) {} else break; }
      }
      R2Q = R2Q.filter(x => x.id !== q.id); await kvSet('r2Queue', R2Q);
    }
  } finally { r2Busy = false; }
}
window.addEventListener('online', () => r2Flush());

/* ================= الجلسة والتنقل ================= */
let ME = null, TENANT = null, stack = [], vaultOpen = false;
const view = (fn, ...a) => { document.querySelectorAll('.modal').forEach(m => m.remove()); stack.push([fn, a]); Promise.resolve(fn(...a)).then(renderHeaderSync); window.scrollTo(0, 0); };
window.appBack = () => {
  if ($('#overlay').style.display === 'block') { $('#camx') && $('#camx').click(); return true; }
  if ($('#mapov').classList.contains('on')) { $('#mpx').click(); return true; }
  const m = document.querySelector('.modal'); if (m) { m.remove(); return true; }
  if (stack.length > 1) { stack.pop(); const [fn, a] = stack[stack.length - 1]; leaveVault(); Promise.resolve(fn(...a)).then(renderHeaderSync); return true; }
  return false;
};
function leaveVault() { if (vaultOpen) { vaultOpen = false; A && A.setSecure(false); } }
const user = id => S.users.find(u => u.id === id) || { name: '—' };
const bld = id => S.buildings.find(b => b.id === id) || { name: '—' };
const unit = id => S.units.find(u => u.id === id);
const unitLabel = u => u ? `${bld(u.bId).name} — ${/^\d/.test(String(u.no)) ? 'شقة ' : ''}${u.no}` : '—';

function hdr(title, back = true) {
  const n = window.notifUnread ? notifUnread() : notifications().filter(x => !S.notifRead.includes(x.k)).length, staff = typeof isStaffUI === 'function' && isStaffUI();
  const lead = back && stack.length > 1 ? `<button class="ib gh bk" onclick="appBack()" aria-label="رجوع">${ic('back')}</button>` : staff ? `<button class="ib gh" onclick="openDrawer()" aria-label="القائمة">${HI.menu}</button>` : LOGO('hlogo');
  return `<div class="hdr"><div class="hdr-r">${lead}<b class="hdr-t">${esc(title || 'شركة منصور عبدالمحسن الرصيص العقارية')}</b></div>
    <div class="hdr-l">${ME && !['tech', 'marketing'].includes(ME.role) ? `<button class="ib gh hsync" id="sync" onclick="syncNow()" aria-label="المزامنة"></button>${typeof acctOk === 'function' && acctOk() ? `<button class="ib gh" onclick="view(acctHub)" aria-label="المحاسبة">🧾${window.acctBadge && acctBadge() ? `<span class="badge">${acctBadge() > 9 ? '9+' : acctBadge()}</span>` : ''}</button>` : ''}<button class="ib gh" onclick="showNotifs()" aria-label="التنبيهات">${HI.bell}${n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''}</button>` : ''}
    ${staff ? '' : `<button class="ib gh" onclick="langSheet()" aria-label="اللغة">🌐</button><button class="ib gh" onclick="logout()" aria-label="خروج">${ic('logout')}</button>`}</div></div>`;
}
function renderHeaderSync() {
  try { renderBnav(); } catch (e) {}
  try { wmRefresh(); } catch (e) {}
  try { const tp = stack[stack.length - 1]; if (tourSpeaking && !(tp && tp[0] && tp[0].name === 'tourView')) tourStop(); } catch (e) {}
  const b = $('#sync'); if (!b) return;
  const n = diffCount();
  if (!navigator.onLine) b.innerHTML = `${ic('offline')}<small>${n}</small>`;
  else if (syncing) b.innerHTML = `${ic('cloud')}<small>…</small>`;
  else b.innerHTML = n ? `${ic('cloud')}<small>${n}</small>` : ic('cloudOk');
  b.classList.toggle('idle', navigator.onLine && !syncing && !n); // يختفي مؤشر المزامنة حين يكون كل شيء مرفوعاً
}
window.syncNow = async () => {
  if (!CLOUD || !SESSION) return toast('البيانات محفوظة على الجهاز');
  if (!navigator.onLine) return toast(`أوفلاين — ${diffCount()} تعديل محفوظ على الجهاز، يُرفع تلقائياً عند عودة الاتصال`);
  toast('جاري المزامنة…');
  const ok = await sync(true);
  if (ok) { toast('تمت المزامنة مع الخادم ✅'); const top = stack[stack.length - 1]; if (top) top[0](...top[1]); }
};
window.addEventListener('online', () => { renderHeaderSync(); sync(); }); window.addEventListener('offline', renderHeaderSync);
window.logout = async () => {
  leaveVault();
  // تعديلات لم تُرفع بعد؟ نرفعها أولاً حتى لا تضيع، وإلا يكون الخروج فورياً
  if (CLOUD && SESSION && navigator.onLine && diffCount() > 0) { toast('جاري رفع آخر التعديلات…'); try { await Promise.race([sync(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {} }
  ME = null; TENANT = null; SESSION = null; stack = [];
  view(loginScreen);
  kvSet('session', null);
};

/* ================= الدخول ================= */
function loginScreen(tab = 'staff') {
  $('#app').innerHTML = `<div class="login"><div class="login-lang">${quickPrefs()}</div>${LOGO('blogo')}
  <h2 class="center lg-title">شركة منصور عبدالمحسن الرصيص العقارية</h2><p class="center lg-tag">رؤية عقارية متكاملة.. ترتقي بجودة السكن والاستثمار</p>
  <div class="tabs"><button class="btn ${tab === 'staff' ? '' : 'sec'} sm" onclick="loginTab('staff')">دخول الموظفين</button><button class="btn ${tab === 'tenant' ? '' : 'sec'} sm" onclick="loginTab('tenant')">بوابة المستأجر</button></div>
  ${tab === 'staff' ? `
    <form onsubmit="event.preventDefault();doLogin()" autocomplete="off">
    <label>اسم المستخدم</label><input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" enterkeyhint="next" onkeydown="if(event.key==='Enter'){event.preventDefault();$('#lp').focus()}">
    <label>الرمز السري (أحرف أو أرقام)</label><input id="lp" type="password" autocomplete="current-password" enterkeyhint="go">
    <button class="btn" id="lgo" type="submit">دخول</button></form>
    <p class="center lg-sup"><span>الرموز يصدرها المهندس عبدالرؤوف حسن</span> • <a class="lg-ph" href="tel:0570879281" dir="ltr">0570879281</a><a class="lg-wa" href="https://wa.me/966570879281" aria-label="واتساب">واتساب</a></p>
    <p class="center lg-ver">الإصدار ${APP_VERSION.split(' ')[0]}</p>` : `
    <label>رقم عقد الإيجار</label><input id="tc">
    <label>رقم الجوال</label><input id="tp" inputmode="tel" placeholder="05xxxxxxxx">
    <button class="btn" onclick="${CLOUD ? 'tenantCloud()' : 'tenantOtp()'}">${CLOUD ? 'دخول' : 'إرسال رمز التحقق'}</button><div id="otpbox"></div>
    <button class="tg-open" onclick="view(tourView)">🎬 شاهد شرح بوابة المستأجر بالصوت</button>`}
  </div>`;
}
window.loginTab = t => { stack = []; view(loginScreen, t); };
function loginBusy(on) { const b = document.getElementById('lgo'); if (!b) return; b.disabled = on; b.classList.toggle('busy', on); b.innerHTML = on ? '<span class="spin"></span> جاري الدخول…' : 'دخول'; }
async function enterApp() {
  stack = [];
  if (ME.mustChange) return firstChange(ME);
  goLanding(ME);
  setTimeout(pushAlerts, 800);
}
async function cloudLogin(un, pw) {
  const key = un.toLowerCase();
  const offline = (await kvGet('offlineCreds')) || {};
  const c = offline[key], local = c && c.h === await sha(key + ':' + pw) && S.users.find(u => u.id === c.uid);
  if (local) {
    // دخول فوري: الرمز مطابق لما حُفظ على هذا الجهاز — التحقق من الخادم والمزامنة يجريان في الخلفية
    SESSION = { token: c.token, uid: c.uid, kind: 'staff' }; kvSet('session', SESSION);
    ME = local; secFresh(); enterApp();
    if (navigator.onLine) bgRelogin(un, pw, key);
    return;
  }
  if (!navigator.onLine) return toast('لا يوجد اتصال — الدخول دون إنترنت متاح فقط لمن دخل سابقاً على هذا الجهاز');
  loginBusy(true);
  let r = null;
  try { r = await api('login', { user: un, pin: pw, deviceId: devId(), device: devInfo() }); } catch (e) { r = null; }
  loginBusy(false);
  if (!r) return toast('تعذّر الاتصال بالخادم — حاول مرة أخرى');
  if (!r.ok) return r.pendingDevice ? modal(`<h2>📱 جهاز جديد</h2><p>${esc(r.error)}</p><p class="muted">لحماية بيانات الشركة، كل حساب مربوط بجهاز واحد. بعد موافقة المهندس عبدالرؤوف ادخل من جديد.</p>`) : toast(r.error || 'بيانات الدخول غير صحيحة');
  secFresh();
  SESSION = { token: r.token, uid: r.me.id, kind: 'staff' }; kvSet('session', SESSION);
  offline[key] = { h: await sha(key + ':' + pw), uid: r.me.id, token: r.token }; kvSet('offlineCreds', offline);
  const i = S.users.findIndex(u => u.id === r.me.id); if (i < 0) S.users.push(r.me); else S.users[i] = Object.assign({}, S.users[i], r.me);
  ME = S.users.find(u => u.id === r.me.id);
  enterApp();
  if (!ME.mustChange) refreshAfterSync(); // أول دخول: المزامنة بعد اختيار الرمز الجديد
}
// تحقق الخادم في الخلفية: يجدّد الجلسة، أو يُخرج المستخدم إذا تغيّر رمزه أو أُوقف حسابه
async function bgRelogin(un, pw, key) {
  let r = null;
  try { r = await api('login', { user: un, pin: pw, deviceId: devId(), device: devInfo() }); } catch (e) { r = null; }
  if (!r) return refreshAfterSync();
  if (!r.ok) {
    if (r.pendingDevice || /غير صحيح|موقوف|معطل|غير مسموح|جهاز جديد/.test(r.error || '')) {
      const off = (await kvGet('offlineCreds')) || {}; delete off[key]; kvSet('offlineCreds', off);
      toast(r.error || 'بيانات الدخول لم تعد صحيحة'); ME = null; SESSION = null; kvSet('session', null); stack = []; return view(loginScreen);
    }
    return;
  }
  SESSION = { token: r.token, uid: r.me.id, kind: 'staff' }; kvSet('session', SESSION);
  const off = (await kvGet('offlineCreds')) || {}; if (off[key]) { off[key].token = r.token; kvSet('offlineCreds', off); }
  refreshAfterSync();
}
// مزامنة في الخلفية ثم تحديث الشاشة الحالية بهدوء
async function refreshAfterSync() {
  const who = ME && ME.id;
  const ok = await sync(true).catch(() => false);
  const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!ok || !ME || ME.id !== who || busy || stack.length > (stack[0] && stack[0][0] === home && stack.length === 2 && window._landed ? 2 : 1) || document.querySelector('.modal') || $('#overlay').style.display === 'block') return;
  ME = S.users.find(u => u.id === who) || ME;
  const top = stack[stack.length - 1]; if (top) top[0](...top[1]);
}
window.doLogin = async () => {
  if (CLOUD) {
    const un = $('#lu').value.trim(), pw = $('#lp').value.trim();
    if (!un || !pw) return toast('أدخل اسم المستخدم والرمز');
    return cloudLogin(un, pw);
  }
  const lp = $('#lp').value.trim();
  const u = lp && S.users.find(x => x.user === $('#lu').value.trim() && x.pin && x.pin === lp);
  if (!u) return toast('بيانات الدخول غير صحيحة');
  ME = u; stack = [];
  if (u.mustChange) return firstChange(u);
  view(u.role === 'tech' ? techHome : home);
  setTimeout(pushAlerts, 800);
};
function firstChange(u) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="sheet"><h2>${ic('vault')} مرحباً ${esc(u.name)}</h2>
    <p class="muted">هذا أول دخول لك. اختر رمزاً سرياً خاصاً بك بدل الرمز المؤقت.</p>
    <label>الرمز السري الجديد (6 خانات على الأقل)</label><input id="np1" type="password">
    <label>تأكيد الرمز السري</label><input id="np2" type="password">
    ${u.vault ? `<label>رمز الخزنة (2FA) — 4 خانات على الأقل (أحرف أو أرقام) ومختلف عن الرمز السري</label><input id="nvp" type="password">` : ''}
    <button class="btn" id="npsave">حفظ والدخول</button></div>`;
  document.body.appendChild(m);
  m.querySelector('#npsave').onclick = async () => {
    const a = m.querySelector('#np1').value, b = m.querySelector('#np2').value, v = u.vault ? m.querySelector('#nvp').value.trim() : '';
    if (a.length < 6) return toast('الرمز السري 6 خانات على الأقل');
    if (a === '1234' || a !== b) return toast('الرمزان غير متطابقين أو الرمز ضعيف');
    if (u.vault && (v.length < 4 || v === a)) return toast('رمز الخزنة 4 خانات على الأقل ومختلف عن الرمز السري');
    if (CLOUD) {
      if (!navigator.onLine) return toast('تغيير الرموز يحتاج اتصالاً بالإنترنت');
      toast('جاري الحفظ…');
      const r = await api('setCreds', { userId: u.id, pin: a, vaultPin: v });
      if (!r || !r.ok) return toast((r && r.error) || 'تعذّر الحفظ — حاول مرة أخرى');
      u.mustChange = false;
      const offline = (await kvGet('offlineCreds')) || {}, key = String(u.user).toLowerCase();
      offline[key] = { h: await sha(key + ':' + a), uid: u.id, token: SESSION.token }; await kvSet('offlineCreds', offline);
      SNAP['users|' + u.id] = JSON.stringify(cleanRec('users', u)); await kvSet('snap', SNAP); await kvSet('state', S);
      m.remove(); toast('تم حفظ رموزك ✅'); enterApp(); return refreshAfterSync();
    }
    u.pin = a; if (u.vault) u.vaultPin = v; u.mustChange = false;
    await save(); m.remove(); toast('تم حفظ رموزك'); goLanding(u);
  };
}
window.tenantCloud = async () => {
  const no = $('#tc').value.trim(), ph = $('#tp').value.trim();
  if (!no || ph.replace(/\D/g, '').length < 9) return toast('أدخل رقم العقد ورقم الجوال');
  if (!navigator.onLine) return toast('بوابة المستأجر تحتاج اتصالاً بالإنترنت');
  toast('جاري الدخول…');
  let r = null; try { r = await api('tenantLogin', { contractNo: no, phone: ph }); } catch (e) {}
  if (!r || !r.ok) return toast((r && r.error) || 'تعذّر الاتصال بالخادم');
  SESSION = { token: r.token, kind: 'tenant', contractId: r.contract.id }; await kvSet('session', SESSION);
  if (!S.contracts.some(c => c.id === r.contract.id)) S.contracts.push(r.contract);
  await sync(true);
  TENANT = S.contracts.find(c => c.id === r.contract.id) || r.contract;
  stack = []; view(tenantHome);
};
let OTP = null;
window.tenantOtp = () => {
  const c = S.contracts.find(x => x.no === $('#tc').value.trim() && x.phone.replace(/\D/g, '').endsWith($('#tp').value.replace(/\D/g, '').slice(-9)) && $('#tp').value.replace(/\D/g, '').length >= 9);
  if (!c) return toast('لا يوجد عقد مطابق لرقم العقد والجوال');
  OTP = { code: String(Math.floor(1000 + Math.random() * 9000)), c, t: Date.now() };
  // ملاحظة: إرسال الرمز فعلياً عبر واتساب/SMS يحتاج خدمة مراسلة مربوطة بالخادم.
  $('#otpbox').innerHTML = `<div class="card"><div class="muted">وضع تجريبي (بدون خادم رسائل): رمز التحقق هو <b style="color:var(--gold)">${OTP.code}</b></div>
    <label>رمز التحقق OTP</label><input id="otp" inputmode="numeric"><button class="btn" onclick="tenantLogin()">تأكيد</button></div>`;
};
window.tenantLogin = () => {
  if (!OTP || $('#otp').value.trim() !== OTP.code || Date.now() - OTP.t > 300000) return toast('رمز غير صحيح أو منتهي');
  TENANT = OTP.c; OTP = null; stack = []; view(tenantHome);
};

/* ================= الإشعارات الذكية ================= */
function notifications() {
  const out = [], now = Date.now(), D = 864e5;
  S.contracts.forEach(c => (c.receiptNotes || []).forEach(n => out.push({ k: 'rn' + n.id, t: 'ملاحظة استلام من المستأجر', b: `${unitLabel(unit(c.unitId))} — ${c.tenant}: ${n.text.slice(0, 60)}` })));
  (S.handovers || []).forEach(h => { const c = S.contracts.find(x => x.id === h.contractId) || {};
    if (h.status === 'disputed') out.push({ k: 'hd' + h.id + (h.disputes || []).length, t: '⚠ اعتراض على محضر ' + (h.mode === 'in' ? 'تسليم' : 'إخلاء'), b: `${unitLabel(unit(h.unitId))} — ${c.tenant || ''}: ${((h.disputes || []).slice(-1)[0] || {}).note || ''}`.slice(0, 120), go: `view(hoView,'${h.id}')` });
    if (h.status === 'signed') out.push({ k: 'hs' + h.id, t: '✔ وقّع المستأجر محضر ' + (h.mode === 'in' ? 'التسليم' : 'الإخلاء'), b: `${unitLabel(unit(h.unitId))} — ${c.tenant || ''}${h.mode === 'out' ? ' — التلفيات ' + money(h.total) : ''}`, go: `view(hoView,'${h.id}')` }); });
  S.tickets.filter(t => t.priority === 'urgent' && t.status !== 'closed').forEach(t => out.push({ k: 'ur' + t.id, t: '🚨 بلاغ صيانة طارئ', b: `${unitLabel(unit(t.unitId))} — ${t.title.slice(0, 60)}` }));
  S.contracts.forEach(c => { const left = (new Date(c.end) - now) / D; if (left <= 60) out.push({ k: 'c' + c.id + c.end + (left < 0 ? 'x' : left <= 7 ? '7' : left <= 30 ? '30' : '60'), t: left < 0 ? 'عقد منتهي' : `عقد ينتهي خلال ${left <= 7 ? 7 : left <= 30 ? 30 : 60} يوماً`, b: `${unitLabel(unit(c.unitId))} — ${c.tenant} — ينتهي ${fmtD(c.end)}` }); });
  S.units.filter(u => u.status === 'vacant_check').forEach(u => { if (!u.lastCheck || now - u.lastCheck > 7 * D) out.push({ k: 'u' + u.id + (u.lastCheck || 0), t: 'تأخر مطابقة شقة شاغرة', b: unitLabel(u) }); });
  S.tickets.filter(t => t.status === 'closed' && now - t.closedAt < 7 * D).forEach(t => out.push({ k: 't' + t.id, t: 'اكتملت أعمال صيانة', b: `${unitLabel(unit(t.unitId))} — ${t.title}` }));
  S.inspections.filter(i => i.status === 'pending').forEach(i => out.push({ k: 'i' + i.id, t: 'مطابقة بانتظار الاعتماد', b: `${unitLabel(unit(i.unitId))} — ${user(i.by).name}` }));
  if (ME && isApprover(ME)) (S.attRequests || []).filter(r => r.status === 'pending' && canDecide(r)).forEach(r => out.push({ k: 'rq' + r.id + (r.step || 0), t: 'طلب بانتظار اعتمادك', b: `${user(r.userId).name || ''} — ${REQ_AR[r.kind] || r.kind} (${r.date})`, go: `view(hrCenter,'approvals')` }));
  if (ME && ME.keyMaster) S.users.filter(u => u.pendingDevice && !u.disabled).forEach(u => out.push({ k: 'pd' + u.id + u.pendingDevice.at, t: '📱 طلب دخول من جهاز جديد', b: `${u.name} — ${u.pendingDevice.info || ''}`, go: "view(secCenter,'dev')" }));
  if (ME && isGM(ME)) { const lb = +(localStorage.getItem('rs_lastbk') || 0); if (now - lb > 7 * D) out.push({ k: 'bk' + Math.floor(now / (7 * D)), t: '💾 حان موعد النسخة الاحتياطية الأسبوعية', b: lb ? `آخر نسخة مشفّرة منذ ${Math.floor((now - lb) / D)} يوماً` : 'لم تُؤخذ نسخة مشفّرة خارجية بعد', go: "view(secCenter,'bk')" }); }
  if (ME && (ME.keyMaster || ME.payroll)) docAlerts().forEach(a => out.push({ k: 'doc' + a.userId + a.key + a.date, t: `تنبيه انتهاء ${a.doc}`, b: `${a.name} — ${a.days < 0 ? 'منتهية' : 'باقي ' + a.days + ' يوم'} (${a.date})`, go: `view(hrCenter,'people')` }));
  if (ME && ME.attManager) (S.attReports || []).filter(r => now - (r.createdAt || 0) < 3 * D).forEach(r => out.push({ k: 'ar' + r.id, t: repTitle(r), b: repSummary(r), go: `openAttCenter('${r.id}')` }));
  try { if (typeof dqNotifs === 'function') out.push(...dqNotifs()); } catch (e) {}
  return out;
}
function attAlerts() {
  if (!ME || !ME.attManager) return;
  S.attNotified = S.attNotified || [];
  (S.attReports || []).filter(r => !S.attNotified.includes(r.id)).forEach(r => {
    if (A && Date.now() - (r.createdAt || 0) < 864e5) A.notify(repTitle(r), repSummary(r));
    S.attNotified.push(r.id);
  });
  (S.attRequests || []).filter(r => r.status === 'pending' && !S.attNotified.includes(r.id)).forEach(r => {
    if (A) A.notify('طلب جديد بانتظار اعتمادك', `${user(r.userId).name || ''} — ${REQ_AR[r.kind] || r.kind} (${r.date})`);
    S.attNotified.push(r.id);
  });
  if (S.attNotified.length > 300) S.attNotified = S.attNotified.slice(-300);
}
function pushAlerts() {
  if (!A || !ME || ['tech', 'marketing'].includes(ME.role)) return;
  const fresh = notifications().filter(x => !S.notifRead.includes(x.k));
  if (fresh.length) A.notify('شركة منصور الرصيص', fresh.length === 1 ? `${fresh[0].t}: ${fresh[0].b}` : `لديك ${fresh.length} تنبيهات جديدة: ${fresh.slice(0, 3).map(x => x.t).join('، ')}`);
}
window.showNotifs = async () => {
  const n = notifications();
  modal(`<h2>${ic('bell')} الإشعارات</h2><div class="lst">${n.length ? n.map(x => `<div class="it" ${x.go ? `onclick="this.closest('.modal').remove();${x.go}" style="cursor:pointer"` : ''}><b style="color:${S.notifRead.includes(x.k) ? 'var(--mut)' : 'var(--gold2)'}">${x.t}</b><div class="muted">${esc(x.b)}</div></div>`).join('') : '<p class="muted">لا توجد تنبيهات</p>'}</div>`);
  n.forEach(x => { if (!S.notifRead.includes(x.k)) S.notifRead.push(x.k); });
  await kvSet('state', S);
};
function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="sheet">${html}<button class="btn sec" onclick="this.closest('.modal').remove()">إغلاق</button></div>`; m.onclick = e => { if (e.target === m) m.remove(); }; document.body.appendChild(m); return m; }

/* ================= الواجهة الرئيسية ================= */
function home() { return homeV2(); }

function unitList(filter) {
  const list = S.units.filter(u => filter === 'all' || u.status === filter);
  const title = filter === 'all' ? 'كل الوحدات' : STATUS[filter];
  $('#app').innerHTML = hdr(title) + `<div class="wrap">${S.buildings.map(b => {
    const us = list.filter(u => u.bId === b.id); if (!us.length) return '';
    return `<h3>${esc(b.name)} <span class="muted">(${esc(b.district)}) · ${us.length}</span></h3><div class="units">${us.map(u => `<button class="u st-${u.status}" onclick="unitInfo('${u.id}')">${esc(u.no)}<small>${STATUS[u.status]}</small></button>`).join('')}</div>`;
  }).join('') || '<p class="muted">لا توجد وحدات</p>'}</div>`;
}
window.unitInfo = id => {
  const u = unit(id), c = S.contracts.find(x => x.unitId === id), ins = S.inspections.filter(i => i.unitId === id);
  const t = S.tickets.filter(x => x.unitId === id && x.status !== 'closed');
  modal(`<h2>${esc(unitLabel(u))}</h2><p><span class="pill st-${u.status}">${STATUS[u.status]}</span> · ${esc(u.type)}</p>
   <p class="muted">آخر مطابقة: ${u.lastCheck ? fmtDT(u.lastCheck) : 'لم تتم'}<br>عدد المطابقات: ${ins.length}<br>بلاغات مفتوحة: ${t.length}${c ? `<br>المستأجر: ${esc(c.tenant)} — ينتهي ${fmtD(c.end)}` : ''}</p>`);
};

function pendingList() {
  const L = S.inspections.filter(i => i.status === 'pending');
  $('#app').innerHTML = hdr('مطابقات بانتظار الاعتماد') + `<div class="wrap">${L.map(i => `<div class="card"><b>${esc(unitLabel(unit(i.unitId)))}</b>
    <div class="muted">${esc(user(i.by).name)} · ${fmtDT(i.at)} · النتيجة: ${STATUS[i.result]} · تلفيات: ${money(i.total)}</div>
    <div class="row" style="margin-top:8px"><button class="btn sm sec" onclick="view(reportView,'${i.id}')">التقرير</button>
    ${ME.vault ? `<button class="btn sm grn" onclick="approve('${i.id}',true)">اعتماد</button><button class="btn sm red" onclick="approve('${i.id}',false)">رفض</button>` : '<span class="muted">الاعتماد لأصحاب صلاحية الخزنة</span>'}</div></div>`).join('') || '<p class="muted">لا توجد مطابقات معلقة</p>'}</div>`;
}
window.approve = async (id, ok) => {
  if (!ME.vault) return;
  const i = S.inspections.find(x => x.id === id); i.status = ok ? 'approved' : 'rejected'; i.approvedBy = ME.id; i.approvedAt = Date.now();
  if (ok) {
    const u = unit(i.unitId); u.status = i.result; u.lastCheck = i.at;
    if (i.kind === 'moveout') u.afterPhotos = i.photos; else if (!u.beforePhotos) u.beforePhotos = i.photos;
    u.approvedPhotos = i.photos;
  }
  await save(); toast(ok ? 'تم الاعتماد' : 'تم الرفض'); pendingList();
};

/* ================= المسار الأول: المطابقة الميدانية ================= */
async function fieldStart() {
  $('#app').innerHTML = hdr('بدء مطابقة ميدانية') + `<div class="wrap"><p class="muted">جاري تحديد موقعك عبر GPS…</p></div>`;
  const fix = await getFix();
  const L = S.buildings.map(b => ({ b, d: fix && b.lat != null ? dist(fix, b) : null })).sort((x, y) => (x.d ?? 1e12) - (y.d ?? 1e12));
  $('#app').innerHTML = hdr('العمائر القريبة') + `<div class="wrap">
   ${fix ? `<p class="muted">موقعك: ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} (±${Math.round(fix.acc)}م)</p>` : `<div class="card bad">تعذر تحديد الموقع — فعّل GPS وصلاحية الموقع<button class="btn sec" onclick="Android&&Android.openSettings()">فتح الصلاحيات</button></div>`}
   ${L.map(({ b, d }) => `<div class="card"><div class="row"><div class="sp"><b>${esc(b.name)}</b><div class="muted">${esc(b.district)} · ${S.units.filter(u => u.bId === b.id).length} وحدة</div></div>
   <div>${d == null ? '' : d <= b.radius ? `<span class="ok">داخل النطاق</span>` : `<span class="muted">${d > 1000 ? (d / 1000).toFixed(1) + ' كم' : Math.round(d) + ' م'}</span>`}</div></div>
   <div class="row" style="margin-top:6px"><button class="btn sm" onclick="enterBuilding('${b.id}')">دخول العمارة</button>
   <a class="btn sm sec" style="text-decoration:none;text-align:center" href="https://maps.google.com/?q=${b.lat},${b.lng}">الخريطة</a></div></div>`).join('')}</div>`;
}
window.fieldStart = fieldStart;
window.enterBuilding = async id => {
  const b = bld(id);
  if (b.lat == null) return ME.role === 'admin' ? (toast('حدّد موقع العمارة أولاً'), pickBuilding(id)) : toast('موقع العمارة غير محدد — تواصل مع الإدارة');
  const fix = await getFix();
  if (!fix) return toast('لا يمكن التحقق من موقعك — فعّل GPS');
  const d = dist(fix, b);
  if (d > b.radius) return modal(`<h2 class="bad">⛔ مرفوض الدخول</h2><p>أنت خارج النطاق الجغرافي لـ ${esc(b.name)}.<br>المسافة: ${Math.round(d)} م — المسموح: ${b.radius} م.</p>${ME.role === 'admin' ? `<p class="muted">إن كان موقع العمارة المسجل غير دقيق، صححه من الإعدادات ← العمائر ← "موقعي الحالي".</p>` : ''}`);
  view(buildingTree, id);
};
function buildingTree(id) {
  const b = bld(id), us = S.units.filter(u => u.bId === id);
  $('#app').innerHTML = hdr(b.name) + `<div class="wrap"><div class="legend"><span><i class="st-rented"></i>مؤجرة</span><span><i class="st-vacant_ready"></i>شاغرة ومطابقة</span><span><i class="st-maint"></i>تحتاج مطابقة / صيانة</span></div>
  <h3>شجرة الوحدات</h3><div class="units">${us.map(u => `<button class="u st-${u.status}" onclick="view(inspectUnit,'${u.id}')">${esc(u.no)}<small>${STATUS[u.status]}</small></button>`).join('')}</div></div>`;
}
window.buildingTree = buildingTree;

let BDF = 'all';
function buildingDetails(id) {
  const b = bld(id), us = S.units.filter(u => u.bId === id).sort((x, y) => String(x.no).localeCompare(String(y.no), undefined, { numeric: true }));
  const cnt = k => us.filter(u => u.status === k).length;
  const cons = us.map(u => S.contracts.find(c => c.unitId === u.id));
  const rentedRent = us.reduce((t, u) => t + (u.status === 'rented' ? +u.rent || 0 : 0), 0);
  const totVal = us.reduce((t, u) => t + (+u.value || 0), 0);
  const occ = us.length ? Math.round(cnt('rented') * 100 / us.length) : 0;
  const openT = S.tickets.filter(t => us.some(u => u.id === t.unitId) && t.status !== 'closed').length;
  const shown = BDF === 'all' ? us : us.filter(u => u.status === BDF);
  const chip = (k, l, n) => `<button class="bd-chip ${BDF === k ? 'on' : ''}" onclick="BDF='${k}';buildingDetails('${id}')">${l} <b>${n}</b></button>`;
  const adm = ME.role === 'admin';
  $('#app').innerHTML = hdr(b.name) + `<div class="wrap">
  <div class="card bd-top">
    <div class="muted">${esc(b.district || 'الحي غير محدد')}${b.collector ? ' · المحصل: ' + esc(b.collector) : ''}</div>
    <div class="muted">${b.lat != null ? `الموقع: ${(+b.lat).toFixed(5)}, ${(+b.lng).toFixed(5)} · النطاق ${b.radius || 150} م` : '⚠ الموقع غير محدد'}</div>
    ${adm ? `<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><button class="btn sm" onclick="pickBuilding('${id}')">${ic('pin')} الموقع على الخريطة</button>${b.lat != null ? `<a class="btn sm sec" style="text-decoration:none" href="${gmapsUrl(b.lat, b.lng)}" target="_blank">جوجل</a>` : ''}<button class="btn sm sec" onclick="editB('${id}')">تعديل العمارة</button><button class="btn sm sec" onclick="addUnits('${id}')">+ وحدات</button></div>` : ''}
  </div>
  <div class="bd-stats">
    <div><b>${us.length}</b><span>الوحدات</span></div>
    <div><b>${occ}%</b><span>نسبة الإشغال</span></div>
    <div><b>${money(rentedRent)}</b><span>إيجار الوحدات المؤجرة سنوياً</span></div>
    <div><b>${openT}</b><span>بلاغات صيانة مفتوحة</span></div>
  </div>
  <div class="bd-chips">${chip('all', 'الكل', us.length)}${chip('rented', 'مؤجرة', cnt('rented'))}${chip('vacant_ready', 'شاغرة جاهزة', cnt('vacant_ready'))}${chip('vacant_check', 'تحتاج مطابقة', cnt('vacant_check'))}${chip('maint', 'صيانة', cnt('maint'))}</div>
  <h3>الوحدات (${shown.length})</h3>
  ${shown.map(u => {
    const c = S.contracts.find(x => x.unitId === u.id), ins = S.inspections.filter(i => i.unitId === u.id), t = S.tickets.filter(x => x.unitId === u.id && x.status !== 'closed');
    const left = c && c.end ? Math.ceil((new Date(c.end) - Date.now()) / 864e5) : null;
    return `<div class="card bd-u st-b-${u.status}">
      <div class="row"><b class="sp">${/^\d/.test(String(u.no)) ? 'شقة ' : ''}${esc(u.no)} <span class="muted">· ${esc(u.type || '')}</span></b><span class="pill st-${u.status}">${STATUS[u.status]}</span></div>
      <div class="bd-grid">
        <div><span>الإيجار السنوي</span><b>${u.rent ? money(u.rent) : '—'}</b></div>
        <div><span>القيمة التقديرية</span><b>${u.value ? money(u.value) : '—'}</b></div>
        <div><span>آخر مطابقة</span><b>${u.lastCheck ? fmtD(u.lastCheck) : 'لم تتم'}</b></div>
        <div><span>المطابقات / البلاغات</span><b>${ins.length} / ${t.length}</b></div>
      </div>
      ${c ? `<div class="bd-ten"><b>${esc(c.tenant)}</b> <span class="muted">عقد ${esc(c.no)}${c.ejarNo ? ' · إيجار ' + esc(c.ejarNo) : ''}</span>
        <div class="muted">ينتهي ${fmtD(c.end)}${left != null ? (left < 0 ? ' · <span class="bad">منتهٍ منذ ' + (-left) + ' يوم</span>' : left <= 60 ? ' · <span class="bad">يبقى ' + left + ' يوم</span>' : ' · يبقى ' + left + ' يوم') : ''} · ${c.approved || c.signed ? 'معتمد ✅' : 'غير معتمد'} · ${c.received || c.signed ? 'مُستلم ✅' : 'لم يُستلم'}</div>
        ${c.phone ? `<a class="btn sm sec" style="text-decoration:none;margin-top:6px" href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a>` : ''}</div>` : '<div class="muted" style="margin-top:6px">لا يوجد عقد على هذه الوحدة</div>'}
      <div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px">
        <button class="btn sm" onclick="view(inspectUnit,'${u.id}')">جرد ومطابقة</button>
        ${adm ? `<button class="btn sm sec" onclick="editU('${u.id}')">تعديل</button>${c ? `<button class="btn sm sec" onclick="editC('${c.id}')">العقد</button>` : `<button class="btn sm sec" onclick="editC()">+ عقد</button>`}` : ''}
      </div></div>`;
  }).join('') || '<p class="muted">لا توجد وحدات بهذه الحالة</p>'}
  </div>`;
}
window.buildingDetails = buildingDetails;

let DRAFT = null;
function inspectUnit(uidd) {
  const u = unit(uidd);
  if (!DRAFT || DRAFT.unitId !== uidd) DRAFT = { id: uid(), unitId: uidd, bId: u.bId, kind: 'check', photos: [], thumbs: [], items: S.custody.map(n => ({ name: n, state: 'ok', cost: 0 })), result: u.status === 'rented' ? 'rented' : 'vacant_ready', note: '' };
  const D = DRAFT, nxt = D.photos.length;
  const tot = D.items.reduce((s, x) => s + (x.state === 'ok' ? 0 : +x.cost || 0), 0);
  $('#app').innerHTML = hdr(unitLabel(u)) + `<div class="wrap">
  <label>نوع الجرد</label><select onchange="DRAFT.kind=this.value"><option value="check" ${D.kind === 'check' ? 'selected' : ''}>مطابقة دورية / استلام</option><option value="moveout" ${D.kind === 'moveout' ? 'selected' : ''}>إخلاء (حساب التلفيات)</option></select>
  <h3>الصور الإلزامية (${nxt}/6) — بالترتيب</h3>
  <div class="steps">${STEPS.map((s, i) => `<div class="step ${i === nxt ? 'next' : ''}" ${i === nxt ? `onclick="shoot()"` : ''}>${D.thumbs[i] ? `<img src="${D.thumbs[i]}">` : ''}<span class="lb">${i + 1}. ${s}${i === nxt ? '<br>📷 اضغط للتصوير' : ''}</span></div>`).join('')}</div>
  ${nxt > 0 ? `<button class="btn sec sm" style="margin-top:8px" onclick="retake()">إعادة آخر صورة</button>` : ''}
  <h3>بنود العهدة ${D.kind === 'moveout' ? '— حاسبة التلفيات' : ''}</h3>
  <div class="card"><table>${D.items.map((x, i) => `<tr><td>${esc(x.name)}</td><td style="width:120px"><select onchange="setItem(${i},this.value)">
   <option value="ok" ${x.state === 'ok' ? 'selected' : ''}>سليم</option><option value="damaged" ${x.state === 'damaged' ? 'selected' : ''}>تالف</option><option value="missing" ${x.state === 'missing' ? 'selected' : ''}>مفقود</option></select></td>
   <td style="width:90px">${x.state === 'ok' ? '' : `<input type="number" value="${x.cost}" onchange="DRAFT.items[${i}].cost=+this.value;inspectUnit('${uidd}')">`}</td></tr>`).join('')}</table>
   <div class="row" style="margin-top:8px"><b class="sp">إجمالي التلفيات المقدرة</b><b style="color:var(--gold)">${money(tot)}</b></div></div>
  <label>نتيجة المطابقة</label><select onchange="DRAFT.result=this.value">${Object.keys(STATUS).map(k => `<option value="${k}" ${D.result === k ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}</select>
  <label>ملاحظات</label><textarea rows="2" onchange="DRAFT.note=this.value">${esc(D.note)}</textarea>
  <button class="btn" ${nxt < 6 ? 'disabled' : ''} onclick="submitInspection()">${nxt < 6 ? `أكمل الصور الإلزامية (${6 - nxt} متبقية)` : 'حفظ ورفع للاعتماد'}</button></div>`;
}
window.inspectUnit = inspectUnit;
window.setItem = (i, v) => { const x = DRAFT.items[i]; x.state = v; x.cost = v === 'ok' ? 0 : (S.prices[x.name] || 0); inspectUnit(DRAFT.unitId); };
window.shoot = async () => {
  const D = DRAFT, u = unit(D.unitId), i = D.photos.length;
  const p = await liveCamera(`${i + 1}/6 — ${STEPS[i]}`, [`${bld(u.bId).name} — شقة ${u.no} — ${STEPS[i]}`, `الفاحص: ${ME.name}`]);
  if (!p) return;
  D.photos.push(await storePhoto(p, 'handover', `${bld(u.bId).name}-${u.no}`)); D.thumbs.push(p.data); D.gps = D.gps || p.gps;
  inspectUnit(D.unitId);
};
window.retake = () => { DRAFT.photos.pop(); DRAFT.thumbs.pop(); inspectUnit(DRAFT.unitId); };
window.submitInspection = async () => {
  const D = DRAFT; if (D.photos.length < 6) return;
  const rec = { id: D.id, unitId: D.unitId, bId: D.bId, kind: D.kind, by: ME.id, at: Date.now(), photos: D.photos, items: D.items.filter(x => x.state !== 'ok'), total: D.items.reduce((s, x) => s + (x.state === 'ok' ? 0 : +x.cost || 0), 0), result: D.result, note: D.note, gps: D.gps, status: 'pending' };
  S.inspections.push(rec); unit(D.unitId).lastCheck = rec.at; DRAFT = null;
  await save(); toast('تم الحفظ — بانتظار الاعتماد');
  stack.pop(); view(reportView, rec.id);
};

async function reportView(id) {
  const i = S.inspections.find(x => x.id === id), u = unit(i.unitId), c = S.contracts.find(x => x.unitId === i.unitId);
  $('#app').innerHTML = hdr('تقرير الجرد') + `<div class="wrap"><div class="card">
   ${docHead(i.kind === 'moveout' ? 'تقرير إخلاء وتلفيات' : 'تقرير جرد ومطابقة', fmtD(i.at), c && c.ejarNo)}
   <h2>تقرير ${i.kind === 'moveout' ? 'إخلاء وتلفيات' : 'جرد ومطابقة'}</h2>
   <div class="muted">${esc(unitLabel(u))} · ${fmtDT(i.at)} · الفاحص: ${esc(user(i.by).name)}${i.gps ? ` · GPS ${i.gps.lat.toFixed(5)}, ${i.gps.lng.toFixed(5)}` : ''}</div>
   ${c ? `<div class="muted">المستأجر: ${esc(c.tenant)} · عقد ${esc(c.no)} · التأمين: ${money(c.deposit)}</div>` : ''}
   <div>الحالة: ${i.status === 'pending' ? 'بانتظار الاعتماد' : i.status === 'approved' ? 'معتمد' : 'مرفوض'} · النتيجة: ${STATUS[i.result]}</div>
   <h3>التلفيات والمفقودات</h3>${i.items.length ? `<table>${i.items.map(x => `<tr><td>${esc(x.name)}</td><td>${x.state === 'missing' ? 'مفقود' : 'تالف'}</td><td>${money(x.cost)}</td></tr>`).join('')}<tr><th colspan="2">الإجمالي</th><th>${money(i.total)}</th></tr>
   ${c && i.kind === 'moveout' ? `<tr><td colspan="2">المتبقي من التأمين بعد الخصم</td><td>${money((c.deposit || 0) - i.total)}</td></tr>` : ''}</table>` : '<p class="muted">لا توجد تلفيات</p>'}
   ${i.note ? `<p>ملاحظات: ${esc(i.note)}</p>` : ''}
   <h3>الصور المختومة</h3><div class="steps" id="rph"></div></div>
   <button class="btn" onclick="Android?Android.printPdf('تقرير-${esc(u.no)}'):print()">تصدير PDF / طباعة</button></div>`;
  const box = $('#rph');
  for (let k = 0; k < i.photos.length; k++) { const d = await photoGet(i.photos[k]); box.insertAdjacentHTML('beforeend', `<div class="step"><img src="${d || ''}"><span class="lb">${STEPS[k] || ''}</span></div>`); }
}
window.reportView = reportView;

/* ================= المسار الثاني: الخزنة ================= */
window.openVault = () => {
  if (!ME.vault) return modal(`<h2>${ic('vault')} الخزنة مقفلة</h2><p>الخزنة متاحة فقط للأشخاص الثلاثة المصرح لهم.</p>`);
  const dev = devId();
  if (ME.deviceId && ME.deviceId !== dev && !ME.keyMaster) return modal(`<h2 class="bad">⛔ جهاز غير معتمد</h2><p>حسابك مربوط بجهاز آخر. يمكن للمدير إعادة ربط الجهاز من الإعدادات.</p>`);
  const step2 = () => {
    const m = modal(`<h2>${ic('vault')} التحقق الثنائي (2FA)</h2><label>رمز الخزنة</label><input id="vp" type="password"><button class="btn" id="vgo">فتح الخزنة</button>`);
    m.querySelector('#vgo').onclick = async () => {
      const vp = m.querySelector('#vp').value;
      if (CLOUD) {
        const vkey = 'vault_' + ME.id, cached = await kvGet('vaultCreds') || {};
        if (navigator.onLine) {
          toast('جاري التحقق…');
          let r = null; try { r = await api('verifyVault', { vaultPin: vp }); } catch (e) {}
          if (r && !r.ok) return toast(r.error || 'رمز الخزنة غير صحيح');
          if (r && r.ok) {
            cached[vkey] = await sha(ME.id + ':' + vp); await kvSet('vaultCreds', cached);
            if (!ME.deviceId) {
              const b = await api('bindDevice', { deviceId: dev });
              if (!b || !b.ok) return toast((b && b.error) || 'تعذّر ربط الجهاز');
              Object.assign(ME, b.user); SNAP['users|' + ME.id] = JSON.stringify(cleanRec('users', ME)); await kvSet('snap', SNAP); await kvSet('state', S);
              toast('تم ربط حسابك بهذا الجهاز');
            }
            m.remove(); return view(vault);
          }
        }
        if (cached[vkey] && cached[vkey] === await sha(ME.id + ':' + vp)) { m.remove(); return view(vault); }
        return toast(navigator.onLine ? 'تعذّر الاتصال بالخادم' : 'فتح الخزنة أوفلاين متاح بعد أول فتح ناجح على هذا الجهاز');
      }
      if (vp !== ME.vaultPin) return toast('رمز الخزنة غير صحيح');
      m.remove(); if (!ME.deviceId) { ME.deviceId = dev; await save(); toast('تم ربط حسابك بهذا الجهاز'); }
      view(vault);
    };
  };
  if (A && A.biometricAvailable()) { window.onBiometricResult = (ok, msg) => ok ? step2() : toast(msg || 'فشل التحقق بالبصمة'); A.authenticate('تحقق بالبصمة'); }
  else if (A) toast('سجّل بصمة في إعدادات الجوال أولاً');
  else step2(); // للمعاينة في المتصفح فقط
};
function vault(tab = 'assets') {
  vaultOpen = true; A && A.setSecure(true);
  const T = (k, l) => `<button class="btn sm ${tab === k ? '' : 'sec'}" onclick="vaultTab('${k}')">${l}</button>`;
  let body = '';
  if (tab === 'assets') {
    const tv = S.units.reduce((s, u) => s + (+u.value || 0), 0), tr = S.units.filter(u => u.status === 'rented').reduce((s, u) => s + (+u.rent || 0), 0);
    body = `<div class="kpis"><div class="kpi"><div class="n" style="font-size:18px">${money(tv)}</div><div class="l">القيمة التقديرية للأصول</div></div><div class="kpi"><div class="n" style="font-size:18px">${money(tr)}</div><div class="l">الإيجار السنوي للمؤجر</div></div></div>
    ${S.buildings.map(b => { const us = S.units.filter(u => u.bId === b.id); return `<div class="card"><b>${esc(b.name)}</b><div class="muted">${us.length} وحدة · قيمة ${money(us.reduce((s, u) => s + (+u.value || 0), 0))} · مؤجر ${us.filter(u => u.status === 'rented').length}</div></div>`; }).join('')}`;
  } else if (tab === 'damage') {
    const L = S.inspections.filter(i => i.total > 0);
    body = `<table><tr><th>الوحدة</th><th>التاريخ</th><th>الخصم</th><th></th></tr>${L.map(i => `<tr><td>${esc(unitLabel(unit(i.unitId)))}</td><td>${fmtD(i.at)}</td><td>${money(i.total)}</td><td><button class="btn sm sec" onclick="view(reportView,'${i.id}')">عرض</button></td></tr>`).join('')}</table>${L.length ? '' : '<p class="muted">لا يوجد سجل تلفيات</p>'}`;
  } else if (tab === 'compare') {
    body = `<label>اختر الوحدة</label><select onchange="compareUnit(this.value)"><option value="">—</option>${S.units.filter(u => S.inspections.some(i => i.unitId === u.id)).map(u => `<option value="${u.id}">${esc(unitLabel(u))}</option>`).join('')}</select><div id="cmp"></div>`;
  } else {
    body = `<p class="muted">تقارير الجرد الشاملة للإدارة العليا</p>
    <button class="btn" onclick="exportExcel()">${ic('excel')} تصدير Excel شامل</button>
    <button class="btn sec" onclick="view(fullReport)">${ic('pdf')} تقرير PDF شامل</button>
    <button class="btn sec" onclick="view(pendingList)">${ic('check')} اعتماد المطابقات (${S.inspections.filter(i => i.status === 'pending').length})</button>`;
  }
  $('#app').innerHTML = hdr('خزنة الجرد والأصول') + `<div class="wrap"><div class="tabs">${T('assets', 'الأصول')}${T('damage', 'التلفيات')}${T('compare', 'قبل/بعد')}${T('export', 'التقارير')}</div>${body}</div>`;
}
window.vaultTab = t => { stack[stack.length - 1] = [vault, [t]]; vault(t); };
window.compareUnit = async id => {
  const box = $('#cmp'); if (!id) return box.innerHTML = '';
  const L = S.inspections.filter(i => i.unitId === id).sort((a, b) => a.at - b.at);
  const first = L[0], last = L[L.length - 1];
  box.innerHTML = `<p class="muted">قبل: ${fmtDT(first.at)} — بعد: ${fmtDT(last.at)}</p><div id="cmpg"></div>`;
  for (let k = 0; k < 6; k++) {
    const a = await photoGet(first.photos[k]), b = await photoGet(last.photos[k]);
    $('#cmpg').insertAdjacentHTML('beforeend', `<h3>${STEPS[k]}</h3><div class="ba"><img src="${a || ''}"><img src="${b || ''}"></div>`);
  }
};
function csvB64(rows) { const csv = '﻿' + rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\r\n'); return btoa(unescape(encodeURIComponent(csv))); }
window.exportExcel = () => {
  const rows = [['العمارة', 'الحي', 'الشقة', 'النوع', 'الحالة', 'آخر مطابقة', 'القيمة', 'الإيجار', 'المستأجر', 'رقم العقد', 'نهاية العقد', 'عدد المطابقات', 'إجمالي التلفيات', 'بلاغات مفتوحة']];
  S.units.forEach(u => { const b = bld(u.bId), c = S.contracts.find(x => x.unitId === u.id), ins = S.inspections.filter(i => i.unitId === u.id);
    rows.push([b.name, b.district, u.no, u.type, STATUS[u.status], u.lastCheck ? fmtDT(u.lastCheck) : '', u.value, u.rent, c ? c.tenant : '', c ? c.no : '', c ? fmtD(c.end) : '', ins.length, ins.reduce((s, i) => s + i.total, 0), S.tickets.filter(t => t.unitId === u.id && t.status !== 'closed').length]); });
  const name = `جرد-الرصيص-${fmtD(Date.now())}.csv`, b64 = csvB64(rows);
  if (A) A.saveFile(name, b64, 'text/csv'); else { const a = document.createElement('a'); a.href = 'data:text/csv;base64,' + b64; a.download = name; a.click(); }
};
function fullReport() {
  vaultOpen = true; A && A.setSecure(true);
  $('#app').innerHTML = hdr('تقرير الجرد الشامل') + `<div class="wrap"><div class="card">${docHead('تقرير الجرد الشامل', fmtD(Date.now()))}<h2>تقرير الجرد الشامل — ${fmtD(Date.now())}</h2>
  ${S.buildings.map(b => { const us = S.units.filter(u => u.bId === b.id); return `<h3>${esc(b.name)} (${esc(b.district)})</h3><table><tr><th>الشقة</th><th>الحالة</th><th>آخر مطابقة</th><th>التلفيات</th></tr>${us.map(u => `<tr><td>${esc(u.no)}</td><td>${STATUS[u.status]}</td><td>${u.lastCheck ? fmtD(u.lastCheck) : '—'}</td><td>${money(S.inspections.filter(i => i.unitId === u.id).reduce((s, i) => s + i.total, 0))}</td></tr>`).join('')}</table>`; }).join('')}</div>
  <button class="btn" onclick="Android?Android.printPdf('تقرير-الجرد-الشامل'):print()">حفظ PDF</button></div>`;
}
window.fullReport = fullReport;

/* ================= المسار الثالث: الصيانة ================= */
function maintAdmin() {
  const techs = S.users.filter(u => u.role === 'tech');
  $('#app').innerHTML = hdr('الصيانة والبلاغات') + `<div class="wrap">
  <div class="card"><h3 style="margin-top:0">أمر عمل جديد</h3>
   <label>الوحدة</label><select id="mu">${S.units.map(u => `<option value="${u.id}">${esc(unitLabel(u))}</option>`).join('')}</select>
   <label>وصف العطل</label><input id="mt"><label>الفني</label><select id="mf">${techs.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select>
   <button class="btn" onclick="newTicket()">إرسال للفني</button></div>
  <div id="tkList"></div></div>`;
  tkAdminList();
}
window.maintAdmin = maintAdmin;
const TST = { open: 'جديد', progress: 'قيد التنفيذ', quote: 'بانتظار موافقة السعر', arrived: 'الفني في الموقع', closed: 'مغلق', cancelled: 'ملغي' };
function ticketCard(t, admin) {
  const MT = { warranty: '🆕 ضمان استلام (مجانية)', emergency: '🚨 طارئة', paid: '💳 مدفوعة' };
  return `<div class="card"${t.priority === 'urgent' && t.status !== 'closed' ? ' style="border-color:#e07070"' : ''}>${t.mtype ? `<div class="muted" style="margin-bottom:4px"><b style="color:${t.mtype === 'emergency' ? '#e07070' : 'var(--gold2)'}">${MT[t.mtype]}</b>${t.visit ? ' · الزيارة: ' + esc(t.visit) : ''}</div>` : ''}<div class="row"><b class="sp">${esc(t.title)}</b><span class="pill ${t.status === 'closed' ? 'st-rented' : t.status === 'arrived' ? 'st-vacant_ready' : 'st-maint'}">${TST[t.status]}</span></div>
  <div class="muted">${esc(unitLabel(unit(t.unitId)))} · ${fmtDT(t.createdAt)}${t.from === 'tenant' ? ' · من المستأجر' : ''}${admin ? ` · ${esc(user(t.techId).name)}` : ''}</div>
  ${(t.media || []).length ? `<div class="row" style="gap:6px;margin-top:6px">${t.media.map(m => `<button class="btn sm sec" style="width:auto;margin:0" onclick="showMedia('${esc(m.id)}','${m.type}')">${m.type === 'video' ? '🎬 فيديو العطل' : '📷 صورة العطل'}</button>`).join('')}</div>` : ''}
  ${t.arrivedAt ? `<div class="muted">الوصول: ${fmtDT(t.arrivedAt)}${t.arrivedGps ? ` (${t.arrivedGps.lat.toFixed(5)}, ${t.arrivedGps.lng.toFixed(5)})` : ''}</div>` : ''}
  ${t.status === 'closed' ? `<div class="muted">أغلق: ${fmtDT(t.closedAt)} · القطع: ${esc(t.parts)}</div>${admin ? `<button class="btn sm sec" style="margin-top:6px" onclick="showPhoto('${t.photo}')">صورة الإصلاح</button>` : ''}` : ''}
  ${admin && S.users.filter(u => u.role === 'tech').length && t.status === 'open' && !t.techId ? `<select onchange="assign('${t.id}',this.value)"><option>تعيين فني…</option>${S.users.filter(u => u.role === 'tech').map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>` : ''}
  </div>`;
}
window.assign = async (id, tech) => { S.tickets.find(t => t.id === id).techId = tech; await save(); maintAdmin(); };
window.showPhoto = async id => { const d = await photoGet(id); modal(`<img src="${d || ''}" style="width:100%;border-radius:10px">`); };
window.newTicket = async () => {
  const title = $('#mt').value.trim(); if (!title) return toast('اكتب وصف العطل');
  S.tickets.push({ id: uid(), unitId: $('#mu').value, title, techId: $('#mf').value || null, status: 'open', createdAt: Date.now(), from: 'admin' });
  const u = unit($('#mu').value); if (u.status !== 'rented') u.status = 'maint';
  await save(); toast('تم إرسال أمر العمل'); maintAdmin();
};
// واجهة الفني المعزولة: لا يرى إلا مهامه
function techHome() {
  const L = S.tickets.filter(t => t.techId === ME.id && t.status !== 'closed' && t.status !== 'cancelled');
  $('#app').innerHTML = hdr('قائمة مهامي اليومية', false) + `<div class="wrap">
  ${L.map(t => `${ticketCard(t, false)}<div class="card" style="margin-top:-6px"><button class="btn sec" onclick="openTicket('${t.id}')">💬 المحادثة مع المستأجر والإدارة (${tkMsgs(t).length})</button>
    ${t.status === 'open' ? `<button class="btn" onclick="arrived('${t.id}')">${ic('pin')} وصلت الموقع</button>` : `
     <label>القطع المستبدلة (إلزامي)</label><input id="pp_${t.id}" placeholder="مثال: خلاط مغسلة + ليّ">
     <button class="btn grn" onclick="closeTicket('${t.id}')">📷 تصوير الإصلاح وإغلاق البلاغ</button>`}</div>`).join('') || '<p class="muted center">لا توجد مهام حالياً 👍</p>'}
  <button class="btn sec" onclick="view(myLog)">📋 طلباتي (إجازة / إضافي)</button><button class="btn sec" onclick="view(myPay)">💰 راتبي</button>${hrBtn()}</div>`;
}
window.arrived = async id => {
  const fix = await getFix(); if (!fix) return toast('فعّل GPS لتسجيل الوصول');
  const t = S.tickets.find(x => x.id === id), b = bld(unit(t.unitId).bId), d = b.lat != null ? dist(fix, b) : 0;
  if (d > b.radius) return toast(`أنت خارج موقع العمارة (${Math.round(d)} م)`);
  t.status = 'arrived'; t.arrivedAt = Date.now(); t.arrivedGps = fix; await save(); techHome();
};
window.closeTicket = async id => {
  const t = S.tickets.find(x => x.id === id), parts = $('#pp_' + id).value.trim();
  if (!parts) return toast('أدخل القطع المستبدلة أولاً (أو اكتب: لا يوجد)');
  const p = await liveCamera('صورة مكان الإصلاح', [`${unitLabel(unit(t.unitId))} — ${t.title}`, `الفني: ${ME.name}`]);
  if (!p) return;
  t.photo = await storePhoto(p, 'maintenance', unitLabel(unit(t.unitId))); t.parts = parts; t.status = 'closed'; t.closedAt = Date.now();
  const u = unit(t.unitId); if (u.status === 'maint' && !S.tickets.some(x => x.unitId === u.id && x.status !== 'closed')) u.status = 'vacant_check';
  await save(); toast('تم إغلاق البلاغ'); techHome();
};

/* ================= المسار الرابع: التأجير والمستأجرين ================= */
async function leasing() {
  const L = S.units.filter(u => u.status === 'vacant_ready' && inScope(u.bId));
  $('#app').innerHTML = hdr('بوابة التأجير والإعلانات') + `<div class="wrap">${L.map(u => { const b = bld(u.bId); return `<div class="card">
   <div id="lp_${u.id}" style="height:170px;border-radius:10px;background:#0a1328;display:flex;align-items:center;justify-content:center" class="muted">لا توجد صورة معتمدة</div>
   <h3>${esc(b.name)} — شقة ${esc(u.no)}</h3><div class="muted">حي ${esc(b.district)} · ${esc(u.type)} · ${money(u.rent)} سنوياً</div>
   <div class="row" style="margin-top:6px"><button class="btn sm" onclick="shareUnit('${u.id}')">${ic('share')} مشاركة واتساب</button>
   <a class="btn sm sec" style="text-decoration:none" href="https://maps.google.com/?q=${b.lat},${b.lng}">الموقع</a></div></div>`; }).join('') || '<p class="muted">لا توجد شقق شاغرة جاهزة</p>'}</div>`;
  for (const u of L) { const ph = u.approvedPhotos || u.beforePhotos; if (ph && ph[2]) { const d = await photoGet(ph[2]); if (d) $('#lp_' + u.id).outerHTML = `<img src="${d}" style="width:100%;height:170px;object-fit:cover;border-radius:10px">`; } }
}
window.leasing = leasing;
window.shareUnit = id => {
  const u = unit(id), b = bld(u.bId);
  const txt = `🏢 شقة للإيجار — شركة منصور عبدالمحسن الرصيص العقارية\n${b.name} — حي ${b.district}\nشقة رقم ${u.no} (${u.type})\nالإيجار السنوي: ${money(u.rent)}\nجاهزة للسكن ومطابقة حديثاً ✅\n📍 الموقع: https://maps.google.com/?q=${b.lat},${b.lng}`;
  if (A) A.shareWhatsApp(txt); else location.href = 'https://wa.me/?text=' + encodeURIComponent(txt);
};
let sigCtx, sigDirty = false;
function sigInit(cv) {
  cv.width = cv.clientWidth; cv.height = cv.clientHeight; sigCtx = cv.getContext('2d'); sigCtx.lineWidth = 2.5; sigCtx.lineCap = 'round'; sigDirty = false;
  let on = false; const pos = e => { const r = cv.getBoundingClientRect(), t = e.touches ? e.touches[0] : e; return [t.clientX - r.left, t.clientY - r.top]; };
  const st = e => { on = true; sigCtx.beginPath(); sigCtx.moveTo(...pos(e)); e.preventDefault(); };
  const mv = e => { if (!on) return; sigCtx.lineTo(...pos(e)); sigCtx.stroke(); sigDirty = true; e.preventDefault(); };
  cv.addEventListener('touchstart', st); cv.addEventListener('touchmove', mv); cv.addEventListener('touchend', () => on = false);
  cv.addEventListener('mousedown', st); cv.addEventListener('mousemove', mv); cv.addEventListener('mouseup', () => on = false);
}
window.sigClear = () => { const cv = $('#sig'); sigCtx.clearRect(0, 0, cv.width, cv.height); sigDirty = false; };
/* ================= الإعدادات (المدير فقط) ================= */
function settings(tab = 'b') {
  if (ME.role !== 'admin') return;
  if (tab === 's' && !ME.keyMaster) tab = 'b';
  const T = (k, l) => `<button class="btn sm ${tab === k ? '' : 'sec'}" onclick="setTab('${k}')">${l}</button>`;
  let body = '';
  if (tab === 'b') body = `<label class="btn" style="margin:0 0 10px">⬆ استيراد العمائر والوحدات والعقود (Excel)<input type="file" accept=".xlsx" hidden onchange="bulkImport(this)"></label><button class="btn red" style="margin:0 0 12px" onclick="wipeAll()">مسح كل العمائر والبيانات والبدء من جديد</button>` + S.buildings.map(b => `<div class="card"><b class="bl" onclick="view(buildingDetails,'${b.id}')">${esc(b.name)} <span class="bl-go">تفاصيل ‹</span></b><div class="muted">${esc(b.district || '')}${b.collector ? ' · المحصل: ' + esc(b.collector) : ''} · ${S.units.filter(u => u.bId === b.id).length} وحدة · ${b.lat != null ? `${(+b.lat).toFixed(5)}, ${(+b.lng).toFixed(5)} · نطاق ${b.radius}م` : '<span style="color:#e0a040">⚠ الموقع غير محدد</span>'}</div>
     <div class="row" style="margin-top:6px"><button class="btn sm" onclick="pickBuilding('${b.id}')">${ic('pin')} تحديد على الخريطة</button><a class="btn sm sec" style="text-decoration:none" href="${gmapsUrl(b.lat, b.lng)}" target="_blank">جوجل</a><button class="btn sm sec" onclick="editB('${b.id}')">تعديل</button><button class="btn sm sec" onclick="addUnits('${b.id}')">+ وحدات</button><button class="btn sm red" onclick="delB('${b.id}')">حذف</button></div></div>`).join('') +
    `<button class="btn" onclick="editB()">+ إضافة عمارة</button>`;
  if (tab === 'u') body = `<div class="units">${S.units.map(u => `<button class="u st-${u.status}" onclick="editU('${u.id}')">${esc(u.no)}<small>${esc(bld(u.bId).name.slice(0, 12))}</small></button>`).join('')}</div>`;
  if (tab === 'c') body = `<button class="btn" onclick="editC()">+ إدخال عقد جديد</button>` + S.contracts.map(c => `<div class="card" onclick="editC('${c.id}')"><b>عقد ${esc(c.no)} — ${esc(c.tenant)}</b><div class="muted">${esc(unitLabel(unit(c.unitId)))} · ينتهي ${fmtD(c.end)} · ${c.approved || c.signed ? 'العقد معتمد ✅' : 'العقد غير معتمد'} · ${c.received || c.signed ? 'تم الاستلام ✅' : 'لم يُستلم'}${(c.receiptNotes || []).length ? ` · <span style="color:#e0a040">📝 ${c.receiptNotes.length} ملاحظة استلام</span>` : ''}</div></div>`).join('');
  if (tab === 's') body = (CLOUD ? `<div class="card" id="srvcard"><b>🖥 الخادم</b><div class="muted" id="srvinfo">اضغط «فحص» لمعرفة الإصدار</div><div class="row" style="gap:8px;margin-top:8px"><button class="btn sm sec sp" onclick="serverCheck()">فحص التحديثات</button><button class="btn sm sp" onclick="serverUpdate()">تحديث الخادم</button></div></div>` : '') + `<button class="btn gold" style="margin-bottom:10px" onclick="view(rbacCenter)">👥 الموارد البشرية والصلاحيات (المسميات الوظيفية)</button><div class="row" style="margin-bottom:8px"><span class="muted sp">صلاحية الخزنة: ${S.users.filter(u => u.vault).length} من ${S.vaultLimit || 3}</span><button class="btn sm sec" onclick="setVaultLimit()">تغيير الحد</button></div>` + S.users.map(u => `<div class="card" onclick="editUser('${u.id}')"><b>${esc(u.name)}</b><div class="muted">${esc(u.user)} · ${esc(u.title || ROLES[u.role])}${u.vault ? ' · 🔐 خزنة' : ''}${u.attManager ? ' · 📋 مسؤول الحضور' : ''}${u.payroll ? ' · 💰 الرواتب' : ''}${(u.approvals || []).length ? ' · ✅ معتمد طلبات' : ''}${u.deviceId ? ' · جهاز مربوط' : ''}</div></div>`).join('') + `<button class="btn" onclick="editUser()">+ مستخدم جديد</button>`;
  if (tab === 'l') body = `<div class="card">${prefsPanel()}</div>`;
  if (tab === 'p') body = `<div class="card"><table>${S.custody.map((n, i) => `<tr><td>${esc(n)}</td><td style="width:110px"><input type="number" value="${S.prices[n] || 0}" onchange="S.prices['${n.replace(/'/g, '')}']=+this.value;save()"></td></tr>`).join('')}</table></div>
    <div class="row"><input id="newc" placeholder="بند عهدة جديد"><button class="btn sm" onclick="addCustody()">إضافة</button></div>`;
  $('#app').innerHTML = hdr('الإعدادات') + `<div class="wrap"><div class="tabs" style="flex-wrap:wrap">${T('b', 'العمائر')}${T('u', 'الوحدات')}${T('c', 'العقود')}${ME.keyMaster ? T('s', 'المستخدمون') : ''}${T('p', 'الأسعار')}${T('l', '🌐 اللغة والمظهر')}</div>${body}</div>`;
}
window.settings = settings;
window.openSettings = t => { if (stack.length && stack[stack.length - 1][0] === settings) { stack[stack.length - 1] = [settings, [t]]; settings(t); } else view(settings, t); };
window.setTab = t => { stack[stack.length - 1] = [settings, [t]]; settings(t); };
window.addCustody = async () => { const n = $('#newc').value.trim(); if (!n) return; S.custody.push(n); S.prices[n] = 0; await save(); settings('p'); };
window.pickBuilding = async id => { const b = bld(id); const r = await mapPicker({ title: 'موقع ' + b.name, lat: b.lat, lng: b.lng }); if (!r) return; b.lat = r.lat; b.lng = r.lng; await save(); toast('تم حفظ موقع ' + b.name + ' ✅'); settings('b'); };
window.setLoc = async id => { const f = await getFix(); if (!f) return toast('تعذر تحديد الموقع'); const b = bld(id); b.lat = f.lat; b.lng = f.lng; await save(); toast('تم تحديث موقع ' + b.name); settings('b'); };
function form(title, fields, onSave, extra = '') {
  const m = modal(`<h2>${title}</h2>${fields.map(f => `<label>${f.l}</label>${f.opts ? `<select id="f_${f.k}">${f.opts.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(f.v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>` : `<input id="f_${f.k}" type="${f.t || 'text'}" value="${esc(f.v ?? '')}">`}`).join('')}<button class="btn" id="fsave">حفظ</button>${extra}`);
  m.querySelector('#fsave').onclick = async () => { const o = {}; fields.forEach(f => { const v = m.querySelector('#f_' + f.k).value; o[f.k] = f.t === 'number' ? +v : v; }); if (await onSave(o) !== false) { m.remove(); await save(); const top = stack[stack.length - 1]; if (top) top[0](...top[1]); } };
  return m;
}
window.editB = id => { const b = id ? bld(id) : {}; form(id ? 'تعديل عمارة' : 'عمارة جديدة', [{ k: 'name', l: 'اسم العمارة', v: b.name }, { k: 'district', l: 'الحي', v: b.district }, { k: 'lat', l: 'خط العرض', v: b.lat, t: 'number' }, { k: 'lng', l: 'خط الطول', v: b.lng, t: 'number' }, { k: 'radius', l: 'النطاق المسموح (متر)', v: b.radius || 150, t: 'number' }],
  o => { if (!o.name) { toast('أدخل الاسم'); return false; } if (id) Object.assign(b, o); else S.buildings.push({ id: uid(), ...o, lat: o.lat || 24.7136, lng: o.lng || 46.6753 }); }, `<button class="btn sec" onclick="pickInto('#f_lat','#f_lng','موقع العمارة')">📍 تحديد الموقع على الخريطة</button>`); };
window.addUnits = id => form('إضافة وحدات', [{ k: 'from', l: 'من رقم', v: 1, t: 'number' }, { k: 'to', l: 'إلى رقم', v: 10, t: 'number' }, { k: 'type', l: 'النوع', v: 'سكني', opts: [['سكني', 'سكني'], ['تجاري', 'تجاري']] }],
  o => { for (let n = o.from; n <= o.to; n++) S.units.push({ id: uid(), bId: id, no: String(n), type: o.type, status: 'vacant_check', value: 0, rent: 0, lastCheck: null }); toast(`تمت إضافة ${o.to - o.from + 1} وحدة`); });
window.editU = id => { const u = unit(id); form('وحدة ' + u.no, [{ k: 'no', l: 'رقم الشقة', v: u.no }, { k: 'type', l: 'النوع', v: u.type, opts: [['سكني', 'سكني'], ['تجاري', 'تجاري']] }, { k: 'status', l: 'الحالة', v: u.status, opts: Object.entries(STATUS) }, { k: 'value', l: 'القيمة التقديرية', v: u.value, t: 'number' }, { k: 'rent', l: 'الإيجار السنوي', v: u.rent, t: 'number' }], o => { Object.assign(u, o); }, `<button class="btn red" onclick="delU('${id}')">حذف هذه الوحدة</button>`); };
window.editC = id => { const c = id ? S.contracts.find(x => x.id === id) : {}; form(id ? 'تعديل عقد' : 'عقد جديد', [{ k: 'no', l: 'رقم العقد', v: c.no }, { k: 'unitId', l: 'الوحدة', v: c.unitId, opts: S.units.map(u => [u.id, unitLabel(u)]) }, { k: 'ejarNo', l: 'رقم عقد منصة إيجار (إن كان مسجلاً)', v: c.ejarNo || '' }, { k: 'tenant', l: 'اسم المستأجر', v: c.tenant }, { k: 'phone', l: 'جوال المستأجر', v: c.phone }, { k: 'start', l: 'بداية العقد', v: c.start, t: 'date' }, { k: 'end', l: 'نهاية العقد', v: c.end, t: 'date' }, { k: 'deposit', l: 'مبلغ التأمين', v: c.deposit || 0, t: 'number' }, { k: 'fileUrl', l: 'رابط ملف العقد (منصة إيجار / PDF) — اختياري', v: c.fileUrl || '' }, { k: 'nextPay', l: 'تاريخ الدفعة القادمة (يظهر للمستأجر)', v: c.nextPay || '', t: 'date' }, { k: 'nextPayPaid', l: 'حالة الدفعة القادمة', v: c.nextPayPaid ? '1' : '', opts: [['', 'غير مسددة'], ['1', 'مسددة ✔']] }],
  o => { if (!o.no || !o.tenant || !o.phone || !o.end) { toast('أكمل البيانات'); return false; } if (id) Object.assign(c, o); else { S.contracts.push({ id: uid(), signed: false, ...o }); const u = unit(o.unitId); if (u) u.status = 'rented'; } }); };
window.editUser = id => { if (!ME.keyMaster) return toast('إدارة المستخدمين والرموز للمهندس عبدالرؤوف فقط'); const u = id ? user(id) : {};
  if (CLOUD) return editUserCloud(id, u);
  const m = form(id ? 'تعديل مستخدم' : 'مستخدم جديد', [{ k: 'name', l: 'الاسم', v: u.name }, { k: 'title', l: 'المسمى الوظيفي (اختياري)', v: u.title || '' }, { k: 'user', l: 'اسم الدخول', v: u.user }, { k: 'pin', l: 'الرمز السري', v: u.pin }, { k: 'role', l: 'الدور', v: u.role || 'inspector', opts: Object.entries(ROLES) }, { k: 'vault', l: 'صلاحية الخزنة', v: u.vault ? '1' : '', opts: [['', 'لا'], ['1', 'نعم']] }, { k: 'vaultPin', l: 'رمز الخزنة (2FA)', v: u.vaultPin }],
  o => { o.vault = !!o.vault; if (!o.user || !o.pin) { toast('أكمل البيانات'); return false; }
    if (S.users.some(x => x.user === o.user && x.id !== id)) { toast('اسم الدخول مستخدم'); return false; }
    if (o.vault && !u.vault && S.users.filter(x => x.vault).length >= (S.vaultLimit || 3)) { toast(`الحد الأقصى للخزنة ${S.vaultLimit || 3} — يمكن للمهندس رفعه من المستخدمين`); return false; }
    if (o.vault && !o.vaultPin) { toast('حدد رمز الخزنة'); return false; }
    if (id) Object.assign(u, o); else S.users.push({ id: uid(), deviceId: null, ...o });
    if (ME.id === id) ME = u; },
  id && u.deviceId ? `<button class="btn sec" onclick="resetDev('${id}')">إلغاء ربط الجهاز</button>` : ''); };
function editUserCloud(id, u) {
  form(id ? 'تعديل مستخدم' : 'مستخدم جديد', [{ k: 'name', l: 'الاسم', v: u.name }, { k: 'title', l: 'المسمى الوظيفي (اختياري)', v: u.title || '' }, { k: 'user', l: 'اسم الدخول (أحرف إنجليزية)', v: u.user }, { k: 'pin', l: id ? 'رمز سري جديد (اتركه فارغاً لإبقاء الحالي)' : 'الرمز السري (6 خانات على الأقل)', v: '' }, { k: 'role', l: 'الدور', v: u.role || 'inspector', opts: Object.entries(ROLES) }, { k: 'vault', l: 'صلاحية الخزنة', v: u.vault ? '1' : '', opts: [['', 'لا'], ['1', 'نعم']] }, { k: 'vaultPin', l: id ? 'رمز خزنة جديد (اتركه فارغاً لإبقاء الحالي)' : 'رمز الخزنة (2FA)', v: '' }, { k: 'attManager', l: 'مسؤول الحضور (يستلم الكشوف ويطّلع عليها)', v: u.attManager ? '1' : '', opts: [['', 'لا'], ['1', 'نعم']] }, { k: 'email', l: 'إيميل استلام الكشوف والتنبيهات', v: u.email || '', t: 'email' },
    { k: 'approvals', l: 'صلاحية اعتماد الطلبات', v: (u.approvals || [])[0] || '', opts: [['', 'لا يعتمد'], ['supervisor', 'مشرف الصيانة (المستوى 1)'], ['ops', 'مدير العمليات (المستوى 2)'], ['hr', 'الموارد البشرية (المستوى 3)']] },
    { k: 'payroll', l: 'مسؤول الرواتب (ملفات الموظفين والرواتب والسياسات)', v: u.payroll ? '1' : '', opts: [['', 'لا'], ['1', 'نعم']] }],
  async o => {
    o.vault = !!o.vault; o.attManager = !!o.attManager; o.email = String(o.email || '').trim(); o.payroll = !!o.payroll; o.approvals = o.approvals ? [o.approvals] : [];
    if (o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) { toast('الإيميل غير صحيح'); return false; } o.user = String(o.user || '').trim().toLowerCase();
    if (!navigator.onLine) { toast('إدارة المستخدمين تحتاج اتصالاً بالإنترنت'); return false; }
    if (!o.name || !o.user) { toast('أكمل الاسم واسم الدخول'); return false; }
    if (!/^[a-z0-9._-]{3,}$/.test(o.user)) { toast('اسم الدخول: 3 أحرف إنجليزية أو أرقام على الأقل'); return false; }
    if (!id && !o.pin) { toast('حدد الرمز السري'); return false; }
    if (o.pin && o.pin.length < 6) { toast('الرمز السري 6 خانات على الأقل'); return false; }
    if (S.users.some(x => String(x.user).toLowerCase() === o.user && x.id !== id)) { toast('اسم الدخول مستخدم'); return false; }
    if (o.vault && !u.vault && S.users.filter(x => x.vault).length >= (S.vaultLimit || 3)) { toast(`الحد الأقصى للخزنة ${S.vaultLimit || 3} — يمكن للمهندس رفعه من المستخدمين`); return false; }
    if (o.vault && !u.vault && !o.vaultPin) { toast('حدد رمز الخزنة'); return false; }
    const pin = o.pin, vp = o.vaultPin; delete o.pin; delete o.vaultPin;
    const rec = id ? Object.assign(u, o) : Object.assign({ id: 'u_' + uid(), deviceId: null, mustChange: false }, o);
    toast('جاري الحفظ…');
    const r1 = await api('push', { records: [{ type: 'users', id: rec.id, data: cleanRec('users', rec) }] });
    if (!r1 || !r1.ok || (r1.rejected || []).length) { toast((r1 && r1.error) || 'تعذّر حفظ المستخدم'); return false; }
    if (pin || vp) { const r2 = await api('setCreds', { userId: rec.id, pin, vaultPin: vp }); if (!r2 || !r2.ok) { toast((r2 && r2.error) || 'تعذّر حفظ الرموز'); return false; } }
    if (!id) S.users.push(rec);
    SNAP['users|' + rec.id] = JSON.stringify(cleanRec('users', rec));
    toast('تم الحفظ ✅');
  },
  id && u.deviceId ? `<button class="btn sec" onclick="resetDev('${id}')">إلغاء ربط الجهاز</button>` : '');
}
window.resetDev = async id => { if (!ME.keyMaster) return;
  if (CLOUD) {
    if (!navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت');
    const r = await api('resetDevice', { userId: id });
    if (!r || !r.ok) return toast((r && r.error) || 'تعذّر إلغاء الربط');
    Object.assign(user(id), r.user); SNAP['users|' + id] = JSON.stringify(cleanRec('users', user(id))); await kvSet('snap', SNAP); await kvSet('state', S);
    document.querySelectorAll('.modal').forEach(x => x.remove()); toast('تم إلغاء ربط الجهاز'); return settings('s');
  } user(id).deviceId = null; await save(); document.querySelector('.modal').remove(); toast('تم إلغاء ربط الجهاز'); settings('s'); };


/* ===== الحذف والبدء من جديد ===== */
function confirmBox(title, msg, word, onYes) {
  const m = modal(`<h2 class="bad">${title}</h2><p>${msg}</p>${word ? `<label>للتأكيد اكتب: <b style="color:var(--gold)">${word}</b></label><input id="cfw" autocomplete="off">` : ''}<button class="btn red" id="cfy">تأكيد الحذف</button>`);
  m.querySelector('#cfy').onclick = async () => {
    if (word && m.querySelector('#cfw').value.trim() !== word) return toast('اكتب كلمة التأكيد كما هي');
    m.remove(); await onYes();
  };
}
async function dropUnitData(ids) {
  const set = new Set(ids);
  const photos = [];
  S.inspections.filter(i => set.has(i.unitId)).forEach(i => photos.push(...i.photos));
  S.tickets.filter(t => set.has(t.unitId) && t.photo).forEach(t => photos.push(t.photo));
  S.contracts.filter(c => set.has(c.unitId) && c.signature).forEach(c => photos.push(c.signature));
  S.inspections = S.inspections.filter(i => !set.has(i.unitId));
  S.tickets = S.tickets.filter(t => !set.has(t.unitId));
  S.contracts = S.contracts.filter(c => !set.has(c.unitId));
  S.units = S.units.filter(u => !set.has(u.id));
  // لا تُحذف الصور من الجهاز: كل محذوف ينتقل لأرشيف المحذوفات ويمكن استرجاعه
}
window.delB = id => {
  const b = bld(id), n = S.units.filter(u => u.bId === id).length;
  confirmBox('حذف عمارة', `سيتم حذف <b>${esc(b.name)}</b> مع ${n} وحدة وما يرتبط بها من جرد وعقود وبلاغات. تنتقل كلها إلى <b>أرشيف المحذوفات</b> ويمكن للمهندس أو المدير العام استرجاعها.`, 'حذف', async () => {
    await dropUnitData(S.units.filter(u => u.bId === id).map(u => u.id));
    S.buildings = S.buildings.filter(x => x.id !== id);
    await save(); toast('تم حذف العمارة'); settings('b');
  });
};
window.delU = id => {
  const u = unit(id);
  document.querySelectorAll('.modal').forEach(m => m.remove());
  confirmBox('حذف وحدة', `سيتم حذف ${esc(unitLabel(u))} مع جردها وعقدها وبلاغاتها — تنتقل إلى أرشيف المحذوفات ويمكن استرجاعها.`, '', async () => {
    await dropUnitData([id]); await save(); toast('تم حذف الوحدة'); settings('u');
  });
};
window.wipeAll = () => {
  if (!ME.keyMaster) return toast('المسح الشامل للمهندس عبدالرؤوف فقط');
  confirmBox('البدء من جديد', 'سيتم حذف <b>كل العمائر والوحدات والجرد والصور والعقود والبلاغات</b>.<br>يبقى المستخدمون وكلمات السر وقائمة الأسعار كما هي. لا يمكن التراجع.', 'مسح', async () => {
    S.buildings = []; S.units = []; S.inspections = []; S.tickets = []; S.contracts = []; S.notifRead = []; S.pending = 0;
    await save(); toast('تم المسح — أضف عمائرك الآن'); settings('b');
  });
};


/* ================= تحديد الموقع على الخريطة (مرتبط بخرائط جوجل) ================= */
function parseLatLng(t) {
  t = String(t || '').trim();
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /[?&](?:q|ll|query|center|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i, /^(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)$/];
  for (const re of pats) { const m = t.match(re); if (m) { const lat = +m[1], lng = +m[2]; if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }; } }
  return null;
}
const gmapsUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
let MAP = null;
function mapPicker(opts) {
  return new Promise(async resolve => {
    const ov = $('#mapov');
    if (!window.L) { toast('الخريطة غير متاحة'); return resolve(null); }
    ov.innerHTML = `<div class="mtop"><button class="ib" id="mpx">${ic('back')}</button><b>${esc(opts.title || 'تحديد الموقع')}</b></div>
      <div class="mwrap"><div id="mapbox"></div>
        <svg class="pin" viewBox="0 0 34 46"><path d="M17 45s15-15.6 15-27A15 15 0 0 0 2 18c0 11.4 15 27 15 27z" fill="#C9A45C" stroke="#0B1730" stroke-width="2"/><circle cx="17" cy="18" r="6" fill="#0B1730"/></svg>
        <div class="lyr"><button id="ly1" class="on">قمر صناعي</button><button id="ly3">قمر 2</button><button id="ly2">خريطة</button></div></div>
      <div class="mbot"><div class="coords" id="mpc">—</div><div class="muted center" id="mpa">حرّك الخريطة حتى يكون الدبوس على المكان الصحيح بالضبط</div>
        <div class="row" style="margin-top:6px"><button class="btn sm sec" id="mpme">📍 موقعي الحالي</button><button class="btn sm sec" id="mpg">فتح في خرائط جوجل</button></div>
        <label>أو الصق رابطاً أو إحداثيات من خرائط جوجل</label><div class="row"><input id="mpi" placeholder="24.7136, 46.6753" style="direction:ltr;margin:0"><button class="btn sm" id="mpgo">انتقال</button></div>
        <button class="btn" id="mpsave">حفظ هذا الموقع</button></div>`;
    ov.classList.add('on');
    if (MAP) { try { MAP.remove(); } catch (e) {} MAP = null; }
    MAP = L.map('mapbox', { zoomControl: true, attributionControl: true }).setView([opts.lat || 24.7136, opts.lng || 46.6753], opts.lat ? 19 : 12);
    // صور Esri World Imagery الحالية (افتراضي) وClarity كبديل + أسماء الشوارع فوقها، مع بديل الصور العادية وخريطة الشوارع
    const lbl = () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19 });
    const LY = {
      ly1: L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Esri' }), lbl()]),
      ly3: L.layerGroup([L.tileLayer('https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Esri Clarity' }), lbl()]),
      ly2: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap' })
    };
    LY.ly1.addTo(MAP);
    Object.keys(LY).forEach(k => { $('#' + k).onclick = () => { Object.keys(LY).forEach(j => { MAP.removeLayer(LY[j]); $('#' + j).classList.toggle('on', j === k); }); LY[k].addTo(MAP); }; });
    let accCircle = null;
    const upd = () => { const c = MAP.getCenter(); $('#mpc').textContent = `${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`; };
    MAP.on('move', upd); upd();
    const goMe = async () => {
      $('#mpa').textContent = 'جاري تحديد موقعك بدقة…';
      const f = await freshFix();
      if (!f) { $('#mpa').textContent = 'تعذّر تحديد الموقع — فعّل GPS'; return; }
      MAP.setView([f.lat, f.lng], 19);
      if (accCircle) MAP.removeLayer(accCircle);
      accCircle = L.circle([f.lat, f.lng], { radius: f.acc, color: '#4aa3ff', weight: 1, fillOpacity: .15 }).addTo(MAP);
      $('#mpa').textContent = `دقة GPS: ±${Math.round(f.acc)} م — حرّك الخريطة إن لزم حتى يطابق الدبوس المكان`;
    };
    const close = v => { ov.classList.remove('on'); try { MAP.remove(); } catch (e) {} MAP = null; ov.innerHTML = ''; resolve(v); };
    $('#mpx').onclick = () => close(null);
    $('#mpme').onclick = goMe;
    $('#mpg').onclick = () => { const c = MAP.getCenter(); window.open(gmapsUrl(c.lat.toFixed(6), c.lng.toFixed(6)), '_blank'); };
    $('#mpgo').onclick = () => {
      const v = $('#mpi').value;
      if (/goo\.gl|maps\.app/.test(v)) return toast('الرابط المختصر لا يُقرأ — في خرائط جوجل اضغط مطولاً على المكان وانسخ الأرقام الظاهرة');
      const p = parseLatLng(v); if (!p) return toast('لم أتعرف على الإحداثيات — مثال: 24.7136, 46.6753');
      MAP.setView([p.lat, p.lng], 19);
    };
    $('#mpsave').onclick = () => { const c = MAP.getCenter(); close({ lat: +c.lat.toFixed(7), lng: +c.lng.toFixed(7), acc: accCircle ? Math.round(accCircle.getRadius()) : null }); };
    setTimeout(() => MAP && MAP.invalidateSize(), 200);
    if (!opts.lat) goMe();
  });
}
window.pickInto = async (latSel, lngSel, title) => {
  const la = $(latSel), ln = $(lngSel);
  const cur = la && parseFloat(la.value) ? { lat: parseFloat(la.value), lng: parseFloat(ln.value) } : {};
  const r = await mapPicker({ title, lat: cur.lat, lng: cur.lng });
  if (r) { la.value = r.lat; ln.value = r.lng; toast('تم تحديد الموقع — اضغط حفظ'); }
};

/* ================= الحضور والانصراف ================= */
const todayStr = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const hhmm = t => { if (!t) return '—'; const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; };
const mins = s => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const marketers = () => S.users.filter(u => u.role === 'marketing');
const prof = id => (S.marketers || []).find(x => x.id === id) || {};
const DEF_SHIFTS = { s1Start: '08:00', s1End: '13:00', s2Start: '16:00', s2End: '22:00' };
// سياسة الدوام (من إعدادات الموارد البشرية): رمضان 6 ساعات — المادة 98، والعطل الرسمية، وفترة السماح
const hrCfg = () => S.hrCfg || {};
const isApprover = u => !!(u && (u.keyMaster || u.attManager || (u.approvals || []).length));
const isHoliday = date => (hrCfg().holidays || []).some(h => date >= h.from && date <= (h.to || h.from));
const inRamadan = date => { const r = hrCfg().ramadan; return !!(r && r.from && r.to && date >= r.from && date <= r.to); };
const addMin = (t, m) => { let x = (mins(t) + m) % 1440; if (x < 0) x += 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
function shiftsOf(p, date) {
  date = date || todayStr();
  let L;
  if (p.ramadanHours !== false && inRamadan(date)) {
    if (p.ramS1Start && p.ramS1End) L = [{ n: 1, start: p.ramS1Start, end: p.ramS1End }, { n: 2, start: p.ramS2Start || '', end: p.ramS2End || '' }];
    else { const s1 = p.s1Start || p.shiftStart || ''; L = [{ n: 1, start: s1, end: s1 ? addMin(s1, 360) : '' }]; }
  } else L = [{ n: 1, start: p.s1Start || p.shiftStart || '', end: p.s1End || p.shiftEnd || '' }, { n: 2, start: p.s2Start || '', end: p.s2End || '' }];
  return L.filter(x => x.start && x.end);
}
// مواقع العمل المسموحة للموظف (موقع ثابت أو عدة مواقع) — مطابقة للخادم
function mySites(p) {
  const out = (p.siteIds || []).map(id => (S.sites || []).find(x => x.id === id)).filter(x => x && x.active !== false && x.lat != null);
  if (!out.length && p.lat != null && p.lng != null) out.push({ id: 'p_' + p.id, name: p.place || 'موقع العمل', lat: p.lat, lng: p.lng, radius: 20, requireCode: !!p.requireCode });
  return out;
}
const sitesTxt = p => { const L = mySites(p); return L.length ? L.map(x => `${esc(x.name)} (${+x.radius || 20}م)`).join('، ') : ''; };
const shiftTxt = p => shiftsOf(p).map(x => `${x.start}–${x.end}`).join(' و ') || '—';
let nativeFixWait = null;
window.onNativeFix = (lat, lng, acc, err, mock) => {
  if (lat != null) GPS = { lat, lng, acc, t: Date.now(), mock: !!mock, native: true };
  const w = nativeFixWait; nativeFixWait = null; if (!w) return;
  if (lat != null) w({ fix: GPS }); else w({ err });
};
// تجهيز الموقع مسبقاً عند فتح شاشة الحضور — فيكون جاهزاً لحظة الضغط على الزر
let warmAt = 0;
function warmLocation() {
  if (!A || !A.getLocation || nativeFixWait || Date.now() - warmAt < 15000) return;
  warmAt = Date.now(); try { A.getLocation(); } catch (e) {}
}
// ===== طبقة الأمان (من تطبيق الأندرويد) =====
function secInfo() { try { return A && A.securityInfo ? JSON.parse(A.securityInfo()) : null; } catch (e) { return null; } }
const FLAG_AR = { vpn: 'VPN مفعّل', dev: 'خيارات المطوّر مفعّلة', adb: 'تصحيح USB مفعّل', enrolled: 'أول تسجيل لوجه الموظف — راجع الصورة', cloned: 'عدّاد بصمة الجهاز غير طبيعي' };
const flagsTxt = f => (f && f.length ? `<span style="color:#e0a040">⚠ ${f.map(x => FLAG_AR[x] || x).join('، ')}</span>` : '');
function deviceBlock(sec) {
  if (!sec) return null;
  if (sec.root) return 'الجوال مكسور الحماية (Root) — التسجيل منه غير مسموح';
  if (sec.emu) return 'التسجيل من محاكي غير مسموح';
  if (sec.mock) return 'تم اكتشاف موقع وهمي (Fake GPS) — أغلق تطبيق تزييف الموقع ثم أعد المحاولة';
  return null;
}
let livenessWait = null;
window.onLiveness = (ok, data, info, err) => { const w = livenessWait; livenessWait = null; if (w) w({ ok, data, info, err }); };
function runLiveness() { return new Promise(res => { livenessWait = res; A.liveness(); }); }
const LIVE_ERR = { cancel: 'أُلغي التحقق من الوجه', timeout: 'انتهى الوقت — أعد المحاولة في إضاءة جيدة', perm: 'اسمح للتطبيق باستخدام الكاميرا', camera: 'تعذّر فتح الكاميرا', capture: 'تعذّر التقاط الصورة', read: 'تعذّر قراءة الصورة' };
function stampImage(dataUrl, lines) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      const sc = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
      const fs = Math.max(16, Math.round(c.width / 45)), bh = (lines.length + .6) * fs * 1.35;
      g.fillStyle = 'rgba(11,23,48,.72)'; g.fillRect(0, c.height - bh, c.width, bh);
      g.fillStyle = '#C9A45C'; g.fillRect(0, c.height - bh, c.width, 3);
      g.font = `bold ${fs}px Tahoma, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'right'; g.direction = 'rtl';
      lines.forEach((l, i) => g.fillText(l, c.width - fs * .6, c.height - bh + fs * 1.35 * (i + 1)));
      res(c.toDataURL('image/jpeg', .72));
    };
    im.onerror = () => res(null);
    im.src = dataUrl;
  });
}
function browserFix(maxMs = 15000) {
  // نراقب القراءات المتتالية ونأخذ أدقها: 15 م فوراً، 25 م بعد 3 ثوانٍ، 40 م بعد 7 ثوانٍ
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    const start = Date.now(); let done = false, best = null, wid = null;
    const fin = v => { if (done) return; done = true; clearInterval(iv); clearTimeout(to); if (wid != null) navigator.geolocation.clearWatch(wid); res(v); };
    const good = () => { if (!best) return; const el = Date.now() - start; if (best.acc <= 15 || (el > 3000 && best.acc <= 25) || (el > 7000 && best.acc <= 40)) fin(best); };
    const iv = setInterval(good, 500);
    const to = setTimeout(() => fin(best || (GPS && Date.now() - GPS.t < 15000 ? GPS : null)), maxMs);
    try {
      wid = navigator.geolocation.watchPosition(p => {
        const f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() };
        if (!best || f.acc <= best.acc) { best = f; GPS = f; } good();
      }, () => {}, { enableHighAccuracy: true, timeout: maxMs, maximumAge: 0 });
    } catch (e) { fin(null); }
  });
}
async function freshFix() {
  // قراءة موقع حديثة — من نظام أندرويد مباشرة (أدق)، وإلا من المتصفح
  if (A && A.getLocation) {
    if (GPS && GPS.native && Date.now() - GPS.t < 20000 && GPS.acc <= 20) return GPS; // جاهز مسبقاً
    const r = await new Promise(res => {
      nativeFixWait = res;
      setTimeout(() => { if (nativeFixWait === res) { nativeFixWait = null; res({ err: 'timeout' }); } }, 23000);
      A.getLocation();
    });
    if (r.fix) return r.fix;
    if (r.err === 'off') {
      modal(`<h2 class="bad">📍 خدمة الموقع مغلقة</h2><p>فعّل «الموقع» في الجوال ثم أعد المحاولة.</p><button class="btn" onclick="Android.openLocationSettings();this.closest('.modal').remove()">فتح إعدادات الموقع</button>`);
      return null;
    }
    if (r.err === 'perm') {
      modal(`<h2 class="bad">📍 صلاحية الموقع غير مفعّلة</h2><p>اسمح للتطبيق بالوصول إلى الموقع: الأذونات ← الموقع ← السماح أثناء الاستخدام + «موقع دقيق».</p><button class="btn" onclick="Android.openSettings();this.closest('.modal').remove()">فتح الإعدادات</button>`);
      return null;
    }
    const b = await browserFix(8000); if (b) return b;
    toast('تعذّر تحديد الموقع — اخرج لمكان مكشوف أو قرب النافذة وأعد المحاولة');
    return null;
  }
  return browserFix();
}
function bio(title) {
  return new Promise(res => {
    if (!A || !A.biometricAvailable()) return res(false);
    window.onBiometricResult = (ok, msg) => { if (!ok && msg) toast(msg); res(!!ok); };
    A.authenticate(title);
  });
}
window.serverCheck = async () => {
  if (!navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت');
  const el = () => document.getElementById('srvinfo'); if (el()) el().textContent = 'جاري الفحص…';
  const r = await api('serverInfo').catch(() => null);
  if (!el()) return;
  if (!r || !r.ok) { el().textContent = (r && r.error === 'unknown_action') ? 'الخادم قديم — يحتاج تحديثاً يدوياً لمرة واحدة' : ((r && r.error) || 'تعذّر الاتصال'); return; }
  el().innerHTML = `الإصدار الحالي: <b>${esc(r.version)}</b>` + (r.latest ? ` · المتاح في GitHub: <b>${esc(r.latest)}</b>${r.latest !== r.version ? ' <span style="color:#e0a040">— يوجد تحديث</span>' : ' ✅'}` : '') + (r.error ? `<br><span class="bad">${esc(r.error)}</span>` : '');
};
window.serverUpdate = async () => {
  if (!navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت');
  toast('جاري تحديث الخادم… (قد يستغرق 20 ثانية)', 20000);
  const r = await api('serverUpdate').catch(() => null);
  if (!r || !r.ok) return modal(`<h2 class="bad">لم يتم التحديث</h2><p>${esc((r && (r.error === 'unknown_action' ? 'الخادم الحالي لا يدعم التحديث التلقائي بعد — يحتاج إعداداً لمرة واحدة من الكمبيوتر' : r.error)) || 'تعذّر الاتصال')}</p>`);
  toast(`تم تحديث الخادم إلى الإصدار ${r.version} ✅`, 5000); setTimeout(serverCheck, 4000);
};
window.setVaultLimit = () => {
  if (!ME.keyMaster) return toast('للمهندس عبدالرؤوف فقط');
  form('حد صلاحية الخزنة', [{ k: 'n', l: 'عدد الأشخاص المسموح لهم بالخزنة', v: S.vaultLimit || 3, t: 'number' }],
    o => { if (!(o.n >= 1 && o.n <= 50)) { toast('أدخل رقماً من 1 إلى 50'); return false; } S.vaultLimit = Math.round(o.n); toast('تم تعديل الحد'); });
};

// --- قائمة الفريق (للإدارة) ---
function marketingTeam() {
  const L = marketers();
  $('#app').innerHTML = hdr('الحضور والانصراف') + `<div class="wrap">
  ${ME.keyMaster ? `<button class="btn" style="margin:0 0 12px" onclick="marketerForm()">+ إضافة موظف</button>` : `<p class="muted">إضافة الموظفين وتعديل بياناتهم للمهندس عبدالرؤوف فقط.</p>`}
  ${L.map(u => { const p = prof(u.id); return `<div class="card" ${ME.keyMaster ? `onclick="marketerForm('${u.id}')"` : ''}>
    <b>${esc(u.name)}</b><div class="muted">${esc(u.user)}${p.phone ? ' · ' + esc(p.phone) : ''}</div>
    <div class="muted">الدوام: ${esc(shiftTxt(p))} · ${sitesTxt(p) ? `موقع العمل: ${sitesTxt(p)}` : p.mode === 'hq' ? 'المقر الرئيسي' : '<span class="bad">لم يُحدَّد موقع العمل</span>'}${(p.bssids || []).length ? ` · 📶 ${p.bssids.length} شبكة معتمدة` : ''}${u.deviceId ? ' · 📱 جوال مربوط' : ''}</div></div>`; }).join('') || '<p class="muted center">لا يوجد موظفون بعد</p>'}
  <p class="muted">سجلات الحضور والانصراف لا يعدّلها أحد، ويطّلع عليها مسؤول الحضور فقط (يحدده المهندس من المستخدمين).</p></div>`;
}
window.marketingTeam = marketingTeam;
window.marketerForm = id => {
  if (!ME.keyMaster) return toast('للمهندس عبدالرؤوف فقط');
  if (CLOUD && !navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت');
  const u = id ? user(id) : {}, p = id ? Object.assign({}, DEF_SHIFTS, prof(id)) : Object.assign({}, DEF_SHIFTS);
  if (id && p.shiftStart && !prof(id).s1Start) { p.s1Start = p.shiftStart; p.s1End = p.shiftEnd; }
  form(id ? 'بيانات الموظف' : 'موظف جديد', [
    { k: 'name', l: 'الاسم', v: u.name }, { k: 'user', l: 'اسم الدخول (أحرف إنجليزية)', v: u.user },
    { k: 'pin', l: id ? 'رمز سري جديد (اتركه فارغاً لإبقاء الحالي)' : 'الرمز السري (6 خانات على الأقل)', v: '' },
    { k: 'phone', l: 'الجوال', v: p.phone }, { k: 'idNo', l: 'رقم الهوية (اختياري)', v: p.idNo }, { k: 'notes', l: 'ملاحظات', v: p.notes },
    { k: 's1Start', l: 'الفترة الأولى — من', v: p.s1Start, t: 'time' }, { k: 's1End', l: 'الفترة الأولى — إلى', v: p.s1End, t: 'time' },
    { k: 's2Start', l: 'الفترة الثانية — من (امسحها إن لم توجد)', v: p.s2Start, t: 'time' }, { k: 's2End', l: 'الفترة الثانية — إلى', v: p.s2End, t: 'time' },
    { k: 'place', l: 'اسم موقع العمل', v: p.place }, { k: 'lat', l: 'خط العرض (اضغط زر الخريطة بالأسفل)', v: p.lat }, { k: 'lng', l: 'خط الطول', v: p.lng },
    { k: 'bssids', l: 'شبكات Wi-Fi المعتمدة (اختياري — إن وُضعت يُشترط الاتصال بإحداها)', v: (p.bssids || []).join(', ') },
    { k: 'mode', l: 'نوع العمل', v: p.mode || 'field', opts: [['field', 'ميداني (جوال + GPS)'], ['hq', 'المقر الرئيسي (كمبيوتر + رمز الاستقبال)']] },
    { k: 'requireCode', l: 'اشتراط رمز الموقع المتغيّر عند الحضور', v: p.requireCode ? '1' : '', opts: [['', 'لا'], ['1', 'نعم']] },
    { k: 'offDays', l: 'الإجازة الأسبوعية', v: (p.offDays || ['5']).join(','), opts: [['5', 'الجمعة'], ['5,6', 'الجمعة والسبت'], ['', 'لا يوجد']] },
    { k: 'ramS1Start', l: 'دوام رمضان — من (اختياري؛ الافتراضي 6 ساعات من بداية الفترة الأولى)', v: p.ramS1Start || '', t: 'time' }, { k: 'ramS1End', l: 'دوام رمضان — إلى', v: p.ramS1End || '', t: 'time' }],
  async o => {
    o.user = String(o.user || '').trim().toLowerCase();
    if (!o.name || !/^[a-z0-9._-]{3,}$/.test(o.user)) { toast('أكمل الاسم واسم الدخول (3 أحرف إنجليزية على الأقل)'); return false; }
    if (!id && !o.pin) { toast('حدد الرمز السري'); return false; }
    if (o.pin && o.pin.length < 6) { toast('الرمز السري 6 خانات على الأقل'); return false; }
    if (S.users.some(x => String(x.user).toLowerCase() === o.user && x.id !== id)) { toast('اسم الدخول مستخدم'); return false; }
    const rec = id ? Object.assign(u, { name: o.name, user: o.user }) : { id: 'u_' + uid(), name: o.name, user: o.user, role: 'marketing', vault: false, deviceId: null, mustChange: false };
    if (CLOUD) {
      toast('جاري الحفظ…');
      const r1 = await api('push', { records: [{ type: 'users', id: rec.id, data: cleanRec('users', rec) }] });
      if (!r1 || !r1.ok || (r1.rejected || []).length) { toast((r1 && r1.error) || 'تعذّر حفظ الموظف'); return false; }
      if (o.pin) { const r2 = await api('setCreds', { userId: rec.id, pin: o.pin }); if (!r2 || !r2.ok) { toast((r2 && r2.error) || 'تعذّر حفظ الرمز'); return false; } }
      SNAP['users|' + rec.id] = JSON.stringify(cleanRec('users', rec));
    } else if (o.pin) rec.pin = o.pin;
    if (!id) S.users.push(rec);
    if (!S.marketers) S.marketers = [];
    if (!o.s1Start || !o.s1End) { toast('حدد الفترة الأولى'); return false; }
    if ((o.requireCode || o.mode === 'hq') && !String(o.place || '').trim()) { toast('اكتب اسم موقع العمل — يُستخدم لرمز الموقع'); return false; }
    const pr = { id: rec.id, since: prof(rec.id).since || todayStr(), phone: o.phone, idNo: o.idNo, notes: o.notes, s1Start: o.s1Start, s1End: o.s1End, s2Start: o.s2Start || '', s2End: o.s2End || '', place: o.place, mode: o.mode === 'hq' ? 'hq' : 'field', requireCode: !!o.requireCode || o.mode === 'hq', offDays: String(o.offDays || '').split(',').filter(Boolean), bssids: String(o.bssids || '').split(/[,\s]+/).map(x => x.trim().toLowerCase()).filter(x => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(x)),
      lat: String(o.lat).trim() !== '' && !isNaN(parseFloat(o.lat)) ? parseFloat(o.lat) : null, lng: String(o.lng).trim() !== '' && !isNaN(parseFloat(o.lng)) ? parseFloat(o.lng) : null, placeAcc: prof(rec.id).placeAcc,
      ramS1Start: o.ramS1Start || '', ramS1End: o.ramS1End || '', siteIds: [...document.querySelectorAll('.sitechk:checked')].map(x => x.value) };
    const i = S.marketers.findIndex(x => x.id === rec.id); if (i >= 0) S.marketers[i] = pr; else S.marketers.push(pr);
    const long = [[o.s1Start, o.s1End], [o.s2Start, o.s2End]].filter(x => x[0] && x[1]).some(x => { let d = mins(x[1]) - mins(x[0]); if (d < 0) d += 1440; return d > 300; });
    toast(long ? 'تم الحفظ ✅ — تنبيه: فترة أطول من 5 ساعات متصلة؛ المادة 101 من نظام العمل توجب راحة 30 دقيقة على الأقل' : 'تم الحفظ ✅', long ? 6000 : undefined);
  }, ((S.sites || []).length ? `<label>مواقع العمل المعتمدة (يمكن اختيار أكثر من موقع — إن اختيرت تُستخدم بدل الموقع أعلاه)</label><div class="card">${S.sites.filter(x => x.active !== false).map(x => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0"><input type="checkbox" class="sitechk" value="${esc(x.id)}" style="width:auto;margin:0" ${(p.siteIds || []).includes(x.id) ? 'checked' : ''}>${esc(x.name)} <small class="muted">(${+x.radius || 20} م)</small></label>`).join('')}</div>` : '') + `<button class="btn sec" onclick="pickInto('#f_lat','#f_lng','موقع عمل الموظف')">📍 تحديد موقع العمل على الخريطة</button><button class="btn sec" onclick="addWifiHere()">📶 إضافة شبكة Wi-Fi المتصل بها الآن</button>` + (id ? `<button class="btn sec" onclick="resetDev('${id}')">إلغاء ربط الجهاز / بصمة الجهاز</button><button class="btn sec" onclick="resetFaceOf('${id}')">إعادة تسجيل وجه الموظف</button>` : ''));
};
window.resetFaceOf = async id => {
  if (!ME.keyMaster) return;
  const r = await api('resetFace', { userId: id });
  toast(r && r.ok ? 'سيُسجَّل وجه الموظف من جديد عند أول حضور' : ((r && r.error) || 'تعذّر'));
};
window.addWifiHere = () => {
  const s1 = secInfo();
  if (!s1) return toast('متاح من تطبيق الأندرويد فقط');
  if (!s1.bssid) return toast('الجوال غير متصل بشبكة Wi-Fi — أو صلاحية الموقع غير مفعّلة');
  const el = document.querySelector('#f_bssids'); if (!el) return;
  const cur = el.value.split(/[,\s]+/).filter(Boolean);
  if (!cur.includes(s1.bssid)) cur.push(s1.bssid);
  el.value = cur.join(', '); toast(`أُضيفت الشبكة ${s1.ssid || ''} (${s1.bssid})`);
};
window.setWorkHere = async id => {
  toast('جاري تحديد موقعك بدقة…');
  const f = await freshFix(); if (!f) return;
  if (f.acc > 20) toast(`تنبيه: دقة GPS الحالية ±${Math.round(f.acc)} م — يُفضّل الوقوف في مكان مكشوف وإعادة المحاولة`);
  if (!S.marketers) S.marketers = [];
  let p = S.marketers.find(x => x.id === id); if (!p) { p = Object.assign({ id }, DEF_SHIFTS); S.marketers.push(p); }
  p.lat = f.lat; p.lng = f.lng; p.placeAcc = Math.round(f.acc);
  await save(); document.querySelectorAll('.modal').forEach(x => x.remove());
  toast(`تم تعيين موقع العمل ✅ (±${Math.round(f.acc)} م)`); view(marketingTeam);
};

// --- شاشة موظف التسويق ---
const attId = n => 'att_' + ME.id + '_' + todayStr() + '_' + n;
function myShift(n) { return (S.attendance || []).find(a => a.id === attId(n)); }
function nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
async function marketingHome() {
  const p = prof(ME.id), L = shiftsOf(p);
  offQueueN = ((await kvGet('offQueue')) || []).length;
  if (!A && CLOUD && navigator.onLine) { freshNonce(); if (WA === null) waStatus().then(w => { if (w && $('#wacard')) marketingHome(); }); }
  const card = sh => {
    const cx = crossOpen(sh.n);
    if (cx) return `<div class="card"><h3 style="margin-top:0">وردية أمس (${esc(cx.shiftStart)} – ${esc(cx.shiftEnd)})</h3><div><span class="ok">حاضر منذ ${hhmm(cx.inAt)}</span></div><button class="btn grn" style="padding:16px;font-size:16px" onclick="checkOut(${sh.n}, true)">${ic('logout')} تسجيل الانصراف</button></div>`;
    const t = myShift(sh.n), st = mins(sh.start), en0 = mins(sh.end), en = en0 <= st ? en0 + 1440 : en0, nm = nowMin();
    const open = nm >= st - 30 && nm <= st + 5;
    let status, btn = '';
    if (!t) {
      status = nm > st + 5 ? '<span class="bad">لم يُسجَّل حضور هذه الفترة — أُقفل الحضور</span>' : nm < st - 30 ? `<span class="muted">يبدأ التسجيل الساعة ${String(Math.floor((st - 30) / 60)).padStart(2, '0')}:${String((st - 30) % 60).padStart(2, '0')}</span>` : '<span class="bad">لم يُسجَّل الحضور</span>';
      if (open) btn = `<button class="btn" style="padding:16px;font-size:16px" onclick="checkIn(${sh.n})">${ic('vault')} تسجيل الحضور (بصمة + وجه)</button>`;
    } else if (!t.outAt) {
      status = `<span class="ok">حاضر منذ ${hhmm(t.inAt)}</span>`;
      if (nm > en + 30) status += ' <span class="bad">— انتهت مهلة الانصراف</span>'; else btn = `<button class="btn grn" style="padding:16px;font-size:16px" onclick="checkOut(${sh.n})">${ic('logout')} تسجيل الانصراف (بصمة)</button>`;
    } else status = `<span class="ok">✅ حضور ${hhmm(t.inAt)} · انصراف ${hhmm(t.outAt)}</span>`;
    return `<div class="card"><h3 style="margin-top:0">${sh.n === 1 ? 'الفترة الأولى' : 'الفترة الثانية'}: ${esc(sh.start)} – ${esc(sh.end)}</h3><div>${status}</div>${btn}</div>`;
  };
  $('#app').innerHTML = hdr('شركة منصور الرصيص', false) + `<div class="wrap">
  <div class="card"><b>${ic('pending')} دوام اليوم — ${todayStr()}</b>
    <div class="muted">موقع العمل: ${sitesTxt(p) || (p.mode === 'hq' ? 'المقر الرئيسي' : 'لم يُحدَّد بعد — تواصل مع الإدارة')}</div>${inRamadan(todayStr()) ? '<div class="muted">🌙 دوام رمضان (6 ساعات)</div>' : ''}</div>
  ${(warmLocation(), '')}${spotBanner()}
  ${!A && CLOUD ? waCard() : ''}${offQueueN ? `<div class="card" style="border-color:var(--gold)">📴 ${offQueueN} بصمة محفوظة على الجهاز بانتظار الإنترنت</div>` : ''}
  ${isOffDay(p) ? '<div class="card"><b>اليوم إجازة أسبوعية</b></div>' : ''}${isHoliday(todayStr()) ? '<div class="card"><b>🎉 اليوم عطلة رسمية</b></div>' : ''}
  ${L.map(card).join('') || '<div class="card bad">لم يُحدَّد دوامك بعد — تواصل مع الإدارة</div>'}
  <button class="btn sec" onclick="view(myLog)">📋 سجلي وطلباتي (إجازة / استئذان / تصحيح / إضافي)</button>
  <button class="btn sec" onclick="view(myPay)">💰 راتبي</button>${hrBtn()}
  <p class="muted center">الحضور متاح من قبل بداية الفترة بـ 30 دقيقة حتى 5 دقائق بعد بدايتها، والانصراف متاح حتى 30 دقيقة بعد نهايتها. يُحفظ بتوقيت الخادم ولا يمكن تعديله. دون إنترنت تُحفظ البصمة مشفّرة وتُرفع كطلب يعتمده المسؤول.</p></div>`;
}
window.marketingHome = marketingHome;
async function attendanceGuard() {
  if (!CLOUD) { toast('الحضور يحتاج الخادم السحابي'); return null; }
  if (!navigator.onLine) { toast('الحضور والانصراف يحتاجان اتصالاً بالإنترنت'); return null; }
  if (!A) { toast('الحضور متاح من تطبيق الأندرويد فقط (البصمة)'); return null; }
  if (!A.biometricAvailable()) { toast('سجّل بصمة في إعدادات الجوال أولاً'); return null; }
  const dev = A.deviceId();
  if (ME.deviceId && ME.deviceId !== dev) { modal(`<h2 class="bad">⛔ جهاز غير معتمد</h2><p>حسابك مربوط بجهاز آخر. تواصل مع المهندس عبدالرؤوف.</p>`); return null; }
  return dev;
}

// --- تقرير الحضور (داخل الخزنة فقط) ---
let attDate = null;
function attendanceReport() {
  const d = attDate || todayStr(), recs = (S.attendance || []).filter(a => a.date === d);
  const rows = marketers().map(u => {
    const p = prof(u.id), L = shiftsOf(p, d);
    if (!L.length) return `<tr><td>${esc(u.name)}</td><td colspan="5" class="muted">لم يُحدَّد الدوام</td></tr>`;
    return L.map(sh => {
      const a = recs.find(x => x.userId === u.id && (x.shift || 1) === sh.n);
      const label = sh.n === 1 ? 'الأولى' : 'الثانية';
      if (!a) return `<tr><td>${esc(u.name)}</td><td>${label}</td><td colspan="4" class="bad">لم يسجّل</td></tr>`;
      const st = mins(a.shiftStart || sh.start), en = mins(a.shiftEnd || sh.end), iD = new Date(a.inAt), inM = iD.getHours() * 60 + iD.getMinutes();
      const late = st != null && inM > st ? inM - st : 0;
      let early = 0; if (a.outAt && en != null) { const o = new Date(a.outAt), oM = o.getHours() * 60 + o.getMinutes(); if (oM < en) early = en - oM; }
      return `<tr><td>${esc(u.name)}</td><td>${label}</td><td>${hhmm(a.inAt)}${late ? `<br><small class="bad">تأخير ${late} د</small>` : ''}</td><td>${a.outAt ? hhmm(a.outAt) : '<span class="muted">—</span>'}${early ? `<br><small class="bad">مبكر ${early} د</small>` : ''}</td><td>${a.inDist != null ? a.inDist + ' م' : ''}${a.inLive ? '<br><small class="ok">✓ وجه حي</small>' : ''}${flagsTxt([].concat((a.inSec && a.inSec.flags) || [], (a.outSec && a.outSec.flags) || []).filter((v, i, r) => r.indexOf(v) === i)) ? '<br><small>' + flagsTxt([].concat((a.inSec && a.inSec.flags) || [], (a.outSec && a.outSec.flags) || []).filter((v, i, r) => r.indexOf(v) === i)) + '</small>' : ''}</td><td><button class="btn sm sec" onclick="showPhoto('${a.inPhoto}')">صورة</button></td></tr>`;
    }).join('');
  }).join('');
  return `<label>التاريخ</label><input type="date" value="${d}" onchange="attDate=this.value;attTab('day')">
  <div class="card"><table><tr><th>الموظف</th><th>الفترة</th><th>الحضور</th><th>الانصراف</th><th>المسافة</th><th></th></tr>${rows || '<tr><td colspan="6" class="muted">لا يوجد موظفون</td></tr>'}</table></div>
  <p class="muted">التوقيت من الخادم ولا يمكن تعديل السجلات أو حذفها.</p>
  <button class="btn" onclick="exportAttendance()">${ic('excel')} تصدير سجل الحضور Excel</button>`;
}
// --- كشوف الحضور (لمسؤول الحضور فقط) ---
const SHL = n => (n === 2 ? 'الفترة الثانية' : 'الفترة الأولى');
function repTitle(r) { return `${r.kind === 'in' ? 'كشف بداية الدوام' : 'كشف نهاية الدوام'} — ${SHL(r.shift)} (${r.time})`; }
function repSummary(r) {
  const c = k => r.rows.filter(x => x.status === k).length;
  return r.kind === 'in' ? `${r.date} · حضر ${c('ontime')} · متأخر ${c('late')} · غائب ${c('absent')}` : `${r.date} · انصرف ${c('out') + c('early')} · لم ينصرف ${c('noout')} · غائب ${c('absent')}`;
}
window.openAttCenter = (repId, tab) => {
  if (!ME.attManager) return modal(`<h2>${ic('vault')} غير مصرّح</h2><p>كشوف الحضور لمسؤول الحضور فقط.</p>`);
  const go = () => { attCenterId = repId || null; view(attCenter, repId ? 'rep' : (tab || 'dash')); };
  if (A && A.biometricAvailable()) { window.onBiometricResult = (ok, msg) => ok ? go() : toast(msg || 'فشل التحقق بالبصمة'); A.authenticate('كشوف الحضور'); }
  else if (A) toast('سجّل بصمة في إعدادات الجوال أولاً');
  else go();
};
let attCenterId = null;
function attCenter(tab = 'dash') {
  if (!ME.attManager) return home();
  vaultOpen = true; A && A.setSecure(true);
  const T = (k, l) => `<button class="btn sm ${tab === k ? '' : 'sec'}" onclick="attTab('${k}')">${l}</button>`;
  let body = '';
  if (tab === 'rep') {
    const r = (S.attReports || []).find(x => x.id === attCenterId);
    if (!r) body = '<p class="muted">الكشف غير موجود</p>';
    else {
      const st = { ontime: '<span class="ok">حاضر</span>', late: x => `<span class="bad">متأخر ${x.lateMin} د</span>`, absent: '<span class="bad">غائب</span>', out: '<span class="ok">انصرف</span>', early: x => `<span class="bad">انصرف مبكراً ${x.earlyMin} د</span>`, noout: '<span class="bad">لم يبصم انصراف</span>' };
      body = `<div class="card"><b>${esc(repTitle(r))}</b><div class="muted">${esc(repSummary(r))}</div><div class="muted">صدر الكشف: ${fmtDT(r.createdAt)}</div></div>
      ${r.rows.map(x => { const s1 = st[x.status]; return `<div class="card row" style="gap:10px;align-items:center">
        ${x.inPhoto ? `<img data-ph="${esc(x.inPhoto)}" onclick="showPhoto('${esc(x.inPhoto)}')" style="width:64px;height:64px;object-fit:cover;border-radius:10px;background:#0003">` : '<div style="width:64px;height:64px;border-radius:10px;background:#0003"></div>'}
        <div class="sp"><b>${esc(x.name)}</b><div>${typeof s1 === 'function' ? s1(x) : s1}</div>
        <div class="muted">${x.inAt ? 'حضور ' + hhmm(x.inAt) + (x.inDist != null ? ` (${x.inDist} م)` : '') : ''}${x.outAt ? ' · انصراف ' + hhmm(x.outAt) : ''}</div>${flagsTxt(x.flags) ? `<div class="muted">${flagsTxt(x.flags)}</div>` : ''}</div></div>`; }).join('') || '<p class="muted">لا يوجد موظفون في هذه الفترة</p>'}`;
      setTimeout(async () => { for (const im of document.querySelectorAll('img[data-ph]')) { const d = await photoGet(im.dataset.ph); if (d && im.isConnected) im.src = d; } }, 0);
    }
  } else if (tab === 'day') body = attendanceReport();
  else if (tab === 'dash') body = attDashboard();
  else if (tab === 'requests') body = requestsAdmin();
  else if (tab === 'payroll') body = payrollView();
  else {
    const L = (S.attReports || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    body = L.map(r => `<div class="card" onclick="attCenterId='${r.id}';attTab('rep')"><b>${esc(repTitle(r))}</b><div class="muted">${esc(repSummary(r))}</div></div>`).join('') || '<p class="muted center">لا توجد كشوف بعد — يصدر الكشف تلقائياً بعد 5 دقائق من بداية كل فترة، وبعد 30 دقيقة من نهايتها.</p>';
  }
  $('#app').innerHTML = hdr('كشوف الحضور والانصراف') + `<div class="wrap"><div class="tabs">${T('dash', 'اليوم')}${T('requests', 'الطلبات' + ((S.attRequests || []).filter(r => r.status === 'pending').length ? ` (${(S.attRequests || []).filter(r => r.status === 'pending').length})` : ''))}${T('reports', 'الكشوف')}${T('day', 'السجل اليومي')}${T('payroll', 'الرواتب')}</div>${body}
  <p class="muted">هذه الكشوف لمسؤول الحضور فقط، وتصدر من الخادم بتوقيته ولا يمكن تعديلها.</p></div>`;
}
window.attTab = t => { stack[stack.length - 1] = [attCenter, [t]]; attCenter(t); };
window.attCenter = attCenter;
window.exportAttendance = () => {
  const rows = [['التاريخ', 'الموظف', 'الفترة', 'بداية الفترة', 'نهاية الفترة', 'الحضور', 'الانصراف', 'المسافة عند الحضور (م)', 'دقة GPS (م)']];
  (S.attendance || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(a => rows.push([a.date, user(a.userId).name, (a.shift || 1) === 2 ? 'الثانية' : 'الأولى', a.shiftStart, a.shiftEnd, fmtDT(a.inAt), a.outAt ? fmtDT(a.outAt) : '', a.inDist, a.inGps && a.inGps.acc]));
  const name = `الحضور-والانصراف-${todayStr()}.csv`, b64 = csvB64(rows);
  if (A) A.saveFile(name, b64, 'text/csv'); else { const x = document.createElement('a'); x.href = 'data:text/csv;base64,' + b64; x.download = name; x.click(); }
};

/* ================= الحضور 2.0: أندرويد (أصلي) + آيفون/كمبيوتر (ويب) + دون إنترنت ================= */
const REQ_AR = { correction: 'تصحيح بصمة', leave: 'استئذان (ساعات)', offline: 'بصمة دون إنترنت', annual: 'إجازة سنوية', sick: 'إجازة مرضية', emergency: 'إجازة اضطرارية', overtime: 'عمل إضافي' };
const ST_AR = { pending: '<span style="color:#e0a040">بانتظار الاعتماد</span>', approved: '<span class="ok">معتمد</span>', rejected: '<span class="bad">مرفوض</span>' };
let offQueueN = 0, WA = null, WEB_NONCE = null;
const te = s => new TextEncoder().encode(s);
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const dayStr = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const hm = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; };
function isOffDay(p, date) { const wd = String(new Date((date || todayStr()) + 'T12:00:00').getDay()); return (p.offDays || ['5']).includes(wd); }
function crossOpen(n) {
  const a = (S.attendance || []).find(x => x.id === 'att_' + ME.id + '_' + dayStr(Date.now() - 864e5) + '_' + n && !x.outAt);
  if (!a) return null; const st = mins(a.shiftStart), en = mins(a.shiftEnd);
  if (st == null || en == null || en > st) return null;
  return nowMin() <= en + 30 ? a : null;
}

// ---- بصمة الجهاز (WebAuthn / Passkeys) ----
async function waStatus(force) {
  if (WA && !force) return WA;
  const r = await api('waStatus').catch(() => null);
  if (r && r.ok) { WA = r; S.waCred = r.credId; await kvSet('state', S); }
  return WA;
}
function waCard() {
  if (S.waCred) return '';
  return `<div class="card" id="wacard" style="border-color:var(--gold)"><b>🔐 فعّل بصمة هذا الجهاز أولاً</b><div class="muted">Face ID أو بصمة الإصبع أو Windows Hello — يُربط حسابك بهذا الجهاز فقط.</div><button class="btn" onclick="waSetup()">تفعيل بصمة الجهاز</button></div>`;
}
window.waSetup = async () => {
  if (!window.PublicKeyCredential || !navigator.credentials) return modal(`<h2 class="bad">الجهاز لا يدعم بصمة الجهاز</h2><p>استخدم Safari على iOS 16 أو أحدث، أو Chrome / Edge حديثاً، وافتح التطبيق من الرابط الرسمي.</p>`);
  const avail = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
  if (!avail) return modal(`<h2 class="bad">بصمة الجهاز غير مفعّلة</h2><p>فعّل Face ID أو بصمة الإصبع أو Windows Hello في إعدادات الجهاز أولاً.</p>`);
  toast('جاري التجهيز…');
  const o = await api('waRegOptions'); if (!o || !o.ok) return toast((o && o.error) || 'تعذّر الاتصال بالخادم');
  const m = modal(`<h2>🔐 تفعيل بصمة هذا الجهاز</h2><p>سيُربط حسابك بهذا الجهاز فقط، ولن يمكن تسجيل الحضور من جهاز آخر إلا بموافقة المهندس عبدالرؤوف.</p><button class="btn" id="wago">تفعيل الآن</button>`);
  m.querySelector('#wago').onclick = async () => {
    try {
      const cred = await navigator.credentials.create({ publicKey: { challenge: te(o.challenge), rp: { name: 'شركة منصور الرصيص', id: location.hostname },
        user: { id: te(o.userId), name: o.name, displayName: o.displayName }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, attestation: 'none', timeout: 60000 } });
      const r = await api('waRegister', { clientDataJSON: b64u(cred.response.clientDataJSON), attestationObject: b64u(cred.response.attestationObject) });
      if (!r || !r.ok) return toast((r && r.error) || 'تعذّر التفعيل');
      m.remove(); await waStatus(true); toast('تم تفعيل بصمة الجهاز ✅'); marketingHome();
    } catch (e) { toast(e.name === 'NotAllowedError' ? 'أُلغيت العملية' : 'تعذّر التفعيل: ' + e.message); }
  };
};
async function waAssert(challengeStr) {
  const cred = await navigator.credentials.get({ publicKey: { challenge: te(challengeStr), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: ub64u(S.waCred) }], userVerification: 'required', timeout: 60000 } });
  return { credId: b64u(cred.rawId), clientDataJSON: b64u(cred.response.clientDataJSON), authenticatorData: b64u(cred.response.authenticatorData), signature: b64u(cred.response.signature) };
}
async function freshNonce() {
  if (WEB_NONCE && Date.now() - WEB_NONCE.t < 100000) return WEB_NONCE.v;
  const r = await api('attNonce').catch(() => null);
  if (r && r.ok) { WEB_NONCE = { v: r.nonce, t: Date.now() }; return r.nonce; }
  return null;
}
// Safari يشترط أن تُستدعى البصمة مباشرة بعد ضغطة المستخدم — لذلك يُجهَّز الرمز مسبقاً
async function nonceWithGesture() {
  const n = WEB_NONCE && Date.now() - WEB_NONCE.t < 150000 ? WEB_NONCE.v : null; WEB_NONCE = null;
  if (n) return n;
  toast('جاري التجهيز…');
  const r = await api('attNonce').catch(() => null);
  if (!r || !r.ok) { toast((r && r.error) || 'تعذّر الاتصال بالخادم'); return null; }
  return new Promise(res => { const m = modal(`<h2>🔐 بصمة الجهاز</h2><p>اضغط «متابعة» للتحقق ببصمة جهازك.</p><button class="btn" id="ngo">متابعة</button>`); m.querySelector('#ngo').onclick = () => { m.remove(); res(r.nonce); }; });
}
function askSiteCode(place) {
  return new Promise(res => {
    const m = modal(`<h2>📟 رمز الموقع</h2><p>اكتب الرمز المكوّن من 6 أرقام الظاهر على شاشة المشرف أو الاستقبال${place ? ' — ' + esc(place) : ''}.</p><input id="scode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="font-size:30px;text-align:center;letter-spacing:8px"><button class="btn" id="sgo">تأكيد</button>`);
    const i = m.querySelector('#scode'); setTimeout(() => i.focus(), 50);
    m.querySelector('#sgo').onclick = () => { const v = i.value.replace(/\D/g, ''); if (v.length !== 6) return toast('الرمز 6 أرقام'); m.remove(); res(v); };
  });
}
async function attGuard2() {
  if (!CLOUD) { toast('الحضور يحتاج الخادم السحابي'); return null; }
  if (A) {
    if (!A.biometricAvailable()) { toast('سجّل بصمة في إعدادات الجوال أولاً'); return null; }
    if (!A.liveness || !A.securityInfo) { modal(`<h2 class="bad">حدّث التطبيق</h2><p>الحضور يحتاج الإصدار 2.0 أو أحدث.</p>`); return null; }
    const dev = A.deviceId();
    if (ME.deviceId && ME.deviceId !== dev) { modal(`<h2 class="bad">⛔ جهاز غير معتمد</h2><p>حسابك مربوط بجهاز آخر. تواصل مع المهندس عبدالرؤوف.</p>`); return null; }
    const blk = deviceBlock(secInfo()); if (blk) { modal(`<h2 class="bad">⛔ جهاز غير آمن</h2><p>${blk}</p>`); return null; }
    return { web: false, dev };
  }
  if (!window.PublicKeyCredential) { modal(`<h2 class="bad">المتصفح لا يدعم بصمة الجهاز</h2><p>استخدم Safari على iOS 16+ أو Chrome / Edge حديثاً.</p>`); return null; }
  if (navigator.onLine) await waStatus();
  if (WA && WA.android) { modal(`<h2 class="bad">حسابك مربوط بجوال أندرويد</h2><p>سجّل الحضور من تطبيق الأندرويد، أو اطلب من المهندس عبدالرؤوف إلغاء الربط.</p>`); return null; }
  if (!S.waCred) { waSetup(); return null; }
  return { web: true };
}
const LIVE_ERR2 = Object.assign({}, LIVE_ERR, { engine: 'تعذّر تحميل محرك الوجه — تأكد من الاتصال وأعد المحاولة', changed: 'تغيّر الوجه أثناء التحقق — أعد المحاولة' });
async function captureFace(g, title) {
  if (g.web) {
    const lv = await FaceEngine.liveness(title);
    if (!lv.ok) { toast(LIVE_ERR2[lv.err] || 'لم يجتز التحقق من الوجه الحي'); return null; }
    return lv;
  }
  if (!(await bio(title))) { toast('لم يتم التحقق بالبصمة'); return null; }
  const lv = await runLiveness();
  if (!lv.ok) { toast(LIVE_ERR2[lv.err] || 'لم يجتز التحقق من الوجه الحي'); return null; }
  toast('جاري مطابقة الوجه…');
  const fd = await FaceEngine.descriptorOfDataUrl(lv.data).catch(() => ({ error: 'engine' }));
  lv.descriptor = fd.descriptor || null;
  if (!lv.descriptor) { toast(fd.error === 'multi' ? 'يظهر أكثر من وجه في الصورة — أعد المحاولة' : 'تعذّر التعرف على الوجه — أعد المحاولة في إضاءة جيدة'); return null; }
  return lv;
}
async function uploadSelfie(lv, f, lines) {
  const data = await stampImage(lv.data, lines);
  if (!data) { toast('تعذّر تجهيز الصورة'); return null; }
  const pid = await storePhoto({ data, gps: f, at: Date.now() });
  const up = await api('upPhoto', { id: pid, data });
  if (!up || !up.ok) { toast('تعذّر رفع الصورة — حاول مرة أخرى'); return null; }
  pendingPhotos = pendingPhotos.filter(x => x !== pid); await kvSet('pendingPhotos', pendingPhotos);
  return pid;
}
window.checkIn = async (n = 1) => {
  const p = prof(ME.id), hq = p.mode === 'hq';
  const sites = mySites(p); let site = null;
  if (!sites.length && !hq) return toast('لم يُحدَّد موقع عملك بعد — تواصل مع الإدارة');
  if (myShift(n)) return toast('سُجّل حضورك لهذه الفترة مسبقاً');
  if (!navigator.onLine) return offlinePunch('in', n);
  const g = await attGuard2(); if (!g) return;
  let nonce = null, wa = null;
  if (g.web) {
    nonce = await nonceWithGesture(); if (!nonce) return;
    try { wa = await waAssert(nonce); } catch (e) { return toast(e.name === 'NotAllowedError' ? 'لم يتم التحقق ببصمة الجهاز' : 'بصمة الجهاز: ' + e.message); }
  }
  const fP = freshFix();
  const lv = await captureFace(g, 'بصمة الحضور'); if (!lv) return;
  toast('جاري التحقق من موقعك…');
  const f = await fP;
  if (!f && !hq) return;
  let sec = null;
  if (!g.web) { sec = secInfo() || {}; sec.mock = !!(sec.mock || (f && f.mock)); const b2 = deviceBlock(sec); if (b2) return modal(`<h2 class="bad">⛔ جهاز غير آمن</h2><p>${b2}</p>`); }
  if (!hq) {
    const ns = sites.map(x => ({ x, d: dist(f, { lat: +x.lat, lng: +x.lng }) })).sort((a, b) => a.d - b.d)[0], d = ns.d, R = +ns.x.radius || 20; site = ns.x;
    if (d > R) return modal(`<h2 class="bad">⛔ خارج موقع العمل</h2><p>أقرب موقع: <b>${esc(site.name)}</b> — المسافة <b>${Math.round(d)} م</b> والمسموح ${R} م فقط.<br>دقة GPS الحالية: ±${Math.round(f.acc)} م</p>`);
    if (f.acc > 35) return modal(`<h2 class="bad">📍 دقة الموقع ضعيفة</h2><p>الدقة الحالية ±${Math.round(f.acc)} م والمطلوب 35 م أو أفضل. اقترب من نافذة أو باب وأعد المحاولة.</p>`);
    if (!g.web) { const bss = (p.bssids || []).map(x => String(x).toLowerCase()); if (bss.length && !bss.includes(String(sec.bssid || '').toLowerCase())) return modal(`<h2 class="bad">📶 شبكة غير معتمدة</h2><p>يجب أن يكون الجوال متصلاً بشبكة Wi-Fi موقع العمل.</p>`); }
  }
  const code = (p.requireCode || hq || (site && site.requireCode)) ? await askSiteCode(site ? site.name : p.place) : null;
  toast('جاري تسجيل الحضور…');
  const pid = await uploadSelfie(lv, f, [fmtDT(Date.now()), f ? `GPS: ${f.lat.toFixed(6)}, ${f.lng.toFixed(6)} (±${Math.round(f.acc)}م)` : 'المقر الرئيسي', `حضور: ${ME.name}`, `✓ وجه حي (${(lv.info.challenges || []).length} تحدٍّ)`, site ? site.name : (p.place || '')]);
  if (!pid) return;
  if (!g.web) { const nn = await api('attNonce'); if (!nn || !nn.ok) return toast((nn && nn.error) || 'تعذّر الاتصال بالخادم'); nonce = nn.nonce; }
  const data = { userId: ME.id, date: todayStr(), shift: n, inGps: f ? { lat: f.lat, lng: f.lng, acc: Math.round(f.acc) } : null, inPhoto: pid, inLive: lv.info, face: lv.descriptor, siteCode: code, nonce };
  if (g.web) Object.assign(data, { path: 'web', wa, ua: navigator.userAgent }); else Object.assign(data, { sec, deviceId: g.dev });
  const r = await api('push', { records: [{ type: 'attendance', id: attId(n), data }] });
  if (!r || !r.ok || (r.rejected || []).length) return toast((r && (r.reasons || [])[0]) || (r && r.error) || 'تعذّر تسجيل الحضور', 5000);
  await sync(true); toast('تم تسجيل الحضور ✅'); marketingHome();
};
window.checkOut = async (n = 1, cross) => {
  const t = cross ? crossOpen(n) : myShift(n); if (!t) return toast('لم يُسجَّل حضورك لهذه الفترة');
  if (!navigator.onLine) return offlinePunch('out', n, t.date);
  const g = await attGuard2(); if (!g) return;
  let nonce = null, wa = null;
  if (g.web) {
    nonce = await nonceWithGesture(); if (!nonce) return;
    try { wa = await waAssert(nonce); } catch (e) { return toast('لم يتم التحقق ببصمة الجهاز'); }
  } else if (!(await bio('بصمة الانصراف'))) return toast('لم يتم التحقق بالبصمة');
  toast('جاري تحديد موقعك…');
  const f = await freshFix(); if (!f && prof(ME.id).mode !== 'hq') return;
  let sec = null;
  if (!g.web) { sec = secInfo() || {}; sec.mock = !!(sec.mock || (f && f.mock)); const blk = deviceBlock(sec); if (blk) return modal(`<h2 class="bad">⛔ جهاز غير آمن</h2><p>${blk}</p>`); }
  toast('جاري تسجيل الانصراف…');
  if (!g.web) { const nn = await api('attNonce'); if (!nn || !nn.ok) return toast((nn && nn.error) || 'تعذّر الاتصال بالخادم'); nonce = nn.nonce; }
  const data = { userId: ME.id, date: t.date, shift: n, outGps: f ? { lat: f.lat, lng: f.lng, acc: Math.round(f.acc) } : { lat: 0, lng: 0, acc: 9999 }, nonce };
  if (g.web) Object.assign(data, { path: 'web', wa, ua: navigator.userAgent }); else Object.assign(data, { sec, deviceId: g.dev });
  const r = await api('push', { records: [{ type: 'attendance', id: t.id, data }] });
  if (!r || !r.ok || (r.rejected || []).length) return toast((r && (r.reasons || [])[0]) || (r && r.error) || 'تعذّر تسجيل الانصراف', 5000);
  await sync(true); toast('تم تسجيل الانصراف ✅'); marketingHome();
};

// ---- البصمة دون إنترنت: تُحفظ مشفّرة (AES-256-GCM) وتُرفع كطلب يعتمده المسؤول ----
async function offKey() { let k = await kvGet('offKey'); if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await kvSet('offKey', k); } return k; }
async function offEnc(o) { const k = await offKey(), iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te(JSON.stringify(o)))) }; }
async function offDec(x) { const k = await offKey(); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: x.iv }, k, x.ct))); }
async function offlinePunch(kind, n, date) {
  const p = prof(ME.id);
  const claimedAt = TIME_ANCHOR ? Math.round(TIME_ANCHOR.server + (performance.now() - TIME_ANCHOR.perf)) : Date.now();
  const clock = TIME_ANCHOR ? 'anchor' : 'device';
  if (A) {
    if (!A.biometricAvailable() || !A.liveness) return toast('حدّث التطبيق وسجّل بصمة في الجوال');
    if (ME.deviceId && ME.deviceId !== A.deviceId()) return modal(`<h2 class="bad">⛔ جهاز غير معتمد</h2>`);
  } else if (!S.waCred) return toast('فعّل بصمة الجهاز أولاً (يحتاج إنترنت مرة واحدة)');
  toast('دون إنترنت — جاري تحديد موقعك…');
  const f = await freshFix(); if (!f && p.mode !== 'hq') return;
  let wa = null, challenge = null;
  if (!A) {
    challenge = 'offline:' + ME.id + ':' + claimedAt + ':' + (f ? f.lat.toFixed(5) + ',' + f.lng.toFixed(5) : 'nogps');
    try { wa = await waAssert(challenge); } catch (e) { return toast('لم يتم التحقق ببصمة الجهاز'); }
  }
  const lv = await captureFace({ web: !A }, kind === 'in' ? 'بصمة حضور دون إنترنت' : 'بصمة انصراف دون إنترنت'); if (!lv) return;
  const photo = await stampImage(lv.data, [fmtDT(claimedAt) + (clock === 'anchor' ? '' : ' (ساعة الجهاز)'), f ? `GPS: ${f.lat.toFixed(6)}, ${f.lng.toFixed(6)} (±${Math.round(f.acc)}م)` : '', `${kind === 'in' ? 'حضور' : 'انصراف'} دون إنترنت: ${ME.name}`]);
  const item = { id: 'req_' + ME.id + '_' + uid(), kind: 'offline', date: date || dayStr(claimedAt), shift: n, field: kind, time: hm(claimedAt), claimedAt, clock,
    gps: f ? { lat: f.lat, lng: f.lng, acc: Math.round(f.acc) } : null, photo, live: lv.info, face: lv.descriptor, wa, challenge, deviceId: A ? A.deviceId() : null };
  const q = (await kvGet('offQueue')) || []; q.push(await offEnc(item)); await kvSet('offQueue', q);
  modal(`<h2 class="ok">✅ حُفظت البصمة على الجهاز</h2><p>حُفظت مشفّرة، وسترُفع تلقائياً عند عودة الإنترنت كطلب «${kind === 'in' ? 'حضور' : 'انصراف'} دون إنترنت» يعتمده المسؤول.<br>الوقت المسجّل: <b>${hm(claimedAt)}</b>${clock === 'device' ? ' (ساعة الجهاز — سيظهر للمسؤول)' : ''}</p>`);
  marketingHome();
}
async function flushOffline() {
  const q = (await kvGet('offQueue')) || []; if (!q.length || !navigator.onLine) return;
  const left = [];
  for (const x of q) {
    let it; try { it = await offDec(x); } catch (e) { continue; }
    try {
      let pid = null;
      if (it.photo) { pid = 'p_' + uid(); const up = await api('upPhoto', { id: pid, data: it.photo }); if (!up || !up.ok) { left.push(x); continue; } }
      const r = await api('push', { records: [{ type: 'attRequests', id: it.id, data: { userId: ME.id, kind: 'offline', date: it.date, shift: it.shift, field: it.field, time: it.time, reason: 'بصمة دون إنترنت',
        evidence: { photo: pid, gps: it.gps, claimedAt: it.claimedAt, clock: it.clock, live: !!(it.live && it.live.passed) }, face: it.face, wa: it.wa, deviceId: it.deviceId } }] });
      if (!r || !r.ok) { left.push(x); continue; }
      // مرفوض نهائياً (بيانات غير صالحة) لا يُعاد إرساله
    } catch (e) { left.push(x); }
  }
  await kvSet('offQueue', left); offQueueN = left.length;
}

// ---- سجلي وطلباتي (للموظف) ----
function myLog() {
  const recs = (S.attendance || []).filter(a => a.userId === ME.id).sort((a, b) => (b.inAt || 0) - (a.inAt || 0)).slice(0, 30);
  const reqs = (S.attRequests || []).filter(r => r.userId === ME.id).sort((a, b) => b.createdAt - a.createdAt);
  $('#app').innerHTML = hdr('سجلي وطلباتي') + `<div class="wrap">
  ${reqButtons()}
  <h3>طلباتي</h3>${reqs.map(r => `<div class="card"><b>${REQ_AR[r.kind] || r.kind}</b> · ${esc(r.date)}${['annual', 'sick', 'emergency'].includes(r.kind) ? '' : ' · ' + (r.shift === 2 ? 'الفترة الثانية' : 'الفترة الأولى')}<div class="muted">${reqDetail(r)}</div><div>${ST_AR[r.status]}${r.status === 'pending' ? ' ' + chainTxt(r) : ''}${r.note ? ' — ' + esc(r.note) : ''}</div></div>`).join('') || '<p class="muted">لا توجد طلبات</p>'}
  <h3>سجل الحضور</h3><div class="card"><table><tr><th>التاريخ</th><th>الفترة</th><th>الحضور</th><th>الانصراف</th></tr>${recs.map(a => `<tr><td>${esc(a.date)}</td><td>${(a.shift || 1) === 2 ? 'الثانية' : 'الأولى'}</td><td>${hhmm(a.inAt)}</td><td>${a.outAt ? hhmm(a.outAt) : '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا يوجد سجل</td></tr>'}</table></div></div>`;
}
function reqDetail(r) {
  if (r.kind === 'leave' || r.kind === 'overtime') return `من ${esc(r.from)} إلى ${esc(r.to)} — ${esc(r.reason)}`;
  if (['annual', 'sick', 'emergency'].includes(r.kind)) return `${r.days || 1} يوم: ${esc(r.date)}${r.dateTo && r.dateTo !== r.date ? ' ← ' + esc(r.dateTo) : ''} — ${esc(r.reason)}${r.attachment ? ' · 📎 مرفق' : ''}`;
  const f = r.field === 'out' ? 'الانصراف' : 'الحضور';
  if (r.kind === 'offline') { const e = r.evidence || {}; return `${f} الساعة ${esc(r.time)}${e.clock === 'device' ? ' (ساعة الجهاز)' : ''}${e.dist != null ? ` · يبعد ${e.dist} م عن الموقع` : ''}${e.deviceVerified ? ' · ✓ جهاز الموظف' : ' · ⚠ جهاز غير موثّق'}${e.face != null ? (e.face <= 0.5 ? ' · ✓ الوجه مطابق' : ' · ⚠ الوجه غير مطابق') : ''}`; }
  return `تصحيح ${f} إلى الساعة ${esc(r.time)} — ${esc(r.reason)}`;
}
// ---- لوحة المسؤول ----
function attDashboard() {
  const today = todayStr(), nm = nowMin(), rows = [];
  let present = 0, late = 0, absent = 0, waiting = 0;
  marketers().forEach(u => {
    const p = prof(u.id);
    if (isOffDay(p)) return rows.push(`<tr><td>${esc(u.name)}</td><td colspan="3" class="muted">إجازة أسبوعية</td></tr>`);
    shiftsOf(p).forEach(sh => {
      const a = (S.attendance || []).find(x => x.userId === u.id && x.date === today && (x.shift || 1) === sh.n), st = mins(sh.start);
      let s1;
      if (a) { const lm = mins(hm(a.inAt)) - st; present++; if (lm > 0) late++; s1 = `<span class="ok">حاضر ${hhmm(a.inAt)}</span>${lm > 0 ? ` <span class="bad">تأخير ${lm} د</span>` : ''}${a.outAt ? ` · انصرف ${hhmm(a.outAt)}` : ''}`; }
      else if (nm > st + 5) { absent++; s1 = '<span class="bad">غائب</span>'; }
      else { waiting++; s1 = '<span class="muted">لم يبدأ</span>'; }
      rows.push(`<tr><td>${esc(u.name)}</td><td>${sh.n === 1 ? 'الأولى' : 'الثانية'} (${esc(sh.start)})</td><td colspan="2">${s1}</td></tr>`);
    });
  });
  const pend = (S.attRequests || []).filter(r => r.status === 'pending').length;
  return `<div class="kpis"><div class="kpi"><div class="n">${present}</div><div class="l">حاضر</div></div><div class="kpi"><div class="n" style="color:#e07070">${late}</div><div class="l">متأخر</div></div>
  <div class="kpi"><div class="n" style="color:#e07070">${absent}</div><div class="l">غائب</div></div><div class="kpi"><div class="n">${waiting}</div><div class="l">لم يبدأ</div></div></div>
  ${pend ? `<button class="btn" onclick="attTab('requests')">لديك ${pend} طلب بانتظار الاعتماد</button>` : ''}
  <div class="card"><table><tr><th>الموظف</th><th>الفترة</th><th colspan="2">الحالة</th></tr>${rows.join('') || '<tr><td colspan="4" class="muted">لا يوجد موظفون</td></tr>'}</table></div>
  <button class="btn sec" onclick="view(siteCodeView)">📟 عرض رمز الموقع المتغيّر</button>`;
}
function requestsAdmin() {
  const L = (S.attRequests || []).slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.createdAt - a.createdAt).slice(0, 60);
  setTimeout(async () => { for (const im of document.querySelectorAll('img[data-ph]')) { const d = await photoGet(im.dataset.ph); if (d && im.isConnected) im.src = d; } }, 0);
  return L.map(r => `<div class="card"><div class="row" style="gap:10px;align-items:center">${r.evidence && r.evidence.photo ? `<img data-ph="${esc(r.evidence.photo)}" onclick="showPhoto('${esc(r.evidence.photo)}')" style="width:60px;height:60px;object-fit:cover;border-radius:10px;background:#0003">` : ''}
    <div class="sp"><b>${esc(user(r.userId).name || '')}</b> — ${REQ_AR[r.kind]}<div class="muted">${esc(r.date)} · ${r.shift === 2 ? 'الفترة الثانية' : 'الفترة الأولى'} · ${reqDetail(r)}</div><div>${ST_AR[r.status]}${r.note ? ' — ' + esc(r.note) : ''}</div></div></div>
    ${r.status === 'pending' ? `<div class="muted">${chainTxt(r)}</div>` + (canDecide(r) ? `<div class="row" style="gap:8px"><button class="btn grn sm sp" onclick="decideReq('${r.id}','approved')">اعتماد</button><button class="btn red sm sp" onclick="decideReq('${r.id}','rejected')">رفض</button></div>` : '') : ''}</div>`).join('') || '<p class="muted center">لا توجد طلبات</p>';
}
window.decideReq = async (id, status) => {
  if (!navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت');
  const note = status === 'rejected' ? (prompt('سبب الرفض (اختياري)') || '') : '';
  const r = await api('push', { records: [{ type: 'attRequests', id, data: { status, note } }] });
  if (!r || !r.ok || (r.rejected || []).length) return toast((r && (r.reasons || [])[0]) || 'تعذّر الحفظ');
  await sync(true); toast(status === 'approved' ? 'تم الاعتماد ✅' : 'تم الرفض');
  const top = stack[stack.length - 1]; if (top) top[0](...top[1]);
};

// ---- كشف الرواتب الشهري (التأخير، الخروج المبكر، العمل الإضافي فوق 8 ساعات يومياً — المادة 98) ----
let payMonth = null;
function payrollCalc(ym, recs, users, reqsIn) {
  recs = recs || S.attendance || []; users = users || marketers();
  const [Y, M] = ym.split('-').map(Number), days = new Date(Y, M, 0).getDate(), today = todayStr(), out = [], grace = Math.max(0, +hrCfg().grace || 0);
  const reqs = (reqsIn || S.attRequests || []).filter(r => r.status === 'approved');
  users.forEach(u => {
    const p = prof(u.id), row = { id: u.id, name: u.name, sched: 0, present: 0, absent: 0, excused: 0, late: 0, early: 0, worked: 0, overtime: 0, fixes: 0, noOut: 0, absentDays: 0, leaveDays: { annual: 0, sick: 0, emergency: 0 }, holidays: 0, dayMin: 0, shiftsPerDay: 0, otApproved: 0 };
    for (let d = 1; d <= days; d++) {
      const date = `${ym}-${String(d).padStart(2, '0')}`; if (date > today || date < (p.since || '') || isOffDay(p, date)) continue;
      if (isHoliday(date)) { row.holidays++; continue; }
      const lv = reqs.find(r => r.userId === u.id && ['annual', 'sick', 'emergency'].includes(r.kind) && date >= r.date && date <= (r.dateTo || r.date));
      if (lv) { row.leaveDays[lv.kind]++; continue; }
      let daily = 0, missed = 0; const L = shiftsOf(p, date);
      if (!row.shiftsPerDay) { row.shiftsPerDay = L.length; row.dayMin = L.reduce((t, sh) => { let x = mins(sh.end) - mins(sh.start); if (x <= 0) x += 1440; return t + x; }, 0); }
      L.forEach(sh => {
        const st = mins(sh.start); let en = mins(sh.end); if (en <= st) en += 1440;
        row.sched++;
        const a = recs.find(x => x.userId === u.id && x.date === date && (x.shift || 1) === sh.n);
        const R = reqs.filter(r => r.userId === u.id && r.date === date && (r.shift || 1) === sh.n);
        const fix = fld => { const c = R.filter(r => (r.kind === 'correction' || r.kind === 'offline') && r.field === fld).pop(); if (c) { row.fixes++; return mins(c.time); } return null; };
        let inM = fix('in'), outM = fix('out');
        if (inM == null && a) inM = mins(hm(a.inAt));
        if (outM == null && a && a.outAt) outM = mins(hm(a.outAt));
        const leaves = R.filter(r => r.kind === 'leave').map(r => [mins(r.from), mins(r.to)]);
        const covered = (x, y) => leaves.reduce((t, [f, e]) => t + Math.max(0, Math.min(y, e) - Math.max(x, f)), 0);
        if (inM == null) { if (covered(st, en) >= en - st) row.excused++; else { row.absent++; missed++; } return; }
        row.present++;
        if (inM < st - 60) inM += 1440;
        const lt = Math.max(0, inM - st - covered(st, inM)); if (lt > grace) row.late += lt;
        if (outM == null) { row.noOut++; return; }
        if (outM < inM) outM += 1440;
        if (outM < en) row.early += Math.max(0, en - outM - covered(outM, en));
        daily += Math.max(0, outM - inM);
      });
      if (L.length && missed === L.length) row.absentDays++;
      row.worked += daily; row.overtime += Math.max(0, daily - 480);
    }
    reqs.filter(r => r.userId === u.id && r.kind === 'overtime' && r.date.slice(0, 7) === ym).forEach(r => { let x = mins(r.to) - mins(r.from); if (x < 0) x += 1440; row.otApproved += x; });
    out.push(row);
  });
  return out;
}
const hmTxt = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
function payrollView() {
  const ym = payMonth || todayStr().slice(0, 7), rows = payrollCalc(ym);
  return `<label>الشهر</label><input type="month" value="${ym}" onchange="payMonth=this.value;attTab('payroll')">
  <div class="card" style="overflow-x:auto"><table><tr><th>الموظف</th><th>حضور</th><th>غياب</th><th>تأخير</th><th>خروج مبكر</th><th>ساعات العمل</th><th>إضافي</th></tr>
  ${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.present}/${r.sched}</td><td>${r.absent}${r.excused ? ` <small>(+${r.excused} بعذر)</small>` : ''}</td><td>${r.late} د</td><td>${r.early} د</td><td>${hmTxt(r.worked)}</td><td>${hmTxt(r.overtime)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">لا يوجد موظفون</td></tr>'}</table></div>
  <p class="muted">يُحتسب العمل الإضافي لما زاد عن 8 ساعات فعلية في اليوم (المادة 98)، وتُطبَّق التصحيحات والاستئذانات المعتمدة. الأيام تُحسب حسب الدوام الحالي لكل موظف.</p>
  <button class="btn" onclick="exportPayroll()">${ic('excel')} تصدير كشف الرواتب Excel</button>`;
}
window.exportPayroll = () => {
  const ym = payMonth || todayStr().slice(0, 7), rows = [['الموظف', 'الفترات المجدولة', 'حضور', 'غياب', 'غياب بعذر', 'دقائق التأخير', 'دقائق الخروج المبكر', 'ساعات العمل', 'ساعات إضافية', 'بدون انصراف', 'تصحيحات معتمدة']];
  payrollCalc(ym).forEach(r => rows.push([r.name, r.sched, r.present, r.absent, r.excused, r.late, r.early, (r.worked / 60).toFixed(2), (r.overtime / 60).toFixed(2), r.noOut, r.fixes]));
  const name = `كشف-الرواتب-${ym}.csv`, b64 = csvB64(rows);
  if (A) A.saveFile(name, b64, 'text/csv'); else { const x = document.createElement('a'); x.href = 'data:text/csv;base64,' + b64; x.download = name; x.click(); }
};

// ---- رمز الموقع المتغيّر (يُعرض على شاشة المشرف أو الاستقبال) ----
let codePlace = null, codeTimer = null;
function siteCodeView() {
  if (!(ME.role === 'admin' || isApprover(ME))) return home();
  const places = [...new Set((S.marketers || []).map(p => String(p.place || '').trim()).concat((S.sites || []).filter(x => x.active !== false).map(x => String(x.name || '').trim())).filter(Boolean))];
  if (!codePlace || !places.includes(codePlace)) codePlace = places[0] || null;
  $('#app').innerHTML = hdr('رمز الموقع') + `<div class="wrap">
  ${places.length ? `<label>الموقع</label><select onchange="codePlace=this.value;view(siteCodeView)">${places.map(x => `<option ${x === codePlace ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
  <div class="card center" style="padding:30px 10px"><div class="muted">${esc(codePlace)}</div><div id="bigcode" style="font-size:64px;font-weight:800;letter-spacing:10px;color:var(--gold2);direction:ltr">······</div><div id="codeleft" class="muted">…</div></div>
  <p class="muted center">اترك هذه الشاشة مفتوحة في الاستقبال أو مع مشرف الموقع. الرمز يتغيّر كل 30 ثانية ولا يصلح إلا لهذا الموقع.</p>` : '<p class="muted">لا توجد مواقع عمل بأسماء — اكتب «اسم موقع العمل» في بيانات الموظفين.</p>'}</div>`;
  clearTimeout(codeTimer);
  const tick = async () => {
    if (!document.getElementById('bigcode')) return;
    const r = await api('siteCode', { place: codePlace }).catch(() => null);
    if (!document.getElementById('bigcode')) return;
    if (!r || !r.ok) { $('#codeleft').textContent = (r && r.error) || 'تعذّر الاتصال — يحتاج إنترنت'; codeTimer = setTimeout(tick, 5000); return; }
    $('#bigcode').textContent = r.code;
    const end = Date.now() + r.expiresIn;
    const cd = () => { const el = document.getElementById('codeleft'); if (!el) return; const s1 = Math.max(0, Math.ceil((end - Date.now()) / 1000)); el.textContent = `يتغيّر خلال ${s1} ثانية`; if (s1 > 0) setTimeout(cd, 1000); };
    cd(); codeTimer = setTimeout(tick, r.expiresIn + 300);
  };
  if (codePlace) tick();
}
window.siteCodeView = siteCodeView; window.myLog = myLog;

/* ================= التشغيل ================= */
(async () => {
  await idb();
  S = await kvGet('state');
  if (CLOUD) {
    const snap = await kvGet('snap');
    if (!S) { S = seed(); S.users = []; }
    pendingPhotos = (await kvGet('pendingPhotos')) || [];
    if (!snap) {
      // أول تشغيل بالخادم: ترحيل البيانات المحلية (عدا المستخدمين) ورفع صورها
      S.users = []; S._since = 0; SNAP = {}; await kvSet('snap', SNAP);
      const keys = await tx('photos', 'readonly', st => st.getAllKeys());
      (keys || []).forEach(k => { if (!pendingPhotos.includes(k)) pendingPhotos.push(k); });
      await kvSet('pendingPhotos', pendingPhotos);
    } else SNAP = snap;
    ['buildings', 'units', 'inspections', 'tickets', 'contracts', 'users', 'marketers', 'attendance', 'attReports', 'attRequests', 'sites', 'hrProfiles', 'payAdjust', 'spotChecks', 'handovers', 'leads'].forEach(k => { if (!S[k]) S[k] = []; });
    await kvSet('state', S);
    setInterval(() => { if (SESSION) sync(); }, 60000);
  } else if (!S) { S = seed(); await kvSet('state', S); }
  startGPS();
  // فتح التطبيق: إذا كانت الجلسة محفوظة يدخل مباشرة دون كتابة الرمز
  const sess = CLOUD ? await kvGet('session') : null;
  if (sess && sess.token && sess.kind === 'staff' && S.users.some(u => u.id === sess.uid)) {
    SESSION = sess; ME = S.users.find(u => u.id === sess.uid);
    if (!ME.mustChange && !ME.disabled) {
      enterApp(); setTimeout(() => lockCheck(), 300); // فتح التطبيق بعد غياب أكثر من 5 دقائق يطلب الرمز
      if (navigator.onLine) refreshAfterSync();
      if (!A && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
      return;
    }
    SESSION = null; ME = null;
  }
  if (!A && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  view(loginScreen);
})();
window.view = view; window.unitList = unitList; window.pendingList = pendingList; window.home = home; window.techHome = techHome; window.vault = vault;
