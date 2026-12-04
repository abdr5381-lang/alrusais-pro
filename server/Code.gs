/**
 * خادم تطبيق شركة منصور الرصيص — Google Apps Script
 * البيانات: ملف Google Sheets — الصور: مجلد في Google Drive (من مساحة Google One)
 * التثبيت: الصق هذا الملف كاملاً، شغّل الدالة setup مرة واحدة، ثم Deploy كـ Web app
 * (Execute as: Me — Who has access: Anyone)
 */

var TYPES = ['buildings', 'units', 'inspections', 'tickets', 'contracts', 'users', 'config', 'marketers', 'attendance', 'attReports'];
var GEO_RADIUS = 20; // متر — نطاق الحضور حول موقع العمل
var MAX_ACC = 35;    // متر — أضعف دقة GPS مقبولة عند الحضور
var TOKEN_DAYS = 30;
var APP_NAME = 'شركة منصور الرصيص';

/* ============ التهيئة ============ */
function setup() {
  var ss = book_();
  photosFolder_();
  ensureUsers_();
  // مؤقت كشوف الحضور: كل 5 دقائق
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'attendanceTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('attendanceTick').timeBased().everyMinutes(5).create();
  Logger.log('رصيد الإيميلات المتبقي اليوم: ' + MailApp.getRemainingDailyQuota());
  Logger.log('جاهز ✅ ملف البيانات: ' + ss.getUrl());
}

function props_() { return PropertiesService.getScriptProperties(); }

function mainFolder_() {
  var p = props_(), id = p.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder(APP_NAME + ' — تطبيق الجرد');
  p.setProperty('FOLDER_ID', f.getId());
  return f;
}

function photosFolder_() {
  var p = props_(), id = p.getProperty('PHOTOS_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = mainFolder_().createFolder('الصور');
  p.setProperty('PHOTOS_ID', f.getId());
  return f;
}

function book_() {
  var p = props_(), id = p.getProperty('BOOK_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(APP_NAME + ' — قاعدة بيانات الجرد');
    p.setProperty('BOOK_ID', ss.getId());
    var r = ss.getSheets()[0];
    r.setName('records');
    r.appendRow(['type', 'id', 'updatedAt', 'deleted', 'json']);
    ss.insertSheet('creds').appendRow(['userId', 'salt', 'pinHash', 'vaultHash']);
    ss.insertSheet('photos').appendRow(['id', 'fileId', 'createdAt']);
    try { DriveApp.getFileById(ss.getId()).moveTo(mainFolder_()); } catch (e) {}
  }
  return ss;
}

function sheet_(name) { return book_().getSheetByName(name); }

/* ============ السجلات ============ */
function readRecords_() {
  var sh = sheet_('records'), v = sh.getDataRange().getValues(), rows = [];
  for (var i = 1; i < v.length; i++) {
    rows.push({ row: i + 1, type: String(v[i][0]), id: String(v[i][1]), updatedAt: Number(v[i][2]) || 0,
      deleted: v[i][3] === true || v[i][3] === 'TRUE', json: String(v[i][4] || '') });
  }
  return { sh: sh, rows: rows };
}

function recData_(r) { try { return r.json ? JSON.parse(r.json) : null; } catch (e) { return null; } }

function writeRecords_(list) {
  // list: [{type,id,data,deleted}]
  if (!list.length) return Date.now();
  var all = readRecords_(), idx = {}, now = Date.now(), appends = [];
  all.rows.forEach(function (r) { idx[r.type + '|' + r.id] = r; });
  list.forEach(function (x) {
    var key = x.type + '|' + x.id, ex = idx[key];
    var json = x.deleted ? '' : JSON.stringify(x.data);
    var row = [x.type, x.id, now, !!x.deleted, json];
    if (ex) { all.sh.getRange(ex.row, 1, 1, 5).setValues([row]); ex.json = json; ex.deleted = !!x.deleted; ex.updatedAt = now; }
    else { appends.push(row); idx[key] = { type: x.type, id: x.id, json: json, deleted: !!x.deleted }; }
  });
  if (appends.length) all.sh.getRange(all.sh.getLastRow() + 1, 1, appends.length, 5).setValues(appends);
  return now;
}

function findRecord_(type, id) {
  var rows = readRecords_().rows;
  for (var i = 0; i < rows.length; i++) if (rows[i].type === type && rows[i].id === id && !rows[i].deleted) return recData_(rows[i]);
  return null;
}

function allOf_(type, rows) {
  return (rows || readRecords_().rows).filter(function (r) { return r.type === type && !r.deleted; }).map(recData_).filter(Boolean);
}

/* ============ المستخدمون والرموز ============ */
function hash_(salt, pin) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '::' + pin, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(d);
}

