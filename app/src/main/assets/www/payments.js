/* ===== سدادات منصة إيجار (بدون ربط API): استيراد كشف + إيصالات + اعتماد المحاسب. الخادم يفرض: مرجع غير مكرر، الاعتماد للمحاسب/المدير ===== */
const CH = { ejar_platform: 'منصة إيجار', bank_transfer: 'تحويل بنكي', pos_mada: 'شبكة مدى (POS)', cash_approved: 'نقداً (معتمد)' };
const PST = { pending_verification: ['بانتظار الاعتماد', 'wn'], verified_paid: ['معتمد', 'ok'], rejected: ['مرفوض', 'er'] };
const pys = () => S.payments || (S.payments = []);
const digits = v => String(v || '').replace(/\D/g, '');
const canPaySubmit = () => !!(ME && (acctOk() || can('collect') || can('leasing')));
let PTAB = 'q', PIMP = null, PQ = null;

// ← الدفعات المعتمدة تُغلق الدفعة في خطة السداد تلقائياً (فيختفي التأخير ويتحدّث الرصيد في كل الشاشات والإشعارات)
(function () {
  const base = payPlan; let sig = '', map = {};
  const sums = () => { const L = pys().filter(p => p.status === 'verified_paid'), s = L.length + ':' + L.reduce((t, p) => t + (+p.amountPaid || 0) + (p.vAt || 0) % 997, 0); if (s !== sig) { sig = s; map = {}; L.forEach(p => { const m = map[p.cid] || (map[p.cid] = {}); m[p.k] = (m[p.k] || 0) + (+p.amountPaid || 0); }); } return map; };
  payPlan = function (c) {
    const P = base(c), m = sums()[c.id];
    if (m) P.forEach(p => { const add = m[p.k]; if (!add || p.paid) return; const full = p.full || p.amount, part = (p.part || 0) + add; p.full = full; if (part >= full * 0.98) { p.paid = true; p.part = 0; } else { p.part = Math.round(part * 100) / 100; p.amount = Math.round((full - part) * 100) / 100; } });
    return P;
  };
})();

