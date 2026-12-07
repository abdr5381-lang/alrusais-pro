/* ================= المتابعة الميدانية للمتعثرين (ضمن قسم التحصيل) =================
   المحصل ينزل للعقار: قفل نطاق GPS ← كاميرا حية مختومة ← تشخيص ونتيجة إلزامية ← سجل زيارات لا يُعدَّل.
   السداد نفسه يتم عبر منصة إيجار؛ هنا نتابع المتأخرات ومواعيد الوعد ونرفع كل شيء مكتوباً للإدارة. */

const DQ_RESULTS = {
  promise: { t: 'وعد بالسداد عبر منصة إيجار', ic: '🤝', note: 'يُتتبّع موعد الوعد تلقائياً' },
  hardship: { t: 'ظرف مالي / طلب مهلة أو جدولة', ic: '🕊', note: 'يُرفع للإدارة لدراسة الجدولة' },
  refuse: { t: 'امتناع أو رفض السداد', ic: '⛔', note: 'يُرفع بتوصية إجراء نظامي / إشعار نهائي' },
  noanswer: { t: 'لا يوجد رد / لا أحد في الوحدة', ic: '🚪', note: 'يمكن تصوير إشعار المراجعة المعلّق على الباب' },
  abandoned: { t: 'وحدة تبدو مهجورة أو مغلقة لفترة طويلة', ic: '🏚', note: 'يُطلق تنبيه فحص ومعاينة للإدارة' },
  paidclaim: { t: 'المستأجر أفاد بالسداد للتو عبر منصة إيجار', ic: '💳', note: 'تُوضع بانتظار مطابقة السداد' }
};
const DQ_MIN_NOTES = 15;
const DQ = { b: '', bucket: '', st: '', q: '', adm: 'sum', cu: '', rd: '', rs: '' };
let VD = null; // مسودة الزيارة الجارية
const dqIsAdmin = () => !!(ME && (ME.keyMaster || ME.role === 'admin'));
const dqType = u => /تجار|محل|معرض/.test((u && u.type) || '') ? 'محل' : /غرف/.test((u && u.type) || '') ? 'غرفة' : 'شقة';
const dqDays = d => Math.max(0, Math.round((Date.parse(todayStr() + 'T12:00:00') - Date.parse(d + 'T12:00:00')) / 864e5));
const dqHm = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; };
const dqVisits = () => (S.visits = S.visits || []);
const dqLast = cid => dqVisits().filter(v => v.cid === cid).sort((a, b) => b.capAt - a.capAt)[0] || null;
const dqNow = () => (typeof TIME_ANCHOR !== 'undefined' && TIME_ANCHOR) ? Math.round(TIME_ANCHOR.server + (performance.now() - TIME_ANCHOR.perf)) : Date.now();

// العمائر المسندة للمستخدم الحالي
function dqBuildings() {
  if (dqIsAdmin()) return S.buildings.slice();
  const mine = S.buildings.filter(b => inScope(b.id));
  if (ME && Array.isArray(ME.scope) && ME.scope.length) return mine;
  const nm = String((ME && ME.name) || '').trim().split(/\s+/)[0];
  const matched = nm ? mine.filter(b => b.collector && String(b.collector).includes(nm)) : [];
  return matched.length ? matched : mine;
}
// صفوف المتأخرين: كل عقد فعّال عليه دفعة غير مسددة تاريخها فات
function dqRows(bIds) {
  const today = todayStr(), set = new Set(bIds || dqBuildings().map(b => b.id)), out = [];
  S.contracts.filter(c => !c.vacated && !c.transferred).forEach(c => {
    const u = unit(c.unitId); if (!u || !set.has(u.bId)) return;
    const late = payPlan(c).filter(p => !p.paid && p.date < today); if (!late.length) return;
    const days = dqDays(late[0].date), amount = late.reduce((t, p) => t + p.amount, 0), lv = dqLast(c.id);
    let st = 'none';
    if (lv) st = (lv.result === 'promise' && lv.promiseDate && lv.promiseDate <= today) ? 'broken' : 'done';
    out.push({ c, u, b: bld(u.bId), days, amount, lv, st, firstLate: late[0].k });
  });
  return out.sort((a, b) => (b.st === 'broken') - (a.st === 'broken') || b.days - a.days);
}
const dqBucket = d => d <= 15 ? '1' : d <= 30 ? '2' : '3';
const dqStLabel = { none: 'غير مزار', done: 'موثّق', broken: 'متجاوز موعد الوعد' };

