/**
 * محمّل خادم شركة منصور الرصيص — يُلصق في Apps Script مرة واحدة فقط ولا يُعدَّل بعدها.
 * يجلب أحدث كود الخادم (server/Code.gs) من GitHub تلقائياً كل 10 دقائق، أو فوراً بزر «تحديث الخادم» في التطبيق.
 * إذا تعذّر الوصول إلى GitHub يعمل بآخر نسخة محفوظة (ذاكرة مؤقتة ثم نسخة احتياطية في Google Drive).
 */
var LOADER_VERSION = '1';
var SRC_URLS = [
  'https://raw.githubusercontent.com/abdr5381-lang/alrusais-pro/main/server/Code.gs',
  'https://api.github.com/repos/abdr5381-lang/alrusais-pro/contents/server/Code.gs?ref=main'
];
var SRC_TTL = 600; // ثوانٍ قبل فحص نسخة أحدث
var SRC_CHUNK = 40000;
var __srcLoaded = false;
var __L = { doPost: doPost, doGet: doGet, setup: setup, attendanceTick: attendanceTick };

function __srcValid_(t) { return !!t && t.length > 20000 && t.indexOf('function doPost') >= 0 && t.indexOf('var SERVER_VERSION') >= 0; }
function __srcFetch_() {
  for (var i = 0; i < SRC_URLS.length; i++) {
    try {
      var u = SRC_URLS[i] + (SRC_URLS[i].indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now();
      var r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, headers: { Accept: 'application/vnd.github.raw' } });
      if (r.getResponseCode() === 200) { var t = r.getContentText('UTF-8'); if (__srcValid_(t)) return t; }
    } catch (e) { }
  }
  return null;
}
function __cacheGet_() {
  var c = CacheService.getScriptCache(), m = c.get('src_meta');
  if (!m) return null;
  var n = Number(m), keys = [], s = '';
  for (var i = 0; i < n; i++) keys.push('src_' + i);
  var all = c.getAll(keys);
  for (var j = 0; j < n; j++) { if (all['src_' + j] == null) return null; s += all['src_' + j]; }
  return __srcValid_(s) ? s : null;
}
function __cachePut_(s) {
  var c = CacheService.getScriptCache(), parts = {}, n = Math.ceil(s.length / SRC_CHUNK);
  for (var i = 0; i < n; i++) parts['src_' + i] = s.substr(i * SRC_CHUNK, SRC_CHUNK);
  c.putAll(parts, SRC_TTL + 120);
  c.put('src_meta', String(n), SRC_TTL);
}
function __backupLoad_() {
  var id = PropertiesService.getScriptProperties().getProperty('SRC_FILE_ID');
  if (!id) return null;
  try { var t = DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'); return __srcValid_(t) ? t : null; } catch (e) { return null; }
}
function __backupSave_(s) {
  var p = PropertiesService.getScriptProperties();
  var h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
  if (p.getProperty('SRC_HASH') === h) return;
  try {
    var id = p.getProperty('SRC_FILE_ID');
    if (id) DriveApp.getFileById(id).setContent(s);
    else { id = DriveApp.createFile('alrusais-server-code-backup.txt', s, MimeType.PLAIN_TEXT).getId(); p.setProperty('SRC_FILE_ID', id); }
    p.setProperty('SRC_HASH', h);
  } catch (e) { }
}
function __load_(force) {
  if (__srcLoaded && !force) return;
  var s = force ? null : __cacheGet_();
  if (!s) {
    s = __srcFetch_();
    if (s) { __cachePut_(s); __backupSave_(s); }
    else s = __cacheGet_() || __backupLoad_();
  }
  if (!s) throw new Error('تعذّر تحميل كود الخادم من GitHub ولا توجد نسخة احتياطية');
  (0, eval)(s);
  __srcLoaded = true;
}
// يُستدعى من زر «تحديث الخادم»: يجلب أحدث نسخة فوراً
function __reloadSrc_() {
  CacheService.getScriptCache().remove('src_meta');
  var s = __srcFetch_();
  if (!s) throw new Error('تعذّر جلب الكود من GitHub');
  __cachePut_(s); __backupSave_(s);
  (0, eval)(s);
  __srcLoaded = true;
  return SERVER_VERSION;
}
function __call_(name, args) {
  __load_();
  var fn = this[name];
  if (typeof fn !== 'function' || fn === __L[name]) throw new Error('كود الخادم لا يحتوي ' + name);
  return fn.apply(this, args);
}
function doPost(e) { return __call_('doPost', [e]); }
function doGet(e) { return __call_('doGet', [e]); }
function setup() { return __call_('setup', []); }
function attendanceTick() { return __call_('attendanceTick', []); }
