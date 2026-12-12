/**
 * خادم تطبيق شركة منصور الرصيص — Google Apps Script
 * البيانات: ملف Google Sheets — الصور: مجلد في Google Drive (من مساحة Google One)
 * التثبيت: الصق هذا الملف كاملاً، شغّل الدالة setup مرة واحدة، ثم Deploy كـ Web app
 * (Execute as: Me — Who has access: Anyone)
 */

var TYPES = ['buildings', 'units', 'inspections', 'tickets', 'contracts', 'users', 'config', 'marketers', 'attendance', 'attReports', 'attRequests', 'sites', 'hrProfiles', 'payAdjust', 'spotChecks', 'handovers', 'leads', 'visits', 'invoices', 'payments'];
var GEO_RADIUS = 20; // متر — نطاق الحضور حول موقع العمل
var MAX_ACC = 35;    // متر — أضعف دقة GPS مقبولة عند الحضور
var TOKEN_DAYS = 30;
var SERVER_VERSION = '3.24';
// التحديث التلقائي: ملف المحمّل في Apps Script يجلب هذا الكود من GitHub
var GH_REPO = 'abdr5381-lang/alrusais-pro';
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
  Logger.log('الإصدار: ' + SERVER_VERSION + ' — التحديث التلقائي من GitHub: ' + (typeof __reloadSrc_ === 'function' ? 'مفعّل ✅' : 'غير مفعّل'));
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
    // حذف ناعم: لا يُمسح محتوى السجل أبداً — يبقى في «أرشيف المحذوفات» قابلاً للاسترجاع
    var json = x.deleted ? (ex && !ex.deleted && ex.json ? ex.json : (ex && ex.json) || (x.data ? JSON.stringify(x.data) : '')) : JSON.stringify(x.data);
    var row = [x.type, x.id, now, !!x.deleted, json];
    x._new = !ex || ex.deleted; if (ex && !ex.deleted) x._old = ex.json;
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

ACTIONS.ping = function () { return { ok: true, now: Date.now(), version: SERVER_VERSION }; };
ACTIONS.ping.open = true;
// تحقق خدمة رفع الصور (Cloudflare Worker) من صلاحية جلسة التطبيق
ACTIONS.whoami = function (req, s) { return { ok: true, kind: s.kind, uid: s.uid || null, unitId: s.unitId || null }; };

ACTIONS.login = function (req) {
  ensureUsers_();
  var un = String(req.user || '').trim().toLowerCase(), pin = String(req.pin || '');
  if (!un || !pin) return { ok: false, error: 'أدخل اسم المستخدم والرمز' };
  if (tooMany_(un)) return { ok: false, error: 'محاولات كثيرة — حاول بعد 15 دقيقة' };
  var users = allOf_('users'), me = null;
  for (var i = 0; i < users.length; i++) if (String(users[i].user).toLowerCase() === un) me = users[i];
  var c = me && creds_().map[me.id];
  if (!me || !c || !c.pinHash || hash_(c.salt, pin) !== c.pinHash) { failed_(un); audit_(me ? me.id : '', me ? me.name : un, 'دخول فاشل', 'login', un, 'رمز أو اسم دخول غير صحيح', '', String(req.deviceId || '').slice(-6) + ' • ' + String(req.device || '').slice(0, 40)); return { ok: false, error: 'بيانات الدخول غير صحيحة' }; }
  if (Math.random() < 0.05) cleanTokens_();
  var dev = String(req.deviceId || '').replace(/[^\w\-:.]/g, '').slice(0, 64), devInfo = String(req.device || '').slice(0, 80), devState = 'معتمد';
  if (!dev) devState = 'إصدار قديم بلا معرّف';
  else if (me.keyMaster) devState = me.deviceId && me.deviceId !== dev ? 'جهاز آخر للمهندس' : 'معتمد';
  else if (!me.deviceId) { me.deviceId = dev; me.deviceInfo = devInfo; me.deviceAt = Date.now(); writeRecords_([{ type: 'users', id: me.id, data: me }]); devState = 'رُبط أول مرة'; }
  else if (me.deviceId !== dev) {
    me.pendingDevice = { id: dev, info: devInfo, at: Date.now() }; writeRecords_([{ type: 'users', id: me.id, data: me }]);
    audit_(me.id, me.name, 'دخول من جهاز جديد — مرفوض', 'login', me.id, devInfo, '', dev);
    return { ok: false, pendingDevice: true, error: 'هذا جهاز جديد غير مربوط بحسابك — أُرسل طلب موافقة للمهندس عبدالرؤوف، ويمكنك الدخول بعد اعتماده' };
  }
  audit_(me.id, me.name, 'تسجيل دخول', 'login', me.id, devInfo, '', (dev ? dev.slice(-6) : '—') + ' • ' + devState);
  return { ok: true, token: newToken_({ kind: 'staff', uid: me.id, dev: dev.slice(-6), devState: devState }), me: me, mustChange: !!me.mustChange };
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
  if (!c) { failed_('t_' + no); audit_('', 'مستأجر', 'دخول فاشل', 'login', no, 'دخول مستأجر — عقد/جوال غير مطابق'); return { ok: false, error: 'لا يوجد عقد مطابق لرقم العقد والجوال' }; }
  audit_('t:' + c.id, c.tenant, 'تسجيل دخول', 'login', c.id, 'بوابة المستأجر — عقد ' + c.no);
  return { ok: true, token: newToken_({ kind: 'tenant', contractId: c.id, unitId: c.unitId }), contract: c };
};
ACTIONS.tenantLogin.open = true;

/* ===== بوابة المستأجر: اعتماد العقد، استلام الشقة، ملاحظات الاستلام، بلاغات الصيانة ===== */
var MTYPES = ['warranty', 'emergency', 'paid'], WARRANTY_DAYS = 14;
function tenantContract_(cur, d) {
  var now = Date.now(), pid = function (v) { return v ? String(v).slice(0, 80) : null; };
  // اعتماد العقد إلكترونياً (لا يمكن التراجع عنه)
  if (d.approved && !cur.approved) { cur.approved = true; cur.approvedAt = now; cur.agreed = true; cur.signature = pid(d.signature) || cur.signature || null; }
  // اعتماد صور الجرد واستلام الشقة
  if ((d.received || d.signed) && !cur.received) { cur.received = true; cur.receivedAt = now; cur.receiptSignature = pid(d.receiptSignature || d.signature) || null; cur.signed = true; cur.signedAt = cur.signedAt || now; }
  // ملاحظات الاستلام: إضافة فقط (حتى 15)
  var have = (cur.receiptNotes || []).map(function (n) { return n.id; });
  (d.receiptNotes || []).forEach(function (n) {
    if (!n || !n.id || have.indexOf(String(n.id)) >= 0 || (cur.receiptNotes || []).length >= 15) return;
    var t = String(n.text || '').trim().slice(0, 500); if (!t) return;
    (cur.receiptNotes = cur.receiptNotes || []).push({ id: String(n.id).slice(0, 40), text: t, photo: pid(n.photo), at: now, seen: false });
  });
}
function tenantTicket_(x, s) {
  if (findRecord_('tickets', x.id)) return { ok: false, error: 'لا يمكن تعديل البلاغ بعد إرساله' };
  var d = x.data, title = String(d.title || '').trim().slice(0, 500);
  if (!title) return { ok: false, error: 'اكتب وصف المشكلة' };
  var mt = MTYPES.indexOf(d.mtype) >= 0 ? d.mtype : 'paid';
  if (mt === 'warranty') {
    var c = findRecord_('contracts', s.contractId), st = c && Date.parse(c.start || '');
    if (!st || Date.now() - st > (WARRANTY_DAYS + 1) * 864e5) return { ok: false, error: 'انتهت فترة ضمان الاستلام (' + WARRANTY_DAYS + ' يوماً من بداية العقد) — اختر صيانة مدفوعة أو طارئة' };
  }
  var media = (d.media || []).slice(0, 4).filter(function (m) { return m && m.id; }).map(function (m) { return { id: String(m.id).slice(0, 80), type: m.type === 'video' ? 'video' : 'image' }; });
  var out = { id: x.id, unitId: s.unitId, contractId: s.contractId, title: title, mtype: mt, priority: mt === 'emergency' ? 'urgent' : 'normal', visit: String(d.visit || '').slice(0, 60), media: media,
    techId: null, status: 'open', createdAt: Date.now(), from: 'tenant', messages: [] };
  ticketMsg_(out, s, title, media);
  if (mt === 'emergency') try { emergencyMail_(out); } catch (e) {}
  return { ok: true, data: out };
}
function emergencyMail_(t) {
  var to = allOf_('users').filter(function (u) { return !u.disabled && (u.role === 'admin' || u.keyMaster) && /@/.test(String(u.email || '')); }).map(function (u) { return String(u.email).trim(); });
  if (!to.length) return;
  var u = findRecord_('units', t.unitId) || {}, b = findRecord_('buildings', u.bId) || {}, c = findRecord_('contracts', t.contractId) || {};
  MailApp.sendEmail({ to: to.join(','), subject: '🚨 بلاغ صيانة طارئ — ' + (b.name || '') + ' شقة ' + (u.no || ''),
    htmlBody: '<div dir="rtl" style="font-family:Tahoma"><h3 style="color:#b42318">بلاغ صيانة طارئ</h3><p><b>' + (b.name || '') + ' — شقة ' + (u.no || '') + '</b><br>المستأجر: ' + (c.tenant || '') + ' — ' + (c.phone || '') + '</p><p>' + String(t.title).replace(/[<>&]/g, '') + '</p><p>الوقت المناسب: ' + String(t.visit || '').replace(/[<>&]/g, '') + '</p></div>' });
}

/* ===== محادثة بلاغ الصيانة بين المستأجر والإدارة/الفني + عرض السعر وموافقة المستأجر ===== */
var TK_ST = ['open', 'progress', 'quote', 'arrived', 'closed', 'cancelled'];
function ticketAccess_(t, s) {
  if (!t) return false;
  if (s.kind === 'tenant') return t.unitId === s.unitId && t.from === 'tenant';
  var me = s.me; if (me.disabled) return false;
  if (me.role === 'tech') return t.techId === me.id;
  return me.role !== 'marketing';
}
function ticketMsg_(t, s, text, media, extra) {
  var m = { id: 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), by: s.kind === 'tenant' ? 'tenant' : 'staff',
    uid: s.kind === 'tenant' ? null : s.me.id, name: s.kind === 'tenant' ? ((findRecord_('contracts', s.contractId) || {}).tenant || 'المستأجر') : (s.me.name + (s.me.role === 'tech' ? ' (الفني)' : ' (الإدارة)')),
    text: String(text || '').trim().slice(0, 1000), media: (media || []).slice(0, 4).filter(function (x) { return x && x.id; }).map(function (x) { return { id: String(x.id).slice(0, 80), type: x.type === 'video' ? 'video' : 'image' }; }) };
  if (extra) for (var k in extra) m[k] = extra[k];
  (t.messages = t.messages || []).push(m);
  if (t.messages.length > 200) t.messages = t.messages.slice(-200);
  return m;
}
ACTIONS.ticketMsg = function (req, s) {
  return locked_(function () {
    var t = findRecord_('tickets', String(req.id || ''));
    if (!ticketAccess_(t, s)) return { ok: false, error: 'البلاغ غير موجود' };
    if (!String(req.text || '').trim() && !(req.media || []).length) return { ok: false, error: 'اكتب رسالة أو أرفق صورة' };
    ticketMsg_(t, s, req.text, req.media);
    writeRecords_([{ type: 'tickets', id: t.id, data: t }]);
    return { ok: true, ticket: t };
  });
};
ACTIONS.ticketUpdate = function (req, s) {
  if (s.kind !== 'staff' || s.me.role === 'marketing') return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var t = findRecord_('tickets', String(req.id || ''));
    if (!ticketAccess_(t, s)) return { ok: false, error: 'البلاغ غير موجود' };
    var me = s.me, d = req.data || {}, notes = [];
    if (d.techId !== undefined && me.role !== 'tech') {
      var tech = d.techId ? findRecord_('users', String(d.techId)) : null;
      if (d.techId && (!tech || tech.role !== 'tech')) return { ok: false, error: 'الفني غير موجود' };
      if ((t.techId || null) !== (tech ? tech.id : null)) { t.techId = tech ? tech.id : null; notes.push(tech ? 'تم تعيين الفني: ' + tech.name : 'أُلغي تعيين الفني'); }
    }
    if (d.price !== undefined && d.price !== null && d.price !== '') {
      var pr = Math.round(Number(d.price) * 100) / 100;
      if (!(pr > 0) || pr > 1e6) return { ok: false, error: 'السعر غير صحيح' };
      t.quote = { amount: pr, note: String(d.priceNote || '').slice(0, 300), by: me.id, at: Date.now(), status: 'pending' };
      t.status = 'quote'; notes.push('عرض سعر: ' + pr + ' ر.س' + (t.quote.note ? ' — ' + t.quote.note : '') + ' — بانتظار موافقة المستأجر');
    } else if (d.status && TK_ST.indexOf(d.status) >= 0 && d.status !== t.status) {
      if (d.status === 'quote') return { ok: false, error: 'أدخل مبلغ عرض السعر' };
      t.status = d.status;
      if (d.status === 'closed') t.closedAt = t.closedAt || Date.now();
      notes.push({ open: 'الحالة: جديد', progress: 'الحالة: قيد التنفيذ', arrived: 'الفني في الموقع', closed: 'تم الإصلاح ✔', cancelled: 'أُلغي البلاغ' }[d.status]);
    }
    if (!notes.length) return { ok: true, ticket: t };
    ticketMsg_(t, s, notes.join(' · '), [], { sys: true });
    writeRecords_([{ type: 'tickets', id: t.id, data: t }]);
    return { ok: true, ticket: t };
  });
};
// تقييم المستأجر لخدمة الصيانة بعد الإصلاح (1–5 نجوم)
ACTIONS.ticketRate = function (req, s) {
  if (s.kind !== 'tenant') return { ok: false, error: 'غير مسموح' };
  var n = Math.round(Number(req.stars));
  if (!(n >= 1 && n <= 5)) return { ok: false, error: 'اختر من 1 إلى 5 نجوم' };
  return locked_(function () {
    var t = findRecord_('tickets', String(req.id || ''));
    if (!ticketAccess_(t, s) || t.status !== 'closed') return { ok: false, error: 'التقييم متاح بعد إغلاق البلاغ' };
    var first = !t.rating;
    t.rating = n; t.ratedAt = Date.now(); t.ratingNote = String(req.note || '').slice(0, 300);
    if (first) ticketMsg_(t, s, 'قيّم المستأجر الخدمة: ' + new Array(n + 1).join('★') + ' (' + n + '/5)' + (t.ratingNote ? ' — ' + t.ratingNote : ''), [], { sys: true });
    writeRecords_([{ type: 'tickets', id: t.id, data: t }]);
    return { ok: true, ticket: t };
  });
};
ACTIONS.ticketQuote = function (req, s) {
  if (s.kind !== 'tenant') return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var t = findRecord_('tickets', String(req.id || ''));
    if (!ticketAccess_(t, s) || !t.quote || t.quote.status !== 'pending') return { ok: false, error: 'لا يوجد عرض سعر بانتظار موافقتك' };
    var yes = req.decision === 'approve';
    t.quote.status = yes ? 'approved' : 'rejected'; t.quote.decidedAt = Date.now();
    t.status = yes ? 'progress' : 'cancelled';
    if (!yes) t.closedAt = Date.now();
    ticketMsg_(t, s, yes ? '✔ أوافق على عرض السعر (' + t.quote.amount + ' ر.س) — يمكنكم البدء' : '✕ أرغب بإلغاء الطلب (رفض عرض السعر)' + (req.note ? ' — ' + String(req.note).slice(0, 200) : ''), [], { sys: true });
    writeRecords_([{ type: 'tickets', id: t.id, data: t }]);
    return { ok: true, ticket: t };
  });
};