function creds_() {
  var sh = sheet_('creds'), v = sh.getDataRange().getValues(), m = {};
  for (var i = 1; i < v.length; i++) m[String(v[i][0])] = { row: i + 1, salt: String(v[i][1]), pinHash: String(v[i][2]), vaultHash: String(v[i][3]) };
  return { sh: sh, map: m };
}

function setCreds_(userId, pin, vaultPin) {
  var c = creds_(), ex = c.map[userId];
  var salt = ex ? ex.salt : Utilities.getUuid();
  var pinHash = pin ? hash_(salt, pin) : (ex ? ex.pinHash : '');
  var vaultHash = vaultPin ? hash_(salt, 'vault:' + vaultPin) : (ex ? ex.vaultHash : '');
  var row = [userId, salt, pinHash, vaultHash];
  if (ex) c.sh.getRange(ex.row, 1, 1, 4).setValues([row]); else c.sh.appendRow(row);
}

function ensureUsers_() {
  if (allOf_('users').length) return;
  var users = [
    { id: 'u_mansour', name: 'الشيخ منصور عبدالمحسن الرصيص', title: 'المدير العام', user: 'mansour', role: 'admin', vault: true, mustChange: false, deviceId: null },
    { id: 'u_abdulraoof', name: 'المهندس عبدالرؤوف حسن', user: 'abdulraoof', role: 'admin', vault: true, mustChange: true, keyMaster: true, deviceId: null },
    { id: 'u_sultan', name: 'الشيخ سلطان بن منصور الرصيص', user: 'sultan', role: 'admin', vault: true, mustChange: false, deviceId: null }
  ];
  writeRecords_(users.map(function (u) { return { type: 'users', id: u.id, data: u }; }));
  setCreds_('u_abdulraoof', '1234', '');
}

/* ============ الجلسات ============ */
function newToken_(info) {
  var t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  info.exp = Date.now() + TOKEN_DAYS * 864e5;
  props_().setProperty('tok_' + t, JSON.stringify(info));
  return t;
}

function session_(token) {
  if (!token) return null;
  var raw = props_().getProperty('tok_' + token);
  if (!raw) return null;
  var s = JSON.parse(raw);
  if (s.exp < Date.now()) { props_().deleteProperty('tok_' + token); return null; }
  return s;
}

function cleanTokens_() {
  var p = props_(), all = p.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('tok_') === 0) { try { if (JSON.parse(all[k]).exp < now) p.deleteProperty(k); } catch (e) { p.deleteProperty(k); } }
  });
}

function tooMany_(key) {
  var c = CacheService.getScriptCache(), n = Number(c.get('fail_' + key) || 0);
  return n >= 8;
}
function failed_(key) {
  var c = CacheService.getScriptCache(), n = Number(c.get('fail_' + key) || 0) + 1;
  c.put('fail_' + key, String(n), 900);
}

/* ============ نقطة الدخول ============ */
function doGet() {
  return ContentService.createTextOutput('خادم ' + APP_NAME + ' يعمل ✅');
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad_request' }); }
  try {
    var fn = ACTIONS[req.action];
    if (!fn) return out_({ ok: false, error: 'unknown_action' });
    if (fn.open) return out_(fn(req));
    var s = session_(req.token);
    if (!s) return out_({ ok: false, error: 'auth' });
    if (s.kind === 'staff') {
      var me = findRecord_('users', s.uid);
      if (!me) return out_({ ok: false, error: 'auth' });
      s.me = me;
    }
    return out_(fn(req, s));
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function locked_(f) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return f(); } finally { lock.releaseLock(); }
}

