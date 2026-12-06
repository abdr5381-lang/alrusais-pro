/* ================= إدارة العقود والتقبيل =================
   إنشاء عقد (شقة / محل / غرفة) ← جدول الدفعات والضريبة ← إرساله للمستأجر للموافقة والتوقيع
   تقبيل العقد لمستأجر جديد ← سجل العقود ووثيقة العقد بترويسة الشركة */

const CK = {
  apartment: { l: 'إيجار شقة', doc: 'عقد إيجار شقة سكنية', vat: 0, ic: '<svg width="22" height="22" fill="none" stroke="#d4af37" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/></svg>' },
  shop: { l: 'إيجار محل', doc: 'عقد إيجار محل تجاري', vat: 0.15, ic: '<svg width="22" height="22" fill="none" stroke="#10b981" stroke-width="2" viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>' },
  room: { l: 'إيجار غرفة', doc: 'عقد إيجار غرفة', vat: 0, ic: '<svg width="22" height="22" fill="none" stroke="#3b82f6" stroke-width="2" viewBox="0 0 24 24"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/></svg>' }
};
const CYC = { 1: 'سنوي (دفعة واحدة)', 2: 'نصف سنوي (دفعتين)', 4: 'ربع سنوي (4 دفعات)', 12: 'شهري (12 دفعة)' };
const CTERMS = {
  apartment: ['تُستخدم الشقة للسكن العائلي فقط، ولا يجوز تأجيرها من الباطن دون موافقة كتابية من المؤجر.', 'يلتزم المستأجر بسداد الدفعات في مواعيدها حسب الجدول المرفق.', 'الصيانة التأسيسية والطارئة على المؤجر، والصيانة الناتجة عن سوء الاستخدام على المستأجر.', 'تُسلَّم الشقة بمحضر تسليم موثق بالصور، وتُسترد بمحضر إخلاء تُحتسب فيه التلفيات من مبلغ التأمين.'],
  shop: ['يُستخدم المحل للنشاط التجاري المحدد في العقد فقط، ويلتزم المستأجر باستخراج التراخيص اللازمة على حسابه.', 'تُضاف ضريبة القيمة المضافة 15% على قيمة الإيجار.', 'يلتزم المستأجر بسداد الدفعات في مواعيدها حسب الجدول المرفق.', 'أي تعديلات أو ديكورات تتم بموافقة المؤجر، ويُعاد المحل بحالته عند الإخلاء ما لم يُتفق على غير ذلك.'],
  room: ['تُستخدم الغرفة للسكن الفردي وفق عدد الساكنين المحدد في العقد.', 'يلتزم المستأجر بأنظمة السكن والمحافظة على المرافق المشتركة.', 'يلتزم المستأجر بسداد الدفعات في مواعيدها حسب الجدول المرفق.', 'تُحتسب أي تلفيات عند الإخلاء من مبلغ التأمين.']
};
const cKind = c => CK[c.kind] ? c.kind : 'apartment';
const addMonths = (d, m) => { const x = new Date(d + 'T12:00:00'); const day = x.getDate(); x.setMonth(x.getMonth() + m); if (x.getDate() < day) x.setDate(0); return x.toISOString().slice(0, 10); };
const addDaysS = (d, n) => new Date(Date.parse(d + 'T12:00:00') + n * 864e5).toISOString().slice(0, 10);
function cMoney(c) {
  const rent = +c.rent || +(unit(c.unitId) || {}).rent || 0, vat = c.vat != null ? +c.vat : Math.round(rent * CK[cKind(c)].vat * 100) / 100;
  return { rent, vat, total: Math.round((rent + vat) * 100) / 100 };
}
function payPlan(c) {
  const n = +c.cycle || 0, m = cMoney(c); if (!n || !c.start || !m.total) return [];
  const paid = +c.paidInst || 0;
  return Array.from({ length: n }, (_, k) => ({ k, date: addMonths(c.start, Math.round(k * 12 / n)), amount: Math.round(m.total / n * 100) / 100, paid: k < paid }));
}
// الدفعة القادمة: من الجدول إن وُجد، وإلا من الإدخال اليدوي
function nextPayOf(c) {
  const P = payPlan(c); if (P.length) { const x = P.find(p => !p.paid); return x ? { date: x.date, paid: false, amount: x.amount, idx: x.k + 1, n: P.length } : { date: P[P.length - 1].date, paid: true, all: true }; }
  return c.nextPay ? { date: c.nextPay, paid: !!c.nextPayPaid } : null;
}
const cState = c => c.transferred ? ['⇄ تم التقبيل', 'tq'] : c.vacated ? ['أُخلي', 'off'] : (c.approved || c.signed) ? ['✔ موقّع ومعتمد', 'ok'] : ['⏳ بانتظار توقيع المستأجر', 'wait'];

