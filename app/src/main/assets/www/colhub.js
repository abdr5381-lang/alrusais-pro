/* ===== مركز التحصيل: بحث فوري + كشف دفعات العقد + تسجيل سداد (كلي/جزئي/متعدد الدفعات). المحاسب والمدير يعتمدون فوراً؛ المحصّل والتأجير يرفعون للمراجعة ===== */
let CHF = { q: '', st: 'all', d: '' };
const a2n = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).toLowerCase();
const pFull = p => p.full || p.amount;
const pPaidAmt = p => p.paid ? pFull(p) : (p.part || 0);
const pState = (p, today) => p.paid ? ['مسددة', 'ok'] : p.part > 0 ? [(p.date < today ? 'مسددة جزئياً — متأخرة' : 'مسددة جزئياً'), 'wn'] : p.date < today ? ['متأخرة', 'er'] : ['مستحقة', 'wn'];
function chSummary(c) {
  const P = payPlan(c), t = todayStr(), soonD = dAddS(t, 14), total = P.reduce((s, p) => s + pFull(p), 0), paid = P.reduce((s, p) => s + pPaidAmt(p), 0), rem = P.reduce((s, p) => s + (p.paid ? 0 : p.amount), 0);
  const late = P.filter(p => !p.paid && p.date < t), nxt = P.find(p => !p.paid);
  return { P, total, paid, rem, late, nLate: late.length, lateAmt: late.reduce((s, p) => s + p.amount, 0), partial: P.some(p => !p.paid && p.part > 0), soon: !late.length && !!nxt && nxt.date <= soonD, full: P.length > 0 && !nxt, nxt };
}
const dAddS = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function chRows() {
  return S.contracts.filter(cActive).map(c => { const u = unit(c.unitId); if (!u || !inScope(u.bId)) return null; const b = bld(u.bId); return Object.assign({ c, u, b }, chSummary(c)); }).filter(Boolean);
}
function colHub() {
  if (!acctOk() && !(typeof canPaySubmit === 'function' && canPaySubmit())) return home();
  $('#app').innerHTML = hdr('مركز التحصيل') + `<div class="wrap tn-x ac-wrap"><input id="ch_q" class="tn-in" placeholder="🔍 رقم العقد / رقم إيجار / العمارة / الوحدة / المستأجر" value="${esc(CHF.q)}" oninput="CHF.q=this.value;chList()">
    <div class="nc-tabs" style="padding:8px 0">${[['all', 'الكل'], ['late', 'متأخر'], ['soon', 'مستحق قريباً'], ['part', 'مدفوع جزئياً'], ['full', 'مسدد بالكامل']].map(([k, l]) => `<button class="nc-tab${CHF.st === k ? ' on' : ''}" onclick="CHF.st='${k}';colHub()">${l}</button>`).join('')}</div>
    <select id="ch_d" class="tn-in" onchange="CHF.d=this.value;chList()"><option value="">كل الأحياء</option>${[...new Set(S.buildings.map(b => b.district).filter(Boolean))].sort().map(d => `<option ${CHF.d === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
    <div id="ch_l"></div></div>`;
  chList();
}
window.colHub = colHub; window.CHF = CHF;
window.chList = () => {
  const q = a2n(CHF.q).trim(), R = chRows().filter(r => {
    if (CHF.d && (r.b.district || '') !== CHF.d) return false;
    if (CHF.st === 'late' && !r.nLate) return false; if (CHF.st === 'soon' && !r.soon) return false; if (CHF.st === 'part' && !r.partial) return false; if (CHF.st === 'full' && !r.full) return false;
    if (!q) return true; return a2n([r.c.no, r.c.ejarNo, r.b.name, r.u.no, unitLabel(r.u), r.c.tenant].join(' ')).includes(q);
  }).sort((a, z) => z.lateAmt - a.lateAmt || (a.nxt ? a.nxt.date : 'z') .localeCompare(z.nxt ? z.nxt.date : 'z')), tot = R.reduce((s, r) => s + r.rem, 0);
  $('#ch_l').innerHTML = `<div class="muted" style="font-size:12px;margin:6px 2px">${R.length} عقد • المتبقي ${money(tot)}</div><div class="ac-list">${R.slice(0, 60).map(r => `<div class="ac-row" onclick="view(colContract,'${r.c.id}')"><div class="ac-r1"><b>${esc(r.b.name)} › ${esc(r.u.no)}</b><span class="ac-st ${r.nLate ? 'er' : r.full ? 'ok' : 'wn'}">${r.nLate ? 'متأخر ' + r.nLate : r.full ? 'مسدد' : r.partial ? 'جزئي' : 'جارٍ'}</span></div>
    <div class="ac-r2">${esc(r.c.tenant)}${r.c.ejarNo ? ' • إيجار #' + esc(r.c.ejarNo) : ''}${r.b.district ? ' • ' + esc(r.b.district) : ''}</div><div class="ac-r3"><span>المسدد ${money(r.paid)}</span><b>المتبقي ${money(r.rem)}</b></div></div>`).join('') || '<p class="muted" style="text-align:center;margin:30px 0">لا نتائج</p>'}${R.length > 60 ? '<p class="muted" style="text-align:center">أول 60 نتيجة — ضيّق البحث</p>' : ''}</div>`;
};
function colContract(cid) {
  const c = S.contracts.find(x => x.id === cid); if (!c) return colHub();
  const u = unit(c.unitId) || {}, b = bld(u.bId), M = chSummary(c), t = todayStr(), mf = (typeof mfeeOf === 'function' && mfeeOf(b) && !c.noMfee) ? rnd2(mfeeOf(b) / (M.P.length || 1)) : 0;
  const hist = (S.payments || []).filter(p => p.cid === cid).sort((a, z) => (z.at || 0) - (a.at || 0));
  $('#app').innerHTML = hdr('كشف الدفعات') + `<div class="wrap tn-x ac-wrap"><div class="ac-row"><div class="ac-r1"><b>${esc(b.name)} › ${esc(u.no)}</b></div><div class="ac-r2">${esc(c.tenant)} • ${c.ejarNo ? 'إيجار #' + esc(c.ejarNo) : 'عقد ' + esc(c.no || '')}${b.district ? ' • ' + esc(b.district) : ''}</div></div>
    <div class="ac-kpis"><div class="ac-k"><b>${money(M.total)}</b><small>إجمالي العقد</small></div><div class="ac-k g"><b>${money(M.paid)}</b><small>المسدد</small></div><div class="ac-k r"><b>${money(M.rem)}</b><small>المتبقي</small></div></div>
    ${mf ? `<div class="muted" style="font-size:12px;margin:4px 2px">رسوم صيانة العمارة: ${money(mf)} لكل دفعة (تُفوتر منفصلة)</div>` : ''}
    <div class="ac-list">${M.P.map(p => { const st = pState(p, t); return `<div class="ac-row" ${p.paid ? '' : `onclick="payForm('${cid}',${p.k})"`}><div class="ac-r1"><b>الدفعة ${p.k + 1} من ${M.P.length}</b><span class="ac-st ${st[1]}">${st[0]}</span></div>
      <div class="ac-r2">الاستحقاق ${fmtD(p.date)}</div><div class="ac-r3"><span>القيمة ${money(pFull(p))}</span><span>المسدد ${money(pPaidAmt(p))}</span><b>المتبقي ${money(p.paid ? 0 : p.amount)}</b></div></div>`; }).join('') || '<p class="muted">لا توجد دفعات مجدولة لهذا العقد</p>'}</div>
    ${typeof canPaySubmit === 'function' && canPaySubmit() && !M.full ? `<button class="btn" onclick="payForm('${cid}')">➕ إضافة مبلغ سداد</button>` : ''}<button class="btn sec" onclick="view(acctStatement,'${cid}')">📄 كشف حساب رسمي</button>
    ${hist.length ? `<h3 style="margin:14px 2px 6px;font-size:14px">سجل السدادات</h3><div class="ac-list">${hist.map(p => `<div class="ac-row"><div class="ac-r1"><b>دفعة ${p.k + 1} — ${money(p.amountPaid)}</b><span class="ac-st ${PST[p.status][1]}">${PST[p.status][0]}</span></div><div class="ac-r2">${esc(p.payDate)} • ${CH[p.channel] || ''} • <span dir="ltr">${esc(p.ref)}</span></div></div>`).join('')}</div>` : ''}</div>`;
}
window.colContract = colContract;

/* ---------- نموذج إضافة مبلغ سداد (يستبدل نموذج الإيصال البسيط) ---------- */
let PF = null;
payForm = function (cid, k) {
  if (!(typeof canPaySubmit === 'function' && canPaySubmit())) return toast('غير مصرّح');
  const c = S.contracts.find(x => x.id === cid); if (!c) return; const u = unit(c.unitId), P = payPlan(c).filter(p => !p.paid);
  if (!P.length) return toast('كل دفعات هذا العقد مسددة');
  const order = P.slice().sort((a, z) => (a.k === k ? -1 : z.k === k ? 1 : a.date < z.date ? -1 : 1)), direct = acctOk();
  PF = { cid, order, direct, total: 0, rows: {} }; const first = order[0]; PF.total = first.amount;
  modal(`<h2>➕ إضافة مبلغ سداد</h2><p class="muted">${esc(unitLabel(u))} — ${esc(c.tenant)}</p><p class="muted" style="font-size:12px">${direct ? 'سيُعتمد السداد فوراً ويتحدّث الرصيد.' : 'سيُرفع للمراجعة والاعتماد من المحاسب.'}</p>
    <label class="ct-l">مبلغ السداد</label><input id="pf_a" class="tn-in" type="number" step="0.01" value="${PF.total}" oninput="pfTotal()">
    <div id="pf_al"></div>
    <div class="tk-g2"><div><label class="ct-l">تاريخ السداد</label><input id="pf_d" class="tn-in" type="date" value="${todayStr()}"></div><div><label class="ct-l">طريقة الدفع</label><select id="pf_c" class="tn-in">${Object.entries(CH).map(([k2, l]) => `<option value="${k2}">${l}</option>`).join('')}</select></div></div>
    <label class="ct-l">رقم المرجع / الإيصال</label><input id="pf_r" class="tn-in" placeholder="لا يتكرر">
    <label class="ct-l">صورة الإيصال${direct ? ' (اختيارية)' : ' (إلزامية)'}</label><label class="tn-up"><input type="file" id="pf_f" accept="image/*"><span>📷 تصوير / اختيار صورة</span></label>
    <input id="pf_n" class="tn-in" placeholder="ملاحظات (اختياري)"><button class="btn" id="pf_go" onclick="paySend2()">${direct ? 'حفظ واعتماد السداد' : 'إرسال للاعتماد'}</button>`);
  pfAlloc();
};
function pfAlloc() {
  let left = +$('#pf_a').value || 0; PF.rows = {};
  PF.order.forEach(p => { const x = Math.min(left, p.amount); PF.rows[p.k] = x > 0 ? rnd2(x) : 0; left = rnd2(left - x); }); PF.over = left; pfShow();
}
function pfShow() {
  const sumRows = rnd2(Object.values(PF.rows).reduce((s, v) => s + (+v || 0), 0)), remAfter = rnd2(PF.order.reduce((s, p) => s + p.amount - (+PF.rows[p.k] || 0), 0)), over = rnd2((+$('#pf_a').value || 0) - sumRows);
  $('#pf_al').innerHTML = `<div class="ac-list">${PF.order.map(p => { const v = +PF.rows[p.k] || 0, left = rnd2(p.amount - v); return `<div class="ac-row"><div class="ac-r1"><b>دفعة ${p.k + 1} • ${fmtD(p.date)}</b><span class="ac-st ${v <= 0 ? 'wn' : left > 0.5 ? 'wn' : 'ok'}">${v <= 0 ? '—' : left > 0.5 ? 'جزئي' : 'كامل'}</span></div>
    <div class="ac-r3"><span>المتبقي ${money(p.amount)}</span><span><input type="number" step="0.01" class="tn-in" style="width:110px;margin:0" value="${v || ''}" oninput="pfRow(${p.k},this.value)"></span><b>بعده ${money(left)}</b></div></div>`; }).join('')}</div>
    <div class="muted" style="font-size:12px;margin:4px 2px">المتبقي على العقد بعد هذا السداد: <b>${money(remAfter)}</b>${over > 0.5 ? `<br><span style="color:#ef4444">⚠ المبلغ يزيد عن المتبقي بـ ${money(over)} — لا يمكن حفظه</span>` : ''}${Object.values(PF.rows).some(v => v > 0) && PF.order.some(p => PF.rows[p.k] > 0 && PF.rows[p.k] < p.amount - 0.5) ? '<br>⚠ سداد جزئي: ستبقى الدفعة مستحقة بالباقي' : ''}${Object.values(PF.rows).filter(v => v > 0).length > 1 ? '<br>ℹ يغطي أكثر من دفعة' : ''}</div>`;
}
window.pfTotal = () => pfAlloc();
window.pfRow = (k, v) => { PF.rows[k] = +v || 0; const s = rnd2(Object.values(PF.rows).reduce((t, x) => t + (+x || 0), 0)); $('#pf_a').value = s; pfSummaryOnly(); };
function pfSummaryOnly() { const keep = document.activeElement && document.activeElement.closest('#pf_al') ? document.activeElement : null; const rem = rnd2(PF.order.reduce((s, p) => s + p.amount - (+PF.rows[p.k] || 0), 0)); const n = document.querySelectorAll('#pf_al .ac-r3 b'); PF.order.forEach((p, i) => { if (n[i]) n[i].textContent = 'بعده ' + money(rnd2(p.amount - (+PF.rows[p.k] || 0))); }); }
window.paySend2 = async () => {
  const c = S.contracts.find(x => x.id === PF.cid), ref = $('#pf_r').value.trim().replace(/\s+/g, ''), f = $('#pf_f').files[0], al = PF.order.map(p => ({ p, a: rnd2(PF.rows[p.k]) })).filter(x => x.a > 0);
  const tot = rnd2($('#pf_a').value), sum = rnd2(al.reduce((s, x) => s + x.a, 0));
  if (!al.length) return toast('أدخل مبلغ السداد'); if (Math.abs(tot - sum) > 0.01) return toast('مجموع التوزيع لا يساوي مبلغ السداد');
  if (al.some(x => x.a > x.p.amount + 0.5)) return toast('مبلغ يزيد عن المتبقي في إحدى الدفعات');
  if (ref.length < 4) return toast('اكتب رقم المرجع (4 أحرف فأكثر)'); if (!PF.direct && !f) return toast('صورة الإيصال إلزامية');
  if (pys().some(x => x.status !== 'rejected' && String(x.ref).toLowerCase() === ref.toLowerCase())) return toast('رقم المرجع مسجّل سابقاً');
  const btn = $('#pf_go'); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…'; let rid = '';
  if (f) { const data = await shrink(f); if (!data) { btn.disabled = false; return toast('تعذّر قراءة الصورة'); } rid = await storePhoto({ data }, 'report', ref); }
  const grp = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pd = $('#pf_d').value, ch = $('#pf_c').value, nt = $('#pf_n').value.trim();
  document.querySelector('.modal')?.remove(); let okN = 0;
  for (const x of al) { const r = await paySubmit({ cid: PF.cid, k: x.p.k, due: x.p.date, amountDue: pFull(x.p), amountPaid: x.a, payDate: pd, channel: ch, ref, grp, receipt: rid, notes: nt, ejarNo: c.ejarNo || '' }, PF.direct); if (r === null || (r && r.ok)) okN++; else break; }
  if (okN === al.length) toast(PF.direct ? 'تم تسجيل واعتماد السداد ✅' : 'أُرسل للاعتماد ✅');
  const cur = stack[stack.length - 1]; if (cur && cur[0] && cur[0].name === 'colContract') colContract(PF.cid);
};