/* ===== التسليم والاستلام: محضر تسليم عقد جديد / إخلاء وحصر تلفيات، يعتمده المستأجر إلكترونياً ===== */
function handoverStaff_(x, s) {
  if (s.me.role === 'tech' || s.me.role === 'marketing') return { ok: false, error: 'غير مسموح' };
  var cur = findRecord_('handovers', x.id);
  if (cur && cur.status === 'signed') return { ok: false, error: 'المحضر موقّع من المستأجر ولا يمكن تعديله' };
  if (x.deleted) return cur && cur.status !== 'signed' ? { ok: true, data: x.data } : { ok: false, error: 'غير مسموح' };
  var d = x.data || {}, c = findRecord_('contracts', String(d.contractId || ''));
  if (!c) return { ok: false, error: 'العقد غير موجود' };
  var items = (d.items || []).slice(0, 60).map(function (it) {
    var st = it.status === 'bad' || it.status === 'missing' ? it.status : 'ok', q = Math.max(1, Math.min(50, Math.round(Number(it.qty) || 1))), pr = Math.max(0, Number(it.price) || 0);
    return { name: String(it.name || '').slice(0, 80), status: st, qty: q, price: pr, photo: it.photo ? String(it.photo).slice(0, 80) : null, note: String(it.note || '').slice(0, 200) };
  });
  var mode = d.mode === 'out' ? 'out' : 'in';
  var total = mode === 'out' ? items.reduce(function (t, it) { return t + (it.status === 'ok' ? 0 : it.qty * it.price); }, 0) : 0;
  return { ok: true, data: { id: x.id, contractId: c.id, unitId: c.unitId, mode: mode, by: cur ? cur.by : s.me.id, at: cur ? cur.at : Date.now(), updatedBy: s.me.id,
    elec: String(d.elec || '').slice(0, 20), water: String(d.water || '').slice(0, 20), elecPhoto: d.elecPhoto ? String(d.elecPhoto).slice(0, 80) : null, waterPhoto: d.waterPhoto ? String(d.waterPhoto).slice(0, 80) : null,
    items: items, total: Math.round(total * 100) / 100, deposit: Number(c.deposit) || 0, note: String(d.note || '').slice(0, 500), gps: d.gps || null,
    status: d.status === 'draft' ? 'draft' : 'pending_sign', sentAt: cur && cur.sentAt ? cur.sentAt : Date.now(), disputes: cur ? (cur.disputes || []) : [] } };
}
ACTIONS.handoverSign = function (req, s) {
  if (s.kind !== 'tenant') return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var h = findRecord_('handovers', String(req.id || ''));
    if (!h || h.contractId !== s.contractId || h.status === 'draft') return { ok: false, error: 'المحضر غير موجود' };
    if (h.status === 'signed') return { ok: true, data: h };
    if (!req.agree || !req.signature) return { ok: false, error: 'وقّع وأكّد الموافقة على المحضر' };
    h.status = 'signed'; h.signedAt = Date.now(); h.signature = String(req.signature).slice(0, 80);
    var w = [{ type: 'handovers', id: h.id, data: h }], c = findRecord_('contracts', h.contractId), u = findRecord_('units', h.unitId);
    if (c && h.mode === 'in' && !c.received) { c.received = true; c.receivedAt = h.signedAt; c.receiptSignature = h.signature; c.signed = true; c.signedAt = c.signedAt || h.signedAt; w.push({ type: 'contracts', id: c.id, data: c }); }
    if (c && h.mode === 'out') { c.vacated = true; c.vacatedAt = h.signedAt; c.damageTotal = h.total; w.push({ type: 'contracts', id: c.id, data: c }); if (u) { u.status = 'vacant_check'; w.push({ type: 'units', id: u.id, data: u }); } }
    writeRecords_(w);
    return { ok: true, data: h };
  });
};
ACTIONS.handoverDispute = function (req, s) {
  if (s.kind !== 'tenant') return { ok: false, error: 'غير مسموح' };
  var note = String(req.note || '').trim().slice(0, 500);
  if (!note) return { ok: false, error: 'اكتب سبب الاعتراض' };
  return locked_(function () {
    var h = findRecord_('handovers', String(req.id || ''));
    if (!h || h.contractId !== s.contractId || h.status !== 'pending_sign') return { ok: false, error: 'المحضر غير متاح للاعتراض' };
    h.status = 'disputed'; (h.disputes = h.disputes || []).push({ at: Date.now(), note: note, photo: req.photo ? String(req.photo).slice(0, 80) : null });
    writeRecords_([{ type: 'handovers', id: h.id, data: h }]);
    return { ok: true, data: h };
  });
};

function permOk_(me, x) {
  var P = me.perms;
  if (me.keyMaster || !Array.isArray(P)) return true; // المستخدمون القدامى بلا مصفوفة صلاحيات: كما كانوا
  var has = function () { for (var i = 0; i < arguments.length; i++) if (P.indexOf(arguments[i]) >= 0) return true; return false; };
  switch (x.type) {
    case 'contracts': return has('contracts', 'collect');
    case 'config': return x.id === 'hr' || has('settings');
    case 'inspections': return has('units', 'handover');
    case 'handovers': return has('handover');
    case 'tickets': return me.role === 'tech' || has('maint');
    case 'buildings': return has('settings', 'contracts');
    case 'leads': return has('field', 'leasing', 'contracts');
    case 'visits': return has('collect');
    default: return true;
  }
}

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
      if (r.type === 'handovers') return d && d.contractId === s.contractId && d.status !== 'draft';
      return r.type === 'config';
    };
  } else if (s.me.role === 'marketing') {
    allow = function (r, d) {
      if (r.type === 'attendance') return d && d.userId === s.me.id;
      if (r.type === 'attReports') return false;
      if (r.type === 'attRequests' || r.type === 'spotChecks' || r.type === 'payAdjust') return d && d.userId === s.me.id;
      if (r.type === 'marketers' || r.type === 'users' || r.type === 'hrProfiles') return r.id === s.me.id;
      return r.type === 'buildings' || r.type === 'units' || r.type === 'config' || r.type === 'sites';
    };
  } else if (s.me.role === 'tech') {
    allow = function (r, d) {
      if (r.type === 'attendance' || r.type === 'attReports' || r.type === 'handovers') return false;
      if (r.type === 'attRequests' || r.type === 'spotChecks') return isApprover_(s.me) || (d && d.userId === s.me.id);
      if (r.type === 'payAdjust') return d && d.userId === s.me.id;
      if (r.type === 'tickets') return d && d.techId === s.me.id;
      if (r.type === 'users' || r.type === 'hrProfiles') return r.id === s.me.id;
      return r.type === 'buildings' || r.type === 'units' || r.type === 'config';
    };
  } else {
    // سجلات الحضور وكشوفه لمسؤول الحضور فقط
    var pay = !!(s.me.keyMaster || s.me.payroll), appr = isApprover_(s.me);
    allow = function (r, d) {
      if (r.type === 'visits') return !!(s.me.keyMaster || s.me.role === 'admin' || (d && d.by === s.me.id));
      if (r.type === 'invoices') return acctOk_(s.me);
      if (r.type === 'payments') return !!(acctOk_(s.me) || (d && d.by === s.me.id));
      if (r.type === 'attendance' || r.type === 'attReports') return !!s.me.attManager;
      if (r.type === 'attRequests' || r.type === 'spotChecks') return appr || (d && d.userId === s.me.id);
      if (r.type === 'hrProfiles') return pay || r.id === s.me.id;
      if (r.type === 'payAdjust') return pay || (d && d.userId === s.me.id);
      return true;
    };
  }
  var out = [];
  changed.forEach(function (r) {
    var d = r.deleted ? null : recData_(r);
    if (r.deleted) { if (r.type !== 'attendance') out.push({ type: r.type, id: r.id, deleted: true }); return; }
    if (allow(r, d)) out.push({ type: r.type, id: r.id, data: r.type === 'hrProfiles' ? decFields_(d) : d });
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
        if (x.type === 'tickets' && !x.deleted && x.data && x.data.unitId === s.unitId && x.data.from === 'tenant') {
          var tk = tenantTicket_(x, s);
          if (tk.ok) { x.data = tk.data; ok = true; } else x.reason = tk.error;
        }
        if (x.type === 'contracts' && x.id === s.contractId && !x.deleted && x.data) {
          var cur = findRecord_('contracts', x.id);
          if (cur) { tenantContract_(cur, x.data); x.data = cur; ok = true; }
        }
      } else if (x.type === 'attRequests') {
        var rq = attRequestCheck_(x, s);
        if (rq.ok) { x.data = rq.data; ok = true; } else { x.reason = rq.error; }
      } else if (x.type === 'spotChecks') {
        var sp = spotCreate_(x, s);
        if (sp.ok) { x.data = sp.data; ok = true; } else { x.reason = sp.error; }
      } else if (x.type === 'handovers') {
        var hv = handoverStaff_(x, s);
        if (hv.ok) { x.data = hv.data; ok = true; } else x.reason = hv.error;
      } else if (x.type === 'visits') {
        var vs = visitCreate_(x, s);
        if (vs.ok) { x.data = vs.data; ok = true; } else x.reason = vs.error;
      } else if (x.type === 'payments') {
        ok = false; x.reason = 'السدادات تُسجَّل وتُعتمد عبر الخادم فقط';
      } else if (x.type === 'invoices') {
        ok = false; x.reason = 'الفواتير تصدر وتُلغى عبر الخادم فقط';
      } else if (x.type === 'sites') {
        ok = !!(s.me.keyMaster || s.me.attManager);
      } else if (x.type === 'hrProfiles' || x.type === 'payAdjust') {
        ok = !!(s.me.keyMaster || s.me.payroll);
        if (ok && x.type === 'hrProfiles' && x.data) x.data = encFields_(x.data);
      } else if (x.type === 'config' && x.id === 'hr') {
        ok = !!(s.me.keyMaster || s.me.payroll);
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
          // ربط الجهاز لا يتغير إلا عبر الموافقة أو فك الربط — لا تمسحه نسخة قديمة من جوال
          var cu = x.data && findRecord_('users', x.id);
          if (cu) ['deviceId', 'deviceInfo', 'deviceAt', 'pendingDevice'].forEach(function (k) { if (cu[k] !== undefined) x.data[k] = cu[k]; else delete x.data[k]; });
        }
      } else if (s.me.role === 'marketing') {
        ok = false;
      } else if (s.me.role === 'tech') {
        ok = (x.type === 'tickets' || x.type === 'units') && !x.deleted;
      } else {
        ok = true;
      }
      // صلاحيات المسمى الوظيفي (RBAC): تُقيّد ما يكتبه الموظف حسب الأقسام المفعّلة له
      if (ok && s.kind === 'staff' && !permOk_(s.me, x)) { ok = false; x.reason = 'هذا القسم غير مفعّل في صلاحياتك'; }
      // محادثة البلاغ وعرض السعر تُعدَّل عبر الخادم فقط — لا تُمسح بنسخة قديمة من جوال
      if (ok && x.type === 'tickets' && s.kind === 'staff' && x.data) {
        var ct = findRecord_('tickets', x.id);
        if (ct) ['messages', 'quote', 'rating', 'ratedAt', 'ratingNote', 'contractId', 'mtype', 'media', 'visit', 'priority', 'from'].forEach(function (k) { if (ct[k] !== undefined) x.data[k] = ct[k]; });
      }
      (ok ? accepted : rejected).push(x);
    });
    var now = writeRecords_(accepted);
    auditPush_(s, accepted, rejected);
    return { ok: true, now: now, accepted: accepted.length, rejected: rejected.map(function (x) { return x.type + '|' + x.id; }),
      reasons: rejected.filter(function (x) { return x.reason; }).map(function (x) { return x.reason; }) };
  });
};