/* ---------- قسم العقود (الإدارة) ---------- */
let ctTab = 'create', ctKind = 'apartment', ctQ = '';
function contractsCenter(tab) {
  if (!ME || ME.role !== 'admin') return home();
  if (tab) ctTab = tab;
  const T = (k, l) => `<button class="${ctTab === k ? 'on' : ''}" onclick="contractsCenter('${k}')">${l}</button>`;
  let body = '';
  if (ctTab === 'create') body = ctCreate();
  else if (ctTab === 'taqbeel') body = ctTaqbeel();
  else body = ctList();
  $('#app').innerHTML = hdr('إدارة العقود والتقبيل') + `<div class="wrap tn-x">
    <div class="ho-head"><div>${LOGO('tn-logo')}</div><div class="sp"><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>إدارة العقود والتأجير والتقبيل</small></div></div>
    <div class="ct-tabs">${T('create', '+ إنشاء عقد')}${T('taqbeel', '⇄ تقبيل عقد')}${T('list', `سجل العقود (${S.contracts.length})`)}</div>${body}</div>`;
  if (ctTab === 'create') ctCalc();
  if (ctTab === 'taqbeel') ctTqInfo();
}
window.contractsCenter = contractsCenter;
function ctUnitOpts() {
  const busy = new Set(S.contracts.filter(c => !c.vacated && !c.transferred && c.end && c.end >= todayStr()).map(c => c.unitId));
  return S.buildings.map(b => { const us = S.units.filter(u => u.bId === b.id); return us.length ? `<optgroup label="${esc(b.name)}">${us.map(u => `<option value="${u.id}">${esc(b.name)} – ${esc(u.no)}${u.type ? ' (' + esc(u.type) + ')' : ''}${busy.has(u.id) ? ' — مؤجرة' : ''}</option>`).join('')}</optgroup>` : ''; }).join('');
}
function ctDyn(k) {
  if (k === 'shop') return `<div class="ho-sec" style="font-size:12px">خصائص المحل التجاري (تُضاف ضريبة 15% تلقائياً)</div><div class="tk-g2"><div><label class="ct-l">النشاط التجاري المصرح</label><input id="cx_activity" class="tn-in" placeholder="مقهى / بقالة / خدمات"></div><div><label class="ct-l">المساحة (م²)</label><input id="cx_area" type="number" class="tn-in"></div></div><label class="ct-l">فترة السماح للديكور (أيام)</label><input id="cx_grace" type="number" class="tn-in" value="0">`;
  if (k === 'room') return `<div class="ho-sec" style="font-size:12px">خصائص الغرفة / سكن الأفراد</div><div class="tk-g2"><div><label class="ct-l">الحد الأقصى للساكنين</label><select id="cx_cap" class="tn-in"><option>شخص واحد فقط</option><option>شخصان بحد أقصى</option></select></div><div><label class="ct-l">الفواتير والخدمات</label><select id="cx_bills" class="tn-in"><option>شامل الكهرباء والماء</option><option>عداد مستقل على المستأجر</option></select></div></div>`;
  return `<div class="ho-sec" style="font-size:12px">خصائص الشقة السكنية</div><div class="tk-g2"><div><label class="ct-l">حالة التأثيث</label><select id="cx_furn" class="tn-in"><option>غير مفروشة (مطبخ ومكيفات)</option><option>مفروشة بالكامل</option><option>بدون تكييف أو مطبخ</option></select></div><div><label class="ct-l">رقم عداد الكهرباء</label><input id="cx_meter" class="tn-in" inputmode="numeric"></div></div>`;
}
function ctCreate() {
  const t = todayStr();
  return `<div class="ho-box"><div class="ho-sec" style="display:flex;justify-content:space-between"><span>1. حدد نوع العين المؤجرة</span><small class="tn-mut">تخصيص تلقائي للبنود</small></div>
    <div class="ct-kinds">${Object.keys(CK).map(k => `<button class="${ctKind === k ? 'on' : ''}" onclick="ctPick('${k}')">${CK[k].ic}<b>${CK[k].l}</b></button>`).join('')}</div>
    <label class="ct-l">العقار والوحدة</label><select id="c_unit" class="tn-in" onchange="ctUnitRent()">${ctUnitOpts() || '<option value="">أضف العمائر والوحدات من الإعدادات أولاً</option>'}</select>
    <div class="tk-g2"><div><label class="ct-l">اسم المستأجر الكامل</label><input id="c_tenant" class="tn-in"></div><div><label class="ct-l">رقم الهوية / السجل</label><input id="c_id" class="tn-in" inputmode="numeric"></div></div>
    <div class="tk-g2"><div><label class="ct-l">رقم جوال المستأجر</label><input id="c_phone" class="tn-in" inputmode="tel" placeholder="05xxxxxxxx"></div><div><label class="ct-l">رقم عقد إيجار (إن سُجّل)</label><input id="c_ejar" class="tn-in"></div></div>
    <div class="ct-dyn" id="c_dyn">${ctDyn(ctKind)}</div>
    <div class="tk-g2"><div><label class="ct-l">قيمة الإيجار السنوي (ريال)</label><input id="c_rent" type="number" class="tn-in" oninput="ctCalc()"></div><div><label class="ct-l">مبلغ التأمين المسترد</label><input id="c_dep" type="number" class="tn-in" value="0"></div></div>
    <div class="tk-g2"><div><label class="ct-l">دورية السداد</label><select id="c_cyc" class="tn-in" onchange="ctCalc()">${[2, 4, 12, 1].map(n => `<option value="${n}">${CYC[n]}</option>`).join('')}</select></div><div><label class="ct-l">مدة العقد</label><select id="c_dur" class="tn-in" onchange="ctCalc()"><option value="12">سنة</option><option value="6">6 أشهر</option><option value="24">سنتان</option><option value="36">3 سنوات</option></select></div></div>
    <div class="tk-g2"><div><label class="ct-l">تاريخ بداية العقد</label><input id="c_start" type="date" class="tn-in" value="${t}" onchange="ctCalc()"></div><div><label class="ct-l">رقم العقد الداخلي (للدخول)</label><input id="c_no" class="tn-in" value="${ctNewNo()}"></div></div>
    <div class="ct-sum" id="c_sum"></div>
    <button class="tn-gold" onclick="ctIssue()">إصدار العقد وإرساله للمستأجر للموافقة الإلكترونية ➔</button></div>`;
}
const ctNewNo = () => { const y = new Date().getFullYear(); let n; do { n = `R-${y}-${String(Math.floor(1000 + Math.random() * 9000))}`; } while (S.contracts.some(c => c.no === n)); return n; };
window.ctPick = k => { ctKind = k; document.querySelectorAll('.ct-kinds button').forEach((b, i) => b.classList.toggle('on', Object.keys(CK)[i] === k)); $('#c_dyn').innerHTML = ctDyn(k); ctCalc(); };
window.ctUnitRent = () => { const u = unit($('#c_unit').value); if (u && u.rent && !$('#c_rent').value) { $('#c_rent').value = u.rent; ctCalc(); } };
window.ctCalc = () => {
  const el = $('#c_sum'); if (!el) return;
  const rent = +$('#c_rent').value || 0, n = +$('#c_cyc').value || 1, vat = Math.round(rent * CK[ctKind].vat * 100) / 100, tot = rent + vat, dur = +$('#c_dur').value || 12;
  const st = $('#c_start').value, end = st ? addDaysS(addMonths(st, dur), -1) : '';
  el.innerHTML = `• الإيجار: <b>${money(rent)}</b> ${vat ? `+ ضريبة القيمة المضافة 15% (<b>${money(vat)}</b>)` : '(معفى من الضريبة — سكني)'}<br>• الإجمالي السنوي: <b>${money(tot)}</b> • قيمة الدفعة: <b>${money(tot / n)}</b> × ${n}${end ? `<br>• ينتهي العقد: <b>${fmtD(end)}</b>` : ''}`;
};
window.ctIssue = async () => {
  const v = id => ($('#' + id) || {}).value || '';
  const unitId = v('c_unit'), tenant = v('c_tenant').trim(), phone = v('c_phone').replace(/\D/g, ''), rent = +v('c_rent'), no = v('c_no').trim();
  if (!unitId) return toast('اختر الوحدة');
  if (!tenant || phone.length < 9) return toast('أدخل اسم المستأجر ورقم جواله');
  if (!(rent > 0)) return toast('أدخل قيمة الإيجار السنوي');
  if (!no || S.contracts.some(c => c.no === no)) return toast('رقم العقد مستخدم — غيّره');
  const busy = S.contracts.find(c => c.unitId === unitId && !c.vacated && !c.transferred && c.end >= v('c_start'));
  if (busy) return toast(`الوحدة مؤجرة بعقد ساري (${busy.no} — ${busy.tenant}) حتى ${fmtD(busy.end)} — استخدم «تقبيل عقد» أو أنهِ العقد بمحضر إخلاء أولاً`, 6000);
  const dur = +v('c_dur') || 12, start = v('c_start'), vat = Math.round(rent * CK[ctKind].vat * 100) / 100;
  const ex = {}; ['activity', 'area', 'grace', 'cap', 'bills', 'furn', 'meter'].forEach(k => { const e = $('#cx_' + k); if (e && e.value) ex[k] = e.value; });
  const c = { id: uid(), no, kind: ctKind, unitId, tenant, idNo: v('c_id').trim(), phone, ejarNo: v('c_ejar').trim(), rent, vat, total: rent + vat, deposit: +v('c_dep') || 0, cycle: +v('c_cyc') || 1,
    start, end: addDaysS(addMonths(start, dur), -1), extra: ex, terms: CTERMS[ctKind], paidInst: 0, signed: false, approved: false, issuedAt: Date.now(), issuedBy: ME.id };
  S.contracts.push(c); const u = unit(unitId); if (u) u.status = 'rented';
  await save(); if (CLOUD) sync(true);
  toast('تم إصدار العقد — أرسل للمستأجر رقم العقد ليدخل ويوقّع 🚀', 4500);
  ctTab = 'list'; view(contractDoc, c.id);
};
// --- التقبيل ---
function ctTaqbeel() {
  const L = S.contracts.filter(c => !c.vacated && !c.transferred && (c.approved || c.signed) && (!c.end || c.end >= todayStr()));
  if (!L.length) return '<div class="ho-box tn-mut">لا توجد عقود سارية وموقّعة قابلة للتقبيل.</div>';
  return `<div class="ho-box"><div class="ho-sec" style="display:flex;justify-content:space-between"><span>تقبيل عقد إيجار لمستأجر جديد</span><span class="ho-tag done">نقل التزامات</span></div>
    <label class="ct-l">1. اختر العقد الساري المراد تقبيله</label><select id="tq_c" class="tn-in" onchange="ctTqInfo()">${L.map(c => `<option value="${c.id}">${esc(unitLabel(unit(c.unitId)))} (${esc(c.tenant)})</option>`).join('')}</select>
    <div class="ct-dyn" id="tq_info"></div>
    <div class="ho-sec" style="margin-top:8px">2. بيانات المستأجر الجديد (المتنازل له)</div>
    <div class="tk-g2"><div><label class="ct-l">اسم المستأجر الجديد</label><input id="tq_name" class="tn-in" placeholder="الاسم الرباعي"></div><div><label class="ct-l">رقم الهوية / السجل</label><input id="tq_id" class="tn-in" inputmode="numeric"></div></div>
    <div class="tk-g2"><div><label class="ct-l">جوال المستأجر الجديد</label><input id="tq_phone" class="tn-in" inputmode="tel" placeholder="05xxxxxxxx"></div><div><label class="ct-l">رسوم التقبيل الإدارية (ريال)</label><input id="tq_fee" type="number" class="tn-in" value="0"></div></div>
    <div class="tk-g2"><div><label class="ct-l">تاريخ التقبيل</label><input id="tq_date" type="date" class="tn-in" value="${todayStr()}"></div><div><label class="ct-l">رقم العقد الجديد</label><input id="tq_no" class="tn-in" value="${ctNewNo()}"></div></div>
    <label class="ct-l">3. شروط نقل العقد</label><select id="tq_terms" class="tn-in"><option value="rest">إكمال المدة المتبقية بنفس القيمة + استلام الوحدة بحالتها</option><option value="year">عقد جديد لمدة سنة كاملة مع تصفية تلفيات المستأجر السابق</option></select>
    <button class="tn-gold" onclick="ctTqDo()">⇄ إصدار اتفاقية التقبيل وإرسالها للموافقة الإلكترونية</button></div>`;
}
window.ctTqInfo = () => {
  const el = $('#tq_info'); if (!el) return; const c = S.contracts.find(x => x.id === $('#tq_c').value); if (!c) return;
  const P = payPlan(c), due = P.filter(p => !p.paid && p.date <= todayStr()), m = cMoney(c);
  el.innerHTML = `${P.length ? (due.length ? `<div class="bad" style="font-weight:700">⚠ على المستأجر الحالي ${due.length} دفعة مستحقة غير مسددة (${money(due.reduce((t, p) => t + p.amount, 0))})</div>` : `<div class="ok" style="font-weight:700">✔ لا توجد دفعات مستحقة غير مسددة على المستأجر الحالي</div>`) : ''}
    <div class="tn-mut">العقد ${esc(c.no)}${c.ejarNo ? ` • إيجار #${esc(c.ejarNo)}` : ''} • القيمة السنوية ${money(m.total)} • ينتهي ${fmtD(c.end)}</div>`;
};
window.ctTqDo = async () => {
  const v = id => ($('#' + id) || {}).value || '';
  const old = S.contracts.find(x => x.id === v('tq_c')), name = v('tq_name').trim(), phone = v('tq_phone').replace(/\D/g, ''), no = v('tq_no').trim(), date = v('tq_date') || todayStr();
  if (!old) return; if (!name || !v('tq_id').trim()) return toast('أدخل اسم وهوية المستأجر الجديد');
  if (phone.length < 9) return toast('أدخل جوال المستأجر الجديد');
  if (!no || S.contracts.some(c => c.no === no)) return toast('رقم العقد مستخدم — غيّره');
  const rest = v('tq_terms') === 'rest', m = cMoney(old);
  const n = { id: uid(), no, kind: cKind(old), unitId: old.unitId, tenant: name, idNo: v('tq_id').trim(), phone, ejarNo: '', rent: m.rent, vat: m.vat, total: m.total, deposit: +old.deposit || 0, cycle: +old.cycle || 1,
    start: date, end: rest ? old.end : addDaysS(addMonths(date, 12), -1), extra: Object.assign({}, old.extra || {}), terms: (old.terms || CTERMS[cKind(old)]).concat([rest ? 'يحل المستأجر الجديد محل المستأجر السابق في المدة المتبقية من العقد بنفس القيمة، ويستلم الوحدة بحالتها الراهنة.' : 'عقد جديد لمدة سنة كاملة، وتُصفّى تلفيات المستأجر السابق بمحضر إخلاء مستقل.']),
    transferredFrom: old.id, oldTenant: old.tenant, transferFee: +v('tq_fee') || 0, transferMode: v('tq_terms'), paidInst: 0, signed: false, approved: false, issuedAt: Date.now(), issuedBy: ME.id };
  Object.assign(old, { transferred: true, transferredTo: n.id, transferredAt: date });
  S.contracts.push(n); await save(); if (CLOUD) sync(true);
  toast('تم إصدار اتفاقية التقبيل وإرسالها للتوقيع ⇄', 4000); ctTab = 'list'; view(contractDoc, n.id);
};
// --- السجل ---
function ctList() {
  const q = ctQ.trim(), L = S.contracts.filter(c => !q || [c.no, c.tenant, c.phone, c.ejarNo, unitLabel(unit(c.unitId))].join(' ').includes(q)).sort((a, b) => (b.issuedAt || Date.parse(b.start || 0) || 0) - (a.issuedAt || Date.parse(a.start || 0) || 0));
  return `<input class="tn-in" placeholder="🔍 بحث بالاسم أو رقم العقد أو الوحدة" value="${esc(ctQ)}" oninput="ctQ=this.value;clearTimeout(window._ctq);window._ctq=setTimeout(()=>{contractsCenter('list');const e=document.querySelector('.tn-x .tn-in');e.focus();e.setSelectionRange(e.value.length,e.value.length)},350)">
    ${L.map(c => { const st = cState(c), m = cMoney(c), np = nextPayOf(c);
      return `<div class="ct-item" onclick="view(contractDoc,'${c.id}')"><div class="ho-top"><b class="gold">${esc(unitLabel(unit(c.unitId)))}</b><span class="ho-tag ${st[1] === 'ok' ? 'in' : st[1] === 'wait' ? 'wait' : 'done'}">${st[0]}</span></div>
        <div style="font-size:12.5px;margin-bottom:4px">${CK[cKind(c)].doc}${c.transferredFrom ? ' (تقبيل)' : ''} • المستأجر: <b>${esc(c.tenant)}</b></div>
        <div class="ct-meta"><span>${c.ejarNo ? 'إيجار #' + esc(c.ejarNo) : 'عقد ' + esc(c.no)}${np && !np.all && !c.vacated && !c.transferred ? ` • الدفعة القادمة ${fmtD(np.date)}${np.date < todayStr() && !np.paid ? ' <b class="bad">متأخرة</b>' : ''}` : ''}</span><b class="gold">${m.total ? money(m.total) : ''}</b></div></div>`; }).join('') || '<p class="tn-mut center">لا توجد عقود</p>'}`;
}