/* ---------- ١) لوحة المتأخرات والأولويات ---------- */
function delinqView() {
  const bs = dqBuildings(), rows = dqRows(), pend = dqVisits().filter(v => !v.srvAt && v.by === (ME && ME.id)).length;
  const k = s => rows.filter(r => r.st === s).length;
  $('#app').innerHTML = hdr('المتابعة الميدانية للمتعثرين') + `<div class="wrap tn-x">
    <div class="ct-kpi" style="grid-template-columns:repeat(3,1fr)"><button onclick="DQ.st='none';delinqView()" class="${DQ.st === 'none' ? 'on' : ''}"><b style="color:#ef4444">${k('none')}</b><small>غير مزار</small></button><button onclick="DQ.st='broken';delinqView()" class="${DQ.st === 'broken' ? 'on' : ''}"><b style="color:#f59e0b">${k('broken')}</b><small>تجاوز موعد الوعد</small></button><button onclick="DQ.st='done';delinqView()" class="${DQ.st === 'done' ? 'on' : ''}"><b style="color:#34d399">${k('done')}</b><small>موثّق</small></button></div>
    ${pend ? `<div class="ct-card warn" style="padding:9px 12px">⏳ ${pend} زيارة محفوظة على الجهاز بانتظار المزامنة (طابور مشفّر) — ستُرسل تلقائياً عند عودة الاتصال.</div>` : ''}
    <div class="dq-f"><select onchange="DQ.b=this.value;dqList()"><option value="">كل العمائر</option>${bs.map(b => `<option value="${b.id}" ${DQ.b === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
      <select onchange="DQ.bucket=this.value;dqList()"><option value="">كل فئات التأخير</option><option value="1" ${DQ.bucket === '1' ? 'selected' : ''}>1–15 يوماً</option><option value="2" ${DQ.bucket === '2' ? 'selected' : ''}>16–30 يوماً</option><option value="3" ${DQ.bucket === '3' ? 'selected' : ''}>أكثر من 30 يوماً</option></select>
      <select onchange="DQ.st=this.value;dqList()"><option value="">كل حالات المتابعة</option>${Object.keys(dqStLabel).map(s => `<option value="${s}" ${DQ.st === s ? 'selected' : ''}>${dqStLabel[s]}</option>`).join('')}</select>
      <input type="search" placeholder="بحث: وحدة / مستأجر / جوال" value="${esc(DQ.q)}" oninput="DQ.q=this.value;dqList()"></div>
    <div id="dqlist"></div>
    <button class="btn sec" style="margin-top:10px" onclick="view(dqMine)">📋 زياراتي المسجّلة</button>
    ${dqIsAdmin() ? `<button class="btn" style="margin-top:8px" onclick="view(dqAdmin)">🛡 لوحة رقابة الإدارة والإنجاز</button>` : ''}</div>`;
  dqList();
}
window.delinqView = delinqView;
function dqList() {
  const el = $('#dqlist'); if (!el) return;
  const q = DQ.q.trim();
  const L = dqRows(DQ.b ? [DQ.b] : null).filter(r => (!DQ.bucket || dqBucket(r.days) === DQ.bucket) && (!DQ.st || r.st === DQ.st) &&
    (!q || [r.u.no, r.c.tenant, r.c.phone, r.b.name].some(x => String(x || '').includes(q))));
  const tot = L.reduce((t, r) => t + r.amount, 0);
  el.innerHTML = `<div class="tn-mut" style="margin:2px 0 8px">${L.length} وحدة متأخرة • إجمالي المتأخر ${money(tot)}</div>` + (L.map(r => {
    const lv = r.lv;
    return `<div class="ct-card ${r.st === 'broken' || r.days > 30 ? 'urg' : 'warn'}"><div class="ho-top"><div><b class="gold">${esc(r.b.name)} — ${esc(r.u.no)}</b> <span class="tn-mut">· ${dqType(r.u)}</span><div class="tn-mut">${esc(r.c.tenant)}${r.c.phone ? ` • <a href="tel:${esc(r.c.phone)}">${esc(r.c.phone)}</a>` : ''}</div></div>
      <span class="ct-days exp">${r.days} يوم</span></div>
      <div class="ct-strip"><span>المبلغ المتأخر</span><b class="warn">${money(r.amount)}</b></div>
      <div class="tn-mut">آخر زيارة: ${lv ? `${fmtDT(lv.capAt).slice(0, 16)} — ${DQ_RESULTS[lv.result].t}${lv.result === 'promise' ? ` (الموعد ${fmtD(lv.promiseDate)})` : ''}` : 'لم تتم زيارة'} • <b class="${r.st === 'broken' ? 'bad' : r.st === 'done' ? 'ok' : ''}">${dqStLabel[r.st]}</b></div>
      <div class="ct-acts"><button class="gold" onclick="dqStart('${r.c.id}')">📍 بدء الزيارة الميدانية</button>${lv ? `<button onclick="view(dqVisit,'${lv.id}')">📄 آخر زيارة</button>` : ''}<button onclick="view(contractDoc,'${r.c.id}')">كشف الحساب</button></div></div>`;
  }).join('') || '<div class="tn-mut center" style="padding:26px">لا توجد وحدات متأخرة بهذه الفلاتر ✔</div>');
}
window.dqList = dqList;

/* ---------- ٢) قفل النطاق الجغرافي ثم فتح نموذج الزيارة ---------- */
window.dqStart = async cid => {
  const c = S.contracts.find(x => x.id === cid), u = c && unit(c.unitId), b = u && bld(u.bId); if (!b) return;
  if (b.lat == null || b.lng == null) return modal(`<h2 class="bad">⛔ موقع العمارة غير محدد</h2><p>لا يمكن بدء الزيارة لأن إحداثيات ${esc(b.name)} غير مسجّلة. تواصل مع الإدارة لتحديدها من الإعدادات.</p>`);
  toast('جاري التحقق من موقعك…');
  const fix = await getFix();
  if (!fix) return modal('<h2 class="bad">⛔ تعذّر تحديد موقعك</h2><p>فعّل GPS وأذونات الموقع للتطبيق ثم أعد المحاولة.</p>');
  const radius = +b.radius || 50, d = dist(fix, b);
  if (d > radius) return modal(`<h2 class="bad">⛔ خارج نطاق العمارة</h2><p>أنت على بعد <b>${Math.round(d)} م</b> من ${esc(b.name)}، والمسموح <b>${radius} م</b>.<br>دقة الموقع ±${Math.round(fix.acc || 0)} م.<br>اقترب من العمارة ثم أعد المحاولة. (تم تسجيل المحاولة)</p>`);
  if ((fix.acc || 0) > Math.max(40, radius)) return modal(`<h2 class="bad">⚠ دقة GPS ضعيفة</h2><p>دقة الموقع ±${Math.round(fix.acc)} م لا تكفي للتحقق. اخرج إلى مكان مكشوف وانتظر ثوانٍ ثم أعد المحاولة.</p>`);
  VD = { cid, gps: { lat: fix.lat, lng: fix.lng, acc: Math.round(fix.acc || 0) }, startedAt: dqNow(), photos: [], thumbs: [], hashes: [], notice: [], result: '', promiseDate: '', notes: '' };
  view(dqForm);
};

/* ---------- ٣) نموذج الزيارة: كاميرا حية + تشخيص + ملاحظات إلزامية ---------- */
function dqForm() {
  if (!VD) return delinqView();
  const c = S.contracts.find(x => x.id === VD.cid), u = unit(c.unitId), b = bld(u.bId), lv = dqLast(c.id);
  const late = payPlan(c).filter(p => !p.paid && p.date < todayStr()), amount = late.reduce((t, p) => t + p.amount, 0);
  const okNotes = VD.notes.trim().length >= DQ_MIN_NOTES, okPromise = VD.result !== 'promise' || (VD.promiseDate && VD.promiseDate > todayStr());
  const ready = VD.photos.length >= 1 && VD.result && okNotes && okPromise;
  $('#app').innerHTML = hdr('زيارة ميدانية') + `<div class="wrap tn-x">
    <div class="ct-card urg"><b class="gold">${esc(b.name)} — ${esc(u.no)}</b> <span class="tn-mut">· ${dqType(u)}</span><div class="tn-mut">${esc(c.tenant)} • متأخر ${late.length ? dqDays(late[0].date) : 0} يوم • ${money(amount)}</div>
      <div class="tn-mut ok">✔ تم التحقق من الموقع: داخل نطاق العمارة (دقة ±${VD.gps.acc} م)</div></div>
    <h3>١) صورة باب الوحدة (كاميرا حية فقط)</h3>
    <div class="dq-ph">${VD.thumbs.map(t => `<img src="${t}">`).join('')}<button class="dq-cam" onclick="dqShoot('door')">${VD.photos.length ? '➕ صورة أخرى' : '📷 تصوير الباب'}</button></div>
    <div class="tn-mut">الاستيراد من المعرض ممنوع. يُطبع على الصورة التاريخ والوقت والإحداثيات واسمك.</div>
    <h3>٢) نتيجة الزيارة / سبب التأخير <span class="bad">*</span></h3>
    ${Object.keys(DQ_RESULTS).map(k => `<label class="dq-opt ${VD.result === k ? 'on' : ''}"><input type="radio" name="dqr" ${VD.result === k ? 'checked' : ''} onchange="VD.result='${k}';dqForm()"> <span>${DQ_RESULTS[k].ic} <b>${DQ_RESULTS[k].t}</b><small>${DQ_RESULTS[k].note}</small></span></label>`).join('')}
    ${VD.result === 'promise' ? `<label>تاريخ موعد السداد المتوقع (عبر منصة إيجار) <span class="bad">*</span></label><input type="date" min="${addDaysS(todayStr(), 1)}" max="${addDaysS(todayStr(), 90)}" value="${VD.promiseDate}" onchange="VD.promiseDate=this.value;dqForm()">` : ''}
    ${VD.result === 'noanswer' ? `<div class="dq-ph" style="margin-top:8px">${VD.notice.map(t => `<img src="${t}">`).join('')}<button class="dq-cam" onclick="dqShoot('notice')">📌 تصوير إشعار المراجعة المعلّق (اختياري)</button></div>` : ''}
    <h3>٣) ملاحظات ميدانية <span class="bad">*</span></h3>
    <textarea rows="4" placeholder="وثّق حالة المعاينة الظاهرية، إفادة المستأجر أو الحارس، وأي تفاصيل مهمة (${DQ_MIN_NOTES} حرفاً على الأقل)" oninput="VD.notes=this.value;dqNoteCnt()">${esc(VD.notes)}</textarea>
    <div class="tn-mut" id="dqcnt">${VD.notes.trim().length} / ${DQ_MIN_NOTES} حرفاً كحد أدنى</div>
    <button class="btn" id="dqsub" style="margin-top:12px" ${ready ? '' : 'disabled'} onclick="dqSubmit()">${ready ? '✔ اعتماد وحفظ الزيارة' : 'أكمل الحقول الإلزامية (صورة + نتيجة + ملاحظات' + (VD.result === 'promise' ? ' + تاريخ الوعد' : '') + ')'}</button>
    <button class="btn sec sm" style="margin-top:8px" onclick="VD=null;appBack()">إلغاء الزيارة</button></div>`;
}
window.dqForm = dqForm;
window.dqNoteCnt = () => { const n = VD.notes.trim().length; const e = $('#dqcnt'); if (e) e.textContent = `${n} / ${DQ_MIN_NOTES} حرفاً كحد أدنى`; const ok = VD.photos.length >= 1 && VD.result && n >= DQ_MIN_NOTES && (VD.result !== 'promise' || (VD.promiseDate && VD.promiseDate > todayStr())); const b = $('#dqsub'); if (b) { b.disabled = !ok; if (ok) b.textContent = '✔ اعتماد وحفظ الزيارة'; } };
window.dqShoot = async kind => {
  const c = S.contracts.find(x => x.id === VD.cid), u = unit(c.unitId), b = bld(u.bId);
  const p = await liveCamera(kind === 'notice' ? 'إشعار المراجعة على الباب' : 'صورة باب الوحدة', [`${b.name} — ${u.no}`, `المحصل: ${ME.name}`, `زيارة متعثر — عقد ${c.no || ''}`]);
  if (!p) return;
  const id = await storePhoto(p, 'report', `${b.name}-${u.no}`);
  (kind === 'notice' ? VD.notice : VD.thumbs).push(p.data);
  (VD.photos = VD.photos || []).push({ id, kind, h: await sha(p.data) });
  dqForm();
};

/* ---------- ٤) الحفظ: إعادة فحص النطاق + سلسلة تجزئة + طابور مشفّر ---------- */
window.dqSubmit = async () => {
  if (!VD) return; const D = VD;
  const c = S.contracts.find(x => x.id === D.cid), u = unit(c.unitId), b = bld(u.bId);
  if (D.notes.trim().length < DQ_MIN_NOTES || !D.result || !D.photos.length) return toast('أكمل الحقول الإلزامية');
  const btn = $('#dqsub'); if (btn) btn.disabled = true;
  const fix = await getFix(); // لا يُعتمد التقرير إلا والموظف ما زال داخل النطاق
  if (!fix || dist(fix, b) > (+b.radius || 50)) { if (btn) btn.disabled = false; return modal('<h2 class="bad">⛔ لا يمكن اعتماد الزيارة</h2><p>موقعك الحالي خارج نطاق العمارة. عُد إلى العمارة ثم اضغط اعتماد.</p>'); }
  const late = payPlan(c).filter(p => !p.paid && p.date < todayStr());
  const mineAll = dqVisits().filter(v => v.by === ME.id).sort((a, z) => z.capAt - a.capAt), prevHash = mineAll[0] ? mineAll[0].hash : '';
  const rec = { id: uid(), cid: c.id, unitId: u.id, bId: b.id, unitNo: u.no, bName: b.name, tenant: c.tenant, collectorName: ME.name, by: ME.id,
    capAt: dqNow(), clock: (typeof TIME_ANCHOR !== 'undefined' && TIME_ANCHOR) ? 'anchor' : 'device', result: D.result, promiseDate: D.result === 'promise' ? D.promiseDate : '', notes: D.notes.trim(),
    photos: D.photos.map(p => p.id), photoHash: D.photos.map(p => p.h), gps: { lat: fix.lat, lng: fix.lng, acc: Math.round(fix.acc || 0) }, distM: Math.round(dist(fix, b)), radius: +b.radius || 50, geoOk: true,
    lateDays: late.length ? dqDays(late[0].date) : 0, amountDue: late.reduce((t, p) => t + p.amount, 0), prevHash, device: (navigator.userAgent || '').slice(0, 80) };
  rec.hash = await sha(JSON.stringify([rec.id, rec.cid, rec.by, rec.capAt, rec.result, rec.promiseDate, rec.notes, rec.photoHash, rec.gps, prevHash]));
  const Q = (await kvGet('visitQ')) || []; Q.push(rec); await kvSet('visitQ', Q); // الطابور المحلي المشفّر
  dqVisits().push(rec);
  if (D.result === 'paidclaim') c.dqPaidClaim = { visitId: rec.id, at: rec.capAt };
  VD = null; await save(); toast(navigator.onLine ? 'تم حفظ الزيارة ✅ وأُرسلت للإدارة' : 'تم الحفظ على الجهاز ✅ — ستُرسل عند عودة الاتصال');
  stack.pop(); view(dqVisit, rec.id);
};
// تفريغ الطابور بعد وصول سجلات الخادم (له srvAt)
async function dqPrune() { try { const Q = (await kvGet('visitQ')) || []; if (!Q.length) return; const keep = Q.filter(r => { const x = dqVisits().find(v => v.id === r.id); return !(x && x.srvAt); }); if (keep.length !== Q.length) await kvSet('visitQ', keep); } catch (e) {} }
window.addEventListener('online', () => { try { dqPrune(); if (typeof syncNow === 'function') syncNow(); } catch (e) {} });

/* ---------- عرض زيارة كاملة (مكتوبة بكل تفاصيلها) ---------- */
function dqVisit(id) {
  const v = dqVisits().find(x => x.id === id); if (!v) return delinqView();
  const R = DQ_RESULTS[v.result] || { t: v.result, ic: '' };
  $('#app').innerHTML = hdr('تفاصيل الزيارة') + `<div class="wrap tn-x"><div class="ct-card ${v.result === 'refuse' || v.result === 'abandoned' ? 'urg' : 'warn'}">
    <b class="gold">${esc(v.bName)} — ${esc(v.unitNo)}</b><div class="tn-mut">${esc(v.tenant)} • متأخر ${v.lateDays} يوم • ${money(v.amountDue)}</div>
    <div class="dq-kv"><span>المحصل</span><b>${esc(v.collectorName)}</b><span>وقت الالتقاط في الموقع</span><b>${fmtDT(v.capAt)}${v.clock === 'device' ? ' <small class="bad">(ساعة الجهاز)</small>' : ''}</b><span>وقت استلام الخادم</span><b>${v.srvAt ? fmtDT(v.srvAt) : '<span class="bad">⏳ بانتظار المزامنة</span>'}</b>${v.syncLagSec > 120 ? `<span>تأخر المزامنة</span><b>${Math.round(v.syncLagSec / 60)} دقيقة</b>` : ''}
    <span>النتيجة</span><b>${R.ic} ${R.t}</b>${v.promiseDate ? `<span>موعد السداد الموعود</span><b>${fmtD(v.promiseDate)}</b>` : ''}
    <span>التحقق المكاني</span><b class="${v.geoOk ? 'ok' : 'bad'}">${v.geoOk ? '✔ داخل النطاق' : '✖ خارج النطاق'} — ${v.distM} م من ${v.radius} م • دقة ±${v.gps.acc} م</b>
    <span>الإحداثيات</span><b dir="ltr"><a href="${gmapsUrl(v.gps.lat, v.gps.lng)}" target="_blank">${v.gps.lat.toFixed(6)}, ${v.gps.lng.toFixed(6)}</a></b>
    <span>بصمة السجل (SHA-256)</span><b dir="ltr" style="font-size:10px;word-break:break-all">${esc((v.hash || '').slice(0, 24))}…</b></div>
    ${v.suspectClock ? '<div class="bad" style="margin-top:6px">⚠ تنبيه: توقيت الالتقاط لا يتسق مع توقيت الخادم</div>' : ''}
    <h3>الملاحظات الميدانية</h3><div class="dq-notes">${esc(v.notes).replace(/\n/g, '<br>')}</div>
    <h3>الصور المختومة (${v.photos.length})</h3><div class="dq-ph" id="dqimgs"><span class="tn-mut">جاري التحميل…</span></div>
    <div class="tn-mut">سجل الزيارة غير قابل للتعديل أو الحذف.</div></div></div>`;
  dqImgs(v);
}
window.dqVisit = dqVisit;
async function dqImgs(v) {
  const el = $('#dqimgs'); if (!el) return; let h = '';
  for (const id of v.photos) { const d = await photoGet(id); h += d ? `<img src="${d}" onclick="dqZoom(this.src)">` : '<span class="tn-mut">الصورة قيد الرفع…</span>'; }
  el.innerHTML = h || '<span class="tn-mut">لا توجد صور</span>';
}
window.dqZoom = src => modal(`<img src="${src}" style="width:100%;border-radius:10px">`);

/* ---------- زياراتي (المحصل) ---------- */
function dqMine() {
  const L = dqVisits().filter(v => v.by === ME.id).sort((a, b) => b.capAt - a.capAt).slice(0, 60);
  $('#app').innerHTML = hdr('زياراتي المسجّلة') + `<div class="wrap tn-x">${L.map(v => dqCard(v, false)).join('') || '<div class="tn-mut center" style="padding:26px">لا توجد زيارات بعد</div>'}</div>`;
}
window.dqMine = dqMine;
function dqCard(v, showBy = true) {
  const R = DQ_RESULTS[v.result] || { t: v.result, ic: '' };
  return `<div class="ct-card ${v.result === 'refuse' || v.result === 'abandoned' ? 'urg' : 'warn'}" onclick="view(dqVisit,'${v.id}')"><div class="ho-top"><div><b class="gold">${esc(v.bName)} — ${esc(v.unitNo)}</b><div class="tn-mut">${esc(v.tenant)}${showBy ? ' • المحصل: ' + esc(v.collectorName) : ''}</div></div><span class="ct-days soon">${fmtDT(v.capAt).slice(5, 16)}</span></div>
    <div class="ct-strip"><span>${R.ic} ${R.t}${v.promiseDate ? ' — ' + fmtD(v.promiseDate) : ''}</span><b class="${v.srvAt ? 'ok' : 'bad'}">${v.srvAt ? '✔ وصلت الإدارة' : '⏳ بانتظار المزامنة'}</b></div>
    <div class="tn-mut">${esc(v.notes.slice(0, 110))}${v.notes.length > 110 ? '…' : ''}</div></div>`;
}

/* ---------- ٥) لوحة رقابة الإدارة والإنجاز (التحصيل + الزيارات + الوعود + الصيانة) ---------- */
const dqMonthStart = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
const dqDayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
function dqPromises() {
  const today = todayStr(), lateIds = new Set(dqRows().map(r => r.c.id)), out = [];
  const lastByC = {}; dqVisits().filter(v => v.result === 'promise').sort((a, b) => a.capAt - b.capAt).forEach(v => { lastByC[v.cid] = v; });
  Object.values(lastByC).forEach(v => {
    const stillLate = lateIds.has(v.cid), c = S.contracts.find(x => x.id === v.cid);
    const paidAfter = c && (c.payLog || []).some(l => l.at >= v.capAt);
    const state = (!stillLate || paidAfter) ? 'kept' : v.promiseDate <= today ? (v.promiseDate === today ? 'today' : 'broken') : 'pending';
    out.push({ v, state });
  });
  return out;
}
function dqAdmin(tab) {
  if (!dqIsAdmin()) return delinqView();
  if (tab) DQ.adm = tab;
  const T = [['sum', 'الملخص'], ['log', 'سجل الزيارات'], ['route', 'خط السير'], ['sla', 'الوعود'], ['dec', 'قرارات'], ['mnt', 'الصيانة']];
  $('#app').innerHTML = hdr('رقابة الإدارة والإنجاز') + `<div class="wrap tn-x"><div class="tn-tabs" style="margin-bottom:12px">${T.map(([k, l]) => `<button class="${DQ.adm === k ? 'on' : ''}" onclick="dqAdmin('${k}')">${l}</button>`).join('')}</div><div id="dqadm"></div></div>`;
  ({ sum: dqSum, log: dqLog, route: dqRoute, sla: dqSla, dec: dqDec, mnt: dqMnt })[DQ.adm]();
}
window.dqAdmin = dqAdmin;
function dqSum() {
  const el = $('#dqadm'), rows = dqRows(S.buildings.map(b => b.id)), D0 = dqDayStart(), W0 = D0 - 6 * 864e5, M0 = dqMonthStart();
  const pays = []; S.contracts.forEach(c => (c.payLog || []).forEach(l => pays.push(Object.assign({ c }, l))));
  const sumP = t0 => pays.filter(p => p.at >= t0).reduce((t, p) => t + (+p.amount || 0), 0);
  const V = dqVisits(), vd = V.filter(v => v.capAt >= D0), vw = V.filter(v => v.capAt >= W0);
  const covered = rows.filter(r => r.lv && Date.now() - r.lv.capAt < 14 * 864e5).length, cov = rows.length ? Math.round(covered * 100 / rows.length) : 100;
  const P = dqPromises(), pc = s => P.filter(x => x.state === s).length;
  const claims = rows.filter(r => r.lv && r.lv.result === 'paidclaim').length;
  const T = S.tickets, openT = T.filter(t => t.status !== 'closed' && t.status !== 'cancelled'), urg = openT.filter(t => t.priority === 'urgent').length, closedW = T.filter(t => t.status === 'closed' && t.closedAt >= W0);
  const avgH = closedW.length ? Math.round(closedW.reduce((s, t) => s + Math.max(0, (t.closedAt - (t.createdAt || t.closedAt))) / 36e5, 0) / closedW.length) : 0;
  const k = (n, l, c) => `<div class="dq-k"><b style="color:${c || '#fff'}">${n}</b><small>${l}</small></div>`;
  const by = {}; V.filter(v => v.capAt >= W0).forEach(v => { (by[v.by] = by[v.by] || { n: v.collectorName, v: 0, u: new Set(), p: 0, r: 0 }); const o = by[v.by]; o.v++; o.u.add(v.cid); if (v.result === 'promise') o.p++; if (v.result === 'refuse') o.r++; });
  el.innerHTML = `<h3>💰 التحصيل</h3><div class="dq-kg">${k(rows.length, 'وحدة متأخرة', '#ef4444')}${k(money(rows.reduce((t, r) => t + r.amount, 0)), 'إجمالي المتأخر', '#ef4444')}${k(money(sumP(D0)), 'سُجّل سداده اليوم', '#34d399')}${k(money(sumP(W0)), 'خلال 7 أيام', '#34d399')}${k(money(sumP(M0)), 'هذا الشهر', '#34d399')}${k(claims, 'بانتظار مطابقة السداد', '#f59e0b')}</div>
    <h3>🚶 الإنجاز الميداني</h3><div class="dq-kg">${k(vd.length, 'زيارات اليوم')}${k(vw.length, 'زيارات 7 أيام')}${k(V.length, 'إجمالي الزيارات')}${k(cov + '%', 'تغطية المتأخرين (آخر 14 يوماً)', cov < 60 ? '#ef4444' : '#34d399')}${k(rows.filter(r => r.st === 'none').length, 'متأخرون لم يُزاروا', '#ef4444')}${k(V.filter(v => !v.srvAt).length, 'زيارات لم تُزامن بعد', '#f59e0b')}</div>
    <h3>🤝 الالتزام بالوعود</h3><div class="dq-kg">${k(pc('pending'), 'وعود قائمة')}${k(pc('today'), 'تستحق اليوم', '#f59e0b')}${k(pc('broken'), 'متجاوزة (إخلال)', '#ef4444')}${k(pc('kept'), 'تم الوفاء بها', '#34d399')}</div>
    <h3>🛠 الصيانة</h3><div class="dq-kg">${k(openT.length, 'بلاغات مفتوحة')}${k(urg, 'طارئة مفتوحة', '#ef4444')}${k(openT.filter(t => !t.techId).length, 'غير مُسندة', '#f59e0b')}${k(closedW.length, 'أُغلقت خلال 7 أيام', '#34d399')}${k(avgH ? avgH + ' ساعة' : '—', 'متوسط زمن الإغلاق')}${k(openT.filter(t => Date.now() - (t.createdAt || Date.now()) > 7 * 864e5).length, 'مفتوحة أكثر من أسبوع', '#ef4444')}</div>
    <h3>👤 أداء المحصلين (7 أيام)</h3>${Object.values(by).map(o => `<div class="ct-card warn"><b class="gold">${esc(o.n)}</b><div class="ct-strip"><span>${o.v} زيارة</span><span>${o.u.size} وحدة</span><span>${o.p} وعد</span><span>${o.r} امتناع</span></div></div>`).join('') || '<div class="tn-mut">لا زيارات خلال 7 أيام</div>'}
    <button class="btn" style="margin-top:12px" onclick="dqShare()">📤 إرسال تقرير اليوم مكتوباً (واتساب)</button>`;
}
function dqLog() {
  const el = $('#dqadm'), names = [...new Set(dqVisits().map(v => v.collectorName))];
  let L = dqVisits().slice().sort((a, b) => b.capAt - a.capAt);
  if (DQ.cu) L = L.filter(v => v.collectorName === DQ.cu); if (DQ.rs) L = L.filter(v => v.result === DQ.rs);
  el.innerHTML = `<div class="dq-f"><select onchange="DQ.cu=this.value;dqLog()"><option value="">كل المحصلين</option>${names.map(n => `<option ${DQ.cu === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><select onchange="DQ.rs=this.value;dqLog()"><option value="">كل النتائج</option>${Object.keys(DQ_RESULTS).map(k => `<option value="${k}" ${DQ.rs === k ? 'selected' : ''}>${DQ_RESULTS[k].t}</option>`).join('')}</select></div>
    <div class="tn-mut" style="margin-bottom:8px">${L.length} زيارة • اضغط أي زيارة لرؤية الملاحظات كاملة والصور المختومة</div>${L.slice(0, 80).map(v => dqCard(v)).join('') || '<div class="tn-mut center">لا توجد زيارات</div>'}`;
}
function dqRoute() {
  const el = $('#dqadm'), names = [...new Set(dqVisits().map(v => v.collectorName))]; DQ.cu = DQ.cu || names[0] || ''; DQ.rd = DQ.rd || todayStr();
  const d0 = Date.parse(DQ.rd + 'T00:00:00'), L = dqVisits().filter(v => v.collectorName === DQ.cu && v.capAt >= d0 && v.capAt < d0 + 864e5).sort((a, b) => a.capAt - b.capAt);
  let tot = 0; L.forEach((v, i) => { v._leg = i ? dist(L[i - 1].gps, v.gps) : 0; v._gap = i ? Math.round((v.capAt - L[i - 1].capAt) / 60000) : 0; tot += v._leg; });
  el.innerHTML = `<div class="dq-f"><select onchange="DQ.cu=this.value;dqRoute()">${names.map(n => `<option ${DQ.cu === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><input type="date" value="${DQ.rd}" onchange="DQ.rd=this.value;dqRoute()"></div>
    <div class="tn-mut" style="margin-bottom:6px">${L.length} زيارة • المسافة التقريبية بين النقاط ${(tot / 1000).toFixed(1)} كم${L.length ? ` • من ${dqHm(L[0].capAt)} إلى ${dqHm(L[L.length - 1].capAt)}` : ''}</div>
    <div id="dqmap" style="height:230px;border-radius:12px;margin-bottom:10px;background:#0b1730"></div>
    ${L.map((v, i) => `<div class="ct-card warn" onclick="view(dqVisit,'${v.id}')"><div class="ho-top"><div><b class="gold">${i + 1}. ${esc(v.bName)} — ${esc(v.unitNo)}</b><div class="tn-mut">${dqHm(v.capAt)} • ${DQ_RESULTS[v.result].t}</div></div><span class="ct-days soon">${i ? `+${v._gap} د • ${Math.round(v._leg)} م` : 'بداية اليوم'}</span></div></div>`).join('') || '<div class="tn-mut center">لا زيارات لهذا المحصل في هذا اليوم</div>'}`;
  if (L.length && window.L) { try { const m = L_.map('dqmap'); L_.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }).addTo(m); const pts = L.map(v => [v.gps.lat, v.gps.lng]); L_.polyline(pts, { color: '#C9A45C', weight: 3 }).addTo(m); L.forEach((v, i) => L_.marker(pts[i]).bindTooltip(String(i + 1), { permanent: true, direction: 'top' }).addTo(m)); m.fitBounds(pts, { padding: [24, 24], maxZoom: 18 }); } catch (e) {} }
}
const L_ = window.L;
function dqSla() {
  const P = dqPromises(), G = { broken: '⛔ إخلال بالوعد (تجاوز الموعد دون سداد)', today: '⏰ تستحق اليوم', pending: '⏳ وعود قائمة', kept: '✔ تم الوفاء' };
  $('#dqadm').innerHTML = Object.keys(G).map(s => { const L = P.filter(x => x.state === s).sort((a, b) => a.v.promiseDate < b.v.promiseDate ? -1 : 1); return `<h3>${G[s]} (${L.length})</h3>` + (L.map(({ v }) => `<div class="ct-card ${s === 'broken' ? 'urg' : 'warn'}" onclick="view(dqVisit,'${v.id}')"><b class="gold">${esc(v.bName)} — ${esc(v.unitNo)}</b> <span class="tn-mut">${esc(v.tenant)}</span><div class="ct-strip"><span>الموعد ${fmtD(v.promiseDate)}</span><span>${money(v.amountDue)}</span><span>${esc(v.collectorName)}</span></div></div>`).join('') || '<div class="tn-mut">لا يوجد</div>'); }).join('');
}
function dqDec() {
  const rows = dqRows(S.buildings.map(b => b.id)), pick = r => r.lv && r.lv.result;
  const sec = (title, L, extra) => `<h3>${title} (${L.length})</h3>` + (L.map(r => `<div class="ct-card urg"><div onclick="view(dqVisit,'${r.lv.id}')"><b class="gold">${esc(r.b.name)} — ${esc(r.u.no)}</b> <span class="tn-mut">${esc(r.c.tenant)} • ${r.days} يوم • ${money(r.amount)}</span><div class="tn-mut">${esc(r.lv.notes.slice(0, 120))}</div></div>
    ${(r.c.dqDecisions || []).map(d => `<div class="tn-mut ok">قرار ${fmtDT(d.at).slice(0, 16)} — ${esc(user(d.by).name)}: ${esc(d.text)}</div>`).join('')}
    <div class="ct-acts">${extra ? extra(r) : ''}<button onclick="dqDecide('${r.c.id}')">📝 تسجيل قرار</button></div></div>`).join('') || '<div class="tn-mut">لا يوجد</div>');
  $('#dqadm').innerHTML = sec('⛔ امتناع عن السداد — توصية إجراء نظامي / إشعار نهائي', rows.filter(r => pick(r) === 'refuse')) +
    sec('🏚 وحدات تبدو مهجورة — تتطلب فحصاً ومعاينة', rows.filter(r => pick(r) === 'abandoned')) +
    sec('🕊 طلبات مهلة أو جدولة', rows.filter(r => pick(r) === 'hardship')) +
    sec('💳 بانتظار مطابقة السداد في منصة إيجار', rows.filter(r => pick(r) === 'paidclaim'), r => `<button class="gold" onclick="colPay('${r.c.id}',${r.firstLate});setTimeout(()=>dqAdmin('dec'),300)">✔ تأكيد السداد</button>`);
}
window.dqDecide = id => { const m = modal(`<h2>تسجيل قرار إداري</h2><textarea id="dqdt" rows="4" placeholder="اكتب القرار أو الإجراء المتخذ (يُحفظ باسمك وتوقيته)"></textarea><button class="btn" id="dqdok">حفظ القرار</button>`); m.querySelector('#dqdok').onclick = async () => { const t = m.querySelector('#dqdt').value.trim(); if (t.length < 5) return toast('اكتب القرار'); const c = S.contracts.find(x => x.id === id); (c.dqDecisions = c.dqDecisions || []).push({ at: Date.now(), by: ME.id, text: t }); await save(); m.remove(); dqAdmin('dec'); }; };
function dqMnt() {
  const T = S.tickets.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), open = T.filter(t => t.status !== 'closed' && t.status !== 'cancelled'), W0 = dqDayStart() - 6 * 864e5;
  const techs = {}; T.forEach(t => { const n = (t.techId && user(t.techId).name) || 'غير مُسند'; const o = techs[n] = techs[n] || { o: 0, c: 0 }; if (t.status === 'closed') { if (t.closedAt >= W0) o.c++; } else if (t.status !== 'cancelled') o.o++; });
  const row = t => { const age = Math.round((Date.now() - (t.createdAt || Date.now())) / 864e5); return `<div class="ct-card ${t.priority === 'urgent' ? 'urg' : 'warn'}"><b class="gold">${esc(unitLabel(unit(t.unitId)))}</b> ${t.priority === 'urgent' ? '<span class="bad">🚨 طارئ</span>' : ''}<div class="tn-mut">${esc(t.title || '')}</div><div class="ct-strip"><span>${t.techId ? esc(user(t.techId).name) : 'غير مُسند'}</span><span>${age} يوم</span><span>${t.status === 'closed' ? '✔ أُغلق' : 'مفتوح'}</span></div></div>`; };
  $('#dqadm').innerHTML = `<h3>فرق الصيانة</h3>${Object.keys(techs).map(n => `<div class="ct-card warn"><b class="gold">${esc(n)}</b><div class="ct-strip"><span>${techs[n].o} مفتوح</span><span>${techs[n].c} أُغلق (7 أيام)</span></div></div>`).join('') || '<div class="tn-mut">لا توجد بلاغات</div>'}
    <h3>البلاغات المفتوحة (${open.length})</h3>${open.slice(0, 40).map(row).join('') || '<div class="tn-mut">لا توجد بلاغات مفتوحة ✔</div>'}
    <button class="btn sec" style="margin-top:8px" onclick="view(maintAdmin)">فتح إدارة الصيانة الكاملة</button>`;
}
// تقرير مكتوب يومي للإدارة (واتساب)
window.dqShare = () => {
  const D0 = dqDayStart(), V = dqVisits().filter(v => v.capAt >= D0), rows = dqRows(S.buildings.map(b => b.id)), P = dqPromises();
  const pays = []; S.contracts.forEach(c => (c.payLog || []).forEach(l => { if (l.at >= D0) pays.push(+l.amount || 0); }));
  const T = S.tickets, openT = T.filter(t => t.status !== 'closed' && t.status !== 'cancelled');
  let t = `📊 تقرير ${fmtD(Date.now())} — شركة منصور عبدالمحسن الرصيص العقارية\n\n💰 التحصيل: ${rows.length} وحدة متأخرة بإجمالي ${money(rows.reduce((s, r) => s + r.amount, 0))} • سُجّل اليوم ${pays.length} سداد بقيمة ${money(pays.reduce((s, x) => s + x, 0))}\n`;
  t += `🚶 الزيارات الميدانية اليوم: ${V.length}\n`;
  V.sort((a, b) => a.capAt - b.capAt).forEach(v => { t += `• ${dqHm(v.capAt)} ${v.bName}-${v.unitNo} (${v.tenant}) — ${DQ_RESULTS[v.result].t}${v.promiseDate ? ' ' + v.promiseDate : ''}: ${v.notes.slice(0, 80)} [${v.collectorName}]\n`; });
  t += `\n🤝 وعود متجاوزة: ${P.filter(x => x.state === 'broken').length} • تستحق اليوم: ${P.filter(x => x.state === 'today').length}\n⛔ امتناع: ${rows.filter(r => r.lv && r.lv.result === 'refuse').length} • 🏚 مهجورة: ${rows.filter(r => r.lv && r.lv.result === 'abandoned').length}\n🛠 صيانة: ${openT.length} مفتوح (${openT.filter(x => x.priority === 'urgent').length} طارئ) • أُغلق اليوم ${T.filter(x => x.status === 'closed' && x.closedAt >= D0).length}`;
  if (typeof A !== 'undefined' && A && A.shareWhatsApp) A.shareWhatsApp(t); else location.href = 'https://wa.me/?text=' + encodeURIComponent(t);
};

/* ---------- تنبيهات تُضاف إلى الإشعارات (للإدارة وللمحصل) ---------- */
function dqNotifs() {
  const out = [], adm = dqIsAdmin(), now = Date.now(), today = todayStr();
  if (!ME || !(adm || can('collect'))) return out;
  dqVisits().filter(v => now - v.capAt < 3 * 864e5 && (adm || v.by === ME.id)).forEach(v => {
    if (adm && v.by !== ME.id) out.push({ k: 'vs' + v.id, t: `${DQ_RESULTS[v.result].ic} زيارة تحصيل: ${v.bName}-${v.unitNo}`, b: `${v.collectorName} — ${DQ_RESULTS[v.result].t}: ${v.notes.slice(0, 70)}`, go: `view(dqVisit,'${v.id}')` });
    if (adm && v.result === 'refuse') out.push({ k: 'vr' + v.id, t: '⛔ امتناع عن السداد — يتطلب قراراً نظامياً', b: `${v.bName}-${v.unitNo} — ${v.tenant}`, go: "view(dqAdmin,'dec')" });
    if (adm && v.result === 'abandoned') out.push({ k: 'va' + v.id, t: '🏚 وحدة تبدو مهجورة — اطلب فحصاً ومعاينة', b: `${v.bName}-${v.unitNo} — ${v.tenant}`, go: "view(dqAdmin,'dec')" });
  });
  dqPromises().filter(x => x.state === 'broken' || x.state === 'today').forEach(({ v, state }) => { if (adm || v.by === ME.id) out.push({ k: 'pr' + v.id + state + today, t: state === 'broken' ? '⛔ تجاوز موعد الوعد دون سداد' : '⏰ موعد وعد السداد اليوم', b: `${v.bName}-${v.unitNo} — ${v.tenant} (${fmtD(v.promiseDate)}) — أعد الزيارة أو صعّد`, go: adm ? "view(dqAdmin,'sla')" : 'view(delinqView)' }); });
  return out;
}
window.dqNotifs = dqNotifs;
setInterval(() => { try { dqPrune(); } catch (e) {} }, 60000);
