/* عامل الخدمة: يجعل التطبيق يفتح ويسجّل البصمة دون إنترنت (الآيفون والكمبيوتر) */
const CACHE = 'alrusais-3.34';
const MODELS = ['tiny_face_detector_model', 'face_landmark_68_model', 'face_recognition_model', 'face_expression_model'];
const CORE = ['./', 'index.html', 'app.js', 'hr.js', 'tickets.js', 'tenant.js', 'handover.js', 'contracts.js', 'report.js', 'security.js', 'guide.js', 'rbac.js', 'delinq.js','notif.js','accounting.js','bsetup.js','payments.js','reports.js','colhub.js','mon.js', 'home.js', 'i18n.js', 'logo-ma.png', 'lib/fonts/Tajawal-Regular.ttf', 'lib/fonts/Tajawal-Medium.ttf', 'lib/fonts/Tajawal-Bold.ttf', 'lib/fonts/Tajawal-ExtraBold.ttf', 'app.css', 'face.js', 'manifest.json', 'logo.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'lib/leaflet.js', 'lib/leaflet.css', 'lib/faceapi/face-api.js']
  .concat(MODELS.flatMap(m => [`lib/faceapi/model/${m}-weights_manifest.json`, `lib/faceapi/model/${m}.bin`]));
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // طلبات الخادم لا تُخزَّن
  if (url.pathname.includes('/lib/')) { e.respondWith(caches.match(req).then(r => r || fetch(req))); return; }
  e.respondWith(fetch(req).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res; }).catch(() => caches.match(req, { ignoreSearch: true })));
});
