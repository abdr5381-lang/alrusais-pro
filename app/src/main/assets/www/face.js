/* محرك الوجه داخل المتصفح — كشف الحيوية (رمش / التفات / ابتسامة) + بصمة الوجه الرقمية (128 قيمة) للمطابقة على الخادم.
   يعمل على الآيفون والأندرويد والكمبيوتر، والنماذج مضمّنة داخل التطبيق (لا تحتاج تحميلاً من الإنترنت). */
window.FaceEngine = (() => {
  const BASE = 'lib/faceapi/';
  let ready = null;
  const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load')); document.head.appendChild(s); });

  function init() {
    if (!ready) ready = (async () => {
      if (!window.faceapi) await loadScript(BASE + 'face-api.js');
      const tf = faceapi.tf;
      try { await tf.setBackend('webgl'); await tf.ready(); } catch (e) { await tf.setBackend('cpu'); await tf.ready(); }
      const M = BASE + 'model';
      await Promise.all([faceapi.nets.tinyFaceDetector.loadFromUri(M), faceapi.nets.faceLandmark68Net.loadFromUri(M),
        faceapi.nets.faceRecognitionNet.loadFromUri(M), faceapi.nets.faceExpressionNet.loadFromUri(M)]);
      return true;
    })().catch(e => { ready = null; throw e; });
    return ready;
  }
  const opts = (size = 320) => new faceapi.TinyFaceDetectorOptions({ inputSize: size, scoreThreshold: 0.5 });
  const round = d => Array.from(d).map(v => Math.round(v * 1e5) / 1e5);

  // بصمة الوجه الرقمية من صورة (عنصر img أو canvas)
  async function descriptorOf(el) {
    await init();
    const r = await faceapi.detectAllFaces(el, opts(416)).withFaceLandmarks().withFaceDescriptors();
    if (r.length !== 1) return { error: r.length ? 'multi' : 'none' };
    return { descriptor: round(r[0].descriptor), score: Math.round(r[0].detection.score * 100) / 100 };
  }
  function descriptorOfDataUrl(url) {
    return new Promise(res => { const im = new Image(); im.onload = async () => { try { res(await descriptorOf(im)); } catch (e) { res({ error: 'engine' }); } }; im.onerror = () => res({ error: 'image' }); im.src = url; });
  }
  const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));

  // مقاييس الوجه من النقاط الـ 68
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ear = p => (d2(p[1], p[5]) + d2(p[2], p[4])) / (2 * d2(p[0], p[3]));
  function metrics(det) {
    const pts = det.landmarks.positions, le = pts.slice(36, 42), re = pts.slice(42, 48);
    const eyeL = pts[36], eyeR = pts[45], nose = pts[30], mid = { x: (eyeL.x + eyeR.x) / 2, y: (eyeL.y + eyeR.y) / 2 };
    const eyeDist = d2(eyeL, eyeR) || 1;
    return { ear: (ear(le) + ear(re)) / 2, yaw: (nose.x - mid.x) / eyeDist, roll: Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x) * 180 / Math.PI,
      happy: det.expressions ? det.expressions.happy : 0, box: det.detection.box };
  }

  // شاشة كشف الحيوية — ترجع { ok, data, info, descriptor, err }
  function liveness(title = 'التحقق من الوجه الحي') {
    return new Promise(async resolve => {
      const ov = document.getElementById('overlay');
      ov.innerHTML = `<video autoplay playsinline muted style="transform:scaleX(-1)"></video>
        <div class="camtop">🙂 ${title}</div>
        <div class="faceoval"></div>
        <div class="camwait" id="lvmsg">جاري تجهيز التحقق…</div>
        <div class="camui"><div id="lvstep" class="muted" style="color:#C9A45C"></div><button class="btn sec sm" id="lvx" style="margin-top:8px">إلغاء</button></div>`;
      ov.style.display = 'block';
      const v = ov.querySelector('video'), msg = () => document.getElementById('lvmsg'), stepEl = () => document.getElementById('lvstep');
      let stream = null, done = false, timer = null;
      const close = r => {
        if (done) return; done = true; clearTimeout(timer);
        if (stream) stream.getTracks().forEach(t => t.stop());
        ov.style.display = 'none'; ov.innerHTML = ''; resolve(r);
      };
      document.getElementById('lvx').onclick = () => close({ ok: false, err: 'cancel' });
      try {
        await init();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        if (done) { stream.getTracks().forEach(t => t.stop()); return; }
        v.srcObject = stream; try { await v.play(); } catch (e) {}
      } catch (e) {
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        return close({ ok: false, err: e && e.message === 'load' ? 'engine' : denied ? 'perm' : 'camera' });
      }
      const pool = ['blink', 'turn', 'smile'];
      for (let i = pool.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const steps = ['center', pool[0], pool[1], 'final'];
      const TXT = { center: 'ضع وجهك داخل الإطار وانظر للكاميرا', blink: 'ارمش بعينيك 👁', turn: 'أدر رأسك يميناً أو يساراً ثم ارجع', smile: 'ابتسم 🙂', final: 'انظر للكاميرا مباشرة — جاري الالتقاط' };
      let idx = 0, base = 0, baseN = 0, closed = false, turned = false, hold = 0, lastBox = null, lostAt = 0, firstDesc = null;
      const t0 = Date.now(), log = [];
      const show = () => { const m = msg(); if (m) m.textContent = TXT[steps[idx]]; const s = stepEl(); if (s) s.textContent = `الخطوة ${idx + 1} من ${steps.length}`; };
      const reset = why => { log.push({ reset: why }); idx = 0; base = 0; baseN = 0; closed = false; turned = false; hold = 0; firstDesc = null; show(); };
      const next = () => { log.push({ step: steps[idx], ms: Date.now() - t0 }); idx++; hold = 0; closed = false; turned = false; show(); };
      timer = setTimeout(() => close({ ok: false, err: 'timeout' }), 45000);
      show();
      const frame = async () => {
        if (done) return;
        let dets = [];
        try { dets = await faceapi.detectAllFaces(v, opts()).withFaceLandmarks().withFaceExpressions(); } catch (e) {}
        if (done) return;
        const now = Date.now();
        if (dets.length !== 1) {
          const m = msg(); if (m) m.textContent = dets.length ? 'يجب أن يظهر وجه واحد فقط' : 'لا يظهر وجه — ضع وجهك داخل الإطار';
          if (dets.length > 1 && idx > 0) reset('multi');
          if (!dets.length && idx > 0) { if (!lostAt) lostAt = now; else if (now - lostAt > 1500) reset('lost'); }
          hold = 0; return requestAnimationFrame(frame);
        }
        lostAt = 0;
        const m = metrics(dets[0]);
        // نفس الوجه: لا قفزات مفاجئة في موضع الوجه بين الإطارات
        if (lastBox && idx > 0) {
          const jump = Math.hypot((m.box.x + m.box.width / 2) - (lastBox.x + lastBox.width / 2), (m.box.y + m.box.height / 2) - (lastBox.y + lastBox.height / 2));
          if (jump > lastBox.width * 0.6) { lastBox = m.box; reset('jump'); return requestAnimationFrame(frame); }
        }
        lastBox = m.box;
        const centered = Math.abs(m.yaw) < 0.13 && Math.abs(m.roll) < 15;
        const step = steps[idx];
        if (step === 'center') {
          if (centered) { base += m.ear; baseN++; if (!hold) hold = now; if (now - hold > 600 && baseN >= 3) {
            base = base / baseN;
            try { const r = await faceapi.detectSingleFace(v, opts()).withFaceLandmarks().withFaceDescriptor(); if (r) firstDesc = r.descriptor; } catch (e) {}
            next();
          } } else { hold = 0; base = 0; baseN = 0; }
        } else if (step === 'blink') {
          if (m.ear < base * 0.62) closed = true;
          if (closed && m.ear > base * 0.85) next();
        } else if (step === 'turn') {
          if (Math.abs(m.yaw) > 0.28) turned = true;
          if (turned && centered) next();
        } else if (step === 'smile') {
          if (m.happy > 0.8) next();
        } else if (step === 'final') {
          if (centered && m.ear > base * 0.8 && m.happy < 0.5) {
            if (!hold) hold = now;
            if (now - hold > 400) {
              const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
              c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
              const fd = await descriptorOf(c).catch(() => ({ error: 'engine' }));
              if (fd.error) { reset('final-' + fd.error); return requestAnimationFrame(frame); }
              if (firstDesc && dist(Array.from(firstDesc), fd.descriptor) > 0.5) return close({ ok: false, err: 'changed' });
              log.push({ step: 'final', ms: Date.now() - t0 });
              return close({ ok: true, data: c.toDataURL('image/jpeg', 0.85), descriptor: fd.descriptor,
                info: { passed: true, challenges: steps.slice(1, 3), ms: Date.now() - t0, engine: 'faceapi-web', log } });
            }
          } else hold = 0;
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }
  return { init, liveness, descriptorOf, descriptorOfDataUrl, dist };
})();