/* ============ العمليات ============ */
var ACTIONS = {};

ACTIONS.ping = function () { return { ok: true, now: Date.now() }; };
ACTIONS.ping.open = true;

ACTIONS.login = function (req) {
  ensureUsers_();
  var un = String(req.user || '').trim().toLowerCase(), pin = String(req.pin || '');
  if (!un || !pin) return { ok: false, error: 'أدخل اسم المستخدم والرمز' };
  if (tooMany_(un)) return { ok: false, error: 'محاولات كثيرة — حاول بعد 15 دقيقة' };
  var users = allOf_('users'), me = null;
  for (var i = 0; i < users.length; i++) if (String(users[i].user).toLowerCase() === un) me = users[i];
  var c = me && creds_().map[me.id];
  if (!me || !c || !c.pinHash || hash_(c.salt, pin) !== c.pinHash) { failed_(un); return { ok: false, error: 'بيانات الدخول غير صحيحة' }; }
  if (Math.random() < 0.05) cleanTokens_();
  return { ok: true, token: newToken_({ kind: 'staff', uid: me.id }), me: me, mustChange: !!me.mustChange };
};
ACTIONS.login.open = true;

ACTIONS.tenantLogin = function (req) {
  var no = String(req.contractNo || '').trim(), ph = String(req.phone || '').replace(/\D/g, '');
  if (!no || ph.length < 9) return { ok: false, error: 'أدخل رقم العقد ورقم الجوال' };
  if (tooMany_('t_' + no)) return { ok: false, error: 'محاولات كثيرة — حاول بعد 15 دقيقة' };
  var cs = allOf_('contracts'), c = null;
  for (var i = 0; i < cs.length; i++) {
    var cp = String(cs[i].phone || '').replace(/\D/g, '');
    if (String(cs[i].no) === no && cp.slice(-9) === ph.slice(-9)) c = cs[i];
  }
  if (!c) { failed_('t_' + no); return { ok: false, error: 'لا يوجد عقد مطابق لرقم العقد والجوال' }; }
  return { ok: true, token: newToken_({ kind: 'tenant', contractId: c.id, unitId: c.unitId }), contract: c };
};
ACTIONS.tenantLogin.open = true;

ACTIONS.pull = function (req, s) {
  var since = Number(req.since) || 0, rows = readRecords_().rows, now = Date.now();
  var changed = rows.filter(function (r) { return r.updatedAt > since; });
  var allow;
  if (s.kind === 'tenant') {
    var unit = null, units = allOf_('units', rows);
    for (var i = 0; i < units.length; i++) if (units[i].id === s.unitId) unit = units[i];
    allow = function (r, d) {
      if (r.type === 'contracts') return r.id === s.contractId;
      if (r.type === 'units') return r.id === s.unitId;
      if (r.type === 'buildings') return unit && r.id === unit.bId;
      if (r.type === 'inspections') return d && d.unitId === s.unitId && d.status === 'approved';
      if (r.type === 'tickets') return d && d.unitId === s.unitId && d.from === 'tenant';
      return r.type === 'config';
    };
  } else if (s.me.role === 'marketing') {
    allow = function (r, d) {
      if (r.type === 'attendance') return d && d.userId === s.me.id;
      if (r.type === 'attReports') return false;
      if (r.type === 'marketers' || r.type === 'users') return r.id === s.me.id;
      return r.type === 'buildings' || r.type === 'units' || r.type === 'config';
    };
  } else if (s.me.role === 'tech') {
    allow = function (r, d) {
      if (r.type === 'attendance' || r.type === 'attReports') return false;
      if (r.type === 'tickets') return d && d.techId === s.me.id;
      if (r.type === 'users') return r.id === s.me.id;
      return r.type === 'buildings' || r.type === 'units' || r.type === 'config';
    };
  } else {
    // سجلات الحضور وكشوفه لمسؤول الحضور فقط
    allow = function (r) { return (r.type !== 'attendance' && r.type !== 'attReports') || !!s.me.attManager; };
  }
  var out = [];
  changed.forEach(function (r) {
    var d = r.deleted ? null : recData_(r);
    if (r.deleted) { if (r.type !== 'attendance') out.push({ type: r.type, id: r.id, deleted: true }); return; }
    if (allow(r, d)) out.push({ type: r.type, id: r.id, data: d });
  });
  return { ok: true, now: now, records: out };
};