/* ---------- وثيقة العقد (للإدارة والمستأجر) ---------- */
function contractPaper(c) {
  const u = unit(c.unitId) || {}, b = bld(u.bId), m = cMoney(c), P = payPlan(c), ex = c.extra || {}, st = cState(c), K = CK[cKind(c)];
  const exTxt = [ex.furn, ex.meter && 'عداد الكهرباء: ' + ex.meter, ex.activity && 'النشاط: ' + ex.activity, ex.area && 'المساحة: ' + ex.area + ' م²', +ex.grace ? 'فترة سماح للديكور: ' + ex.grace + ' يوماً' : '', ex.cap && 'الإشغال: ' + ex.cap, ex.bills && 'الخدمات: ' + ex.bills].filter(Boolean).join(' • ');
  const old = c.transferredFrom ? S.contracts.find(x => x.id === c.transferredFrom) : null;
  return `<div class="paper">
    <div class="pp-head"><div class="pp-co">${LOGO('pp-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>إدارة الأملاك والتأجير • الرياض</small></div></div>${c.ejarNo ? `<div class="pp-ej"><small>رقم عقد منصة إيجار</small><b>${esc(c.ejarNo)}</b></div>` : ''}</div>
    <div class="pp-title"><b>${c.transferredFrom ? 'اتفاقية تقبيل — ' : ''}${K.doc}</b><small>رقم العقد ${esc(c.no)} • صدر ${fmtD(c.issuedAt ? new Date(c.issuedAt).toISOString().slice(0, 10) : c.start)}</small></div>
    <div class="pp-sec">1. بيانات العقد</div><table class="pp-t">
      <tr><td class="k">رقم العقد</td><td style="direction:ltr;text-align:right;white-space:nowrap">${esc(c.no)}</td><td class="k">حالة العقد</td><td class="${st[1] === 'ok' ? 'g' : ''}">${st[0].replace(/^[^ ]+ /, '')}</td></tr>
      <tr><td class="k">تاريخ البداية</td><td>${fmtD(c.start)}</td><td class="k">تاريخ النهاية</td><td>${fmtD(c.end)}</td></tr>
      ${c.cycle ? `<tr><td class="k">دورية السداد</td><td colspan="3">${CYC[c.cycle] || c.cycle}</td></tr>` : ''}</table>
    <div class="pp-sec">2. بيانات الأطراف</div><table class="pp-t">
      <tr><td class="k">المؤجر</td><td colspan="3">شركة منصور عبدالمحسن الرصيص العقارية</td></tr>
      <tr><td class="k">المستأجر</td><td>${esc(c.tenant)}</td><td class="k">رقم الهوية</td><td>${esc(c.idNo || '—')}</td></tr>
      <tr><td class="k">الجوال</td><td colspan="3" style="direction:ltr;text-align:right">${esc(c.phone || '')}</td></tr>
      ${c.transferredFrom ? `<tr><td class="k">المتنازل (السابق)</td><td colspan="3">${esc(c.oldTenant || (old && old.tenant) || '')} — عقد ${esc((old && old.no) || '')}${c.transferFee ? ` • رسوم التقبيل: ${money(c.transferFee)}` : ''}</td></tr>` : ''}</table>
    <div class="pp-sec">3. بيانات العين المؤجرة والاشتراطات</div><table class="pp-t">
      <tr><td class="k">العقار</td><td>${esc(b.name)}${b.district ? ' — حي ' + esc(b.district) : ''}</td><td class="k">الوحدة</td><td>${esc(u.no || '')}${u.type ? ' (' + esc(u.type) + ')' : ''}</td></tr>
      ${exTxt ? `<tr><td class="k">المواصفات</td><td colspan="3">${esc(exTxt)}</td></tr>` : ''}</table>
    <div class="pp-sec">4. التفاصيل المالية وجدولة السداد</div><table class="pp-t">
      <tr><td class="k">الإيجار السنوي</td><td>${money(m.rent)}</td><td class="k">ضريبة القيمة المضافة</td><td>${m.vat ? money(m.vat) + ' (15%)' : 'معفى (سكني)'}</td></tr>
      <tr><td class="k">مبلغ التأمين</td><td>${money(c.deposit)}</td><td class="k">الإجمالي السنوي</td><td class="g" style="font-size:13px">${money(m.total)}</td></tr></table>
    ${P.length ? `<table class="pp-t pp-plan"><tr><td class="k">#</td><td class="k">تاريخ الاستحقاق</td><td class="k">المبلغ</td><td class="k">الحالة</td></tr>${P.map(p => `<tr><td>${p.k + 1}</td><td>${fmtD(p.date)}</td><td>${money(p.amount)}</td><td class="${p.paid ? 'g' : p.date < todayStr() ? 'r' : ''}">${p.paid ? 'مسددة ✔' : p.date < todayStr() ? 'متأخرة' : 'قادمة'}</td></tr>`).join('')}</table>` : ''}
    <div class="pp-sec">5. الشروط والأحكام</div><ol class="pp-terms">${(c.terms || CTERMS[cKind(c)]).map(t => `<li>${esc(t)}</li>`).join('')}</ol>
    <div class="pp-sign">${(c.approved || c.signed) ? `<div class="g">✔ وافق المستأجر على العقد ووقّعه إلكترونياً${c.approvedAt ? ' بتاريخ ' + fmtDT(c.approvedAt) : c.signedAt ? ' بتاريخ ' + fmtDT(c.signedAt) : ''}</div>${c.signature ? `<img data-ctph="${esc(c.signature)}" alt="توقيع المستأجر">` : ''}` : `<div style="color:#b45309">⏳ بانتظار موافقة المستأجر وتوقيعه إلكترونياً</div>`}</div>
    ${c.ejarNo ? '' : '<div class="pp-note">هذه الوثيقة صادرة من نظام الشركة. يُوثَّق العقد في منصة إيجار وفق الأنظمة.</div>'}
  </div>`;
}
function ctLoad() { document.querySelectorAll('img[data-ctph]').forEach(im => { photoGet(im.dataset.ctph).then(d => { if (d && im.isConnected) im.src = d; }); im.removeAttribute('data-ctph'); }); }
function contractDoc(id) {
  const c = S.contracts.find(x => x.id === id); if (!c) return contractsCenter('list');
  const P = payPlan(c), np = nextPayOf(c);
  $('#app').innerHTML = hdr('وثيقة العقد') + `<div class="wrap tn-x">${contractPaper(c)}
    ${P.length && !c.transferred && !c.vacated && np && !np.all ? `<button class="btn grn" onclick="ctPaid('${c.id}')">✔ تسجيل سداد الدفعة ${np.idx} من ${np.n} (${money(np.amount)})</button>` : ''}
    ${+c.paidInst ? `<button class="btn sec" onclick="ctUnpaid('${c.id}')">↶ التراجع عن آخر دفعة مسددة</button>` : ''}
    ${!(c.approved || c.signed) ? `<button class="btn sec" onclick="ctShare('${c.id}')">📲 إرسال رابط الدخول للمستأجر (واتساب)</button>` : ''}
    <button class="btn sec" onclick="editC('${c.id}')">✎ تعديل بيانات العقد</button>
    <button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('عقد-${esc(c.no)}'):print()">${ic('pdf')} حفظ PDF / طباعة</button></div>`;
  ctLoad();
}
window.contractDoc = contractDoc;
window.ctPaid = async id => { const c = S.contracts.find(x => x.id === id); c.paidInst = (+c.paidInst || 0) + 1; await save(); toast('تم تسجيل السداد ✅'); contractDoc(id); };
window.ctUnpaid = async id => { const c = S.contracts.find(x => x.id === id); c.paidInst = Math.max(0, (+c.paidInst || 0) - 1); await save(); contractDoc(id); };
window.ctShare = id => {
  const c = S.contracts.find(x => x.id === id), url = 'https://abdr5381-lang.github.io/alrusais-pro/';
  const txt = `السلام عليكم ${c.tenant}\nصدر عقد إيجار ${unitLabel(unit(c.unitId))} من شركة منصور عبدالمحسن الرصيص العقارية.\nللمراجعة والتوقيع الإلكتروني ادخل بوابة المستأجر:\n${url}\nرقم العقد: ${c.no}\nرقم الجوال: المسجل في العقد`;
  const ph = '966' + String(c.phone || '').replace(/\D/g, '').replace(/^0/, '').slice(-9);
  if (A && A.shareWhatsApp) A.shareWhatsApp(txt); else location.href = `https://wa.me/${ph}?text=${encodeURIComponent(txt)}`;
};
function ctHomeBtn() {
  if (!ME || ME.role !== 'admin') return '';
  const w = S.contracts.filter(c => !(c.approved || c.signed) && !c.vacated && !c.transferred).length;
  const late = S.contracts.filter(c => !c.vacated && !c.transferred && (() => { const n = nextPayOf(c); return n && !n.paid && !n.all && n.date < todayStr(); })()).length;
  return `<button class="act gold" style="grid-column:span 2;min-height:90px" onclick="view(contractsCenter)">${hexIc('lease', true)}<b>إدارة العقود والتقبيل</b><small>إنشاء عقد • تقبيل • السجل${w ? ` • ${w} بانتظار التوقيع` : ''}${late ? ` • ⚠ ${late} دفعة متأخرة` : ''}</small></button>`;
}