/* ===== المحاسبة والفواتير: الإصدار والإلغاء عبر الخادم فقط — الرقم التسلسلي من الخادم، والفاتورة لا تُعدَّل بعد الإصدار ===== */
var INV_KINDS_ = ['rent', 'vat', 'mfee', 'damage', 'extra', 'discount'];
function acctOk_(me) {
  if (!me) return false;
  if (me.keyMaster) return true;
  if (Array.isArray(me.perms)) return me.perms.indexOf('acct') >= 0 && me.role !== 'tech' && me.role !== 'marketing';
  return me.role === 'admin';
}
function r2_(n) { return Math.round(Number(n) * 100) / 100; }
function sha256hex_(txt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, txt, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
}
ACTIONS.invoiceIssue = function (req, s) {
  if (s.kind !== 'staff' || !acctOk_(s.me)) return { ok: false, error: 'إصدار الفواتير للمحاسب والإدارة فقط' };
  var d = req.invoice || {};
  var c = findRecord_('contracts', String(d.cid || '')), u = c && findRecord_('units', c.unitId), b = u && findRecord_('buildings', u.bId);
  if (!c || !u || !b) return { ok: false, error: 'العقد أو الوحدة غير موجودة' };
  if (!Array.isArray(d.lines) || !d.lines.length || d.lines.length > 30) return { ok: false, error: 'بنود الفاتورة غير صالحة' };
  var lines = [], sub = 0, vat = 0, bad = '';
  d.lines.forEach(function (l) {
    var amt = r2_(l && l.amt), t = String((l && l.t) || '').trim().slice(0, 120), k = l && l.kind;
    if (INV_KINDS_.indexOf(k) < 0 || !t || !isFinite(amt) || Math.abs(amt) > 1e8 || amt === 0) { bad = 'بند غير صالح'; return; }
    if (amt < 0 && k !== 'discount') { bad = 'المبالغ السالبة للخصم فقط'; return; }
    if (k === 'discount' && amt > 0) amt = -amt;
    lines.push({ t: t, kind: k, amt: amt, src: String((l && l.src) || '').slice(0, 80) });
    if (k === 'vat') vat += amt; else sub += amt;
  });
  if (bad) return { ok: false, error: bad };
  sub = r2_(sub); vat = r2_(vat); var total = r2_(sub + vat);
  if (total <= 0) return { ok: false, error: 'إجمالي الفاتورة يجب أن يكون أكبر من صفر' };
  return locked_(function () {
    var all = allOf_('invoices'), srcs = {};
    all.forEach(function (i) { if (i.status === 'issued') (i.lines || []).forEach(function (l) { if (l.src) srcs[l.src] = i.no; }); });
    for (var q = 0; q < lines.length; q++) if (lines[q].src && srcs[lines[q].src]) return { ok: false, error: 'هذا البند مفوتر سابقاً في الفاتورة ' + srcs[lines[q].src] };
    var yr = riyadh_('yyyy'), pre = 'INV-' + yr + '-', mx = 0;
    all.forEach(function (i) { if (String(i.no).indexOf(pre) === 0) mx = Math.max(mx, parseInt(String(i.no).slice(pre.length), 10) || 0); });
    var no = pre + ('000' + (mx + 1)).slice(-4), prev = '';
    all.sort(function (a, z) { return a.at - z.at; }); if (all.length) prev = all[all.length - 1].hash || '';
    var rec = { id: 'inv_' + no, no: no, cid: c.id, unitId: u.id, bId: b.id, tenant: c.tenant || '', unitNo: u.no, bName: b.name, district: b.district || '',
      period: String(d.period || '').slice(0, 80), issueDate: riyadh_('yyyy-MM-dd'), dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(d.dueDate || '')) ? d.dueDate : '',
      lines: lines, sub: sub, vat: vat, total: total, note: String(d.note || '').slice(0, 300), status: 'issued', by: s.me.id, byName: s.me.name, at: Date.now(), prevHash: prev };
    rec.hash = sha256hex_(JSON.stringify([rec.no, rec.cid, rec.lines, rec.total, rec.by, rec.at, prev]));
    var now = writeRecords_([{ type: 'invoices', id: rec.id, data: rec }]);
    audit_(s.me.id, s.me.name, 'create', 'invoices', rec.id, 'إصدار فاتورة ' + no + ' — ' + rec.bName + ' ' + rec.unitNo + ' — ' + total, null, '');
    return { ok: true, invoice: rec, now: now };
  });
};
ACTIONS.invoiceVoid = function (req, s) {
  if (s.kind !== 'staff' || !acctOk_(s.me)) return { ok: false, error: 'إلغاء الفواتير للمحاسب والإدارة فقط' };
  var reason = String(req.reason || '').trim();
  if (reason.length < 5) return { ok: false, error: 'سبب الإلغاء إلزامي (5 أحرف على الأقل)' };
  return locked_(function () {
    var inv = findRecord_('invoices', String(req.id || ''));
    if (!inv) return { ok: false, error: 'الفاتورة غير موجودة' };
    if (inv.status !== 'issued') return { ok: false, error: 'الفاتورة ملغاة مسبقاً' };
    inv.status = 'void'; inv.voidReason = reason.slice(0, 300); inv.voidBy = s.me.id; inv.voidByName = s.me.name; inv.voidAt = Date.now();
    var now = writeRecords_([{ type: 'invoices', id: inv.id, data: inv }]);
    audit_(s.me.id, s.me.name, 'void', 'invoices', inv.id, 'إلغاء فاتورة ' + inv.no + ' — ' + reason.slice(0, 80), null, '');
    return { ok: true, invoice: inv, now: now };
  });
};

/* ===== سدادات منصة إيجار: رفع الإيصال ← اعتماد المحاسب/المدير. لا ربط API؛ الرقم المرجعي لا يتكرر؛ المعتمد لا يُعدَّل إلا من المدير ===== */
var PAY_CH_ = ['ejar_platform', 'bank_transfer', 'pos_mada', 'cash_approved'];
function payCanSubmit_(me) {
  if (!me) return false;
  if (me.keyMaster || acctOk_(me)) return true;
  if (me.role === 'tech') return false;
  if (Array.isArray(me.perms)) return me.perms.indexOf('collect') >= 0 || me.perms.indexOf('leasing') >= 0;
  return me.role === 'admin' || me.role === 'inspector';
}
function payClean_(d, me) {
  var c = findRecord_('contracts', String(d.cid || '')), u = c && findRecord_('units', c.unitId), b = u && findRecord_('buildings', u.bId);
  if (!c || !u || !b) return { err: 'العقد غير موجود' };
  var k = parseInt(d.k, 10), amt = r2_(d.amountPaid), ref = String(d.ref || '').trim().replace(/\s+/g, '');
  if (!(k >= 0 && k < 60)) return { err: 'رقم الدفعة غير صالح' };
  if (!(amt > 0 && amt < 1e8)) return { err: 'المبلغ المسدد غير صالح' };
  if (ref.length < 4 || ref.length > 40) return { err: 'الرقم المرجعي في إيجار إلزامي (4 أحرف فأكثر)' };
  if (PAY_CH_.indexOf(d.channel) < 0) return { err: 'قناة السداد غير صالحة' };
  var pd = String(d.payDate || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(pd)) return { err: 'تاريخ السداد غير صالح' };
  return { rec: { cid: c.id, unitId: u.id, bId: b.id, bName: b.name, unitNo: u.no, tenant: c.tenant || '', ejarNo: String(c.ejarNo || d.ejarNo || ''), k: k,
    due: /^\d{4}-\d{2}-\d{2}$/.test(String(d.due || '')) ? d.due : '', amountDue: r2_(d.amountDue), amountPaid: amt, payDate: pd, channel: d.channel, ref: ref,
    grp: String(d.grp || '').slice(0, 40), receipt: String(d.receipt || '').slice(0, 80), notes: String(d.notes || '').slice(0, 300) } };
}
function payDup_(all, ref, cid, k, selfId, grp, due) {
  var sum = 0;
  for (var i = 0; i < all.length; i++) { var p = all[i]; if (p.id === selfId || p.status === 'rejected') continue;
    if (String(p.ref).toLowerCase() === String(ref).toLowerCase() && !(grp && p.grp === grp)) return 'الرقم المرجعي ' + ref + ' مسجّل سابقاً';
    if (p.cid === cid && p.k === k && p.status === 'verified_paid') sum += +p.amountPaid || 0; }
  if (due > 0 && sum >= due - 0.5) return 'هذه الدفعة مسددة بالكامل مسبقاً';
  return '';
}
ACTIONS.paySubmit = function (req, s) {
  if (s.kind !== 'staff' || !payCanSubmit_(s.me)) return { ok: false, error: 'غير مصرّح برفع السدادات' };
  var v = payClean_(req.payment || {}, s.me); if (v.err) return { ok: false, error: v.err };
  return locked_(function () {
    var all = allOf_('payments'), dup = payDup_(all, v.rec.ref, v.rec.cid, v.rec.k, '', v.rec.grp, v.rec.amountDue); if (dup) return { ok: false, error: dup };
    var rec = v.rec; rec.id = 'pay_' + Utilities.getUuid().slice(0, 12); rec.status = 'pending_verification'; rec.by = s.me.id; rec.byName = s.me.name; rec.at = Date.now(); rec.source = 'manual';
    if (req.direct && acctOk_(s.me)) { rec.status = 'verified_paid'; rec.vBy = s.me.id; rec.vByName = s.me.name; rec.vAt = rec.at; }
    var now = writeRecords_([{ type: 'payments', id: rec.id, data: rec }]);
    audit_(s.me.id, s.me.name, 'create', 'payments', rec.id, (rec.status === 'verified_paid' ? 'تسجيل واعتماد سداد ' : 'رفع سداد ') + rec.bName + ' ' + rec.unitNo + ' — ' + rec.amountPaid + ' — مرجع ' + rec.ref, null, '');
    return { ok: true, payment: rec, now: now };
  });
};
ACTIONS.payDecide = function (req, s) {
  if (s.kind !== 'staff' || !acctOk_(s.me)) return { ok: false, error: 'الاعتماد للمحاسب والمدير فقط' };
  var approve = !!req.approve, reason = String(req.reason || '').trim();
  if (!approve && reason.length < 3) return { ok: false, error: 'سبب الرفض إلزامي' };
  return locked_(function () {
    var p = findRecord_('payments', String(req.id || '')); if (!p) return { ok: false, error: 'السداد غير موجود' };
    if (p.status !== 'pending_verification') return { ok: false, error: 'تمت معالجته مسبقاً' };
    if (approve) { var dup = payDup_(allOf_('payments'), p.ref, p.cid, p.k, p.id, p.grp, p.amountDue); if (dup) return { ok: false, error: dup }; }
    p.status = approve ? 'verified_paid' : 'rejected'; p.vBy = s.me.id; p.vByName = s.me.name; p.vAt = Date.now(); if (!approve) p.rejectReason = reason.slice(0, 300);
    var now = writeRecords_([{ type: 'payments', id: p.id, data: p }]);
    audit_(s.me.id, s.me.name, approve ? 'approve' : 'reject', 'payments', p.id, (approve ? 'اعتماد سداد ' : 'رفض سداد ') + p.bName + ' ' + p.unitNo + ' — مرجع ' + p.ref + (approve ? '' : ' — ' + reason.slice(0, 60)), null, '');
    return { ok: true, payment: p, now: now };
  });
};
ACTIONS.payImport = function (req, s) {
  if (s.kind !== 'staff' || !acctOk_(s.me)) return { ok: false, error: 'استيراد كشف إيجار للمحاسب والمدير فقط' };
  var rows = req.rows; if (!Array.isArray(rows) || !rows.length || rows.length > 300) return { ok: false, error: 'الحد الأقصى 300 سداد في الدفعة الواحدة' };
  return locked_(function () {
    var all = allOf_('payments'), out = [], skipped = [], recs = [];
    rows.forEach(function (d, i) {
      var v = payClean_(Object.assign({ channel: 'ejar_platform' }, d), s.me); if (v.err) { skipped.push({ i: i, why: v.err }); return; }
      var dup = payDup_(all.concat(recs), v.rec.ref, v.rec.cid, v.rec.k, '', v.rec.grp, v.rec.amountDue); if (dup) { skipped.push({ i: i, why: dup }); return; }
      var r = v.rec; r.id = 'pay_' + Utilities.getUuid().slice(0, 12); r.status = 'verified_paid'; r.by = s.me.id; r.byName = s.me.name; r.at = Date.now(); r.vBy = s.me.id; r.vByName = s.me.name; r.vAt = r.at; r.source = 'import';
      recs.push(r); out.push(r);
    });
    var now = recs.length ? writeRecords_(recs.map(function (r) { return { type: 'payments', id: r.id, data: r }; })) : 0;
    audit_(s.me.id, s.me.name, 'import', 'payments', '', 'استيراد كشف إيجار: ' + recs.length + ' سداد معتمد، تخطي ' + skipped.length, null, '');
    return { ok: true, payments: out, skipped: skipped, now: now };
  });
};
ACTIONS.payRevoke = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'تعديل السداد المعتمد للمدير فقط' };
  var reason = String(req.reason || '').trim(); if (reason.length < 5) return { ok: false, error: 'سبب التراجع إلزامي' };
  return locked_(function () {
    var p = findRecord_('payments', String(req.id || '')); if (!p || p.status !== 'verified_paid') return { ok: false, error: 'السداد غير معتمد' };
    p.status = 'rejected'; p.rejectReason = 'تراجع عن الاعتماد: ' + reason.slice(0, 250); p.revokedBy = s.me.id; p.vAt = Date.now();
    var now = writeRecords_([{ type: 'payments', id: p.id, data: p }]);
    audit_(s.me.id, s.me.name, 'revoke', 'payments', p.id, 'تراجع عن اعتماد سداد مرجع ' + p.ref + ' — ' + reason.slice(0, 60), null, '');
    return { ok: true, payment: p, now: now };
  });
};

/* ===== المتابعة الميدانية للمتعثرين: سجل زيارات لا يُعدَّل ولا يُحذف — الخادم يعيد حساب النطاق ويختم وقته ===== */
var VISIT_RESULTS_ = ['promise', 'hardship', 'refuse', 'noanswer', 'abandoned', 'paidclaim'];
function visitCreate_(x, s) {
  if (s.kind !== 'staff' || x.deleted || !x.data) return { ok: false, error: 'زيارة غير صالحة' };
  if (findRecord_('visits', x.id)) return { ok: false, error: 'سجل الزيارة لا يُعدَّل' };
  var d = x.data, c = findRecord_('contracts', String(d.cid || '')), u = c && findRecord_('units', c.unitId), b = u && findRecord_('buildings', u.bId);
  if (!c || !u || !b) return { ok: false, error: 'الوحدة أو العمارة غير موجودة' };
  if (b.lat == null || b.lng == null) return { ok: false, error: 'موقع العمارة غير محدد' };
  if (!d.gps || typeof d.gps.lat !== 'number' || typeof d.gps.lng !== 'number') return { ok: false, error: 'لا يوجد موقع GPS' };
  var radius = Math.max(20, Math.min(300, Number(b.radius) || 50)), dm = distM_({ lat: d.gps.lat, lng: d.gps.lng }, { lat: Number(b.lat), lng: Number(b.lng) });
  if (dm > radius) return { ok: false, error: 'خارج النطاق الجغرافي للعمارة (' + Math.round(dm) + ' م)' };
  if (VISIT_RESULTS_.indexOf(d.result) < 0) return { ok: false, error: 'نتيجة الزيارة غير صالحة' };
  if (String(d.notes || '').trim().length < 15) return { ok: false, error: 'الملاحظات الميدانية إلزامية (15 حرفاً على الأقل)' };
  if (!d.photos || !d.photos.length) return { ok: false, error: 'صورة الباب الحية إلزامية' };
  if (d.result === 'promise' && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.promiseDate || ''))) return { ok: false, error: 'تاريخ موعد السداد مطلوب' };
  var now = Date.now(), cap = Number(d.capAt) || now;
  var out = {};
  ['id', 'cid', 'unitId', 'bId', 'result', 'promiseDate', 'notes', 'photos', 'photoHash', 'gps', 'hash', 'prevHash', 'lateDays', 'amountDue', 'tenant', 'unitNo', 'bName', 'collectorName', 'device', 'clock'].forEach(function (k) { if (d[k] !== undefined) out[k] = d[k]; });
  out.id = x.id; out.unitId = u.id; out.bId = b.id; out.by = s.me.id; out.capAt = cap; out.srvAt = now;
  out.syncLagSec = Math.max(0, Math.round((now - cap) / 1000)); out.distM = Math.round(dm); out.radius = radius; out.geoOk = true;
  out.suspectClock = cap > now + 120000 || (now - cap) > 14 * 864e5;
  return { ok: true, data: out };
}

