/* ================= مركز المحاسبة والفواتير =================
   فاتورة مركّبة: إيجار + رسوم صيانة العمارة + تلفيات معتمدة + بنود إضافية. الإصدار عبر الخادم (رقم تسلسلي، لا تعديل بعد الإصدار). */
const acctOk = () => !!(ME && !['tech', 'marketing'].includes(ME.role) && (can('acct') || ME.keyMaster || (typeof isGM === 'function' && isGM(ME)) || ME.jobRole === 'director'));
const rnd2 = n => Math.round((+n || 0) * 100) / 100;
let AF = { b: '', st: 'all', ty: 'all', q: '' }, ACC = null;
const INV_KIND = { rent: 'إيجار', vat: 'ضريبة القيمة المضافة', mfee: 'رسوم صيانة العمارة', damage: 'تلفيات / أضرار', extra: 'بند إضافي', discount: 'خصم' };
const invs = () => S.invoices || (S.invoices = []);
const mfeeOf = b => +(b && b.mfee) || 0;
function invFor(src) { return invs().find(i => i.status === 'issued' && (i.lines || []).some(l => l.src === src)); }

// صفوف الدفعات المالية: لكل عقد ساري دفعاته المستحقة
function acctRows() {
  const out = [], today = todayStr();
  S.contracts.filter(cActive).forEach(c => {
    const u = unit(c.unitId); if (!u || !inScope(u.bId)) return;
    const b = bld(u.bId), P = payPlan(c), n = P.length || 1;
    P.forEach(p => {
      const late = !p.paid && p.date < today, due = !p.paid && !late;
      const st = p.paid ? 'paid' : late ? 'late' : p.part ? 'part' : 'due';
      const mf = mfeeOf(b) && !c.noMfee ? rnd2(mfeeOf(b) / n) : 0, src = 'inst:' + c.id + ':' + p.k, inv = invFor(src);
      out.push({ c, u, b, p, st, late, due, mf, src, inv, n, bId: u.bId, key: src });
    });
  });
  return out;
}
function acctKpi(rows) {
  const k = { due: 0, coll: 0, late: 0, mf: 0, nLate: 0, toInv: 0 }, soon = Date.now() + 30 * 864e5;
  rows.forEach(r => {
    if (r.p.paid) k.coll += (r.p.full || r.p.amount); else { k.due += r.p.amount; if (r.late) { k.late += r.p.amount; k.nLate++; } }
    if (!r.p.paid) k.mf += r.mf;
    if (!r.p.paid && !r.inv && (r.late || Date.parse(r.p.date) <= soon)) k.toInv++;
  });
  return k;
}
function acctDamages() { return (S.handovers || []).filter(h => h.mode === 'out' && h.status === 'signed' && +h.total > 0 && !invFor('ho:' + h.id)); }
window.acctBadge = () => { try { if (!acctOk()) return 0; const r = acctRows(); const k = acctKpi(r); return k.toInv + acctDamages().length; } catch (e) { return 0; } };