/* ---------------- نموذج رفع إيصال ---------------- */
function payForm(cid, k) {
  if (!canPaySubmit()) return toast('غير مصرّح');
  const c = S.contracts.find(x => x.id === cid); if (!c) return; const u = unit(c.unitId), P = payPlan(c).filter(p => !p.paid);
  if (!P.length) return toast('كل دفعات هذا العقد مسددة');
  const sel = P.find(p => p.k === k) || P[0];
  modal(`<h2>🧾 رفع إيصال سداد إيجار</h2><p class="muted">${esc(unitLabel(u))} — ${esc(c.tenant)}${c.ejarNo ? ' • إيجار #' + esc(c.ejarNo) : ''}</p>
    <label class="ct-l">الدفعة</label><select id="pf_k" class="tn-in" onchange="pfK()">${P.map(p => `<option value="${p.k}" ${p.k === sel.k ? 'selected' : ''}>دفعة ${p.k + 1} — ${fmtD(p.date)} — ${money(p.amount)}</option>`).join('')}</select>
    <div class="tk-g2"><div><label class="ct-l">المبلغ المسدد</label><input id="pf_a" class="tn-in" type="number" step="0.01" value="${sel.amount}"></div><div><label class="ct-l">تاريخ السداد</label><input id="pf_d" class="tn-in" type="date" value="${todayStr()}"></div></div>
    <div class="tk-g2"><div><label class="ct-l">قناة السداد</label><select id="pf_c" class="tn-in">${Object.entries(CH).map(([k2, l]) => `<option value="${k2}">${l}</option>`).join('')}</select></div><div><label class="ct-l">الرقم المرجعي (إلزامي)</label><input id="pf_r" class="tn-in" placeholder="رقم العملية في إيجار"></div></div>
    <label class="ct-l">صورة الإيصال (إلزامية)</label><label class="tn-up"><input type="file" id="pf_f" accept="image/*"><span>📷 تصوير / اختيار صورة الإيصال</span></label>
    <input id="pf_n" class="tn-in" placeholder="ملاحظات (اختياري)"><button class="btn" id="pf_go" onclick="paySend('${cid}')">إرسال للاعتماد</button>`);
  window.__pfP = P;
}
window.payForm = payForm;
window.pfK = () => { const k = +$('#pf_k').value, p = window.__pfP.find(x => x.k === k); if (p) $('#pf_a').value = p.amount; };
async function shrink(file) {
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(null); fr.readAsDataURL(file); }); if (!url) return null;
  return await new Promise(res => { const im = new Image(); im.onload = () => { const s = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .78)); }; im.onerror = () => res(null); im.src = url; });
}
window.paySend = async cid => {
  const c = S.contracts.find(x => x.id === cid), k = +$('#pf_k').value, p = payPlan(c)[k], ref = $('#pf_r').value.trim().replace(/\s+/g, ''), amt = rnd2($('#pf_a').value), f = $('#pf_f').files[0];
  if (ref.length < 4) return toast('اكتب الرقم المرجعي (4 أحرف فأكثر)'); if (!(amt > 0)) return toast('المبلغ غير صحيح'); if (!f) return toast('صورة الإيصال إلزامية');
  const local = pys().find(x => x.status !== 'rejected' && String(x.ref).toLowerCase() === ref.toLowerCase()); if (local) return toast('هذا الرقم المرجعي مسجّل سابقاً');
  const btn = $('#pf_go'); btn.disabled = true; btn.textContent = 'جارٍ التجهيز…';
  const data = await shrink(f); if (!data) { btn.disabled = false; btn.textContent = 'إرسال للاعتماد'; return toast('تعذّر قراءة الصورة'); }
  const rid = await storePhoto({ data }, 'report', ref);
  const rec = { cid, k, due: p.date, amountDue: p.amount, amountPaid: amt, payDate: $('#pf_d').value, channel: $('#pf_c').value, ref, receipt: rid, notes: $('#pf_n').value.trim(), ejarNo: c.ejarNo || '' };
  document.querySelector('.modal')?.remove(); await paySubmit(rec);
};
async function paySubmit(rec, direct) {
  if (direct) rec.__d = 1; let r = null; if (navigator.onLine) r = await api('paySubmit', { payment: rec, direct: !!direct }).catch(() => null);
  if (r && r.ok) { pys().push(r.payment); await kvSet('state', S); toast('أُرسل الإيصال للاعتماد ✅'); return r; }
  if (r && r.error && r.error !== 'unknown_action') { toast(r.error); return r; }          // رفض من الخادم (مكرر/غير صالح)
  const q = (await kvGet('payQ')) || []; q.push(rec); await kvSet('payQ', q); toast(navigator.onLine ? 'حدّث الخادم أولاً — حُفظ الإيصال بالطابور' : 'لا يوجد إنترنت — حُفظ الإيصال وسيُرسل تلقائياً'); return null;
}
async function payFlush() {
  if (!ME || !navigator.onLine || !canPaySubmit()) return; const q = (await kvGet('payQ')) || []; if (!q.length) return; const keep = [];
  for (const rec of q) { const r = await api('paySubmit', { payment: rec, direct: !!rec.__d }).catch(() => null); if (r && r.ok) pys().push(r.payment); else if (!r || r.error === 'unknown_action') keep.push(rec); }
  await kvSet('payQ', keep); if (keep.length !== q.length) { await kvSet('state', S); toast(`أُرسلت ${q.length - keep.length} إيصالات محفوظة`); }
}
window.addEventListener('online', () => setTimeout(payFlush, 1500)); setInterval(payFlush, 60000);