/* الحضور والانصراف: لا يُعدَّل ولا يُحذف — يسجّله صاحبه فقط، وتوقيت الخادم هو المعتمد */
function distM_(a, b) {
  var R = 6371000, r = function (x) { return x * Math.PI / 180; };
  var dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
  var h = Math.pow(Math.sin(dLa / 2), 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.pow(Math.sin(dLo / 2), 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function riyadh_(fmt) { return Utilities.formatDate(new Date(), 'Asia/Riyadh', fmt); }
function hm_(t) { var m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; }
/* ===== سياسة الدوام: رمضان (6 ساعات — المادة 98) والعطل الرسمية وفترة السماح ===== */
function hrCfg_() { var c = findRecord_('config', 'hr') || {}; return c.hr || c; }
function inRange_(date, r) { return !!(r && r.from && r.to && date >= r.from && date <= r.to); }
function isHoliday_(date, cfg) { cfg = cfg || hrCfg_(); return (cfg.holidays || []).some(function (h) { return date >= h.from && date <= (h.to || h.from); }); }
function addMin_(t, m) { var x = hm_(t) + m; x = ((x % 1440) + 1440) % 1440; return ('0' + Math.floor(x / 60)).slice(-2) + ':' + ('0' + (x % 60)).slice(-2); }
function shiftOf_(prof, n, date, cfg) {
  cfg = cfg || null;
  if (date && prof.ramadanHours !== false) {
    cfg = cfg || hrCfg_();
    if (inRange_(date, cfg.ramadan)) {
      // دوام رمضان: من بيانات الموظف إن حُدد، وإلا الفترة الأولى 6 ساعات فقط
      if (prof.ramS1Start && prof.ramS1End) return n === 2 ? { start: prof.ramS2Start || '', end: prof.ramS2End || '' } : { start: prof.ramS1Start, end: prof.ramS1End };
      var s1 = prof.s1Start || prof.shiftStart || '';
      return n === 2 ? { start: '', end: '' } : { start: s1, end: s1 ? addMin_(s1, 360) : '' };
    }
  }
  if (n === 2) return { start: prof.s2Start || '', end: prof.s2End || '' };
  return { start: prof.s1Start || prof.shiftStart || '', end: prof.s1End || prof.shiftEnd || '' };
}
// مواقع العمل المسموحة للموظف (موقع ثابت أو عدة مواقع حسب خط سيره)
function sitesFor_(prof) {
  var out = [];
  (prof.siteIds || []).forEach(function (id) { var st = findRecord_('sites', id); if (st && st.active !== false && st.lat != null) out.push(st); });
  if (!out.length && prof.lat != null && prof.lng != null) out.push({ id: 'p_' + prof.id, name: prof.place || 'موقع العمل', lat: prof.lat, lng: prof.lng, radius: GEO_RADIUS, requireCode: !!prof.requireCode });
  return out;
}
function nearestSite_(gps, sites) {
  var best = null;
  sites.forEach(function (st) { var dd = distM_(gps, { lat: Number(st.lat), lng: Number(st.lng) }); if (!best || dd < best.dist) best = { site: st, dist: dd }; });
  return best;
}
// التحقق من الجهاز (أندرويد: سلامة + ربط الجوال، ويب: بصمة الجهاز WebAuthn) — مشترك بين الحضور والتحقق المفاجئ
function deviceCheck_(s, d, prof) {
  if (!d.nonce || !(d.sec || d.path === 'web')) return { ok: false, error: 'حدّث التطبيق إلى أحدث إصدار' };
  var cache = CacheService.getScriptCache(), nk = 'nonce_' + s.me.id + '_' + String(d.nonce);
  if (!cache.get(nk)) return { ok: false, error: 'انتهت صلاحية الطلب — أعد المحاولة' };
  cache.remove(nk);
  var flags = [], hasPasskey = passkeys_().list.some(function (k) { return k.userId === s.me.id; });
  if (d.path === 'web') {
    if (!d.wa) return { ok: false, error: 'بصمة الجهاز مطلوبة' };
    if (s.me.deviceId) return { ok: false, error: 'حسابك مربوط بجوال أندرويد — سجّل من تطبيق الأندرويد' };
    var wv;
    try { wv = waVerifyAssertion_(s.me.id, d.wa, String(d.nonce)); } catch (e) { return { ok: false, error: 'تعذّر التحقق من بصمة الجهاز: ' + e.message }; }
    if (wv.cloned) flags.push('cloned');
    return { ok: true, flags: flags, secRec: { flags: flags, path: 'web', cred: wv.credId.slice(0, 12), ua: String(d.ua || '').slice(0, 80) } };
  }
  var sec = d.sec;
  if (sec.mock) return { ok: false, error: 'تم اكتشاف موقع وهمي (Fake GPS) — أغلق تطبيق تزييف الموقع' };
  if (sec.root) return { ok: false, error: 'الجوال مكسور الحماية (Root) — التسجيل منه غير مسموح' };
  if (sec.emu) return { ok: false, error: 'التسجيل من محاكي غير مسموح' };
  var dev = String(d.deviceId || '');
  if (!dev) return { ok: false, error: 'تعذّر التعرف على الجوال' };
  if (hasPasskey) return { ok: false, error: 'حسابك مربوط ببصمة جهاز آخر (آيفون أو كمبيوتر)' };
  if (s.me.deviceId && s.me.deviceId !== dev) return { ok: false, error: 'هذا الجوال غير معتمد لحسابك — تواصل مع المهندس عبدالرؤوف' };
  var bss = ((prof && prof.bssids) || []).map(function (b) { return String(b).trim().toLowerCase(); }).filter(Boolean);
  if (bss.length && bss.indexOf(String(sec.bssid || '').toLowerCase()) < 0) return { ok: false, error: 'يجب الاتصال بشبكة Wi-Fi موقع العمل' };
  if (sec.vpn) flags.push('vpn');
  if (sec.dev) flags.push('dev');
  if (sec.adb) flags.push('adb');
  var bindUser = null;
  if (!s.me.deviceId) { bindUser = JSON.parse(JSON.stringify(s.me)); bindUser.deviceId = dev; }
  return { ok: true, flags: flags, bindUser: bindUser, secRec: { flags: flags, path: 'android', bssid: sec.bssid || null, ssid: sec.ssid || null, model: String(sec.model || '').slice(0, 60), app: String(sec.app || '').slice(0, 20), dev: dev } };
}
function attendanceCheck_(x, s) {
  if (s.kind !== 'staff' || s.me.role !== 'marketing') return { ok: false, error: 'تسجيل الحضور لموظفي الحضور والانصراف فقط' };
  if (x.deleted || !x.data || x.data.userId !== s.me.id) return { ok: false, error: 'غير مسموح' };
  var prof = findRecord_('marketers', s.me.id);
  var hq = prof && prof.mode === 'hq';
  if (!prof || (!sitesFor_(prof).length && !hq)) return { ok: false, error: 'لم يُحدَّد موقع عملك بعد' };
  var now = Date.now(), d = x.data, n = Number(d.shift) === 2 ? 2 : 1, today = riyadh_('yyyy-MM-dd');
  var yest = Utilities.formatDate(new Date(now - 864e5), 'Asia/Riyadh', 'yyyy-MM-dd');
  var dc = deviceCheck_(s, d, prof);
  if (!dc.ok) return dc;
  var flags = dc.flags, secRec = dc.secRec, bindUser = dc.bindUser || null;
  var cfg = hrCfg_(), sh = shiftOf_(prof, n, today, cfg), nowM = hm_(riyadh_('HH:mm'));
  var cur = findRecord_('attendance', x.id);
  if (!cur) {
    // ===== الحضور =====
    if (d.date !== today) return { ok: false, error: 'تاريخ الجهاز غير صحيح — اضبط التاريخ والوقت تلقائياً' };
    if (x.id !== 'att_' + s.me.id + '_' + today + '_' + n) return { ok: false, error: 'غير مسموح' };
    if (!sh.start || !sh.end) return { ok: false, error: 'هذه الفترة غير محددة في دوامك' };
    var st = hm_(sh.start);
    if (nowM < st - 30) return { ok: false, error: 'لم يبدأ وقت الحضور بعد (يبدأ قبل ' + sh.start + ' بـ 30 دقيقة)' };
    if (nowM > st + 5) return { ok: false, error: 'أُقفل الحضور — مسموح حتى 5 دقائق بعد ' + sh.start };
    if (!d.inPhoto || (!d.inGps && !hq)) return { ok: false, error: 'الحضور يحتاج الموقع والصورة' };
    if (!d.inLive || d.inLive.passed !== true) return { ok: false, error: 'لم يجتز التحقق من الوجه الحي' };
    var dist = null, site = null;
    if (!hq) {
      // ميداني: أقرب موقع من مواقع الموظف + نطاق ذلك الموقع + دقة GPS
      if (Number(d.inGps.acc) > MAX_ACC) return { ok: false, error: 'دقة GPS ضعيفة (±' + Math.round(d.inGps.acc) + ' م) — اقترب من نافذة أو مكان مكشوف وأعد المحاولة' };
      var ns = nearestSite_(d.inGps, sitesFor_(prof));
      site = ns.site; dist = ns.dist;
      if (dist > (Number(site.radius) || GEO_RADIUS)) return { ok: false, error: 'أنت خارج موقع العمل — أقرب موقع «' + site.name + '» يبعد ' + Math.round(dist) + ' م (المسموح ' + (Number(site.radius) || GEO_RADIUS) + ' م)' };
    }
    // المقر الرئيسي يشترط رمز الاستقبال دائماً (بديل عنوان IP الثابت)
    var codePlace = site ? site.name : prof.place;
    if ((prof.requireCode || hq || (site && site.requireCode)) && !siteCodeOk_(codePlace, d.siteCode)) return { ok: false, error: 'رمز الموقع غير صحيح أو انتهت صلاحيته' };
    // ===== مطابقة الوجه مع القالب المسجّل =====
    var fm = faceMatch_(s.me.id, d.face, d.inPhoto);
    if (!fm.ok) return { ok: false, error: fm.error };
    if (fm.enrolled) flags.push('enrolled');
    return { ok: true, bindUser: bindUser, data: { id: x.id, userId: s.me.id, date: today, shift: n, inAt: now, inGps: d.inGps, inDist: dist == null ? null : Math.round(dist * 10) / 10, siteId: site ? site.id : null, siteName: site ? site.name : (prof.place || null), inPhoto: d.inPhoto,
      inSec: secRec, inFace: fm.distance, inCode: !!(prof.requireCode || hq), mode: hq ? 'hq' : 'field',
      inLive: { challenges: (d.inLive.challenges || []).slice(0, 4), ms: Number(d.inLive.ms) || null, engine: String(d.inLive.engine || '').slice(0, 20) },
      shiftStart: sh.start, shiftEnd: sh.end, outAt: null, outGps: null } };
  }
  // ===== الانصراف (يدعم الورديات التي تعبر منتصف الليل) =====
  if (cur.date !== today && cur.date !== yest) return { ok: false, error: 'انتهت مهلة الانصراف' };
  if (cur.outAt) return { ok: false, error: 'سُجّل الانصراف لهذه الفترة مسبقاً' };
  if (!d.outGps) return { ok: false, error: 'الانصراف يحتاج الموقع' };
  var stO = hm_(cur.shiftStart || sh.start), enO = hm_(cur.shiftEnd || sh.end);
  if (enO != null && stO != null) {
    var endRel = enO + (enO <= stO ? 1440 : 0), nowRel = nowM + (cur.date === yest ? 1440 : 0);
    if (nowRel > endRel + 30) return { ok: false, error: 'انتهت مهلة الانصراف (30 دقيقة بعد ' + (cur.shiftEnd || sh.end) + ')' };
  }
  cur.outAt = now; cur.outGps = d.outGps; cur.outSec = secRec;
  var osites = sitesFor_(prof);
  cur.outDist = osites.length && Number(d.outGps.acc) < 9999 ? Math.round(nearestSite_(d.outGps, osites).dist * 10) / 10 : null;
  return { ok: true, data: cur };
}

/* ===== طلبات التصحيح والاستئذان والبصمة دون إنترنت: يرفعها الموظف، ويعتمدها مسؤول الحضور فقط ===== */
var REQ_KINDS = ['correction', 'leave', 'offline', 'annual', 'sick', 'emergency', 'overtime'];
var LEAVE_DAYS = ['annual', 'sick', 'emergency'];
// سلسلة الموافقات: مشرف الصيانة ← مدير العمليات ← الموارد البشرية (يُتخطى المستوى الذي ليس له معتمد)
var APPROVAL_LEVELS = ['supervisor', 'ops', 'hr'];
function holdersOf_(level, users) {
  return users.filter(function (u) { return !u.disabled && ((u.approvals || []).indexOf(level) >= 0 || (level === 'hr' && u.attManager)); });
}
function chainFor_() {
  var users = allOf_('users'), cfg = hrCfg_(), want = (cfg.approvalLevels && cfg.approvalLevels.length) ? cfg.approvalLevels : APPROVAL_LEVELS;
  var chain = want.filter(function (l) { return APPROVAL_LEVELS.indexOf(l) >= 0 && holdersOf_(l, users).length; });
  return chain.length ? chain : ['hr'];
}
function canApprove_(me, level) { return !!(me.keyMaster || (me.approvals || []).indexOf(level) >= 0 || (level === 'hr' && me.attManager)); }
function isApprover_(me) { return !!(me.keyMaster || me.attManager || (me.approvals || []).length); }
function attRequestCheck_(x, s) {
  if (s.kind !== 'staff' || x.deleted || !x.data) return { ok: false, error: 'غير مسموح' };
  var cur = findRecord_('attRequests', x.id), d = x.data, now = Date.now();
  if (cur) {
    if (cur.status !== 'pending') return { ok: false, error: 'تم البت في هذا الطلب مسبقاً' };
    if (cur.userId === s.me.id) return { ok: false, error: 'لا يمكنك اعتماد طلبك' };
    var levels = cur.levels || ['hr'], step = Number(cur.step) || 0, level = levels[step];
    if (!canApprove_(s.me, level)) return { ok: false, error: 'اعتماد هذا الطلب الآن لمستوى «' + ({ supervisor: 'مشرف الصيانة', ops: 'مدير العمليات', hr: 'الموارد البشرية' })[level] + '»' };
    if (d.status !== 'approved' && d.status !== 'rejected') return { ok: false, error: 'قرار غير صحيح' };
    cur.approvals = (cur.approvals || []).concat([{ level: level, by: s.me.id, at: now, decision: d.status, note: String(d.note || '').slice(0, 200) }]);
    cur.note = String(d.note || '').slice(0, 200);
    if (d.status === 'rejected') { cur.status = 'rejected'; cur.decidedBy = s.me.id; cur.decidedAt = now; }
    else if (step + 1 < levels.length) cur.step = step + 1;
    else { cur.status = 'approved'; cur.decidedBy = s.me.id; cur.decidedAt = now; }
    return { ok: true, data: cur };
  }
  if (d.userId !== s.me.id) return { ok: false, error: 'غير مسموح' };
  if (String(x.id).indexOf('req_' + s.me.id + '_') !== 0) return { ok: false, error: 'غير مسموح' };
  if (REQ_KINDS.indexOf(d.kind) < 0) return { ok: false, error: 'نوع طلب غير معروف' };
  if (d.kind !== 'annual' && d.kind !== 'sick' && d.kind !== 'emergency' && d.kind !== 'overtime' && s.me.role !== 'marketing') return { ok: false, error: 'هذا الطلب لموظفي الحضور والانصراف' };
  var today = riyadh_('yyyy-MM-dd'), date = String(d.date || '');
  var isDate = function (t) { return /^\d{4}-\d{2}-\d{2}$/.test(String(t || '')); };
  var hhmm = function (t) { return /^\d{2}:\d{2}$/.test(String(t || '')) ? String(t) : null; };
  if (!isDate(date)) return { ok: false, error: 'التاريخ غير صحيح' };
  var back = (Date.parse(today) - Date.parse(date)) / 864e5;
  if (LEAVE_DAYS.indexOf(d.kind) >= 0) {
    if (back > 30 || back < -180) return { ok: false, error: 'تاريخ الإجازة خارج المدى المسموح' };
  } else if (date > today || back > 7) return { ok: false, error: 'الطلب مسموح خلال 7 أيام فقط' };
  var out = { id: x.id, userId: s.me.id, kind: d.kind, date: date, shift: Number(d.shift) === 2 ? 2 : 1, reason: String(d.reason || '').slice(0, 300), status: 'pending', createdAt: now,
    levels: chainFor_(), step: 0, approvals: [], attachment: d.attachment ? String(d.attachment).slice(0, 80) : null };
  if (d.kind === 'correction' || d.kind === 'offline') {
    out.field = d.field === 'out' ? 'out' : 'in';
    out.time = hhmm(d.time); if (!out.time) return { ok: false, error: 'الوقت غير صحيح' };
  }
  if (d.kind === 'leave' || d.kind === 'overtime') {
    out.from = hhmm(d.from); out.to = hhmm(d.to);
    if (!out.from || !out.to || out.to === out.from) return { ok: false, error: 'حدد الوقت من وإلى' };
  }
  if (LEAVE_DAYS.indexOf(d.kind) >= 0) {
    out.dateTo = isDate(d.dateTo) ? String(d.dateTo) : date;
    if (out.dateTo < date) return { ok: false, error: 'تاريخ النهاية قبل البداية' };
    out.days = Math.round((Date.parse(out.dateTo) - Date.parse(date)) / 864e5) + 1;
    if (out.days > 60) return { ok: false, error: 'مدة الإجازة طويلة جداً' };
  }
  if (d.kind === 'offline') {
    var e = d.evidence || {};
    out.evidence = { photo: String(e.photo || '').slice(0, 80), gps: e.gps ? { lat: Number(e.gps.lat), lng: Number(e.gps.lng), acc: Number(e.gps.acc) } : null,
      claimedAt: Number(e.claimedAt) || null, clock: e.clock === 'anchor' ? 'anchor' : 'device', live: !!e.live, receivedAt: now };
    var prof = findRecord_('marketers', s.me.id), sts = prof ? sitesFor_(prof) : [];
    if (out.evidence.gps && sts.length) out.evidence.dist = Math.round(nearestSite_(out.evidence.gps, sts).dist);
    // توثيق الجهاز: توقيع بصمة الجهاز على (الوقت + الموقع) أو معرّف جوال الأندرويد المربوط
    out.evidence.deviceVerified = false;
    if (d.wa) {
      var g = out.evidence.gps, chal = 'offline:' + s.me.id + ':' + out.evidence.claimedAt + ':' + (g ? g.lat.toFixed(5) + ',' + g.lng.toFixed(5) : 'nogps');
      try { waVerifyAssertion_(s.me.id, d.wa, chal); out.evidence.deviceVerified = true; } catch (e2) { out.evidence.waError = String(e2.message).slice(0, 60); }
    } else if (d.deviceId && s.me.deviceId && d.deviceId === s.me.deviceId) out.evidence.deviceVerified = true;
    out.evidence.face = faceDistance_(s.me.id, d.face);
  } else if (!out.reason) return { ok: false, error: 'اكتب سبب الطلب' };
  return { ok: true, data: out };
}

/* ===== سجل الحضور المختصر للرواتب (أوقات فقط — دون صور أو مواقع؛ الصور لمسؤول الحضور وحده) ===== */
ACTIONS.attMonth = function (req, s) {
  if (s.kind !== 'staff' || !(s.me.keyMaster || s.me.payroll || s.me.attManager)) return { ok: false, error: 'غير مسموح' };
  var from = String(req.from || ''), to = String(req.to || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return { ok: false, error: 'الفترة غير صحيحة' };
  var out = allOf_('attendance').filter(function (a) { return a.date >= from && a.date <= to; }).map(function (a) {
    return { id: a.id, userId: a.userId, date: a.date, shift: a.shift, inAt: a.inAt, outAt: a.outAt, shiftStart: a.shiftStart, shiftEnd: a.shiftEnd, siteId: a.siteId || null, siteName: a.siteName || null, mode: a.mode || null };
  });
  var reqs = allOf_('attRequests').filter(function (r) { return r.status === 'approved' && r.date <= to && (r.dateTo || r.date) >= from; }).map(function (r) {
    return { id: r.id, userId: r.userId, kind: r.kind, date: r.date, dateTo: r.dateTo || null, days: r.days || null, shift: r.shift, field: r.field || null, time: r.time || null, from: r.from || null, to: r.to || null, status: r.status };
  });
  return { ok: true, records: out, requests: reqs };
};

/* ===== التحقق المفاجئ (Spot-Check): يرسله المشرف، والموظف يثبت تواجده خلال المهلة ===== */
function spotCreate_(x, s) {
  if (s.kind !== 'staff' || !isApprover_(s.me) || x.deleted || !x.data) return { ok: false, error: 'التحقق المفاجئ للمشرفين فقط' };
  if (findRecord_('spotChecks', x.id)) return { ok: false, error: 'غير مسموح بالتعديل' };
  var u = findRecord_('users', x.data.userId);
  if (!u || u.role !== 'marketing') return { ok: false, error: 'الموظف غير موجود' };
  var today = riyadh_('yyyy-MM-dd'), yest = Utilities.formatDate(new Date(Date.now() - 864e5), 'Asia/Riyadh', 'yyyy-MM-dd');
  var onDuty = allOf_('attendance').some(function (a) { return a.userId === u.id && (a.date === today || a.date === yest) && a.inAt && !a.outAt; });
  if (!onDuty) return { ok: false, error: u.name + ' ليس على رأس العمل الآن' };
  var mins = Math.min(60, Math.max(3, Number(x.data.minutes) || Number(hrCfg_().spotMinutes) || 10)), now = Date.now();
  return { ok: true, data: { id: x.id, userId: u.id, createdBy: s.me.id, createdAt: now, deadline: now + mins * 60000, minutes: mins, status: 'pending', note: String(x.data.note || '').slice(0, 120) } };
}
ACTIONS.spotAnswer = function (req, s) {
  if (s.kind !== 'staff' || s.me.role !== 'marketing') return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var sc = findRecord_('spotChecks', String(req.id || ''));
    if (!sc || sc.userId !== s.me.id) return { ok: false, error: 'طلب التحقق غير موجود' };
    if (sc.status !== 'pending') return { ok: false, error: 'تم البت في هذا التحقق' };
    var now = Date.now(), d = req.data || {};
    var fail = function (why) { sc.status = 'failed'; sc.reason = why; sc.answeredAt = now; writeRecords_([{ type: 'spotChecks', id: sc.id, data: sc }]); return { ok: false, error: why, data: sc }; };
    if (now > sc.deadline) { sc.status = 'missed'; writeRecords_([{ type: 'spotChecks', id: sc.id, data: sc }]); return { ok: false, error: 'انتهت مهلة التحقق' }; }
    var prof = findRecord_('marketers', s.me.id);
    if (!prof) return { ok: false, error: 'لا يوجد ملف دوام' };
    var dc = deviceCheck_(s, d, prof);
    if (!dc.ok) return dc;
    if (!d.live || d.live.passed !== true) return { ok: false, error: 'لم يجتز التحقق من الوجه الحي' };
    var fm = faceDistance_(s.me.id, d.face);
    if (fm != null && fm > FACE_THRESHOLD) return fail('الوجه لا يطابق وجه الموظف');
    var dist = null, site = null;
    if (prof.mode !== 'hq') {
      if (!d.gps) return { ok: false, error: 'الموقع مطلوب' };
      var ns = nearestSite_(d.gps, sitesFor_(prof)); if (!ns) return fail('لا توجد مواقع عمل');
      site = ns.site; dist = Math.round(ns.dist);
      if (dist > (Number(site.radius) || GEO_RADIUS) + Math.min(Number(d.gps.acc) || 0, 30)) return fail('خارج موقع العمل (' + dist + ' م عن «' + site.name + '»)');
    }
    sc.status = 'passed'; sc.answeredAt = now; sc.dist = dist; sc.siteName = site ? site.name : null; sc.photo = String(d.photo || '').slice(0, 80) || null; sc.face = fm; sc.sec = dc.secRec;
    writeRecords_([{ type: 'spotChecks', id: sc.id, data: sc }]);
    return { ok: true, data: sc };
  });
};

/* ===== قوالب الوجه: سرّية على الخادم فقط (لا تُرسل لأي جهاز) ===== */
var FACE_THRESHOLD = 0.5;
function faces_() {
  var sh = sheetOrMake_('faces', ['userId', 'descriptor', 'photoId', 'enrolledAt']), v = sh.getDataRange().getValues(), m = {};
  for (var i = 1; i < v.length; i++) if (v[i][0]) m[String(v[i][0])] = { row: i + 1, desc: JSON.parse(String(v[i][1])), photo: String(v[i][2]) };
  return { sh: sh, map: m };
}
function faceMatch_(uid, desc, photoId) {
  if (!desc || desc.length !== 128 || desc.some(function (v) { return typeof v !== 'number' || !isFinite(v); })) return { ok: false, error: 'تعذّر قراءة بصمة الوجه — أعد المحاولة في إضاءة جيدة' };
  var F = faces_(), t = F.map[uid];
  if (!t) { F.sh.appendRow([uid, JSON.stringify(desc), photoId || '', Date.now()]); return { ok: true, enrolled: true, distance: 0 }; }
  var dd = 0; for (var i = 0; i < 128; i++) dd += Math.pow(desc[i] - t.desc[i], 2); dd = Math.sqrt(dd);
  if (dd > FACE_THRESHOLD) return { ok: false, error: 'الوجه لا يطابق وجه الموظف المسجّل' };
  return { ok: true, distance: Math.round(dd * 1000) / 1000 };
}
function faceDistance_(uid, desc) {
  if (!desc || desc.length !== 128) return null;
  var t = faces_().map[uid]; if (!t) return null;
  var dd = 0; for (var i = 0; i < 128; i++) dd += Math.pow(Number(desc[i]) - t.desc[i], 2);
  return Math.round(Math.sqrt(dd) * 1000) / 1000;
}
ACTIONS.resetFace = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'غير مسموح' };
  return locked_(function () { var F = faces_(), t = F.map[String(req.userId || '')]; if (t) F.sh.deleteRow(t.row); var fu = findRecord_('users', String(req.userId || '')); audit_(s.me.id, s.me.name, 'إعادة تسجيل الوجه', 'users', String(req.userId || ''), fu ? fu.name : ''); return { ok: true }; });
};