ACTIONS.push = function (req, s) {
  var list = (req.records || []).filter(function (x) { return x && TYPES.indexOf(x.type) >= 0 && x.id; });
  var accepted = [], rejected = [];
  return locked_(function () {
    list.forEach(function (x) {
      var ok = false;
      if (s.kind === 'tenant') {
        if (x.type === 'tickets' && !x.deleted && x.data && x.data.unitId === s.unitId && x.data.from === 'tenant') ok = true;
        if (x.type === 'contracts' && x.id === s.contractId && !x.deleted && x.data) {
          var cur = findRecord_('contracts', x.id);
          if (cur) { cur.signed = !!x.data.signed; cur.signedAt = x.data.signedAt || null; cur.signature = x.data.signature || null; x.data = cur; ok = true; }
        }
      } else if (x.type === 'attReports') {
        ok = false; // تصدر من الخادم فقط
      } else if (x.type === 'attendance') {
        var res = attendanceCheck_(x, s);
        if (res.ok) {
          x.data = res.data; ok = true;
          if (res.bindUser) accepted.push({ type: 'users', id: res.bindUser.id, data: res.bindUser }); // ربط الجوال بالموظف عند أول حضور
        } else { x.reason = res.error; }
      } else if (x.type === 'marketers') {
        ok = !!s.me.keyMaster;
      } else if (x.type === 'users') {
        if (s.me.keyMaster) {
          ok = true;
          if (x.data) { delete x.data.pin; delete x.data.vaultPin; }
        }
      } else if (s.me.role === 'marketing') {
        ok = false;
      } else if (s.me.role === 'tech') {
        ok = (x.type === 'tickets' || x.type === 'units') && !x.deleted;
      } else {
        ok = true;
      }
      (ok ? accepted : rejected).push(x);
    });
    var now = writeRecords_(accepted);
    return { ok: true, now: now, accepted: accepted.length, rejected: rejected.map(function (x) { return x.type + '|' + x.id; }),
      reasons: rejected.filter(function (x) { return x.reason; }).map(function (x) { return x.reason; }) };
  });
};