/* ---------------- الشاشة الرئيسية: استيراد + طابور + سجل ---------------- */
function ejPayments(tab) {
  if (!acctOk()) return home(); if (tab) PTAB = tab;
  const pend = pys().filter(p => p.status === 'pending_verification'), T = [['q', `طابور الاعتماد${pend.length ? ' (' + pend.length + ')' : ''}`], ['imp', 'استيراد كشف إيجار'], ['log', 'السجل']];
  $('#app').innerHTML = hdr('سدادات منصة إيجار') + `<div class="wrap tn-x ac-wrap"><div class="nc-tabs" style="padding:0 0 10px">${T.map(([k, l]) => `<button class="nc-tab${PTAB === k ? ' on' : ''}" onclick="ejPayments('${k}')">${l}</button>`).join('')}</div><div id="ej_b"></div></div>`;
  ({ q: ejQueue, imp: ejImport, log: ejLog })[PTAB]();
}
window.ejPayments = ejPayments;
function ejQueue() {
  const l = pys().filter(p => p.status === 'pending_verification').sort((a, z) => a.at - z.at);
  $('#ej_b').innerHTML = `<div class="ac-list">${l.map(p => `<div class="ac-row"><div class="ac-r1"><b>${esc(p.bName)} › ${esc(p.unitNo)}</b><span class="ac-st wn">دفعة ${p.k + 1}</span></div>
    <div class="ac-r2">${esc(p.tenant)} • ${CH[p.channel] || ''} • ${esc(p.payDate)} • رفعها ${esc(p.byName)}</div>
    <div class="ac-r3"><span>${money(p.amountPaid)}${p.amountDue && Math.abs(p.amountDue - p.amountPaid) > 1 ? ` <small class="muted">(المستحق ${money(p.amountDue)})</small>` : ''}</span><span style="direction:ltr" class="muted">${esc(p.ref)}</span></div>
    ${p.receipt ? `<img class="ej-img" data-ph="${esc(p.receipt)}" alt="إيصال" onclick="ejZoom(this)">` : '<div class="muted">بلا صورة</div>'}${p.notes ? `<div class="muted" style="font-size:12px">${esc(p.notes)}</div>` : ''}
    <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" onclick="ejDecide('${p.id}',true)">✔ اعتماد السداد</button><button class="btn sm sec" onclick="ejDecide('${p.id}',false)">✕ رفض مع سبب</button></div></div>`).join('') || '<p class="muted" style="text-align:center;margin:30px 0">لا توجد إيصالات بانتظار الاعتماد ✔</p>'}</div>`;
  document.querySelectorAll('#ej_b img[data-ph]').forEach(async im => { const d = await photoGet(im.dataset.ph); if (d) im.src = d; else im.alt = 'الصورة قيد الرفع'; });
}
window.ejZoom = im => { if (im.src) modal(`<img src="${im.src}" style="width:100%;border-radius:10px">`); };
window.ejDecide = async (id, ok) => {
  let reason = ''; if (!ok) { reason = prompt('سبب الرفض (إلزامي):'); if (!reason || reason.trim().length < 3) return toast('اكتب سبب الرفض'); } else if (!confirm('اعتماد السداد؟ سيُغلق الدفعة ويحدّث رصيد العقد.')) return;
  const r = await api('payDecide', { id, approve: ok, reason: (reason || '').trim() }).catch(() => null);
  if (!r || !r.ok) return toast((r && r.error) === 'unknown_action' ? 'حدّث الخادم أولاً' : ((r && r.error) || 'تعذّر — تأكد من الاتصال'));
  const a = pys(), i = a.findIndex(x => x.id === id); if (i >= 0) a[i] = r.payment; await kvSet('state', S); toast(ok ? 'تم اعتماد السداد ✅ وتحدّث رصيد العقد' : 'تم الرفض'); ejPayments('q');
};
function ejLog() {
  const l = pys().filter(p => p.status !== 'pending_verification').sort((a, z) => (z.vAt || z.at) - (a.vAt || a.at)).slice(0, 80);
  $('#ej_b').innerHTML = `<div class="ac-list">${l.map(p => `<div class="ac-row"><div class="ac-r1"><b>${esc(p.bName)} › ${esc(p.unitNo)}</b><span class="ac-st ${PST[p.status][1]}">${PST[p.status][0]}</span></div>
    <div class="ac-r2">${esc(p.tenant)} • دفعة ${p.k + 1} • ${esc(p.payDate)} • ${p.source === 'import' ? 'من كشف إيجار' : 'إيصال'} • ${esc(p.vByName || '')}</div>
    <div class="ac-r3"><span>${money(p.amountPaid)}</span><span class="muted" style="direction:ltr">${esc(p.ref)}</span></div>${p.rejectReason ? `<div class="muted" style="font-size:12px">${esc(p.rejectReason)}</div>` : ''}
    ${p.status === 'verified_paid' && ME.keyMaster ? `<button class="nc-lk" onclick="ejRevoke('${p.id}')">تراجع عن الاعتماد (المدير)</button>` : ''}</div>`).join('') || '<p class="muted" style="text-align:center;margin:30px 0">لا يوجد سجل</p>'}</div>`;
}
window.ejRevoke = async id => { const r0 = prompt('سبب التراجع عن الاعتماد (إلزامي):'); if (!r0 || r0.trim().length < 5) return toast('اكتب سبباً واضحاً'); const r = await api('payRevoke', { id, reason: r0.trim() }).catch(() => null); if (!r || !r.ok) return toast((r && r.error) || 'تعذّر'); const a = pys(), i = a.findIndex(x => x.id === id); if (i >= 0) a[i] = r.payment; await kvSet('state', S); toast('تم التراجع'); ejLog(); };