/* ===== رمز الموقع المتغيّر كل 30 ثانية ===== */
var CODE_SLOT_MS = 30000;
function siteSecret_() { var p = props_(), k = p.getProperty('SITE_SECRET'); if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SITE_SECRET', k); } return k; }
function siteCodeAt_(place, slot) {
  var h = u8_(Utilities.computeHmacSha256Signature(String(place || '').trim() + ':' + slot, siteSecret_()));
  var num = ((h[0] & 127) * 16777216 + h[1] * 65536 + h[2] * 256 + h[3]) % 1000000;
  return ('000000' + num).slice(-6);
}
function siteCodeOk_(place, code) {
  var slot = Math.floor(Date.now() / CODE_SLOT_MS), c = String(code || '').replace(/\D/g, '');
  return c.length === 6 && (c === siteCodeAt_(place, slot) || c === siteCodeAt_(place, slot - 1));
}
ACTIONS.siteCode = function (req, s) {
  if (s.kind !== 'staff' || !(s.me.role === 'admin' || s.me.attManager)) return { ok: false, error: 'غير مسموح' };
  var now = Date.now(), slot = Math.floor(now / CODE_SLOT_MS);
  return { ok: true, code: siteCodeAt_(req.place, slot), expiresIn: CODE_SLOT_MS - (now % CODE_SLOT_MS) };
};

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
    var tu = findRecord_('users', target); audit_(s.me.id, s.me.name, self ? 'تغيير الرمز' : 'إعادة تعيين الرمز', 'users', target, (tu ? tu.name : target) + (vp ? ' • رمز الخزنة' : ''));
    if (self && s.me.mustChange && pin) { s.me.mustChange = false; writeRecords_([{ type: 'users', id: s.me.id, data: s.me }]); }
    return { ok: true };
  });
};

// حذف موظف نهائياً: تُمحى بياناته ورمزه وملفه الوظيفي ويُبلَّغ كل جهاز بالحذف. يبقى سجل التدقيق وسجلات الحضور والتذاكر التاريخية (مسؤولية محاسبية).
/* ===== المراقبة المباشرة: حضور الموظف وأي شاشة يفتح (ذاكرة مؤقتة 6 ساعات) + عمليات مسجّلة من سجل التدقيق. للمهندس والمدير العام فقط ===== */
ACTIONS.presence = function (req, s) {
  if (s.kind !== 'staff') return { ok: false };
  var c = CacheService.getScriptCache(), k = 'pres_' + s.me.id, cur = {}, now = Date.now();
  try { cur = JSON.parse(c.get(k) || '{}'); } catch (e) { cur = {}; }
  var trail = cur.trail || [], add = Array.isArray(req.trail) ? req.trail.slice(0, 20) : [], scr = String(req.scr || '').slice(0, 60);
  add.forEach(function (x) { var t = +(x && x.t) || now, sc = String((x && x.s) || '').slice(0, 60); if (sc && t <= now + 60000) trail.push({ t: t, s: sc }); });
  trail = trail.slice(-80);
  c.put(k, JSON.stringify({ uid: s.me.id, name: s.me.name, title: s.me.title || '', last: now, scr: scr, since: cur.scr === scr && cur.since ? cur.since : now, trail: trail, dev: devOf_(s) }), 21600);
  return { ok: true, now: now };
};
ACTIONS.presenceList = function (req, s) {
  if (s.kind !== 'staff' || !isGM_(s.me)) return { ok: false, error: 'المراقبة للمهندس والمدير العام فقط' };
  var us = allOf_('users').filter(function (u) { return u && !u.disabled && !u.purged && !u.keyMaster; }), keys = us.map(function (u) { return 'pres_' + u.id; }), got = keys.length ? CacheService.getScriptCache().getAll(keys) : {}, out = [];
  us.forEach(function (u) { var r = null; try { r = got['pres_' + u.id] ? JSON.parse(got['pres_' + u.id]) : null; } catch (e) {} out.push({ uid: u.id, name: u.name, title: u.title || u.role || '', last: r ? r.last : 0, scr: r ? r.scr : '', since: r ? r.since : 0, trail: r ? (req.uid === u.id ? r.trail : []) : [], dev: r ? r.dev : '' }); });
  return { ok: true, now: Date.now(), users: out };
};
ACTIONS.monAudit = function (req, s) {
  if (s.kind !== 'staff' || !isGM_(s.me)) return { ok: false, error: 'المراقبة للمهندس والمدير العام فقط' };
  var uid = String(req.uid || ''), since = +req.since || (Date.now() - 12 * 3600e3), sh = auditSh_(), last = sh.getLastRow(); if (last < 2 || !uid) return { ok: true, rows: [] };
  var start = Math.max(2, last - 1500 + 1), v = sh.getRange(start, 1, last - start + 1, 9).getValues(), rows = [];
  for (var i = v.length - 1; i >= 0 && rows.length < 150; i--) { if (String(v[i][1]) === uid && +v[i][0] >= since) rows.push({ at: +v[i][0], action: v[i][3], type: v[i][4], summary: String(v[i][6] || '').slice(0, 160) }); }
  return { ok: true, rows: rows };
};