/* الحضور والانصراف: لا يُعدَّل ولا يُحذف — يسجّله صاحبه فقط، وتوقيت الخادم هو المعتمد */
function distM_(a, b) {
  var R = 6371000, r = function (x) { return x * Math.PI / 180; };
  var dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
  var h = Math.pow(Math.sin(dLa / 2), 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.pow(Math.sin(dLo / 2), 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function riyadh_(fmt) { return Utilities.formatDate(new Date(), 'Asia/Riyadh', fmt); }
function hm_(t) { var m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; }
function shiftOf_(prof, n) {
  if (n === 2) return { start: prof.s2Start || '', end: prof.s2End || '' };
  return { start: prof.s1Start || prof.shiftStart || '', end: prof.s1End || prof.shiftEnd || '' };
}
function attendanceCheck_(x, s) {
  if (s.kind !== 'staff' || s.me.role !== 'marketing') return { ok: false, error: 'تسجيل الحضور لموظفي الحضور والانصراف فقط' };
  if (x.deleted || !x.data || x.data.userId !== s.me.id) return { ok: false, error: 'غير مسموح' };
  var prof = findRecord_('marketers', s.me.id);
  if (!prof || prof.lat == null || prof.lng == null) return { ok: false, error: 'لم يُحدَّد موقع عملك بعد' };
  var now = Date.now(), d = x.data, n = Number(d.shift) === 2 ? 2 : 1, today = riyadh_('yyyy-MM-dd');
  // ===== طبقة الأمان: رمز لمرة واحدة + سلامة الجهاز + ربط الجوال + شبكة الموقع =====
  var sec = d.sec;
  if (!sec || !d.nonce) return { ok: false, error: 'حدّث التطبيق إلى الإصدار 1.9 أو أحدث' };
  var cache = CacheService.getScriptCache(), nk = 'nonce_' + s.me.id + '_' + String(d.nonce);
  if (!cache.get(nk)) return { ok: false, error: 'انتهت صلاحية الطلب — أعد المحاولة' };
  cache.remove(nk);
  if (sec.mock) return { ok: false, error: 'تم اكتشاف موقع وهمي (Fake GPS) — أغلق تطبيق تزييف الموقع' };
  if (sec.root) return { ok: false, error: 'الجوال مكسور الحماية (Root) — التسجيل منه غير مسموح' };
  if (sec.emu) return { ok: false, error: 'التسجيل من محاكي غير مسموح' };
  var dev = String(d.deviceId || '');
  if (!dev) return { ok: false, error: 'تعذّر التعرف على الجوال' };
  if (s.me.deviceId && s.me.deviceId !== dev) return { ok: false, error: 'هذا الجوال غير معتمد لحسابك — تواصل مع المهندس عبدالرؤوف' };
  var bss = (prof.bssids || []).map(function (b) { return String(b).trim().toLowerCase(); }).filter(Boolean);
  if (bss.length && bss.indexOf(String(sec.bssid || '').toLowerCase()) < 0) return { ok: false, error: 'يجب الاتصال بشبكة Wi-Fi موقع العمل' };
  var flags = [];
  if (sec.vpn) flags.push('vpn');
  if (sec.dev) flags.push('dev');
  if (sec.adb) flags.push('adb');
  var secRec = { flags: flags, bssid: sec.bssid || null, ssid: sec.ssid || null, model: String(sec.model || '').slice(0, 60), app: String(sec.app || '').slice(0, 20), dev: dev };
  var bindUser = null;
  if (!s.me.deviceId) { bindUser = JSON.parse(JSON.stringify(s.me)); bindUser.deviceId = dev; }
  if (d.date !== today) return { ok: false, error: 'تاريخ الجوال غير صحيح — اضبط التاريخ والوقت تلقائياً' };
  if (x.id !== 'att_' + s.me.id + '_' + today + '_' + n) return { ok: false, error: 'غير مسموح' };
  var sh = shiftOf_(prof, n), cur = findRecord_('attendance', x.id);
  if (!cur) {
    if (!sh.start || !sh.end) return { ok: false, error: 'هذه الفترة غير محددة في دوامك' };
    var nowM = hm_(riyadh_('HH:mm')), st = hm_(sh.start), en = hm_(sh.end);
    if (nowM < st - 30) return { ok: false, error: 'لم يبدأ وقت الحضور بعد (يبدأ قبل ' + sh.start + ' بـ 30 دقيقة)' };
    if (nowM > st + 5) return { ok: false, error: 'أُقفل الحضور — مسموح حتى 5 دقائق بعد ' + sh.start };
    if (!d.inGps || !d.inPhoto) return { ok: false, error: 'الحضور يحتاج الموقع والصورة' };
    if (!d.inLive || d.inLive.passed !== true) return { ok: false, error: 'لم يجتز التحقق من الوجه الحي' };
    if (Number(d.inGps.acc) > MAX_ACC) return { ok: false, error: 'دقة GPS ضعيفة (±' + Math.round(d.inGps.acc) + ' م) — اقترب من نافذة أو مكان مكشوف وأعد المحاولة' };
    var dist = distM_(d.inGps, { lat: Number(prof.lat), lng: Number(prof.lng) });
    if (dist > GEO_RADIUS) return { ok: false, error: 'أنت خارج موقع العمل (' + Math.round(dist) + ' م)' };
    return { ok: true, bindUser: bindUser, data: { id: x.id, userId: s.me.id, date: today, shift: n, inAt: now, inGps: d.inGps, inDist: Math.round(dist * 10) / 10, inPhoto: d.inPhoto,
      inSec: secRec, inLive: { challenges: (d.inLive.challenges || []).slice(0, 4), ms: Number(d.inLive.ms) || null, engine: String(d.inLive.engine || '').slice(0, 20) },
      shiftStart: sh.start, shiftEnd: sh.end, outAt: null, outGps: null } };
  }
  if (cur.outAt) return { ok: false, error: 'سُجّل الانصراف لهذه الفترة مسبقاً' };
  if (!d.outGps) return { ok: false, error: 'الانصراف يحتاج الموقع' };
  var enO = hm_(cur.shiftEnd || sh.end);
  if (enO != null && cur.date === today && hm_(riyadh_('HH:mm')) > enO + 30) return { ok: false, error: 'انتهت مهلة الانصراف (30 دقيقة بعد ' + (cur.shiftEnd || sh.end) + ')' };
  if (cur.date !== today) return { ok: false, error: 'انتهت مهلة الانصراف' };
  cur.outAt = now; cur.outGps = d.outGps; cur.outSec = secRec;
  cur.outDist = Math.round(distM_(d.outGps, { lat: Number(prof.lat), lng: Number(prof.lng) }) * 10) / 10;
  return { ok: true, data: cur };
}

ACTIONS.attNonce = function (req, s) {
  if (s.kind !== 'staff' || s.me.role !== 'marketing') return { ok: false, error: 'غير مسموح' };
  var nonce = Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('nonce_' + s.me.id + '_' + nonce, '1', 180);
  return { ok: true, nonce: nonce, now: Date.now() };
};

ACTIONS.setCreds = function (req, s) {
  if (s.kind !== 'staff') return { ok: false, error: 'غير مسموح' };
  var target = String(req.userId || ''), self = target === s.me.id;
  if (!s.me.keyMaster && !(self && s.me.mustChange)) return { ok: false, error: 'إدارة الرموز للمهندس عبدالرؤوف فقط' };
  var pin = String(req.pin || ''), vp = String(req.vaultPin || '');
  if (pin && pin.length < 6) return { ok: false, error: 'الرمز السري 6 خانات على الأقل' };
  return locked_(function () {
    setCreds_(target, pin, vp);
    if (self && s.me.mustChange && pin) { s.me.mustChange = false; writeRecords_([{ type: 'users', id: s.me.id, data: s.me }]); }
    return { ok: true };
  });
};

ACTIONS.verifyVault = function (req, s) {
  if (s.kind !== 'staff' || !s.me.vault) return { ok: false, error: 'لا تملك صلاحية الخزنة' };
  var c = creds_().map[s.me.id];
  if (!c || !c.vaultHash) return { ok: false, error: 'لم يُحدَّد رمز خزنة لحسابك — تواصل مع المهندس عبدالرؤوف' };
  if (tooMany_('v_' + s.me.id)) return { ok: false, error: 'محاولات كثيرة — حاول بعد 15 دقيقة' };
  if (hash_(c.salt, 'vault:' + String(req.vaultPin || '')) !== c.vaultHash) { failed_('v_' + s.me.id); return { ok: false, error: 'رمز الخزنة غير صحيح' }; }
  return { ok: true };
};

ACTIONS.bindDevice = function (req, s) {
  if (s.kind !== 'staff') return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var me = findRecord_('users', s.me.id);
    if (me.deviceId && me.deviceId !== req.deviceId) return { ok: false, error: 'حسابك مربوط بجهاز آخر' };
    if (!me.deviceId) { me.deviceId = String(req.deviceId || ''); writeRecords_([{ type: 'users', id: me.id, data: me }]); }
    return { ok: true, user: me };
  });
};

ACTIONS.resetDevice = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var u = findRecord_('users', String(req.userId || ''));
    if (!u) return { ok: false, error: 'مستخدم غير موجود' };
    u.deviceId = null; writeRecords_([{ type: 'users', id: u.id, data: u }]);
    return { ok: true, user: u };
  });
};