/* ---------------- استيراد كشف إيجار ---------------- */
function ejImport() {
  $('#ej_b').innerHTML = `<div class="ac-row"><b>رفع كشف الدفعات المستخرج من منصة إيجار</b><p class="muted" style="font-size:12.5px">ملف Excel (.xlsx) أو CSV. الأعمدة المطلوبة: رقم عقد إيجار، رقم الدفعة أو تاريخ الاستحقاق، المبلغ المسدد، تاريخ السداد، الرقم المرجعي. تُعاين النتائج قبل الحفظ.</p>
    <label class="btn" style="margin:0">⬆ اختيار ملف الكشف<input type="file" accept=".xlsx,.csv,text/csv" hidden onchange="ejFile(this)"></label></div><div id="ej_prev"></div>`;
  if (PIMP) ejPreview();
}
const hnorm = s => String(s || '').replace(/[ـ\s]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function findCols(h) {
  const H = h.map(hnorm), f = fn => H.findIndex(fn), has = (x, ...w) => w.every(t => x.includes(hnorm(t)));
  return { no: f(x => has(x, 'عقد') && (x.includes('رقم') || x.includes('ايجار'))), inst: f(x => (has(x, 'دفعه') || has(x, 'قسط')) && x.includes('رقم')), due: f(x => x.includes('استحقاق')),
    paid: f(x => x.includes('المسدد') || (x.includes('مبلغ') && x.includes('سداد'))), amt: f(x => x.includes('المبلغ') || x.includes('القيمه')), pdate: f(x => (x.includes('تاريخ') && (x.includes('سداد') || x.includes('دفع')))),
    ref: f(x => x.includes('مرجع') || x.includes('العمليه') || (x.includes('رقم') && x.includes('سداد'))), st: f(x => x.includes('حاله')) };
}
window.ejFile = async inp => {
  const f = inp.files[0]; if (!f) return; let rows;
  try { rows = /\.csv$/i.test(f.name) ? parseCsv(await f.text()) : await readXlsx(f); } catch (e) { return toast('تعذّر قراءة الملف'); }
  let hi = rows.findIndex(r => findCols(r).ref >= 0 && findCols(r).no >= 0); if (hi < 0) return toast('لم أجد أعمدة «رقم عقد إيجار» و«الرقم المرجعي» في الملف');
  const C = findCols(rows[hi]), out = [];
  rows.slice(hi + 1).forEach(r => {
    if (!r.some(x => String(x).trim())) return; const ref = String(r[C.ref] || '').trim(), eno = digits(r[C.no]); if (!ref && !eno) return;
    const stv = C.st >= 0 ? hnorm(r[C.st]) : '', pd = C.pdate >= 0 ? impDate(r[C.pdate]) : '', amtRaw = C.paid >= 0 ? r[C.paid] : (C.amt >= 0 ? r[C.amt] : ''), amt = +String(amtRaw).replace(/[^\d.]/g, '') || 0;
    const isPaid = C.st >= 0 ? /مدفوع|مسدد|paid/i.test(stv) && !/غير|لم/.test(stv) : !!pd; if (!isPaid) return;
    const c = S.contracts.find(x => digits(x.ejarNo) === eno && eno), due = C.due >= 0 ? impDate(r[C.due]) : '', instN = C.inst >= 0 ? parseInt(digits(r[C.inst]), 10) : NaN;
    let k = -1, P = c ? payPlan(c) : [];
    if (c) { if (instN >= 1 && instN <= P.length) k = instN - 1; else if (due) { let best = 1e9; P.forEach(p => { const d = Math.abs(Date.parse(p.date) - Date.parse(due)) / 864e5; if (d < best && d <= 25) { best = d; k = p.k; } }); } }
    const p = k >= 0 ? P[k] : null, u = c && unit(c.unitId), dupRef = pys().find(x => x.status !== 'rejected' && String(x.ref).toLowerCase() === ref.toLowerCase());
    let st = 'ok', why = '';
    if (!c) { st = 'no'; why = 'عقد إيجار غير موجود في النظام'; } else if (!p) { st = 'no'; why = 'تعذّر تحديد الدفعة'; } else if (!ref || ref.length < 4) { st = 'no'; why = 'مرجع ناقص'; }
    else if (dupRef) { st = 'dup'; why = 'المرجع مسجّل سابقاً'; } else if (p.paid) { st = 'dup'; why = 'الدفعة مسددة مسبقاً'; } else if (!amt || !pd) { st = 'no'; why = 'مبلغ أو تاريخ سداد ناقص'; }
    else if (Math.abs(amt - p.amount) > Math.max(2, p.amount * .02)) { st = 'warn'; why = `المبلغ ${money(amt)} يختلف عن المستحق ${money(p.amount)}`; }
    out.push({ st, why, eno, ref, amt, pd, k, c, u, p, due: p ? p.date : due });
  });
  const seen = {}; out.forEach(o => { if (o.st === 'ok' || o.st === 'warn') { const key = o.ref.toLowerCase(); if (seen[key]) { o.st = 'dup'; o.why = 'مكرر داخل الملف'; } seen[key] = 1; } });
  PIMP = { name: f.name, rows: out }; ejPreview();
};
function ejPreview() {
  const R = PIMP.rows, n = s => R.filter(o => o.st === s).length, go = R.filter(o => o.st === 'ok' || o.st === 'warn'), LBL = { ok: ['جديد ✔', 'ok'], warn: ['راجع ⚠', 'wn'], dup: ['مكرر', 'wn'], no: ['غير مطابق ✕', 'er'] };
  $('#ej_prev').innerHTML = `<div class="ac-kpis" style="margin-top:10px"><div class="ac-k g"><b>${n('ok')}</b><small>جديد وسليم</small></div><div class="ac-k"><b>${n('warn')}</b><small>مبلغ مختلف</small></div><div class="ac-k"><b>${n('dup')}</b><small>مكرر / مسدد</small></div><div class="ac-k r"><b>${n('no')}</b><small>غير مطابق</small></div></div>
    <div class="ac-list">${R.slice(0, 120).map(o => `<div class="ac-row"><div class="ac-r1"><b>${o.u ? esc(unitLabel(o.u)) : 'عقد #' + esc(o.eno)}</b><span class="ac-st ${LBL[o.st][1]}">${LBL[o.st][0]}</span></div>
      <div class="ac-r2">${o.c ? esc(o.c.tenant) : ''} ${o.k >= 0 ? '• دفعة ' + (o.k + 1) : ''} • ${esc(o.pd)} • <span style="direction:ltr;display:inline-block">${esc(o.ref)}</span></div><div class="ac-r3"><span>${money(o.amt)}</span><span class="muted" style="font-size:12px">${esc(o.why)}</span></div></div>`).join('')}</div>
    <button class="btn" ${go.length ? '' : 'disabled'} onclick="ejCommit()">✔ اعتماد ${go.length} سداد دفعة واحدة</button><button class="btn sec" onclick="PIMP=null;ejImport()">إلغاء</button>`;
}
window.ejCommit = async () => {
  const go = PIMP.rows.filter(o => o.st === 'ok' || o.st === 'warn'); if (!go.length) return;
  if (!navigator.onLine) return toast('الاعتماد يحتاج اتصالاً بالإنترنت'); if (!confirm(`اعتماد ${go.length} سداد؟ ستُغلق دفعاتها وتتحدّث أرصدة العقود.`)) return;
  let done = 0, skipped = 0;
  for (let i = 0; i < go.length; i += 100) {
    const batch = go.slice(i, i + 100).map(o => ({ cid: o.c.id, k: o.k, due: o.due, amountDue: o.p.full || o.p.amount, amountPaid: o.amt, payDate: o.pd, channel: 'ejar_platform', ref: o.ref, ejarNo: o.c.ejarNo || '', notes: 'استيراد كشف إيجار: ' + PIMP.name }));
    const r = await api('payImport', { rows: batch }).catch(() => null);
    if (!r || !r.ok) { toast((r && r.error) === 'unknown_action' ? 'حدّث الخادم أولاً' : ((r && r.error) || 'انقطع الاتصال — أعد المحاولة، المسجّل سابقاً لا يتكرر')); break; }
    r.payments.forEach(p => pys().push(p)); done += r.payments.length; skipped += r.skipped.length;
  }
  await kvSet('state', S); PIMP = null; toast(`تم اعتماد ${done} سداد${skipped ? ' — تخطي ' + skipped : ''} ✅`); ejPayments('log');
};
window.ejCommit = window.ejCommit;
window.payBadge = () => { try { return acctOk() ? pys().filter(p => p.status === 'pending_verification').length : 0; } catch (e) { return 0; } };