ACTIONS.userPurge = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'حذف الموظفين نهائياً للمهندس عبدالرؤوف فقط' };
  var id = String(req.userId || ''), u = id && findRecord_('users', id);
  if (!u) return { ok: false, error: 'الموظف غير موجود' };
  if (id === s.me.id || u.keyMaster) return { ok: false, error: 'لا يمكن حذف هذا الحساب' };
  if (String(req.confirm || '').trim() !== String(u.name || '').trim()) return { ok: false, error: 'اكتب اسم الموظف كما هو للتأكيد' };
  return locked_(function () {
    var all = readRecords_(), now = Date.now(), n = 0;
    all.rows.forEach(function (r) { if ((r.type === 'users' || r.type === 'hrProfiles') && r.id === id) { all.sh.getRange(r.row, 1, 1, 5).setValues([[r.type, r.id, now, true, JSON.stringify({ id: id, purged: true })]]); n++; } });
    var cs = sheet_('creds'), v = cs.getDataRange().getValues();
    for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === id) cs.deleteRow(i + 1);
    audit_(s.me.id, s.me.name, 'حذف موظف نهائياً', 'users', id, String(u.name || '') + ' — ' + String(u.title || u.role || ''), '', devOf_(s));
    return { ok: true, now: now };
  });
};

ACTIONS.verifyVault = function (req, s) {
  if (s.kind !== 'staff' || !s.me.vault) return { ok: false, error: 'لا تملك صلاحية الخزنة' };
  var c = creds_().map[s.me.id];
  if (!c || !c.vaultHash) return { ok: false, error: 'لم يُحدَّد رمز خزنة لحسابك — تواصل مع المهندس عبدالرؤوف' };
  if (tooMany_('v_' + s.me.id)) return { ok: false, error: 'محاولات كثيرة — حاول بعد 15 دقيقة' };
  if (hash_(c.salt, 'vault:' + String(req.vaultPin || '')) !== c.vaultHash) { failed_('v_' + s.me.id); audit_(s.me.id, s.me.name, 'محاولة خزنة فاشلة', 'vault', s.me.id, '', '', devOf_(s)); return { ok: false, error: 'رمز الخزنة غير صحيح' }; }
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
    u.deviceId = null; u.pendingDevice = null; writeRecords_([{ type: 'users', id: u.id, data: u }]);
    audit_(s.me.id, s.me.name, 'فك ربط الجهاز', 'users', u.id, u.name);
    var pk = passkeys_(); pk.list.filter(function (k) { return k.userId === u.id; }).map(function (k) { return k.row; }).sort(function (a, b) { return b - a; }).forEach(function (r) { pk.sh.deleteRow(r); });
    return { ok: true, user: u };
  });
};