ACTIONS.upPhoto = function (req, s) {
  var id = String(req.id || ''), data = String(req.data || '');
  var m = data.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!id || !m) return { ok: false, error: 'صورة غير صالحة' };
  return locked_(function () {
    var sh = sheet_('photos'), v = sh.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) return { ok: true, existed: true };
    var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], id + (m[1] === 'image/png' ? '.png' : '.jpg'));
    var f = photosFolder_().createFile(blob);
    sh.appendRow([id, f.getId(), Date.now()]);
    return { ok: true };
  });
};

ACTIONS.getPhotos = function (req, s) {
  var ids = (req.ids || []).slice(0, 12).map(String), want = {}, out = {};
  ids.forEach(function (x) { want[x] = true; });
  // صور السلفي للحضور: لمسؤول الحضور وصاحبها فقط
  if (!(s.kind === 'staff' && s.me.attManager)) {
    allOf_('attendance').forEach(function (a) { if (a.inPhoto && want[a.inPhoto] && !(s.kind === 'staff' && a.userId === s.me.id)) delete want[a.inPhoto]; });
  }
  var v = sheet_('photos').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) {
    var id = String(v[i][0]);
    if (want[id]) {
      try {
        var b = DriveApp.getFileById(String(v[i][1])).getBlob();
        out[id] = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
      } catch (e) {}
    }
  }
  return { ok: true, photos: out };
};