/* ---------- المستأجر: وثيقة العقد والتوقيع ---------- */
window.tnContractView = () => {
  const c = tnContract(), pend = !(c.approved || c.signed);
  const ov = document.createElement('div'); ov.className = 'tk-ov'; ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.innerHTML = `<div class="tk-dr tn-x"><div class="tk-dh"><div class="sp"><div class="tk-dt">نسخة العقد</div><div class="tk-ds">${esc(c.no)}${c.ejarNo ? ' • إيجار #' + esc(c.ejarNo) : ''}</div></div><button class="tn-ib" onclick="this.closest('.tk-ov').remove()">✕</button></div>
    <div class="tk-body" style="background:#e9edf3">${contractPaper(c)}${c.fileUrl ? `<a class="btn" href="${esc(c.fileUrl)}" target="_blank" rel="noopener">📄 فتح ملف العقد الأصلي</a>` : ''}</div>
    ${pend ? `<div class="ho-foot" style="position:static"><label class="tn-check"><input type="checkbox" id="tnAg2"><span>أقر بقراءة العقد والموافقة على كافة شروطه وأحكامه</span></label><button class="tn-gold" onclick="if(!$('#tnAg2').checked)return toast('أكّد الموافقة أولاً');this.closest('.tk-ov').remove();tnSignContract(true)">✍️ الموافقة والتوقيع الإلكتروني على العقد</button></div>` : ''}</div>`;
  document.body.appendChild(ov); ctLoad();
};
