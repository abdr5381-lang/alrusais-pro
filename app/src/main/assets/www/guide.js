/* ================= شرح بوابة المستأجر: فيديو + تعليق صوتي عربي متزامن =================
   الأندرويد: صوت الجوال عبر محرك TextToSpeech (جسر التطبيق) — الآيفون/المتصفح: Web Speech API */
const TOUR = [{"t": 0, "n": "", "cap": "مرحباً بك في دليل بوابة المستأجر", "say": "مرحباً بك في دليل بوابة المستأجر، من شركة منصور عبدالمحسن الرصيص العقارية. سنشرح لك خطوة بخطوة: الدخول، واعتماد العقد، وطلب الصيانة ومتابعته."}, {"t": 4.84, "n": "1", "cap": "افتح التطبيق واختر «بوابة المستأجر»", "say": "افتح التطبيق، ثم اختر تبويب بوابة المستأجر."}, {"t": 9.12, "n": "2", "cap": "اكتب رقم عقد الإيجار كما وصلك من الإدارة", "say": "اكتب رقم عقد الإيجار، كما وصلك من إدارة الأملاك."}, {"t": 12.76, "n": "3", "cap": "اكتب رقم جوالك المسجّل في العقد", "say": "ثم اكتب رقم جوالك المسجّل في العقد."}, {"t": 16.68, "n": "4", "cap": "اضغط «دخول»", "say": "واضغط زر دخول."}, {"t": 22.28, "n": "", "cap": "هذه صفحتك الرئيسية: رقم الوحدة، حالة العقد، والدفعة القادمة", "say": "هذه صفحتك الرئيسية. تظهر فيها الوحدة، وحالة العقد، وموعد الدفعة القادمة."}, {"t": 26.54, "n": "5", "cap": "لقراءة العقد واعتماده افتح تبويب «العقد»", "say": "لقراءة العقد واعتماده، افتح تبويب العقد."}, {"t": 30.95, "n": "6", "cap": "اضغط «عرض ملف العقد» لقراءة العقد كاملاً", "say": "اضغط عرض ملف العقد، لقراءة العقد كاملاً."}, {"t": 35.31, "n": "", "cap": "اقرأ بنود العقد والمبالغ وجدول الدفعات بتمعّن", "say": "اقرأ بنود العقد، والمبالغ، وجدول الدفعات بتمعّن."}, {"t": 43.72, "n": "7", "cap": "ضع علامة الإقرار بقراءة العقد والموافقة على شروطه", "say": "بعد القراءة، ضع علامة الإقرار بالموافقة على شروط العقد."}, {"t": 47.46, "n": "8", "cap": "اضغط «توقيع واعتماد العقد إلكترونياً»", "say": "ثم اضغط توقيع واعتماد العقد إلكترونياً."}, {"t": 51.44, "n": "9", "cap": "وقّع بإصبعك داخل المربع ثم اضغط «اعتماد التوقيع»", "say": "وقّع بإصبعك داخل المربع، ثم اضغط اعتماد التوقيع."}, {"t": 61.62, "n": "", "cap": "تم توقيع واعتماد العقد — تظهر حالته «موقّع ومعتمد»", "say": "تم توقيع العقد واعتماده، وتظهر حالته: موقّع ومعتمد."}, {"t": 65.26, "n": "10", "cap": "لطلب صيانة افتح تبويب «الصيانة»", "say": "لطلب صيانة، افتح تبويب الصيانة."}, {"t": 69.43, "n": "11", "cap": "اختر نوع الطلب: ضمان الاستلام، أو طارئ، أو مدفوع", "say": "اختر نوع الطلب: ضمان الاستلام، أو طارئ، أو مدفوع."}, {"t": 74.46, "n": "12", "cap": "اكتب وصف العطل ومكانه بوضوح", "say": "اكتب وصف العطل ومكانه بوضوح."}, {"t": 79.61, "n": "13", "cap": "اختر الوقت المناسب لزيارة الفني", "say": "اختر الوقت المناسب لزيارة الفني."}, {"t": 83.0, "n": "14", "cap": "أرفق صورة أو فيديو للعطل من الكاميرا أو الاستوديو (اختياري)", "say": "يمكنك إرفاق صورة أو فيديو للعطل، من الكاميرا أو الاستوديو."}, {"t": 87.58, "n": "15", "cap": "اضغط «إرسال البلاغ فوراً»", "say": "ثم اضغط إرسال البلاغ فوراً."}, {"t": 93.16, "n": "", "cap": "وصل بلاغك ويظهر في «بلاغاتي والردود» بحالة «جديد»", "say": "وصل بلاغك، ويظهر في قائمة بلاغاتي والردود، بحالة جديد."}, {"t": 101.78, "n": "16", "cap": "عند أي تحديث من الإدارة يصلك إشعار — اضغط زر التحديث أو الجرس", "say": "عند أي تحديث من الإدارة يصلك إشعار. اضغط زر التحديث، أو الجرس."}, {"t": 107.91, "n": "17", "cap": "تتغير حالة البلاغ تلقائياً — اضغط عليه لفتح التفاصيل والمحادثة", "say": "تتغير حالة البلاغ تلقائياً. اضغط عليه لفتح التفاصيل والمحادثة."}, {"t": 113.22, "n": "", "cap": "هنا تتابع كل شيء: الفني المعيّن، الحالة، ورسائل الفريق", "say": "هنا تتابع كل شيء: الفني المعيّن، وحالة البلاغ، ورسائل الفريق."}, {"t": 117.05, "n": "18", "cap": "يمكنك الرد وإرسال صور إضافية للفريق مباشرة", "say": "ويمكنك الرد، وإرسال صور إضافية للفريق مباشرة."}, {"t": 134.21, "n": "19", "cap": "بعد الإصلاح تصبح الحالة «تم الإصلاح ✔»", "say": "بعد الإصلاح، تتغير الحالة إلى: تم الإصلاح."}, {"t": 139.63, "n": "20", "cap": "قيّم جودة الخدمة بالنجوم لمساعدتنا على التحسين", "say": "قيّم جودة الخدمة بالنجوم، لتساعدنا على التحسين."}, {"t": 144.74, "n": "", "cap": "شكراً لك — فريق شركة منصور عبدالمحسن الرصيص العقارية في خدمتك", "say": "شكراً لك. فريق شركة منصور عبدالمحسن الرصيص العقارية في خدمتك دائماً."}];
let tourOn = true;
try { tourOn = localStorage.getItem('tg_snd') !== '0'; } catch (e) {}
const tourNative = () => !!(window.Android && Android.ttsSpeak);
function tourVoice() {
  const SS = window.speechSynthesis; if (!SS) return null;
  const L = SS.getVoices().filter(x => /^ar/i.test(x.lang));
  for (const r of [/hamed/i, /naayf|nayef/i, /maged/i, /majed/i, /tarik|tariq/i, /male|ذكر/i, /google/i, /microsoft/i]) { const f = L.find(x => r.test(x.name)); if (f) return f; }
  return L.find(x => /SA/i.test(x.lang)) || L[0] || null;
}
let tourSpeaking = false, tourHold = false, tourCur = -1, tourUserPaused = false, tourStarted = false, tourRaf = 0;
function tourSay(txt) {
  tourStop(); if (!tourOn || !txt) return;
  tourSpeaking = true;
  if (tourNative()) { window.onTtsDone = () => { tourSpeaking = false; tourRelease(); }; Android.ttsSpeak(txt, 0.95); return; }
  const SS = window.speechSynthesis; if (!SS) { tourSpeaking = false; return; }
  const u = new SpeechSynthesisUtterance(txt); u.lang = 'ar-SA'; u.rate = 0.95; const vv = tourVoice(); if (vv) u.voice = vv;
  u.onend = u.onerror = () => { tourSpeaking = false; tourRelease(); }; SS.speak(u);
}
function tourStop() { tourSpeaking = false; try { if (tourNative()) Android.ttsStop(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
function tourRelease() { if (tourHold) { tourHold = false; const w = document.getElementById('tgWait'); if (w) w.classList.remove('on'); const v = document.getElementById('tgV'); if (v && tourStarted) v.play().catch(() => {}); } }
const tourIdx = t => { let i = 0; TOUR.forEach((s, k) => { if (t >= s.t) i = k; }); return i; };
function tourView() {
  cancelAnimationFrame(tourRaf); tourStop(); tourCur = -1; tourStarted = false; tourHold = false; tourUserPaused = false;
  const back = stack.length > 1 ? `<button class="tg-ib" onclick="tourExit()" aria-label="رجوع">${ic('back')}</button>` : '';
  $('#app').innerHTML = `<div class="tg"><header class="tg-top">${back}<div class="sp"><small>شركة منصور عبدالمحسن الرصيص العقارية</small><b>شرح بوابة المستأجر</b></div><button class="tg-ib gold" id="tgSnd" onclick="tourSnd()"></button></header>
    <div class="tg-phone"><video id="tgV" src="guide.mp4" playsinline preload="auto" muted></video><div class="tg-wait" id="tgWait">⏸ لحظة… يكمل الشرح الصوتي</div>
      <button class="tg-go" id="tgGo" onclick="tourStart()"><i>▶</i><b>ابدأ الشرح بالصوت</b><small>الدخول • اعتماد العقد • طلب الصيانة ومتابعته</small></button></div>
    <div class="tg-ctl"><button onclick="tourJump(tourIdx(tgV.currentTime)-1)">→</button><button class="pp" id="tgPP" onclick="tourPP()">تشغيل</button><div class="tg-bar" onclick="tourSeek(event)"><span id="tgFill"></span></div><button onclick="tourJump(tourIdx(tgV.currentTime)+1)">←</button></div>
    <div class="tg-now" id="tgNow"></div><div class="tg-vo" id="tgVo"></div>
    <div class="tg-steps">${TOUR.map((s, k) => `<button data-k="${k}" onclick="tourJump(${k})"><i>${s.n || '•'}</i><span>${esc(s.cap)}</span></button>`).join('')}</div>
    <p class="tg-foot">البيانات في الفيديو تجريبية (عقد 12345678). للدعم: 0570879281</p></div>`;
  tourPaintSnd(); tourVoiceInfo(); tourMark(0);
  const tick = () => { const v = document.getElementById('tgV'); if (!v) return;
    const t = v.currentTime, i = tourIdx(t);
    if (i !== tourCur) { tourCur = i; tourMark(i); if (tourStarted && !tourUserPaused) tourSay(TOUR[i].say); }
    const nx = TOUR[i + 1];
    if (tourOn && tourSpeaking && nx && t >= nx.t - 0.12 && !v.paused) { tourHold = true; v.pause(); document.getElementById('tgWait').classList.add('on'); }
    const f = document.getElementById('tgFill'); if (f) f.style.width = (v.duration ? t / v.duration * 100 : 0) + '%';
    tourRaf = requestAnimationFrame(tick); };
  tourRaf = requestAnimationFrame(tick);
}
window.tourView = tourView; window.tourIdx = tourIdx;
function tourVoiceInfo() {
  const el = document.getElementById('tgVo'); if (!el) return;
  if (tourNative()) { const st = Android.ttsStatus ? Android.ttsStatus() : 'ok';
    el.innerHTML = st === 'missing' ? '⚠ لا يوجد صوت عربي في الجوال — <button class="tn-link" onclick="Android.ttsSettings()">ثبّت العربية من إعدادات تحويل النص إلى كلام</button>' : '🔊 الصوت: محرك النطق في الجوال (العربية)'; return; }
  const SS = window.speechSynthesis, vv = tourVoice();
  el.textContent = !SS ? 'المتصفح لا يدعم النطق — يعمل الشرح بالنص' : vv ? '🔊 الصوت: ' + vv.name : 'لا يوجد صوت عربي في هذا الجهاز — فعّل «العربية» في إعدادات تحويل النص إلى كلام';
}
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = tourVoiceInfo;
function tourMark(i) { document.querySelectorAll('.tg-steps button').forEach((b, k) => b.classList.toggle('on', k === i)); const n = document.getElementById('tgNow'); if (n && TOUR[i]) n.textContent = TOUR[i].cap; }
function tourPaintSnd() { const b = document.getElementById('tgSnd'); if (!b) return; b.textContent = tourOn ? '🔊' : '🔇'; b.classList.toggle('off', !tourOn); b.setAttribute('aria-label', tourOn ? 'كتم الصوت' : 'تشغيل الصوت'); }
window.tourSnd = () => { tourOn = !tourOn; try { localStorage.setItem('tg_snd', tourOn ? '1' : '0'); } catch (e) {} tourPaintSnd(); if (!tourOn) { tourStop(); tourRelease(); } else tourCur = -1; };
window.tourStart = () => {
  tourStarted = true; tourUserPaused = false; document.getElementById('tgGo').hidden = true;
  if (!tourNative() && window.speechSynthesis) { speechSynthesis.cancel(); const w = new SpeechSynthesisUtterance(' '); w.volume = 0; speechSynthesis.speak(w); } // تفعيل النطق بلمسة المستخدم
  tourCur = -1; const v = document.getElementById('tgV'); v.play().then(() => { document.getElementById('tgPP').textContent = 'إيقاف'; }).catch(() => {});
};
window.tourPP = () => { const v = document.getElementById('tgV'); if (!tourStarted) return tourStart();
  if (v.paused || tourHold) { tourUserPaused = false; tourHold = false; document.getElementById('tgWait').classList.remove('on'); v.play(); document.getElementById('tgPP').textContent = 'إيقاف'; }
  else { tourUserPaused = true; v.pause(); tourStop(); tourCur = -1; document.getElementById('tgPP').textContent = 'تشغيل'; } };
window.tourJump = k => { if (!TOUR[k]) return; const v = document.getElementById('tgV'); tourUserPaused = false; tourHold = false; document.getElementById('tgWait').classList.remove('on'); v.currentTime = TOUR[k].t + 0.02; tourCur = -1; if (!tourStarted) tourStart(); else v.play().catch(() => {}); };
window.tourSeek = e => { const r = e.currentTarget.getBoundingClientRect(), v = document.getElementById('tgV'), x = (r.right - e.clientX) / r.width; if (v.duration) { v.currentTime = Math.max(0, Math.min(1, x)) * v.duration; tourCur = -1; tourHold = false; } };
window.tourExit = () => { cancelAnimationFrame(tourRaf); tourStop(); appBack(); };