/* ============ كشوف الحضور التلقائية (تُرسل للمسؤول) ============ */
function hhmmOf_(ts) { return ts ? Utilities.formatDate(new Date(ts), 'Asia/Riyadh', 'HH:mm') : ''; }
function attendanceTick() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try { attendanceTickRun_(); } finally { lock.releaseLock(); }
}
function attendanceTickRun_() {
  var rows = readRecords_().rows, p = props_();
  var users = allOf_('users', rows), profs = {}, managers = users.filter(function (u) { return u.attManager; });
  allOf_('marketers', rows).forEach(function (m) { profs[m.id] = m; });
  var staff = users.filter(function (u) { return u.role === 'marketing' && profs[u.id]; });
  var atts = allOf_('attendance', rows);
  var nowD = new Date(), nowM = hm_(riyadh_('HH:mm'));
  var today = riyadh_('yyyy-MM-dd'), yest = Utilities.formatDate(new Date(nowD.getTime() - 864e5), 'Asia/Riyadh', 'yyyy-MM-dd');
  var reports = [];
  [[today, nowM], [yest, nowM + 1440]].forEach(function (pair) {
    var date = pair[0], cur = pair[1], groups = {};
    staff.forEach(function (u) {
      [1, 2].forEach(function (n) {
        var sh = shiftOf_(profs[u.id], n), st = hm_(sh.start), en = hm_(sh.end);
        if (st == null || en == null) return;
        if (en <= st) en += 1440; // فترة تمتد بعد منتصف الليل
        [['in', sh.start, st + 6], ['out', sh.end, en + 31]].forEach(function (g) {
          var key = g[0] + '_' + n + '_' + g[1].replace(':', '');
          (groups[key] = groups[key] || { kind: g[0], n: n, time: g[1], due: g[2], st: st, en: en, list: [] }).list.push(u);
        });
      });
    });
    Object.keys(groups).forEach(function (key) {
      var g = groups[key], id = 'rep_' + date + '_' + key;
      if (cur < g.due || cur > g.due + 180) return; // لا نرسل كشوفاً قديمة جداً
      if (p.getProperty(id)) return;
      var rws = g.list.map(function (u) {
        var a = null;
        atts.forEach(function (x) { if (x.userId === u.id && x.date === date && (Number(x.shift) || 1) === g.n) a = x; });
        var r = { userId: u.id, name: u.name, inAt: a ? a.inAt : null, outAt: a ? a.outAt : null, inDist: a ? a.inDist : null, inPhoto: a ? a.inPhoto : null,
          flags: a ? [].concat((a.inSec && a.inSec.flags) || [], (a.outSec && a.outSec.flags) || []).filter(function (f, i, arr) { return arr.indexOf(f) === i; }) : [] };
        if (!a) r.status = 'absent';
        else if (g.kind === 'in') {
          var im = hm_(hhmmOf_(a.inAt)); if (im < g.st - 60) im += 1440;
          var late = im - g.st; r.status = late > 0 ? 'late' : 'ontime'; if (late > 0) r.lateMin = late;
        } else if (!a.outAt) r.status = 'noout';
        else {
          var om = hm_(hhmmOf_(a.outAt)); if (om < g.st) om += 1440;
          var early = g.en - om; r.status = early > 0 ? 'early' : 'out'; if (early > 0) r.earlyMin = early;
        }
        return r;
      });
      var rep = { id: id, date: date, kind: g.kind, shift: g.n, time: g.time, createdAt: Date.now(), rows: rws };
      reports.push(rep);
      p.setProperty(id, '1');
    });
  });
  if (!reports.length) return;
  writeRecords_(reports.map(function (r) { return { type: 'attReports', id: r.id, data: r }; }));
  var to = managers.map(function (m) { return String(m.email || '').trim(); }).filter(function (e) { return /@/.test(e); });
  if (to.length) reports.forEach(function (r) { try { mailReport_(r, to); } catch (e) { Logger.log('mail: ' + e); } });
}
function photoBlob_(pid) {
  if (!pid) return null;
  var v = sheet_('photos').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === pid) { try { return DriveApp.getFileById(String(v[i][1])).getBlob(); } catch (e) { return null; } }
  return null;
}
function mailReport_(r, to) {
  var shl = r.shift === 2 ? 'الفترة الثانية' : 'الفترة الأولى';
  var title = (r.kind === 'in' ? 'كشف بداية الدوام' : 'كشف نهاية الدوام') + ' — ' + shl + ' (' + r.time + ') — ' + r.date;
  var lbl = { ontime: ['حاضر', '#1a7f37'], late: ['متأخر', '#b42318'], absent: ['غائب', '#b42318'], out: ['انصرف', '#1a7f37'], early: ['انصرف مبكراً', '#b42318'], noout: ['لم يبصم انصراف', '#b42318'] };
  var imgs = {}, n = 0;
  var trs = r.rows.map(function (x) {
    var L = lbl[x.status] || [x.status, '#333'], extra = x.lateMin ? ' ' + x.lateMin + ' د' : x.earlyMin ? ' ' + x.earlyMin + ' د' : '';
    var img = '';
    var b = photoBlob_(x.inPhoto);
    if (b) { var k = 'p' + (n++); imgs[k] = b; img = '<img src="cid:' + k + '" width="90" height="90" style="object-fit:cover;border-radius:8px">'; }
    return '<tr><td style="padding:6px;border-bottom:1px solid #ddd">' + img + '</td><td style="padding:6px;border-bottom:1px solid #ddd"><b>' + x.name + '</b></td>' +
      '<td style="padding:6px;border-bottom:1px solid #ddd;color:' + L[1] + '"><b>' + L[0] + extra + '</b></td>' +
      '<td style="padding:6px;border-bottom:1px solid #ddd">' + (x.inAt ? 'حضور ' + hhmmOf_(x.inAt) : '—') + (x.outAt ? '<br>انصراف ' + hhmmOf_(x.outAt) : '') + (x.inDist != null ? '<br>' + x.inDist + ' م' : '') + ((x.flags || []).length ? '<br><span style="color:#b54708">⚠ ' + x.flags.map(function (f) { return FLAG_AR[f] || f; }).join('، ') + '</span>' : '') + '</td></tr>';
  }).join('');
  var html = '<div dir="rtl" style="font-family:Tahoma,Arial;color:#0b1730"><h2 style="color:#a8823a">' + APP_NAME + '</h2><h3>' + title + '</h3>' +
    '<table style="border-collapse:collapse;width:100%">' + (trs || '<tr><td>لا يوجد موظفون</td></tr>') + '</table>' +
    '<p style="color:#777;font-size:12px">التوقيت من الخادم (الرياض) ولا يمكن تعديل السجلات. صدر الكشف: ' + hhmmOf_(r.createdAt) + '</p></div>';
  MailApp.sendEmail({ to: to.join(','), subject: title, htmlBody: html, inlineImages: imgs, name: APP_NAME });
}

var FLAG_AR = { vpn: 'VPN مفعّل', dev: 'خيارات المطوّر مفعّلة', adb: 'تصحيح USB مفعّل' };