ACTIONS.upPhoto = function (req, s) {
  var id = String(req.id || ''), data = String(req.data || '');
  var m = data.match(/^data:(image\/[a-z]+|video\/(?:mp4|webm|quicktime|3gpp)|application\/pdf);base64,(.+)$/);
  if (!id || !m) return { ok: false, error: 'صورة غير صالحة' };
  if (m[2].length > 20 * 1024 * 1024) return { ok: false, error: 'الملف كبير جداً (الحد 15 ميجا)' };
  return locked_(function () {
    var sh = sheet_('photos'), v = sh.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) return { ok: true, existed: true };
    var ext = { 'application/pdf': '.pdf', 'image/png': '.png', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov', 'video/3gpp': '.3gp' }[m[1]] || '.jpg';
    var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], id + ext);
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
  var appr = s.kind === 'staff' && isApprover_(s.me);
  allOf_('attRequests').forEach(function (a) {
    [a.evidence && a.evidence.photo, a.attachment].forEach(function (ph) { if (ph && want[ph] && !(s.kind === 'staff' && (a.userId === s.me.id || appr || s.me.attManager))) delete want[ph]; });
  });
  allOf_('spotChecks').forEach(function (a) { if (a.photo && want[a.photo] && !(s.kind === 'staff' && (a.userId === s.me.id || appr))) delete want[a.photo]; });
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
  try {
    try { hrTickRun_(); } catch (e) { Logger.log('hr: ' + e); }
    try { weeklyBackupRun_(); } catch (e) { Logger.log('bk: ' + e); }
    attendanceTickRun_();
  } finally { lock.releaseLock(); }
}
function attendanceTickRun_() {
  var rows = readRecords_().rows, p = props_();
  var users = allOf_('users', rows), profs = {}, managers = users.filter(function (u) { return u.attManager; });
  allOf_('marketers', rows).forEach(function (m) { profs[m.id] = m; });
  var staff = users.filter(function (u) { return u.role === 'marketing' && profs[u.id]; });
  var atts = allOf_('attendance', rows);
  var nowD = new Date(), nowM = hm_(riyadh_('HH:mm'));
  var today = riyadh_('yyyy-MM-dd'), yest = Utilities.formatDate(new Date(nowD.getTime() - 864e5), 'Asia/Riyadh', 'yyyy-MM-dd');
  var reports = [], cfg = hrCfg_(), grace = Math.max(0, Number(cfg.grace) || 0);
  var leaves = allOf_('attRequests', rows).filter(function (r) { return r.status === 'approved' && LEAVE_DAYS.indexOf(r.kind) >= 0; });
  var onLeave = function (uid, date) { return leaves.filter(function (r) { return r.userId === uid && date >= r.date && date <= (r.dateTo || r.date); })[0] || null; };
  [[today, nowM], [yest, nowM + 1440]].forEach(function (pair) {
    var date = pair[0], cur = pair[1], groups = {};
    var wd = String(new Date(date + 'T12:00:00Z').getUTCDay()); // 5 = الجمعة، 6 = السبت
    if (isHoliday_(date, cfg)) return; // عطلة رسمية — لا كشوف
    staff.forEach(function (u) {
      if ((profs[u.id].offDays || ['5']).indexOf(wd) >= 0) return; // إجازة أسبوعية
      [1, 2].forEach(function (n) {
        var sh = shiftOf_(profs[u.id], n, date, cfg), st = hm_(sh.start), en = hm_(sh.end);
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
        var lv = !a && onLeave(u.id, date);
        if (lv) { r.status = 'leave'; r.leaveKind = lv.kind; }
        else if (!a) r.status = 'absent';
        else if (g.kind === 'in') {
          var im = hm_(hhmmOf_(a.inAt)); if (im < g.st - 60) im += 1440;
          var late = im - g.st; r.status = late > grace ? 'late' : 'ontime'; if (late > grace) r.lateMin = late;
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
/* ===== مهام الموارد البشرية الدورية: التحقق المفاجئ الفائت + تنبيه انتهاء الوثائق (قبل 30 يوماً) ===== */
function daysUntil_(dateStr, today) { return /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? Math.round((Date.parse(dateStr) - Date.parse(today)) / 864e5) : null; }
function docAlerts_(today, rows) {
  var users = {}, out = [];
  allOf_('users', rows).forEach(function (u) { users[u.id] = u; });
  var docs = { iqamaEnd: 'الإقامة', contractEnd: 'العقد', probationEnd: 'فترة التجربة', passportEnd: 'الجواز' };
  allOf_('hrProfiles', rows).forEach(function (h) {
    var u = users[h.id]; if (!u || u.disabled) return;
    Object.keys(docs).forEach(function (k) {
      var dd = daysUntil_(h[k], today);
      if (dd != null && dd <= 30 && dd >= -7) out.push({ userId: h.id, name: u.name, doc: docs[k], key: k, date: h[k], days: dd });
    });
  });
  return out.sort(function (a, b) { return a.days - b.days; });
}
function hrTickRun_() {
  var now = Date.now(), p = props_(), upd = [];
  allOf_('spotChecks').forEach(function (sc) { if (sc.status === 'pending' && now > sc.deadline + 60000) { sc.status = 'missed'; upd.push({ type: 'spotChecks', id: sc.id, data: sc }); } });
  if (upd.length) writeRecords_(upd);
  var today = riyadh_('yyyy-MM-dd'), key = 'docmail_' + today;
  if (hm_(riyadh_('HH:mm')) < 7 * 60 || p.getProperty(key)) return;
  p.setProperty(key, '1');
  var al = docAlerts_(today);
  if (!al.length) return;
  var to = allOf_('users').filter(function (u) { return !u.disabled && (u.keyMaster || u.payroll || (u.approvals || []).indexOf('hr') >= 0); })
    .map(function (u) { return String(u.email || '').trim(); }).filter(function (e) { return /@/.test(e); });
  if (!to.length) return;
  var esc = function (t) { return String(t).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
  var html = '<div dir="rtl" style="font-family:Tahoma,Arial"><h3>تنبيه انتهاء الوثائق — ' + today + '</h3><table cellpadding="6" style="border-collapse:collapse">' +
    al.map(function (a) { return '<tr style="border-bottom:1px solid #ddd"><td>' + esc(a.name) + '</td><td>' + a.doc + '</td><td>' + a.date + '</td><td style="color:' + (a.days < 0 ? '#b42318' : '#b54708') + '">' + (a.days < 0 ? 'منتهية منذ ' + (-a.days) + ' يوم' : 'باقي ' + a.days + ' يوم') + '</td></tr>'; }).join('') + '</table></div>';
  try { MailApp.sendEmail({ to: to.join(','), subject: 'تنبيه انتهاء الوثائق (' + al.length + ') — الرصيص', htmlBody: html }); } catch (e) { Logger.log('docmail: ' + e); }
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
  var lbl = { leave: ['في إجازة', '#475467'], ontime: ['حاضر', '#1a7f37'], late: ['متأخر', '#b42318'], absent: ['غائب', '#b42318'], out: ['انصرف', '#1a7f37'], early: ['انصرف مبكراً', '#b42318'], noout: ['لم يبصم انصراف', '#b42318'] };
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

var FLAG_AR = { vpn: 'VPN مفعّل', dev: 'خيارات المطوّر مفعّلة', adb: 'تصحيح USB مفعّل', enrolled: 'أول تسجيل لوجه الموظف', cloned: 'عدّاد بصمة الجهاز غير طبيعي' };

/* ============ WebAuthn / Passkeys — التحقق من بصمة الجهاز على الخادم ============ */
var WA_ORIGINS = ['https://abdr5381-lang.github.io'];
function u8_(signed) { return signed.map(function (b) { return b & 255; }); }
function s8_(u) { return u.map(function (b) { return b > 127 ? b - 256 : b; }); }
function b64uDec_(s) { s = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return u8_(Utilities.base64Decode(s)); }
function b64uEnc_(u) { return Utilities.base64EncodeWebSafe(s8_(u)).replace(/=+$/, ''); }
function sha256u_(u) { return u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s8_(u))); }
function utf8u_(str) { return u8_(Utilities.newBlob(str).getBytes()); }
function u8str_(u) { return Utilities.newBlob(s8_(u)).getDataAsString('UTF-8'); }
function bigOf_(u) { var h = '0x0'; for (var i = 0; i < u.length; i++) h += (u[i] < 16 ? '0' : '') + u[i].toString(16); return BigInt(h); }
function bytesOf_(n, len) { var h = n.toString(16); if (h.length % 2) h = '0' + h; var out = []; for (var i = 0; i < h.length; i += 2) out.push(parseInt(h.substr(i, 2), 16)); while (out.length < len) out.unshift(0); return out; }
function eqArr_(a, b) { if (a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }

// CBOR مختصر (يكفي لمفاتيح COSE وكائن الـ attestation)
function cbor_(u) {
  var pos = 0;
  function len(ai) {
    if (ai < 24) return ai;
    var n = ai === 24 ? 1 : ai === 25 ? 2 : ai === 26 ? 4 : 8, v = 0;
    for (var i = 0; i < n; i++) v = v * 256 + u[pos++];
    return v;
  }
  function item() {
    var b = u[pos++], mt = b >> 5, ai = b & 31, n, i, out;
    if (mt === 0) return len(ai);
    if (mt === 1) return -1 - len(ai);
    if (mt === 2) { n = len(ai); out = u.slice(pos, pos + n); pos += n; return out; }
    if (mt === 3) { n = len(ai); out = u8str_(u.slice(pos, pos + n)); pos += n; return out; }
    if (mt === 4) { n = len(ai); out = []; for (i = 0; i < n; i++) out.push(item()); return out; }
    if (mt === 5) { n = len(ai); out = {}; for (i = 0; i < n; i++) { var k = item(); out[k] = item(); } return out; }
    if (mt === 7) { if (ai === 20) return false; if (ai === 21) return true; return null; }
    throw new Error('cbor');
  }
  var r = item();
  return { value: r, end: pos };
}

var BI0_ = BigInt(0), BI1_ = BigInt(1), BI2_ = BigInt(2), BI3_ = BigInt(3), BI4_ = BigInt(4), BI8_ = BigInt(8); // ثوابت BigInt (محرر Apps Script لا يقبل الصيغة 0n)
// منحنى P-256
var P256_ = (function () {
  var p = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var n = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var b = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
  var G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  return { p: p, n: n, b: b, G: G };
})();
function mod_(a, m) { var r = a % m; return r < BI0_ ? r + m : r; }
function modPow_(b, e, m) { var r = BI1_; b = mod_(b, m); while (e > BI0_) { if (e & BI1_) r = r * b % m; b = b * b % m; e >>= BI1_; } return r; }
function modInv_(a, m) { return modPow_(mod_(a, m), m - BI2_, m); }
// نقاط جاكوبي [X, Y, Z]
function jDbl_(P) {
  var p = P256_.p, X = P[0], Y = P[1], Z = P[2];
  if (Y === BI0_ || Z === BI0_) return [BI0_, BI1_, BI0_];
  var YY = Y * Y % p, S = BI4_ * X * YY % p, ZZ = Z * Z % p, M = BI3_ * (X - ZZ) * (X + ZZ) % p;
  var X3 = mod_(M * M - BI2_ * S, p), Y3 = mod_(M * (S - X3) - BI8_ * YY * YY, p), Z3 = BI2_ * Y * Z % p;
  return [X3, Y3, Z3];
}
function jAdd_(P, Q) {
  var p = P256_.p;
  if (P[2] === BI0_) return Q; if (Q[2] === BI0_) return P;
  var Z1Z1 = P[2] * P[2] % p, Z2Z2 = Q[2] * Q[2] % p;
  var U1 = P[0] * Z2Z2 % p, U2 = Q[0] * Z1Z1 % p, S1 = P[1] * Q[2] % p * Z2Z2 % p, S2 = Q[1] * P[2] % p * Z1Z1 % p;
  if (U1 === U2) return S1 === S2 ? jDbl_(P) : [BI0_, BI1_, BI0_];
  var H = mod_(U2 - U1, p), R = mod_(S2 - S1, p), HH = H * H % p, HHH = H * HH % p, V = U1 * HH % p;
  var X3 = mod_(R * R - HHH - BI2_ * V, p), Y3 = mod_(R * (V - X3) - S1 * HHH, p), Z3 = P[2] * Q[2] % p * H % p;
  return [X3, Y3, Z3];
}
function ecdsaVerifyP256_(qx, qy, hashU, r, s) {
  var n = P256_.n, p = P256_.p;
  if (r <= BI0_ || r >= n || s <= BI0_ || s >= n) return false;
  if (mod_(qy * qy - (qx * qx * qx - BI3_ * qx + P256_.b), p) !== BI0_) return false; // النقطة على المنحنى
  var e = bigOf_(hashU), w = modInv_(s, n), u1 = e * w % n, u2 = r * w % n;
  var G = [P256_.G[0], P256_.G[1], BI1_], Q = [qx, qy, BI1_], GQ = jAdd_(G, Q), R = [BI0_, BI1_, BI0_];
  var bits = Math.max(u1.toString(2).length, u2.toString(2).length);
  for (var i = bits - 1; i >= 0; i--) {
    R = jDbl_(R);
    var b1 = (u1 >> BigInt(i)) & BI1_, b2 = (u2 >> BigInt(i)) & BI1_;
    if (b1 && b2) R = jAdd_(R, GQ); else if (b1) R = jAdd_(R, G); else if (b2) R = jAdd_(R, Q);
  }
  if (R[2] === BI0_) return false;
  var zi = modInv_(R[2], p), x = R[0] * zi % p * zi % p;
  return mod_(x, n) === r;
}
function derSig_(u) { // ECDSA DER → r, s
  var i = 0; if (u[i++] !== 0x30) throw new Error('der'); if (u[i] & 0x80) i += 1 + (u[i] & 0x7f); else i++;
  if (u[i++] !== 2) throw new Error('der'); var rl = u[i++], r = u.slice(i, i + rl); i += rl;
  if (u[i++] !== 2) throw new Error('der'); var sl = u[i++], s = u.slice(i, i + sl);
  return { r: bigOf_(r), s: bigOf_(s) };
}
function rsaVerify_(nU, eU, msgHash, sigU) {
  var n = bigOf_(nU), e = bigOf_(eU), k = nU[0] === 0 ? nU.length - 1 : nU.length;
  var em = bytesOf_(modPow_(bigOf_(sigU), e, n), k);
  var info = [0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00, 0x04, 0x20].concat(msgHash);
  var exp = [0, 1]; for (var i = 0; i < k - info.length - 3; i++) exp.push(0xff); exp.push(0); exp = exp.concat(info);
  return eqArr_(em, exp);
}
function sheetOrMake_(name, header) { var ss = book_(), sh = ss.getSheetByName(name); if (!sh) { sh = ss.insertSheet(name); sh.appendRow(header); } return sh; }
function passkeys_() {
  var sh = sheetOrMake_('passkeys', ['userId', 'credId', 'alg', 'key', 'signCount', 'rpId', 'createdAt']), v = sh.getDataRange().getValues(), list = [];
  for (var i = 1; i < v.length; i++) if (v[i][0]) list.push({ row: i + 1, userId: String(v[i][0]), credId: String(v[i][1]), alg: Number(v[i][2]), key: JSON.parse(String(v[i][3])), signCount: Number(v[i][4]) || 0, rpId: String(v[i][5]) });
  return { sh: sh, list: list };
}
function waClientData_(b64, type, challengeU) {
  var cd = JSON.parse(u8str_(b64uDec_(b64)));
  if (cd.type !== type) throw new Error('نوع غير صحيح');
  if (cd.challenge !== b64uEnc_(challengeU)) throw new Error('رمز التحقق غير مطابق');
  if (WA_ORIGINS.indexOf(cd.origin) < 0) throw new Error('مصدر غير معتمد');
  return cd;
}
function waAuthData_(u, rpId) {
  if (!eqArr_(u.slice(0, 32), sha256u_(utf8u_(rpId)))) throw new Error('rpId');
  var flags = u[32];
  if (!(flags & 1)) throw new Error('لم يتم التفاعل');
  if (!(flags & 4)) throw new Error('لم يتم التحقق من هوية المستخدم بالبصمة');
  var count = ((u[33] << 24) >>> 0) + (u[34] << 16) + (u[35] << 8) + u[36];
  return { flags: flags, count: count, rest: u.slice(37) };
}
function rpOf_(origin) { return String(origin).replace(/^https?:\/\//, '').replace(/[:\/].*$/, ''); }

ACTIONS.waRegOptions = function (req, s) {
  if (s.kind !== 'staff') return { ok: false, error: 'غير مسموح' };
  var ch = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('wareg_' + s.me.id, ch, 300);
  return { ok: true, challenge: ch, userId: s.me.id, name: s.me.user, displayName: s.me.name };
};
ACTIONS.waRegister = function (req, s) {
  if (s.kind !== 'staff') return { ok: false, error: 'غير مسموح' };
  return locked_(function () {
    var c = CacheService.getScriptCache(), ch = c.get('wareg_' + s.me.id);
    if (!ch) return { ok: false, error: 'انتهت المهلة — أعد المحاولة' };
    c.remove('wareg_' + s.me.id);
    var pk = passkeys_();
    if (pk.list.some(function (k) { return k.userId === s.me.id; })) return { ok: false, error: 'حسابك مربوط بجهاز آخر — تواصل مع المهندس عبدالرؤوف' };
    if (s.me.deviceId) return { ok: false, error: 'حسابك مربوط بجوال أندرويد — تواصل مع المهندس عبدالرؤوف لإلغاء الربط' };
    try {
      var cd = waClientData_(req.clientDataJSON, 'webauthn.create', utf8u_(ch)), rpId = rpOf_(cd.origin);
      var att = cbor_(b64uDec_(req.attestationObject)).value, ad = waAuthData_(att.authData, rpId);
      if (!(ad.flags & 64)) throw new Error('لا توجد بيانات مفتاح');
      var r = ad.rest, credLen = (r[16] << 8) + r[17], credId = r.slice(18, 18 + credLen), cose = cbor_(r.slice(18 + credLen)).value, key, alg = cose[3];
      if (cose[1] === 2 && alg === -7) key = { x: b64uEnc_(cose[-2]), y: b64uEnc_(cose[-3]) };
      else if (cose[1] === 3 && alg === -257) key = { n: b64uEnc_(cose[-1]), e: b64uEnc_(cose[-2]) };
      else throw new Error('نوع مفتاح غير مدعوم');
      pk.sh.appendRow([s.me.id, b64uEnc_(credId), alg, JSON.stringify(key), ad.count, rpId, Date.now()]);
      return { ok: true, credId: b64uEnc_(credId) };
    } catch (e) { return { ok: false, error: 'تعذّر تفعيل بصمة الجهاز: ' + e.message }; }
  });
};
ACTIONS.waStatus = function (req, s) {
  if (s.kind !== 'staff') return { ok: false, error: 'غير مسموح' };
  var mine = passkeys_().list.filter(function (k) { return k.userId === s.me.id; });
  return { ok: true, registered: mine.length > 0, credId: mine.length ? mine[0].credId : null, android: !!s.me.deviceId };
};
// التحقق من توقيع البصمة مقابل رمز الطلب (nonce)
function waVerifyAssertion_(uid, wa, nonce) {
  var pk = passkeys_(), k = null;
  pk.list.forEach(function (x) { if (x.userId === uid && x.credId === String(wa.credId || '')) k = x; });
  if (!k) throw new Error('بصمة الجهاز غير مسجّلة لهذا الحساب');
  var cdU = b64uDec_(wa.clientDataJSON), cd = waClientData_(wa.clientDataJSON, 'webauthn.get', utf8u_(nonce));
  if (rpOf_(cd.origin) !== k.rpId) throw new Error('rpId');
  var adU = b64uDec_(wa.authenticatorData), ad = waAuthData_(adU, k.rpId);
  var msg = adU.concat(sha256u_(cdU)), h = sha256u_(msg), sig = b64uDec_(wa.signature), ok;
  if (k.alg === -7) { var rs = derSig_(sig); ok = ecdsaVerifyP256_(bigOf_(b64uDec_(k.key.x)), bigOf_(b64uDec_(k.key.y)), h, rs.r, rs.s); }
  else ok = rsaVerify_(b64uDec_(k.key.n), b64uDec_(k.key.e), h, sig);
  if (!ok) throw new Error('توقيع البصمة غير صحيح');
  var cloned = k.signCount > 0 && ad.count > 0 && ad.count <= k.signCount;
  if (ad.count > k.signCount) pk.sh.getRange(k.row, 5).setValue(ad.count);
  return { credId: k.credId, cloned: cloned };
}

/* ============ التحديث التلقائي للخادم من GitHub ============
   ملف «المحمّل» (server/loader.gs) في Apps Script يجلب هذا الكود من GitHub كل 10 دقائق.
   زر «تحديث الخادم» في التطبيق يجبره على الجلب فوراً. لا يحتاج نشر إصدار جديد ولا Google Cloud. */
function ghFile_(path) {
  var r = UrlFetchApp.fetch('https://raw.githubusercontent.com/' + GH_REPO + '/main/' + path + '?t=' + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('تعذّر جلب ' + path + ' من GitHub (' + r.getResponseCode() + ')');
  return r.getContentText('UTF-8');
}
function verOf_(src) { var m = String(src).match(/var SERVER_VERSION = '([^']+)'/); return m ? m[1] : null; }
function loaderActive_() { return typeof __reloadSrc_ === 'function'; }
ACTIONS.serverInfo = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'للمهندس عبدالرؤوف فقط' };
  var latest = null, err = null;
  try { latest = verOf_(ghFile_('server/Code.gs')); } catch (e) { err = e.message; }
  if (!loaderActive_()) err = 'التحديث التلقائي غير مفعّل — يحتاج لصق ملف المحمّل مرة واحدة';
  return { ok: true, version: SERVER_VERSION, latest: latest, auto: loaderActive_(), error: err };
};
ACTIONS.serverUpdate = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'للمهندس عبدالرؤوف فقط' };
  if (!loaderActive_()) return { ok: false, error: 'التحديث التلقائي غير مفعّل — يحتاج لصق ملف المحمّل مرة واحدة' };
  var from = SERVER_VERSION;
  try { var v = __reloadSrc_(); return { ok: true, from: from, version: v }; } catch (e) { return { ok: false, error: e.message }; }
};


/* ===== سجل الرقابة والأمان (Audit Log): من أضاف/عدّل/حذف ماذا ومتى — للمهندس فقط، ولا يُعدَّل ولا يُحذف من التطبيق ===== */
var AUDIT_HDR = ['at', 'uid', 'name', 'action', 'type', 'id', 'summary', 'changes', 'device', 'hash'];
var AUDIT_SKIP = { updatedAt: 1, photo: 1, photos: 1, media: 1, messages: 1, selfie: 1, sig: 1, descriptor: 1, face: 1, pin: 1, vaultPin: 1 };
function auditSh_() {
  var sh = sheetOrMake_('audit', AUDIT_HDR), p = props_();
  if (!p.getProperty('AUDIT_HDR2')) { try { sh.getRange(1, 1, 1, AUDIT_HDR.length).setValues([AUDIT_HDR]); sh.getRange(1, 1, Math.max(sh.getMaxRows ? sh.getMaxRows() : 1000, 1000), AUDIT_HDR.length).setNumberFormat('@'); } catch (e) {} p.setProperty('AUDIT_HDR2', '1'); }
  return sh;
}
function devOf_(s) { return s && s.dev ? s.dev + ' • ' + (s.devState || '') : '—'; }
function sha_(t) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8)).slice(0, 24); }
// سلسلة تجزئة: كل سطر يحمل بصمة السطر السابق — أي تعديل أو حذف يدوي في الجدول يُكشف فوراً
function auditRows_(rows) {
  if (!rows.length) return;
  try {
    var sh = auditSh_(), p = props_(), prev = p.getProperty('AUDIT_TAIL') || '';
    rows.forEach(function (r) { while (r.length < 9) r.push(''); r[8] = String(r[8] || ''); prev = sha_(prev + '|' + r.slice(0, 9).join('|')); r[9] = prev; });
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, AUDIT_HDR.length).setValues(rows);
    p.setProperty('AUDIT_TAIL', prev);
  } catch (e) {}
}
function audit_(uid, name, action, type, id, summary, changes, device) {
  auditRows_([[Date.now(), String(uid || ''), String(name || ''), action, type, String(id || ''), String(summary || '').slice(0, 300), String(changes || '').slice(0, 500), String(device || '')]]);
}
function auditSummary_(t, d, id, find) {
  d = d || {}; find = find || findRecord_;
  if (t === 'contracts') return 'عقد ' + (d.no || id) + (d.tenant ? ' — ' + d.tenant : '');
  if (t === 'units') { var b = d.bId ? find('buildings', d.bId) : null; return (b ? b.name + ' — ' : '') + 'وحدة ' + (d.no || id) + (d.status ? ' (' + d.status + ')' : ''); }
  if (t === 'tickets') return (d.title || 'بلاغ') + (d.status ? ' — ' + d.status : '');
  if (t === 'attendance' || t === 'attRequests' || t === 'payAdjust' || t === 'spotChecks') { var u = d.userId ? find('users', d.userId) : null; return (u ? u.name : '') + (d.kind ? ' • ' + d.kind : '') + (d.date ? ' • ' + d.date : ''); }
  if (t === 'handovers') return 'محضر ' + (d.kind === 'out' ? 'استلام/إخلاء' : 'تسليم') + (d.status ? ' — ' + d.status : '');
  if (t === 'hrProfiles') { var hu = find('users', id); return hu ? hu.name : id; }
  return d.name || d.title || d.no || id;
}
function auditChanges_(oldJson, d, onlyNew) {
  var o = {}; try { o = oldJson ? JSON.parse(oldJson) : {}; } catch (e) {}
  if (ENC_FIELDS.some(function (f) { return /^enc1:/.test(String(o[f] || '')) || /^enc1:/.test(String((d || {})[f] || '')); })) {
    var od = decFields_(o), nd = decFields_(d), ch = [];
    ENC_FIELDS.forEach(function (f) { if (JSON.stringify(od[f] == null ? null : od[f]) !== JSON.stringify(nd[f] == null ? null : nd[f])) ch.push(f + ': (تغيّر — قيمة محمية)'); });
    o = JSON.parse(JSON.stringify(o)); d = JSON.parse(JSON.stringify(d || {})); ENC_FIELDS.forEach(function (f) { delete o[f]; delete d[f]; });
    var rest = auditChanges_(JSON.stringify(o), d, onlyNew); return ch.concat(rest ? [rest] : []).join(' | ');
  }
  d = d || {}; var keys = {}, out = [];
  (onlyNew ? [] : Object.keys(o)).concat(Object.keys(d)).forEach(function (k) { keys[k] = 1; });
  Object.keys(keys).forEach(function (k) {
    if (AUDIT_SKIP[k]) { if (k === 'photo' && String(o[k] || '') !== String(d[k] || '')) out.push('photo: ' + (d[k] ? 'صورة جديدة' : 'حُذفت الصورة')); return; }
    var a = JSON.stringify(o[k] === undefined ? null : o[k]), b = JSON.stringify(d[k] === undefined ? null : d[k]);
    if (a === b) return;
    var short = function (v) { v = v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v); return v.length > 40 ? v.slice(0, 40) + '…' : v; };
    out.push(k + ': ' + short(o[k]) + ' ← ' + short(d[k]));
  });
  return out.slice(0, 12).join(' | ');
}
function auditPush_(s, accepted, rejected) {
  var who = s.kind === 'staff' ? s.me : null, uid = who ? who.id : 't:' + (s.contractId || ''), name = who ? who.name : 'مستأجر';
  var now = Date.now(), rows = [], idx = null;
  var find = function (t, id) { if (!idx) { idx = {}; readRecords_().rows.forEach(function (r) { if (!r.deleted) idx[r.type + '|' + r.id] = r; }); } var r = idx[t + '|' + id]; return r ? recData_(r) : null; };
  if (!who && s.contractId) { var tc = find('contracts', s.contractId); if (tc) name = tc.tenant + ' (مستأجر)'; }
  accepted.forEach(function (x) {
    if (x.type === 'users' && x.data && x.data.id === uid && x._old && !auditChanges_(x._old, x.data)) return;
    var act = x.deleted ? 'حذف' : x._new ? 'إضافة' : 'تعديل', ch = x.deleted || x._new ? '' : auditChanges_(x._old, x.data);
    if (act === 'تعديل' && !ch) return; // لا تغيير فعلي
    rows.push([now, uid, name, act, x.type, x.id, auditSummary_(x.type, x.deleted ? recData_({ json: x._old || '' }) : x.data, x.id, find).slice(0, 300), ch.slice(0, 500), devOf_(s)]);
  });
  rejected.forEach(function (x) {
    if (!x.deleted && x.data) { find('x', 'x'); var cr = idx[x.type + '|' + x.id]; if (cr && !auditChanges_(cr.json, x.data, true)) return; } // نسخة مطابقة لما في الخادم — ليست محاولة تعديل فعلية
    rows.push([now, uid, name, 'مرفوض', x.type, x.id, auditSummary_(x.type, x.data, x.id, find).slice(0, 300), String(x.reason || 'غير مسموح').slice(0, 200), devOf_(s)]); });
  auditRows_(rows);
}
ACTIONS.auditList = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'سجل الرقابة للمهندس عبدالرؤوف فقط' };
  var sh = auditSh_(), last = sh.getLastRow(), n = Math.min(Math.max(+req.limit || 600, 50), 2000);
  if (last < 2) return { ok: true, rows: [] };
  var start = Math.max(2, last - n + 1), v = sh.getRange(start, 1, last - start + 1, AUDIT_HDR.length).getValues(), rows = [];
  for (var i = v.length - 1; i >= 0; i--) rows.push({ at: +v[i][0], uid: v[i][1], name: v[i][2], action: v[i][3], type: v[i][4], id: v[i][5], summary: v[i][6], changes: v[i][7], device: v[i][8] || '' });
  return { ok: true, rows: rows, total: last - 1, chain: auditVerify_() };
};


/* ===================== منظومة الأمان المؤسسية ===================== */
function isGM_(u) { return !!(u && (u.keyMaster || u.jobRole === 'gm' || String(u.title || '').indexOf('المدير العام') >= 0)); }
function canExport_(u) { return !!(u && (isGM_(u) || u.jobRole === 'director' || String(u.title || '').indexOf('مدير إدارة الأملاك') >= 0)); }
// التحقق من سلامة سلسلة سجل الرقابة
function auditVerify_() {
  try {
    var v = auditSh_().getDataRange().getValues(), prev = '', started = false, n = 0;
    for (var i = 1; i < v.length; i++) {
      var h = String(v[i][9] || ''); if (!h) { if (started) return { ok: false, row: i + 1, n: n }; continue; }
      var r = v[i].slice(0, 9).map(function (x) { return String(x); }); r[0] = String(+v[i][0]);
      var calc = sha_(prev + '|' + r.join('|'));
      if (!started) { started = true; prev = h; n++; continue; } // أول سطر في السلسلة مرجع البداية
      if (calc !== h) return { ok: false, row: i + 1, n: n };
      prev = h; n++;
    }
    return { ok: true, n: n };
  } catch (e) { return { ok: null }; }
}
// تسجيل عمليات العرض والتصدير الحساسة من الواجهة (فتح الخزنة، تصدير كشف، نسخة احتياطية …)
var LOG_OK = { 'فتح الخزنة': 'vault', 'تصدير كشف': 'export', 'طباعة كشف': 'export', 'قفل تلقائي — فشل الفتح': 'login', 'فتح القفل': 'login', 'نسخة احتياطية': 'backup', 'عرض تقرير مالي': 'export', 'عرض دخول مستأجر': 'login' };
ACTIONS.secLog = function (req, s) {
  if (s.kind !== 'staff') return { ok: false };
  var a = String(req.op || ''); if (!LOG_OK[a]) return { ok: false, error: 'عملية غير معروفة' };
  audit_(s.me.id, s.me.name, a, LOG_OK[a], String(req.ref || '').slice(0, 60), String(req.note || '').slice(0, 200), '', devOf_(s));
  return { ok: true };
};
// موافقة/رفض جهاز جديد — للمهندس فقط
ACTIONS.deviceDecide = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'اعتماد الأجهزة للمهندس عبدالرؤوف فقط' };
  return locked_(function () {
    var u = findRecord_('users', String(req.userId || '')); if (!u || !u.pendingDevice) return { ok: false, error: 'لا يوجد طلب جهاز' };
    var pd = u.pendingDevice, ok = !!req.approve;
    if (ok) { u.deviceId = pd.id; u.deviceInfo = pd.info; u.deviceAt = Date.now(); }
    u.pendingDevice = null; writeRecords_([{ type: 'users', id: u.id, data: u }]);
    audit_(s.me.id, s.me.name, ok ? 'اعتماد جهاز جديد' : 'رفض جهاز جديد', 'users', u.id, u.name + ' • ' + (pd.info || ''), '', devOf_(s));
    return { ok: true, user: u };
  });
};
// أرشيف المحذوفات الرقابي — للمهندس والمدير العام
ACTIONS.trashList = function (req, s) {
  if (s.kind !== 'staff' || !isGM_(s.me)) return { ok: false, error: 'أرشيف المحذوفات للمهندس والمدير العام فقط' };
  var rows = readRecords_().rows.filter(function (r) { return r.deleted && r.json && r.type !== 'attendance'; });
  rows.sort(function (a, b) { return b.updatedAt - a.updatedAt; });
  return { ok: true, items: rows.slice(0, 500).map(function (r) { var d = recData_(r) || {}; if (r.type === 'users') { delete d.pin; delete d.vaultPin; } return { type: r.type, id: r.id, at: r.updatedAt, data: r.type === 'hrProfiles' ? decFields_(d) : d }; }) };
};
ACTIONS.trashRestore = function (req, s) {
  if (s.kind !== 'staff' || !isGM_(s.me)) return { ok: false, error: 'الاسترجاع للمهندس والمدير العام فقط' };
  return locked_(function () {
    var t = String(req.type || ''), id = String(req.id || ''), r = readRecords_().rows.filter(function (x) { return x.type === t && x.id === id; })[0];
    if (!r || !r.deleted || !r.json) return { ok: false, error: 'السجل غير موجود في الأرشيف' };
    var d = recData_(r); writeRecords_([{ type: t, id: id, data: d }]);
    audit_(s.me.id, s.me.name, 'استرجاع من أرشيف المحذوفات', t, id, auditSummary_(t, d, id), '', devOf_(s));
    return { ok: true, record: { type: t, id: id, data: t === 'hrProfiles' ? decFields_(d) : d } };
  });
};
// النسخة الاحتياطية الكاملة (تُشفَّر بكلمة مرور على جهاز المدير قبل الحفظ)
ACTIONS.backupExport = function (req, s) {
  if (s.kind !== 'staff' || !isGM_(s.me)) return { ok: false, error: 'النسخ الاحتياطي للمهندس والمدير العام فقط' };
  var rows = readRecords_().rows, out = [];
  rows.forEach(function (r) { var d = recData_(r); if (!d) return; if (r.type === 'users') { delete d.pin; delete d.vaultPin; } if (r.type === 'hrProfiles') d = decFields_(d); out.push({ type: r.type, id: r.id, deleted: r.deleted, at: r.updatedAt, data: d }); });
  props_().setProperty('LAST_BACKUP', String(Date.now()));
  audit_(s.me.id, s.me.name, 'نسخة احتياطية', 'backup', '', out.length + ' سجل', '', devOf_(s));
  return { ok: true, at: Date.now(), version: SERVER_VERSION, records: out };
};
ACTIONS.backupRestore = function (req, s) {
  if (s.kind !== 'staff' || !s.me.keyMaster) return { ok: false, error: 'الاسترجاع من نسخة احتياطية للمهندس عبدالرؤوف فقط' };
  var list = (req.records || []).filter(function (x) { return x && TYPES.indexOf(x.type) >= 0 && x.id && x.data; });
  return locked_(function () {
    var idx = {}; readRecords_().rows.forEach(function (r) { idx[r.type + '|' + r.id] = r; });
    var w = list.filter(function (x) { var c = idx[x.type + '|' + x.id]; return !x.deleted && (!c || c.deleted || req.overwrite); })
      .map(function (x) { var d = x.data; if (x.type === 'hrProfiles') d = encFields_(d); return { type: x.type, id: x.id, data: d }; });
    if (w.length) writeRecords_(w);
    audit_(s.me.id, s.me.name, 'استرجاع نسخة احتياطية', 'backup', '', w.length + ' سجل' + (req.overwrite ? ' (مع الاستبدال)' : ' (المفقود والمحذوف فقط)'), '', devOf_(s));
    return { ok: true, restored: w.length };
  });
};
// نسخة آلية أسبوعية من قاعدة البيانات في Drive (آخر 8 نسخ) + تذكير المدير بنسخة خارجية
function encMigrate_() {
  var p = props_(); if (p.getProperty('ENC_MIG1')) return;
  var w = readRecords_().rows.filter(function (r) { return r.type === 'hrProfiles' && !r.deleted; }).map(function (r) { return { type: 'hrProfiles', id: r.id, data: encFields_(recData_(r)) }; });
  if (w.length) writeRecords_(w);
  p.setProperty('ENC_MIG1', '1');
}
function weeklyBackupRun_() {
  try { encMigrate_(); } catch (e) { Logger.log('encmig: ' + e); }
  var p = props_(), now = Date.now(), last = +p.getProperty('AUTO_BACKUP') || 0;
  if (now - last < 7 * 864e5) return;
  p.setProperty('AUTO_BACKUP', String(now));
  try {
    var f = DriveApp.getFileById(book_().getId()), parents = f.getParents(), dir = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
    var it = dir.getFoldersByName('نسخ احتياطية — الرصيص'), bk = it.hasNext() ? it.next() : dir.createFolder('نسخ احتياطية — الرصيص');
    f.makeCopy('نسخة ' + riyadh_('yyyy-MM-dd'), bk);
    var L = [], fi = bk.getFiles(); while (fi.hasNext()) L.push(fi.next());
    L.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); }).slice(8).forEach(function (x) { x.setTrashed(true); });
    audit_('', 'النظام', 'نسخة احتياطية آلية', 'backup', '', 'Drive • ' + riyadh_('yyyy-MM-dd'));
  } catch (e) { Logger.log('autobackup: ' + e); }
  var lb = +p.getProperty('LAST_BACKUP') || 0;
  if (now - lb > 7 * 864e5) {
    var to = allOf_('users').filter(function (u) { return u.keyMaster && /@/.test(String(u.email || '')); }).map(function (u) { return u.email; });
    if (to.length) try { MailApp.sendEmail({ to: to.join(','), subject: 'تذكير: خذ نسخة احتياطية خارجية — الرصيص', htmlBody: '<div dir="rtl" style="font-family:Tahoma">مرّ أكثر من 7 أيام دون نسخة احتياطية خارجية مشفّرة. افتح التطبيق ← مركز الأمان ← النسخ الاحتياطي.</div>' }); } catch (e) {}
  }
}
/* تشفير الحقول الحساسة في قاعدة البيانات (الهوية، الآيبان، الرواتب) — HMAC-SHA256 كمولد مفاتيح (CTR) + بصمة سلامة */
var ENC_FIELDS = ['idNo', 'iban', 'basic', 'housing', 'transport', 'other', 'passportNo'];
function fieldKey_() { var p = props_(), k = p.getProperty('FIELD_KEY'); if (!k) { k = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(); p.setProperty('FIELD_KEY', k); } return k; }
function ks_(key, iv, n) { var out = [], c = 0; while (out.length < n) { out = out.concat(u8_(Utilities.computeHmacSha256Signature(iv + ':' + (c++), key))); } return out.slice(0, n); }
function encVal_(v) {
  if (v == null || v === '' || /^enc1:/.test(String(v))) return v;
  var key = fieldKey_(), iv = Utilities.getUuid().replace(/-/g, '').slice(0, 16), b = u8_(Utilities.newBlob(JSON.stringify(v)).getBytes()), k = ks_(key, iv, b.length);
  var ct = b.map(function (x, i) { var y = x ^ k[i]; return y > 127 ? y - 256 : y; }), b64 = Utilities.base64Encode(ct);
  return 'enc1:' + iv + ':' + b64 + ':' + Utilities.base64Encode(Utilities.computeHmacSha256Signature(iv + b64, key + ':mac')).slice(0, 16);
}
function decVal_(v) {
  var m = /^enc1:([^:]+):([^:]+):([^:]+)$/.exec(String(v || '')); if (!m) return v;
  var key = fieldKey_(); if (Utilities.base64Encode(Utilities.computeHmacSha256Signature(m[1] + m[2], key + ':mac')).slice(0, 16) !== m[3]) return null;
  var ct = u8_(Utilities.base64Decode(m[2])), k = ks_(key, m[1], ct.length), pt = ct.map(function (x, i) { var y = x ^ k[i]; return y > 127 ? y - 256 : y; });
  try { return JSON.parse(Utilities.newBlob(pt).getDataAsString()); } catch (e) { return null; }
}
function encFields_(d) { if (!d) return d; var o = JSON.parse(JSON.stringify(d)); ENC_FIELDS.forEach(function (f) { if (o[f] != null && o[f] !== '') o[f] = encVal_(o[f]); }); return o; }
function decFields_(d) { if (!d) return d; var o = JSON.parse(JSON.stringify(d)); ENC_FIELDS.forEach(function (f) { if (o[f] != null) o[f] = decVal_(o[f]); }); return o; }