function acctHub() {
  if (!acctOk()) return home();
  const all = acctRows(), k = acctKpi(all), valid = invs().filter(i => i.status === 'issued');
  let rows = all.filter(r => (!AF.b || r.bId === AF.b) && (AF.st === 'all' || r.st === AF.st) && (AF.ty === 'all' || (AF.ty === 'mf' ? r.mf > 0 : r.mf === 0))
    && (!AF.q || (r.c.tenant + ' ' + r.u.no + ' ' + r.b.name).includes(AF.q)));
  rows.sort((a, z) => (a.p.paid - z.p.paid) || (a.p.date < z.p.date ? -1 : 1));
  const total = rows.length; rows = rows.slice(0, 120);
  const dmg = acctDamages(), K = (l, v, cls) => `<div class="ac-k ${cls || ''}"><b>${v}</b><small>${l}</small></div>`;
  const ST = { paid: ['مدفوع', 'ok'], due: ['مستحق', 'wn'], late: ['متأخر', 'er'], part: ['جزئي', 'wn'] };
  $('#app').innerHTML = hdr('المحاسبة والفواتير') + `<div class="wrap tn-x ac-wrap">
    <div class="ac-kpis">${K('إجمالي المستحق', money(k.due))}${K('المحصّل', money(k.coll), 'g')}${K('المتأخر', money(k.late), 'r')}${K('رسوم صيانة العمائر (مستحقة)', money(k.mf))}${K('الفواتير الصادرة', valid.length + ' • ' + money(valid.reduce((t, i) => t + i.total, 0)))}</div>
    ${dmg.length ? `<div class="ac-alert" onclick="acctDamageList()">⚠ ${dmg.length} محضر إخلاء فيه تلفيات معتمدة بانتظار الترحيل للفاتورة ›</div>` : ''}
    <div class="ac-filters">
      <select onchange="AF.b=this.value;acctHub()"><option value="">كل العمائر</option>${S.buildings.filter(b => inScope(b.id)).map(b => `<option value="${b.id}" ${AF.b === b.id ? 'selected' : ''}>${esc(b.name)}${b.district ? ' — ' + esc(b.district) : ''}</option>`).join('')}</select>
      <select onchange="AF.st=this.value;acctHub()">${[['all', 'كل الحالات'], ['late', 'متأخر'], ['due', 'مستحق'], ['part', 'جزئي'], ['paid', 'مدفوع']].map(([v, l]) => `<option value="${v}" ${AF.st === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select onchange="AF.ty=this.value;acctHub()">${[['all', 'كل البنود'], ['mf', 'إيجار + رسوم صيانة'], ['rent', 'إيجار فقط']].map(([v, l]) => `<option value="${v}" ${AF.ty === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input type="search" placeholder="بحث: مستأجر / وحدة / عمارة" value="${esc(AF.q)}" onchange="AF.q=this.value;acctHub()">
    </div>
    <div class="ac-bar"><button class="btn sm" onclick="view(colHub)">💼 مركز التحصيل</button><button class="btn sm" onclick="view(acctReports)">📑 الكشوفات والتقارير</button><button class="btn sm" onclick="view(ejPayments)">💳 سدادات إيجار${window.payBadge&&payBadge()?` (${payBadge()})`:''}</button><button class="btn sm sec" onclick="view(acctInvoices)">🧾 سجل الفواتير (${valid.length})</button><button class="btn sm sec" onclick="acctFees()">🏢 رسوم صيانة العمائر</button></div>
    <div class="ac-list">${rows.map(r => `<div class="ac-row">
      <div class="ac-r1"><b>${esc(r.b.name)} › ${esc(r.u.no)}</b><span class="ac-st ${ST[r.st][1]}">${ST[r.st][0]}</span></div>
      <div class="ac-r2">${esc(r.c.tenant)} • دفعة ${r.p.k + 1}/${r.n} • ${fmtD(r.p.date)}</div>
      <div class="ac-r3"><span>إيجار ${money(r.p.amount)}${r.mf ? ` + صيانة عمارة ${money(r.mf)}` : ''}</span>
        <span>${r.inv ? `<button class="nc-lk go" onclick="view(invView,'${r.inv.id}')">فاتورة ${esc(r.inv.no)} ›</button>` : r.p.paid ? '' : `<button class="btn sm" onclick="invCompose('${r.c.id}',${r.p.k})">إصدار فاتورة</button>`}<button class="nc-lk" onclick="view(acctStatement,'${r.c.id}')">كشف الحساب</button></span></div></div>`).join('') || '<p class="muted" style="text-align:center">لا توجد دفعات مطابقة</p>'}
      ${total > rows.length ? `<p class="muted" style="text-align:center">يُعرض أول ${rows.length} من ${total} — ضيّق الفلاتر</p>` : ''}</div></div>`;
}
window.acctHub = acctHub;

/* ---------- إصدار الفاتورة المركّبة ---------- */
let IV = null;
function invCompose(cid, k, extraSrc) {
  const c = S.contracts.find(x => x.id === cid), u = c && unit(c.unitId); if (!c || !u) return;
  const b = bld(u.bId), P = payPlan(c), p = P[k], m = cMoney(c), n = P.length || 1, lines = [];
  const meta = { cid, k, period: p ? `دفعة ${k + 1} من ${n}` : 'مطالبة', dueDate: p ? p.date : todayStr() };
  if (p && !p.paid) {
    const rentAmt = m.total ? rnd2(p.amount * m.rent / m.total) : p.amount, vatAmt = rnd2(p.amount - rentAmt), src = 'inst:' + cid + ':' + k;
    lines.push({ t: `إيجار ${esc2(b.name)} — وحدة ${u.no} — دفعة ${k + 1}/${n}`, kind: 'rent', amt: rentAmt, src });
    if (vatAmt > 0) lines.push({ t: 'ضريبة القيمة المضافة 15%', kind: 'vat', amt: vatAmt, src: src + ':vat' });
    if (mfeeOf(b) && !c.noMfee) lines.push({ t: `رسوم صيانة العمارة (${money(mfeeOf(b))}/سنة ÷ ${n})`, kind: 'mfee', amt: rnd2(mfeeOf(b) / n), src: src + ':mf' });
  }
  S.handovers.filter(h => h.contractId === cid && h.mode === 'out' && h.status === 'signed' && +h.total > 0 && !invFor('ho:' + h.id)).forEach(h => lines.push({ t: `تلفيات معتمدة — محضر إخلاء ${fmtD(h.signedAt || h.at || '')}`, kind: 'damage', amt: rnd2(h.total), src: 'ho:' + h.id, opt: true }));
  IV = { meta, lines, c, u, b };
  invComposeDraw(true);
}
const esc2 = s => String(s || '');
window.invCompose = invCompose;
function invTotals() { let sub = 0, vat = 0; IV.lines.forEach(l => { if (l.off) return; if (l.kind === 'vat') vat += +l.amt || 0; else sub += +l.amt || 0; }); return { sub: rnd2(sub), vat: rnd2(vat), total: rnd2(sub + vat) }; }
function invComposeDraw(open) {
  if (open) document.getElementById('ivm')?.remove();
  let m = document.getElementById('ivm');
  if (!m) { m = document.createElement('div'); m.className = 'modal'; m.id = 'ivm'; m.onclick = e => { if (e.target === m) m.remove(); }; document.body.appendChild(m); }
  const T = invTotals(), c = IV.c;
  m.innerHTML = `<div class="sheet"><h2>🧾 إصدار فاتورة مجمّعة</h2><p class="muted">${esc(IV.b.name)} › ${esc(IV.u.no)} — ${esc(c.tenant)} • ${esc(IV.meta.period)}</p>
    <div class="iv-lines">${IV.lines.map((l, i) => `<div class="iv-l${l.off ? ' off' : ''}"><label class="iv-t">${l.opt ? `<input type="checkbox" ${l.off ? '' : 'checked'} onchange="ivOff(${i},!this.checked)"> ` : ''}${esc(l.t)}<small>${INV_KIND[l.kind]}</small></label>
      <input type="number" step="0.01" value="${l.amt}" ${l.kind === 'vat' || l.src.startsWith('ho:') ? 'readonly' : ''} onchange="ivAmt(${i},this.value)">${l.kind === 'extra' || l.kind === 'discount' ? `<button class="nc-ib" onclick="ivDel(${i})">✕</button>` : ''}</div>`).join('')}</div>
    <div class="iv-add"><input id="iv_t" placeholder="بند إضافي / خصم (الوصف)"><input id="iv_a" type="number" step="0.01" placeholder="المبلغ"><select id="iv_k"><option value="extra">بند إضافي</option><option value="discount">خصم</option></select><button class="btn sm sec" onclick="ivAdd()">+ إضافة</button></div>
    <input id="iv_n" class="tn-in" placeholder="ملاحظة على الفاتورة (اختياري)" value="${esc(IV.meta.note || '')}" onchange="IV.meta.note=this.value">
    <div class="iv-tot"><div><span>الإجمالي قبل الضريبة</span><b>${money(T.sub)}</b></div><div><span>الضريبة</span><b>${money(T.vat)}</b></div><div class="g"><span>الإجمالي النهائي</span><b>${money(T.total)}</b></div></div>
    <p class="muted" style="font-size:12px">بعد الإصدار يُعطى رقماً تسلسلياً من الخادم ولا يمكن تعديله — الإلغاء فقط بسبب مكتوب ويُسجَّل في سجل الرقابة.</p>
    <button class="btn" id="iv_go" onclick="ivIssue()">✔ إصدار الفاتورة</button><button class="btn sec" onclick="this.closest('.modal').remove()">إلغاء</button></div>`;
}
window.ivOff = (i, v) => { IV.lines[i].off = v; invComposeDraw(); };
window.ivAmt = (i, v) => { IV.lines[i].amt = rnd2(v); invComposeDraw(); };
window.ivDel = i => { IV.lines.splice(i, 1); invComposeDraw(); };
window.ivAdd = () => { const t = $('#iv_t').value.trim(), a = rnd2($('#iv_a').value), kd = $('#iv_k').value; if (!t || !a) return toast('اكتب الوصف والمبلغ'); IV.lines.push({ t, kind: kd, amt: kd === 'discount' ? -Math.abs(a) : Math.abs(a), src: '' }); invComposeDraw(); };
window.ivIssue = async () => {
  const lines = IV.lines.filter(l => !l.off && l.amt).map(l => ({ t: l.t, kind: l.kind, amt: l.amt, src: l.src || '' }));
  if (!lines.length) return toast('لا توجد بنود');
  if (!navigator.onLine) return toast('الإصدار يحتاج اتصالاً بالإنترنت لأخذ الرقم التسلسلي من الخادم');
  const T = invTotals(); if (T.total <= 0) return toast('إجمالي الفاتورة يجب أن يكون أكبر من صفر');
  if (!confirm(`إصدار فاتورة بإجمالي ${money(T.total)} ؟ لا يمكن تعديلها بعد الإصدار.`)) return;
  const btn = $('#iv_go'); btn.disabled = true; btn.textContent = 'جارٍ الإصدار…';
  const r = await api('invoiceIssue', { invoice: { cid: IV.meta.cid, period: IV.meta.period, dueDate: IV.meta.dueDate, note: IV.meta.note || '', lines } }).catch(() => null);
  if (!r || !r.ok) { btn.disabled = false; btn.textContent = '✔ إصدار الفاتورة'; return toast((r && r.error) === 'unknown_action' ? 'حدّث الخادم من «الخادم والتحديثات» أولاً' : ((r && r.error) || 'تعذّر الإصدار — تأكد من الاتصال')); }
  invs().push(r.invoice); await kvSet('state', S); document.getElementById('ivm')?.remove(); toast('تم إصدار الفاتورة ' + r.invoice.no); view(invView, r.invoice.id);
};

/* ---------- عرض الفاتورة الرسمية ---------- */
function invView(id) {
  const i = invs().find(x => x.id === id); if (!i) return acctHub();
  const paid = i.lines.some(l => /^inst:/.test(l.src)) ? (() => { const m = /^inst:([^:]+):(\d+)/.exec(i.lines.find(l => /^inst:/.test(l.src)).src), c = S.contracts.find(x => x.id === m[1]), pl = c ? payPlan(c) : []; return !!(pl[+m[2]] && pl[+m[2]].paid); })() : false;
  const paidAmt = paid ? i.total : 0, left = i.status === 'void' ? 0 : rnd2(i.total - paidAmt);
  $('#app').innerHTML = hdr('فاتورة ' + i.no) + `<div class="wrap tn-x"><div class="paper iv-paper">
    <div class="pp-head"><div class="pp-co">${LOGO('pp-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>إدارة الأملاك والتأجير • الرياض</small></div></div><div class="pp-ej"><small>رقم الفاتورة</small><b style="direction:ltr">${esc(i.no)}</b></div></div>
    <div class="pp-title"><b>فاتورة مطالبة مالية</b><small>تاريخ الإصدار ${esc(i.issueDate)}${i.dueDate ? ' • تاريخ الاستحقاق ' + esc(i.dueDate) : ''}</small></div>
    ${i.status === 'void' ? `<div class="iv-void">ملغاة — ${esc(i.voidReason || '')} (${esc(i.voidByName || '')} ${fmtD(i.voidAt)})</div>` : ''}
    <div class="pp-sec">بيانات المستأجر والعقار</div><table class="pp-t">
      <tr><td class="k">المستأجر</td><td>${esc(i.tenant)}</td><td class="k">الفترة</td><td>${esc(i.period)}</td></tr>
      <tr><td class="k">العمارة</td><td>${esc(i.bName)}${i.district ? ' — حي ' + esc(i.district) : ''}</td><td class="k">الوحدة</td><td>${esc(i.unitNo)}</td></tr></table>
    <div class="pp-sec">تفاصيل البنود</div><table class="pp-t iv-t"><tr><th>البند</th><th>النوع</th><th>المبلغ</th></tr>
      ${i.lines.map(l => `<tr><td>${esc(l.t)}</td><td>${INV_KIND[l.kind] || ''}</td><td>${money(l.amt)}</td></tr>`).join('')}
      <tr class="tt"><td colspan="2">الإجمالي قبل الضريبة</td><td>${money(i.sub)}</td></tr>
      <tr class="tt"><td colspan="2">الضريبة</td><td>${money(i.vat)}</td></tr>
      <tr class="tt g"><td colspan="2">الإجمالي النهائي</td><td>${money(i.total)}</td></tr>
      <tr class="tt"><td colspan="2">المدفوع</td><td>${money(paidAmt)}</td></tr>
      <tr class="tt r"><td colspan="2">المتبقي المستحق</td><td>${money(left)}</td></tr></table>
    ${i.note ? `<p><b>ملاحظة:</b> ${esc(i.note)}</p>` : ''}
    <p class="muted" style="font-size:11px;margin-top:10px">يتم السداد إلكترونياً عبر منصة إيجار. أصدرها: ${esc(i.byName)} بتاريخ ${fmtDT(i.at)} • بصمة الفاتورة: <span style="direction:ltr;display:inline-block">${esc((i.hash || '').slice(0, 16))}</span></p></div>
    <div class="row" style="gap:8px"><button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('${esc(i.no)}'):print()">حفظ PDF / طباعة</button>
    ${i.status === 'issued' ? `<button class="btn sec" onclick="invVoid('${i.id}')">إلغاء الفاتورة</button>` : ''}</div></div>`;
}
window.invView = invView;
window.invVoid = async id => {
  const r0 = prompt('سبب إلغاء الفاتورة (إلزامي):'); if (!r0 || r0.trim().length < 5) return toast('اكتب سبباً واضحاً (5 أحرف على الأقل)');
  const r = await api('invoiceVoid', { id, reason: r0.trim() }).catch(() => null);
  if (!r || !r.ok) return toast((r && r.error) || 'تعذّر الإلغاء');
  const a = invs(), k = a.findIndex(x => x.id === id); if (k >= 0) a[k] = r.invoice; await kvSet('state', S); toast('أُلغيت الفاتورة'); invView(id);
};

/* ---------- سجل الفواتير وكشف الحساب ---------- */
function acctInvoices() {
  const a = invs().slice().sort((x, y) => y.at - x.at);
  $('#app').innerHTML = hdr('سجل الفواتير') + `<div class="wrap tn-x"><div class="ac-list">${a.map(i => `<div class="ac-row" onclick="view(invView,'${i.id}')"><div class="ac-r1"><b>${esc(i.no)}</b><span class="ac-st ${i.status === 'void' ? 'er' : 'ok'}">${i.status === 'void' ? 'ملغاة' : 'صادرة'}</span></div>
    <div class="ac-r2">${esc(i.bName)} › ${esc(i.unitNo)} — ${esc(i.tenant)} • ${esc(i.period)}</div><div class="ac-r3"><span>${money(i.total)}</span><span class="muted">${esc(i.issueDate)} • ${esc(i.byName)}</span></div></div>`).join('') || '<p class="muted" style="text-align:center">لا توجد فواتير بعد</p>'}</div></div>`;
}
window.acctInvoices = acctInvoices;
function acctStatement(cid) {
  const c = S.contracts.find(x => x.id === cid); if (!c) return acctHub();
  const u = unit(c.unitId) || {}, b = bld(u.bId), P = payPlan(c), today = todayStr(), n = P.length;
  const rows = P.map(p => { const inv = invFor('inst:' + cid + ':' + p.k), st = p.paid ? 'مدفوع' : p.date < today ? 'متأخر' : 'مستحق'; return `<tr><td>${p.k + 1}/${n}</td><td>${fmtD(p.date)}</td><td>${money(p.full || p.amount)}</td><td>${st}</td><td>${inv ? esc(inv.no) : '—'}</td></tr>`; }).join('');
  const due = P.filter(p => !p.paid).reduce((t, p) => t + p.amount, 0), paid = P.filter(p => p.paid).reduce((t, p) => t + (p.full || p.amount), 0);
  $('#app').innerHTML = hdr('كشف حساب') + `<div class="wrap tn-x"><div class="paper iv-paper"><div class="pp-head"><div class="pp-co">${LOGO('pp-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>كشف حساب مستأجر</small></div></div></div>
    <table class="pp-t"><tr><td class="k">المستأجر</td><td>${esc(c.tenant)}</td><td class="k">العقد</td><td>${esc(c.no || '')}</td></tr><tr><td class="k">العقار</td><td>${esc(b.name)}</td><td class="k">الوحدة</td><td>${esc(u.no || '')}</td></tr></table>
    <table class="pp-t iv-t"><tr><th>الدفعة</th><th>الاستحقاق</th><th>المبلغ</th><th>الحالة</th><th>الفاتورة</th></tr>${rows}
    <tr class="tt"><td colspan="2">إجمالي المسدد</td><td colspan="3">${money(paid)}</td></tr><tr class="tt r"><td colspan="2">إجمالي المتبقي</td><td colspan="3">${money(due)}</td></tr></table>
    <p class="muted" style="font-size:11px">صدر ${fmtDT(Date.now())} من نظام الشركة. السداد عبر منصة إيجار.</p></div>
    <button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('كشف-حساب-${esc(c.tenant)}'):print()">حفظ PDF / طباعة</button></div>`;
}
window.acctStatement = acctStatement;

/* ---------- رسوم صيانة العمائر + ترحيل التلفيات ---------- */
function acctFees() {
  const edit = can('settings');
  modal(`<h2>🏢 رسوم صيانة العمائر</h2><p class="muted">مبلغ سنوي لكل وحدة، يُوزَّع على دفعات العقد ويُضاف تلقائياً للفاتورة.${edit ? '' : ' (التعديل للإدارة)'}</p><div class="lst">${S.buildings.filter(b => inScope(b.id)).map(b => `<div class="it" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${esc(b.name)}</b><input type="number" min="0" step="1" style="width:110px" value="${mfeeOf(b) || ''}" placeholder="0" ${edit ? '' : 'disabled'} onchange="feeSet('${b.id}',this.value)"></div>`).join('')}</div>`);
}
window.acctFees = acctFees;
window.feeSet = async (id, v) => { const b = S.buildings.find(x => x.id === id); if (!b) return; b.mfee = Math.max(0, +v || 0); await save(); toast('حُفظت رسوم ' + b.name); };
window.acctDamageList = () => {
  const l = acctDamages(); modal(`<h2>⚠ تلفيات معتمدة بانتظار الترحيل</h2><div class="lst">${l.map(h => { const c = S.contracts.find(x => x.id === h.contractId) || {}, u = unit(h.unitId); return `<div class="it" onclick="this.closest('.modal').remove();invCompose('${c.id}',-1)" style="cursor:pointer"><b>${esc(unitLabel(u))}</b><div class="muted">${esc(c.tenant || '')} — ${money(h.total)} ›</div></div>`; }).join('') || '<p class="muted">لا يوجد</p>'}</div>`);
};
window.AF = AF; window.acctDamages = acctDamages;
