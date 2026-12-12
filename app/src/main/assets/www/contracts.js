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
  // عقد مُستورد بجدول أقساطه الفعلي (تواريخ ومبالغ ومسدد جزئي من الكشف)
  if (Array.isArray(c.ledger) && c.ledger.length) { const map = Array.isArray(c.paidMap) ? c.paidMap : [];
    return c.ledger.map((x, k) => { const paid = map[k] != null ? !!map[k] : x.paid >= x.amount * 0.98, part = !paid && x.paid > 0 ? +x.paid : 0;
      return { k, date: x.date || c.start, amount: Math.round((x.amount - part) * 100) / 100, full: x.amount, part, paid }; }); }
  const n = +c.cycle || 0, m = cMoney(c); if (!n || !c.start || !m.total) return [];
  const paid = +c.paidInst || 0, map = Array.isArray(c.paidMap) ? c.paidMap : null;
  return Array.from({ length: n }, (_, k) => ({ k, date: addMonths(c.start, Math.round(k * 12 / n)), amount: Math.round(m.total / n * 100) / 100, paid: map ? !!map[k] : k < paid }));
}
// الدفعة القادمة: من الجدول إن وُجد، وإلا من الإدخال اليدوي
function nextPayOf(c) {
  const P = payPlan(c); if (P.length) { const x = P.find(p => !p.paid); return x ? { date: x.date, paid: false, amount: x.amount, idx: x.k + 1, n: P.length } : { date: P[P.length - 1].date, paid: true, all: true }; }
  return c.nextPay ? { date: c.nextPay, paid: !!c.nextPayPaid } : null;
}
const cState = c => c.transferred ? ['⇄ تم التقبيل', 'tq'] : c.vacated ? ['أُخلي', 'off'] : c.renewedTo ? ['🔄 جُدّد', 'tq'] : c.legacy ? ['📂 عقد قائم مُرحّل ✔', 'ok'] : (c.approved || c.signed) ? ['✔ موقّع ومعتمد', 'ok'] : ['⏳ بانتظار توقيع المستأجر', 'wait'];
const cActive = c => !c.vacated && !c.transferred;
const cUnpaid = c => payPlan(c).filter(p => !p.paid).reduce((t, p) => t + p.amount, 0);
const cDays = c => c.end ? Math.ceil((Date.parse(c.end + 'T00:00:00') - Date.parse(todayStr() + 'T00:00:00')) / 864e5) : null;
function cMeta(c) {
  const d = cDays(c);
  if (d == null) return { cat: 'safe', b: 'safe', bd: 'safe', l: 'بدون تاريخ انتهاء', a: '' };
  if (d < 0) return { cat: 'expired', b: 'exp', bd: 'urg', l: `🔴 منتهي منذ ${-d} يوم`, a: c.renewedTo ? 'تم إصدار عقد التجديد' : 'مطلوب تجديد فوري أو جدولة إخلاء وحصر تلفيات' };
  if (d <= 15) return { cat: 'soon', b: 'crit', bd: 'urg', l: `🟠 متبقي ${d} يوم فقط`, a: c.renewedTo ? 'تم إصدار عقد التجديد' : 'تنبيه حرج: تواصل مع المستأجر لحسم التجديد أو الإخلاء' };
  if (d <= 60) return { cat: 'soon', b: 'soon', bd: 'warn', l: `🟡 متبقي ${d} يوماً`, a: c.renewedTo ? 'تم إصدار عقد التجديد' : 'فترة الإشعار (60 يوماً) للتجديد أو الإخلاء' };
  return { cat: 'safe', b: 'safe', bd: 'safe', l: `🟢 ساري (متبقي ${d} يوم)`, a: 'العقد ساري ومستقر' };
}

/* ---------- قسم العقود (الإدارة) ---------- */
let ctTab = 'radar', ctKind = 'apartment', ctQ = '', ctMode = 'legacy', ctLedger = [], ctFile = null, ctF = { t: 'all', b: 'all', k: 'all', s: 'urgent' };
function contractsCenter(tab) {
  if (!can('contracts')) return home();
  if (tab) ctTab = tab;
  const T = (k, l) => `<button class="${ctTab === k ? 'on' : ''}" onclick="contractsCenter('${k}')">${l}</button>`;
  let body = '';
  if (ctTab === 'create') body = ctCreate();
  else if (ctTab === 'taqbeel') body = ctTaqbeel();
  else { ctTab = 'radar'; body = leadsBox() + ctRadar(); }
  $('#app').innerHTML = hdr('إدارة العقود والتقبيل') + `<div class="wrap tn-x">
    <div class="ho-head"><div>${LOGO('tn-logo')}</div><div class="sp"><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>إدارة العقود والتأجير والتقبيل</small></div></div>
    <div class="ct-tabs">${T('radar', '📋 العقود والتنبيهات')}${T('create', '+ إضافة / ترحيل')}${T('taqbeel', '⇄ تقبيل عقد')}</div>${body}</div>`;
  if (ctTab === 'create') { ctCalc(); ctLedgerBuild(); }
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
  const L = ctMode === 'legacy';
  return `<div class="ho-box"><div class="ho-sec" style="display:flex;justify-content:space-between"><span>1. اختر مسار إدخال العقد</span><small class="ok">يدعم العقود السابقة</small></div>
    <div class="ct-modes"><button class="${L ? 'on' : ''}" onclick="ctSetMode('legacy')"><b>📂 عقد قائم / مستأجر سابق</b><small>ترحيل فوري بدون طلب توقيع</small></button><button class="${!L ? 'on' : ''}" onclick="ctSetMode('new')"><b>✨ عقد جديد (تأسيس)</b><small>يُرسل للمستأجر للتوقيع</small></button></div>
    ${L ? `<label class="ct-bulk">⬆ استيراد عقود سابقة دفعة واحدة من ملف Excel / CSV<input type="file" accept=".xlsx,.csv,text/csv" hidden onchange="ctImport(this)"></label><button class="tn-link" style="display:block;margin:-6px auto 10px" onclick="ctTemplate()">تنزيل نموذج ملف الاستيراد</button>` : ''}
    <div class="ho-sec">2. نوع العين المؤجرة</div>
    <div class="ct-kinds">${Object.keys(CK).map(k => `<button class="${ctKind === k ? 'on' : ''}" onclick="ctPick('${k}')">${CK[k].ic}<b>${CK[k].l}</b></button>`).join('')}</div>
    <label class="ct-l">العقار والوحدة</label><select id="c_unit" class="tn-in" onchange="ctUnitRent()">${ctUnitOpts() || '<option value="">أضف العمائر والوحدات من الإعدادات أولاً</option>'}</select>
    <div class="tk-g2"><div><label class="ct-l">اسم المستأجر الكامل</label><input id="c_tenant" class="tn-in"></div><div><label class="ct-l">رقم الهوية / السجل</label><input id="c_id" class="tn-in" inputmode="numeric"></div></div>
    <div class="tk-g2"><div><label class="ct-l">رقم جوال المستأجر</label><input id="c_phone" class="tn-in" inputmode="tel" placeholder="05xxxxxxxx"></div><div><label class="ct-l">رقم عقد إيجار (إن سُجّل)</label><input id="c_ejar" class="tn-in"></div></div>
    <div class="ct-dyn" id="c_dyn">${ctDyn(ctKind)}</div>
    <div class="tk-g2"><div><label class="ct-l">قيمة الإيجار السنوي (ريال)</label><input id="c_rent" type="number" class="tn-in" oninput="ctCalc();ctLedgerBuild()"></div><div><label class="ct-l">مبلغ التأمين المسترد</label><input id="c_dep" type="number" class="tn-in" value="0"></div></div>
    <div class="tk-g2"><div><label class="ct-l">دورية السداد</label><select id="c_cyc" class="tn-in" onchange="ctCalc();ctLedgerBuild()">${[2, 4, 12, 1].map(n => `<option value="${n}">${CYC[n]}</option>`).join('')}</select></div>
      ${L ? `<div><label class="ct-l">رقم العقد الداخلي (للدخول)</label><input id="c_no" class="tn-in" value="${ctNewNo()}"></div>` : `<div><label class="ct-l">مدة العقد</label><select id="c_dur" class="tn-in" onchange="ctCalc()"><option value="12">سنة</option><option value="6">6 أشهر</option><option value="24">سنتان</option><option value="36">3 سنوات</option></select></div>`}</div>
    <div class="tk-g2"><div><label class="ct-l">تاريخ بداية العقد${L ? ' الفعلي' : ''}</label><input id="c_start" type="date" class="tn-in" value="${L ? addMonths(t, -3) : t}" onchange="ctCalc();ctLedgerBuild()"></div>
      ${L ? `<div><label class="ct-l">تاريخ انتهاء العقد الفعلي</label><input id="c_end" type="date" class="tn-in" value="${addDaysS(addMonths(addMonths(t, -3), 12), -1)}" onchange="ctCalc()"></div>` : `<div><label class="ct-l">رقم العقد الداخلي (للدخول)</label><input id="c_no" class="tn-in" value="${ctNewNo()}"></div>`}</div>
    <div class="ct-sum" id="c_sum"></div>
    ${L ? `<div class="ct-ledger"><div class="ho-sec" style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px"><span>جدول الدفعات (اضغط لتحديد المسدد سابقاً)</span><b class="gold" id="c_rem"></b></div><div id="c_led"></div></div>` : ''}
    <label class="ct-up" id="c_upl">📎 إرفاق نسخة العقد (PDF أو صورة)${ctFile ? ' — ✅ ' + esc(ctFile.name) : ''}<input type="file" accept="application/pdf,image/*" hidden onchange="ctAttach(this)"></label>
    <button class="tn-gold" onclick="ctIssue()">${L ? '✔ اعتماد وترحيل العقد القائم إلى النظام فوراً' : 'إصدار العقد وإرساله للمستأجر للموافقة الإلكترونية ➔'}</button></div>`;
}
const ctNewNo = () => { const y = new Date().getFullYear(); let n; do { n = `R-${y}-${String(Math.floor(1000 + Math.random() * 9000))}`; } while (S.contracts.some(c => c.no === n)); return n; };
window.ctSetMode = m => { ctMode = m; contractsCenter('create'); };
window.ctLedgerBuild = () => {
  const el = $('#c_led'); if (!el) return;
  const st = $('#c_start').value, n = +$('#c_cyc').value || 1, rent = +$('#c_rent').value || 0, tot = rent + Math.round(rent * CK[ctKind].vat * 100) / 100;
  const prev = ctLedger; ctLedger = Array.from({ length: n }, (_, k) => { const date = st ? addMonths(st, Math.round(k * 12 / n)) : ''; return { date, amount: Math.round(tot / n * 100) / 100, paid: prev.length === n ? prev[k].paid : date <= todayStr() }; });
  ctLedgerUI();
};
function ctLedgerUI() {
  const el = $('#c_led'); if (!el) return;
  el.innerHTML = ctLedger.map((p, i) => `<div class="ct-inst"><div><b>الدفعة ${i + 1}</b> • <span class="tn-mut">${fmtD(p.date)}</span><br><b class="gold">${money(p.amount)}</b></div><button class="${p.paid ? 'paid' : 'due'}" onclick="ctLedger[${i}].paid=!ctLedger[${i}].paid;ctLedgerUI()">${p.paid ? '✔ مسددة مسبقاً' : '⏳ متبقية للسداد'}</button></div>`).join('');
  const r = $('#c_rem'); if (r) r.textContent = 'المتبقي: ' + money(ctLedger.filter(p => !p.paid).reduce((t, p) => t + p.amount, 0));
}
window.ctAttach = async inp => {
  const f = inp.files && inp.files[0]; if (!f) return;
  if (f.size > 12 * 1024 * 1024) { inp.value = ''; return toast('الملف كبير — الحد 12 ميجا'); }
  let d = await fileToData(inp); if (!d) return toast('تعذّر قراءة الملف');
  if (/^data:image\//.test(d)) d = await stampImage(d, ['نسخة عقد — شركة منصور الرصيص', fmtDT(Date.now())]);
  ctFile = { name: f.name, data: d }; const l = $('#c_upl'); if (l) l.firstChild.textContent = '📎 إرفاق نسخة العقد (PDF أو صورة) — ✅ ' + f.name;
};
async function ctStoreFile() {
  if (!ctFile) return null;
  const id = await storePhoto({ data: ctFile.data });
  if (CLOUD && navigator.onLine) { const r = await api('upPhoto', { id, data: ctFile.data }).catch(() => null); if (r && r.ok) { pendingPhotos = pendingPhotos.filter(x => x !== id); await kvSet('pendingPhotos', pendingPhotos); } }
  ctFile = null; return id;
}
window.ctOpenFile = async (id, name) => {
  toast('جاري فتح الملف…'); const d = await photoGet(id); if (!d) return toast('تعذّر تحميل الملف');
  if (/^data:image/.test(d)) return modal(`<img src="${d}" style="width:100%;border-radius:10px">`);
  const b64 = d.split(',')[1]; if (A && A.saveFile) return A.saveFile((name || 'عقد') + '.pdf', b64, 'application/pdf');
  const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  window.open(URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })), '_blank');
};
window.ctPick = k => { ctKind = k; document.querySelectorAll('.ct-kinds button').forEach((b, i) => b.classList.toggle('on', Object.keys(CK)[i] === k)); $('#c_dyn').innerHTML = ctDyn(k); ctCalc(); ctLedgerBuild(); };
window.ctUnitRent = () => { const u = unit($('#c_unit').value); if (u && u.rent && !$('#c_rent').value) { $('#c_rent').value = u.rent; ctCalc(); ctLedgerBuild(); } };
window.ctCalc = () => {
  const el = $('#c_sum'); if (!el) return;
  const rent = +$('#c_rent').value || 0, n = +$('#c_cyc').value || 1, vat = Math.round(rent * CK[ctKind].vat * 100) / 100, tot = rent + vat, dur = +($('#c_dur') || {}).value || 12;
  const st = $('#c_start').value, end = $('#c_end') ? $('#c_end').value : st ? addDaysS(addMonths(st, dur), -1) : '';
  el.innerHTML = `• الإيجار: <b>${money(rent)}</b> ${vat ? `+ ضريبة القيمة المضافة 15% (<b>${money(vat)}</b>)` : '(معفى من الضريبة — سكني)'}<br>• الإجمالي السنوي: <b>${money(tot)}</b> • قيمة الدفعة: <b>${money(tot / n)}</b> × ${n}${end ? `<br>• ينتهي العقد: <b>${fmtD(end)}</b>` : ''}`;
};
window.ctIssue = async () => {
  const v = id => ($('#' + id) || {}).value || '';
  const unitId = v('c_unit'), tenant = v('c_tenant').trim(), phone = v('c_phone').replace(/\D/g, ''), rent = +v('c_rent'), no = v('c_no').trim();
  if (!unitId) return toast('اختر الوحدة');
  if (!tenant || phone.length < 9) return toast('أدخل اسم المستأجر ورقم جواله');
  if (!(rent > 0)) return toast('أدخل قيمة الإيجار السنوي');
  if (!no || S.contracts.some(c => c.no === no)) return toast('رقم العقد مستخدم — غيّره');
  const L = ctMode === 'legacy', end = L ? v('c_end') : '';
  if (L && (!end || end < v('c_start'))) return toast('حدد تاريخ انتهاء العقد الفعلي');
  const busy = S.contracts.find(c => c.unitId === unitId && !c.vacated && !c.transferred && !c.renewedTo && c.end >= v('c_start'));
  if (busy) return toast(`الوحدة مؤجرة بعقد ساري (${busy.no} — ${busy.tenant}) حتى ${fmtD(busy.end)} — استخدم «تقبيل عقد» أو أنهِ العقد بمحضر إخلاء أولاً`, 6000);
  const dur = +v('c_dur') || 12, start = v('c_start'), vat = Math.round(rent * CK[ctKind].vat * 100) / 100, fileId = await ctStoreFile();
  const ex = {}; ['activity', 'area', 'grace', 'cap', 'bills', 'furn', 'meter'].forEach(k => { const e = $('#cx_' + k); if (e && e.value) ex[k] = e.value; });
  const c = { id: uid(), no, kind: ctKind, unitId, tenant, idNo: v('c_id').trim(), phone, ejarNo: v('c_ejar').trim(), rent, vat, total: rent + vat, deposit: +v('c_dep') || 0, cycle: +v('c_cyc') || 1,
    start, end: L ? end : addDaysS(addMonths(start, dur), -1), extra: ex, terms: CTERMS[ctKind], paidInst: 0, signed: false, approved: false, issuedAt: Date.now(), issuedBy: ME.id, fileId };
  if (L) Object.assign(c, { legacy: true, approved: true, signed: true, received: true, paidMap: ctLedger.map(p => p.paid) });
  S.contracts.push(c); const u = unit(unitId); if (u) { u.status = 'rented'; delete u.hold; }
  const ld = window._lead; if (ld && ld.unitId === unitId) { window._lead = null; c.leadId = ld.id; leadPush(Object.assign({}, ld, { status: 'done', contractId: c.id, decidedBy: ME.id, decidedAt: Date.now() })); }
  await save(); if (CLOUD) sync(true);
  ctLedger = [];
  toast(L ? '✔ تم ترحيل العقد القائم وتفعيل حساب المستأجر' : 'تم إصدار العقد — أرسل للمستأجر رقم العقد ليدخل ويوقّع 🚀', 4500);
  ctTab = 'radar'; view(contractDoc, c.id);
};
// --- التقبيل ---
function ctTaqbeel() {
  const L = S.contracts.filter(c => cActive(c) && !c.renewedTo && (c.approved || c.signed || c.legacy) && (!c.end || c.end >= todayStr()));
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
  toast('تم إصدار اتفاقية التقبيل وإرسالها للتوقيع ⇄', 4000); ctTab = 'radar'; view(contractDoc, n.id);
};
// --- رادار العقود والتنبيهات (فرز وبحث) ---
function ctRadar() {
  const all = S.contracts.filter(c => inScope((unit(c.unitId) || {}).bId)).filter(c => ctF.t === 'archive' ? !cActive(c) || c.renewedTo : cActive(c) && !(c.renewedTo && cDays(c) < 0));
  const act = S.contracts.filter(c => cActive(c) && !c.renewedTo && inScope((unit(c.unitId) || {}).bId));
  const cnt = { exp: 0, soon: 0, safe: 0 }; act.forEach(c => { const m = cMeta(c).cat; cnt[m === 'expired' ? 'exp' : m]++; });
  const q = ctQ.trim();
  let L = all.filter(c => {
    if (ctF.t !== 'all' && ctF.t !== 'archive' && cMeta(c).cat !== ctF.t) return false;
    const u = unit(c.unitId) || {};
    if (ctF.b !== 'all' && u.bId !== ctF.b) return false;
    if (ctF.k !== 'all' && cKind(c) !== ctF.k) return false;
    if (q && ![c.no, c.tenant, c.phone, c.ejarNo, unitLabel(u)].join(' ').includes(q)) return false;
    return true;
  });
  const dd = c => cDays(c) ?? 1e6;
  L.sort(ctF.s === 'far' ? (a, b) => dd(b) - dd(a) : ctF.s === 'rent' ? (a, b) => cMoney(b).total - cMoney(a).total : ctF.s === 'unpaid' ? (a, b) => cUnpaid(b) - cUnpaid(a) : (a, b) => dd(a) - dd(b));
  window._ctL = L;
  const urg = cnt.exp + cnt.soon;
  const K = (k, n, l, col) => `<button class="${ctF.t === k ? 'on' : ''}" onclick="ctF.t='${k}';contractsCenter('radar')"><b style="color:${col}">${n}</b><small>${l}</small></button>`;
  return `${urg ? `<button class="ct-alert" onclick="ctF.t='soon';contractsCenter('radar')"><span class="ct-pulse">🔔</span><div class="sp"><b>تنبيه: ${urg} عقود منتهية أو تقترب من الانتهاء!</b><small>(${cnt.exp} منتهي • ${cnt.soon} ينتهي خلال 60 يوماً) • اضغط للفرز</small></div><span class="gold">عرض ➔</span></button>` : ''}
    <div class="ct-kpi">${K('all', act.length, 'الكل', '#fff')}${K('expired', cnt.exp, 'منتهي', '#ef4444')}${K('soon', cnt.soon, 'قرب الانتهاء', '#f59e0b')}${K('safe', cnt.safe, 'ساري', '#34d399')}</div>
    <div class="ct-filter"><input class="tn-in" id="ctQ" placeholder="🔍 ابحث باسم المستأجر، الوحدة، أو رقم العقد / إيجار" value="${esc(ctQ)}" oninput="ctQ=this.value;clearTimeout(window._ctq);window._ctq=setTimeout(()=>{contractsCenter('radar');const e=$('#ctQ');e.focus();e.setSelectionRange(e.value.length,e.value.length)},350)">
      <div class="ct-sel"><select onchange="ctF.b=this.value;contractsCenter('radar')"><option value="all">كل العمائر</option>${S.buildings.map(b => `<option value="${b.id}" ${ctF.b === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
      <select onchange="ctF.k=this.value;contractsCenter('radar')"><option value="all">كل الأنواع</option>${Object.keys(CK).map(k => `<option value="${k}" ${ctF.k === k ? 'selected' : ''}>${CK[k].l.replace('إيجار ', '')}</option>`).join('')}</select>
      <select onchange="ctF.s=this.value;contractsCenter('radar')">${[['urgent', 'الأقرب انتهاءً'], ['far', 'الأبعد انتهاءً'], ['rent', 'الأعلى قيمة'], ['unpaid', 'الأكثر متأخرات']].map(([k, l]) => `<option value="${k}" ${ctF.s === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <button class="btn sec rp-open" onclick="RP.scope='current';reportPanel()">📊 تصدير الكشف — Excel / PDF / طباعة</button>
      <button class="tn-link" style="margin-top:6px" onclick="ctF.t=ctF.t==='archive'?'all':'archive';contractsCenter('radar')">${ctF.t === 'archive' ? '← العودة للعقود السارية' : '🗄 الأرشيف (المنتهية بإخلاء أو تقبيل أو تجديد)'}</button></div>
    ${L.map(c => { const m = cMeta(c), st = cState(c), un = cUnpaid(c), arch = !cActive(c);
      return `<div class="ct-card ${arch ? '' : m.bd}"><div class="ho-top" onclick="view(contractDoc,'${c.id}')"><div><b class="gold">${esc(unitLabel(unit(c.unitId)))}</b><div class="tn-mut">المستأجر: <b style="color:#fff">${esc(c.tenant)}</b> • ${CK[cKind(c)].l.replace('إيجار ', '')}${c.legacy ? ' • مُرحّل' : ''}${c.transferredFrom ? ' • تقبيل' : ''}</div></div><span class="ct-days ${arch ? '' : m.b}">${arch ? st[0] : m.l}</span></div>
        <div class="ct-strip"><span>ينتهي: <b>${fmtD(c.end)}</b></span><span>${c.ejarNo ? 'إيجار #' + esc(c.ejarNo) : 'عقد ' + esc(c.no)}</span><span class="${un ? 'warn' : 'ok'}">${payPlan(c).length ? (un ? 'متبقي: ' + money(un) : 'مسدد ✔') : ''}</span></div>
        ${!arch ? `<div class="ct-adv">💡 ${!(c.approved || c.signed || c.legacy) ? 'بانتظار توقيع المستأجر على العقد' : m.a}</div>` : ''}
        <div class="ct-acts"><button class="gold" onclick="view(contractDoc,'${c.id}')">📄 وثيقة العقد</button>${!arch&&typeof tnCanSee==='function'&&tnCanSee()?`<button onclick="view(tnAccess)">🔑 دخول المستأجر</button>`:''}${!arch&&typeof canPaySubmit==='function'&&canPaySubmit()?`<button onclick="view(colContract,'${c.id}')">💼 كشف الدفعات</button><button onclick="payForm('${c.id}')">➕ إضافة مبلغ سداد</button>`:''}${!arch ? `<button class="wa" onclick="ctRemind('${c.id}')">📲 تنبيه واتساب</button>${!c.renewedTo ? `<button onclick="ctRenew('${c.id}')">🔄 تجديد سنة</button>` : ''}` : ''}</div></div>`; }).join('') || '<div class="tn-mut center" style="padding:30px">لا توجد عقود مطابقة لخيارات الفرز الحالية.</div>'}`;
}
window.ctRemind = id => {
  const c = S.contracts.find(x => x.id === id), d = cDays(c), u = unitLabel(unit(c.unitId)), un = cUnpaid(c), np = nextPayOf(c);
  let msg = d != null && d < 0 ? `تنبيه من شركة منصور عبدالمحسن الرصيص العقارية: عزيزي ${c.tenant}، نفيدكم بانتهاء عقد الإيجار للوحدة (${u}) بتاريخ ${c.end}. نرجو التواصل للتجديد أو ترتيب موعد التسليم وحصر التلفيات.`
    : d != null && d <= 60 ? `تذكير من شركة منصور عبدالمحسن الرصيص العقارية: عزيزي ${c.tenant}، متبقي ${d} يوماً على انتهاء عقد الإيجار للوحدة (${u}) بتاريخ ${c.end}. نأمل إفادتنا برغبتكم في التجديد أو الإخلاء.`
    : np && !np.paid && !np.all ? `تذكير من شركة منصور عبدالمحسن الرصيص العقارية: عزيزي ${c.tenant}، موعد الدفعة القادمة لعقد الوحدة (${u}) بتاريخ ${np.date} بمبلغ ${np.amount} ريال.` : `السلام عليكم ${c.tenant}، معكم شركة منصور عبدالمحسن الرصيص العقارية بخصوص عقد الوحدة (${u}).`;
  if (un && !msg.includes('الدفعة القادمة')) msg += `\nالمبلغ المتبقي غير المسدد على العقد: ${Math.round(un)} ريال.`;
  const ph = '966' + String(c.phone || '').replace(/\D/g, '').replace(/^0/, '').slice(-9);
  location.href = `https://wa.me/${ph}?text=${encodeURIComponent(msg)}`;
};
window.ctRenew = id => {
  const c = S.contracts.find(x => x.id === id), m = cMoney(c), start = c.end ? addDaysS(c.end, 1) : todayStr();
  form('تجديد العقد لسنة — ' + esc(c.tenant), [{ k: 'rent', l: 'الإيجار السنوي الجديد (ريال)', v: m.rent, t: 'number' }, { k: 'cycle', l: 'دورية السداد', v: String(c.cycle || 2), opts: [1, 2, 4, 12].map(n => [String(n), CYC[n]]) }, { k: 'start', l: 'بداية العقد الجديد', v: start, t: 'date' }, { k: 'no', l: 'رقم العقد الجديد', v: ctNewNo() }], async o => {
    if (!(+o.rent > 0)) { toast('أدخل قيمة الإيجار'); return false; }
    if (S.contracts.some(x => x.no === o.no)) { toast('رقم العقد مستخدم'); return false; }
    const rent = +o.rent, vat = Math.round(rent * CK[cKind(c)].vat * 100) / 100;
    const n = { id: uid(), no: o.no, kind: cKind(c), unitId: c.unitId, tenant: c.tenant, idNo: c.idNo || '', phone: c.phone, ejarNo: '', rent, vat, total: rent + vat, deposit: +c.deposit || 0, cycle: +o.cycle || 1,
      start: o.start, end: addDaysS(addMonths(o.start, 12), -1), extra: Object.assign({}, c.extra || {}), terms: c.terms || CTERMS[cKind(c)], renewedFrom: c.id, paidInst: 0, signed: false, approved: false, received: true, issuedAt: Date.now(), issuedBy: ME.id };
    c.renewedTo = n.id; S.contracts.push(n); await save(); if (CLOUD) sync(true);
    toast('🔄 صدر عقد التجديد — أُرسل للمستأجر للتوقيع', 4500); setTimeout(() => view(contractDoc, n.id), 60);
  });
};

/* --- استيراد العقود السابقة من Excel (xlsx) أو CSV --- */
const IMP_COLS = ['العمارة', 'رقم الوحدة', 'النوع (شقة/محل/غرفة)', 'اسم المستأجر', 'رقم الهوية', 'الجوال', 'رقم عقد إيجار', 'تاريخ البداية', 'تاريخ النهاية', 'الإيجار السنوي', 'عدد الدفعات (1/2/4/12)', 'مبلغ التأمين', 'عدد الدفعات المسددة'];
window.ctTemplate = () => saveCsv('نموذج-استيراد-العقود.csv', [IMP_COLS, ['مجمع النسيم', '14', 'شقة', 'ناصر عبدالعزيز السبيعي', '1065432198', '0508877665', '20251234', '2026-03-01', '2027-02-28', '30000', '2', '2000', '1']]);
async function unzipEntry(buf, name) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf); let eocd = -1;
  for (let i = buf.byteLength - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true), td = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const meth = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), fl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const fn = td.decode(u8.subarray(p + 46, p + 46 + fl));
    if (fn === name) {
      const lfl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true), data = u8.subarray(lo + 30 + lfl + lxl, lo + 30 + lfl + lxl + csz);
      if (meth === 0) return td.decode(data);
      const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(ds).text();
    }
    p += 46 + fl + xl + cl;
  }
  return null;
}
async function readXlsx(file) {
  const buf = await file.arrayBuffer(), P = new DOMParser();
  const ss = await unzipEntry(buf, 'xl/sharedStrings.xml'), strs = ss ? [...P.parseFromString(ss, 'text/xml').getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sh = await unzipEntry(buf, 'xl/worksheets/sheet1.xml'); if (!sh) throw new Error('sheet');
  const rows = [];
  for (const r of P.parseFromString(sh, 'text/xml').getElementsByTagName('row')) {
    const row = [];
    for (const c of r.getElementsByTagName('c')) {
      const ref = c.getAttribute('r') || '', col = ref.replace(/\d+/g, '').split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('t')[0];
      row[col] = t === 's' ? strs[+(v && v.textContent)] : t === 'inlineStr' ? (is ? is.textContent : '') : v ? v.textContent : '';
    }
    rows.push(Array.from(row, x => x == null ? '' : String(x)));
  }
  return rows;
}
function parseCsv(txt) {
  const rows = []; let row = [], cur = '', q = false; txt = txt.replace(/^﻿/, '');
  for (let i = 0; i < txt.length; i++) { const ch = txt[i];
    if (q) { if (ch === '"' && txt[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const impDate = v => { v = String(v || '').trim(); if (/^\d{5}(\.\d+)?$/.test(v)) return new Date(Date.UTC(1899, 11, 30) + Math.round(+v) * 864e5).toISOString().slice(0, 10);
  let m = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return ''; };
window.ctImport = async inp => {
  const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
  let rows; try { rows = /\.xlsx$/i.test(f.name) ? await readXlsx(f) : parseCsv(await f.text()); } catch (e) { return toast('تعذّرت قراءة الملف — استخدم نموذج الاستيراد (xlsx أو csv)', 5000); }
  rows = rows.filter(r => r.some(x => String(x).trim()));
  if (rows.length && /عمار|مبنى|building/i.test(rows[0].join(' '))) rows.shift();
  const ok = [], bad = [], dig = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
  rows.forEach((r, i) => {
    const [bn, un, kind, tenant, idNo, phone, ejar, s0, e0, rent0, cyc0, dep0, paid0] = r.map(x => String(x || '').trim());
    const start = impDate(dig(s0)), end = impDate(dig(e0)), rent = +dig(rent0).replace(/[^\d.]/g, ''), cyc = [1, 2, 4, 12].includes(+dig(cyc0)) ? +dig(cyc0) : 2;
    const why = !bn || !un ? 'العمارة أو رقم الوحدة' : !tenant ? 'اسم المستأجر' : dig(phone).replace(/\D/g, '').length < 9 ? 'الجوال' : !start || !end ? 'التواريخ' : !(rent > 0) ? 'الإيجار' : '';
    if (why) return bad.push(`سطر ${i + 2}: ${why}`);
    const k = /محل|تجار/.test(kind) ? 'shop' : /غرف/.test(kind) ? 'room' : 'apartment';
    ok.push({ bn, un: dig(un), k, tenant, idNo: dig(idNo), phone: dig(phone).replace(/\D/g, ''), ejar: dig(ejar), start, end, rent, cyc, dep: +dig(dep0).replace(/[^\d.]/g, '') || 0, paid: Math.min(cyc, Math.max(0, parseInt(dig(paid0)) || 0)) });
  });
  if (!ok.length) return modal(`<h2 class="bad">لم يُستورد أي عقد</h2><p>${bad.slice(0, 10).map(esc).join('<br>') || 'الملف فارغ'}</p>`);
  let nb = 0, nu = 0;
  ok.forEach(x => {
    let b = S.buildings.find(b => b.name.trim() === x.bn); if (!b) { b = { id: uid(), name: x.bn, district: '', lat: null, lng: null, radius: 100 }; S.buildings.push(b); nb++; }
    let u = S.units.find(u => u.bId === b.id && String(u.no).trim() === x.un); if (!u) { u = { id: uid(), bId: b.id, no: x.un, type: CK[x.k].l.replace('إيجار ', ''), rent: x.rent, status: 'rented' }; S.units.push(u); nu++; } else u.status = 'rented';
    const vat = Math.round(x.rent * CK[x.k].vat * 100) / 100;
    S.contracts.push({ id: uid(), no: ctNewNo(), kind: x.k, unitId: u.id, tenant: x.tenant, idNo: x.idNo, phone: x.phone, ejarNo: x.ejar, rent: x.rent, vat, total: x.rent + vat, deposit: x.dep, cycle: x.cyc, start: x.start, end: x.end, extra: {}, terms: CTERMS[x.k],
      legacy: true, approved: true, signed: true, received: true, paidMap: Array.from({ length: x.cyc }, (_, i) => i < x.paid), issuedAt: Date.now(), issuedBy: ME.id, imported: true });
  });
  await save(); if (CLOUD) sync(true);
  ctTab = 'radar'; contractsCenter('radar');
  modal(`<h2>⚡ تم استيراد ${ok.length} عقد</h2><p>${nb ? `أُضيفت ${nb} عمارة جديدة (حدّد مواقعها من الإعدادات). ` : ''}${nu ? `أُضيفت ${nu} وحدة جديدة.` : ''}</p>${bad.length ? `<p class="bad">تم تجاهل ${bad.length} سطر:<br>${bad.slice(0, 8).map(esc).join('<br>')}</p>` : ''}<p class="muted">العقود المستوردة مُرحّلة وفعّالة، والمستأجر يدخل البوابة برقم العقد المولّد وجواله.</p>`);
};

/* ---------- استيراد شامل: العمائر + الوحدات + العقود + الأقساط من ملف Excel الموحد ---------- */
async function readXlsxSheets(file) {
  const buf = await file.arrayBuffer(), P = new DOMParser(), X = t => P.parseFromString(t, 'text/xml');
  const ss = await unzipEntry(buf, 'xl/sharedStrings.xml'), strs = ss ? [...X(ss).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wbx = X(await unzipEntry(buf, 'xl/workbook.xml')), rel = X(await unzipEntry(buf, 'xl/_rels/workbook.xml.rels') || '<r/>');
  const tgt = {}; [...rel.getElementsByTagName('Relationship')].forEach(r => tgt[r.getAttribute('Id')] = r.getAttribute('Target'));
  const out = {};
  for (const sh of wbx.getElementsByTagName('sheet')) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let path = (tgt[rid] || '').replace(/^\/?(xl\/)?/, 'xl/'); const xml = await unzipEntry(buf, path); if (!xml) continue;
    const rows = [];
    for (const r of X(xml).getElementsByTagName('row')) {
      const row = [];
      for (const c of r.getElementsByTagName('c')) {
        const ref = c.getAttribute('r') || '', col = ref.replace(/\d+/g, '').split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('t')[0];
        row[col] = t === 's' ? strs[+(v && v.textContent)] : t === 'inlineStr' ? (is ? is.textContent : '') : v ? v.textContent : '';
      }
      rows.push(Array.from(row, x => x == null ? '' : String(x).trim()));
    }
    out[sh.getAttribute('name').trim()] = rows;
  }
  return out;
}
let BULK = null;
window.bulkImport = async inp => {
  const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
  let W; try { W = await readXlsxSheets(f); } catch (e) { return toast('تعذّرت قراءة الملف — يجب أن يكون Excel (xlsx)', 5000); }
  const U = W['الوحدات والعقود'], I = W['الأقساط'] || [];
  if (!U) return toast('الملف لا يحتوي ورقة «الوحدات والعقود» — استخدم الملف الموحد', 5000);
  const hi = U.findIndex(r => r[0] === 'العمارة' && r[1] === 'الوحدة'); if (hi < 0) return toast('لم أجد صف العناوين (العمارة • الوحدة …)', 5000);
  const H = U[hi], col = n => H.findIndex(h => h.startsWith(n)), C = { b: col('العمارة'), u: col('الوحدة'), t: col('النوع'), st: col('الحالة'), tn: col('المستأجر'), no: col('رقم العقد'), ph: col('الجوال'), s: col('بداية'), e: col('نهاية'), v: col('قيمة العقد'), note: col('ملاحظة'), g: col('المحصل') };
  const ihi = I.findIndex(r => r[0] === 'العمارة'), inst = {};
  I.slice(ihi + 1).forEach(r => { if (!r[0]) return; const k = r[0] + '|' + r[1] + '|' + r[2]; (inst[k] = inst[k] || []).push({ date: impDate(r[3]), amount: +r[4] || 0, paid: +r[5] || 0 }); });
  const rows = U.slice(hi + 1).filter(r => r[C.b] && r[C.u]).map(r => ({ b: r[C.b], u: r[C.u], t: r[C.t], st: r[C.st], tn: r[C.tn], no: String(r[C.no] || '').replace(/\D/g, ''), ph: String(r[C.ph] || '').replace(/\D/g, ''), s: impDate(r[C.s]), e: impDate(r[C.e]), v: +r[C.v] || 0, note: r[C.note] || '', g: r[C.g] || '' }));
  const nb = new Set(rows.map(r => r.b).filter(n => !S.buildings.some(b => b.name.trim() === n))), bs = new Set(rows.map(r => r.b));
  let nu = 0, upd = 0, nc = 0, dup = 0;
  rows.forEach(r => {
    const b = S.buildings.find(b => b.name.trim() === r.b), ex = b && S.units.find(u => u.bId === b.id && String(u.no).trim() === r.u);
    ex ? upd++ : nu++;
    if (r.st === 'مؤجرة' && (r.tn || r.no)) ((r.no && S.contracts.some(c => c.ejarNo === r.no || c.no === r.no)) || (!r.no && ex && S.contracts.some(c => c.unitId === ex.id && cActive(c)))) ? dup++ : nc++;
  });
  BULK = { rows, inst };
  modal(`<h2>📥 مراجعة الاستيراد قبل الحفظ</h2><div class="card"><b>${esc(f.name)}</b><div class="muted">${rows.length} صف</div></div>
    <div class="ct-kpi" style="grid-template-columns:repeat(2,1fr)"><div><b>${bs.size}</b><small>عمارة (${nb.size} جديدة)</small></div><div><b>${nu}</b><small>وحدة جديدة${upd ? ` • ${upd} تُحدَّث` : ''}</small></div>
    <div><b>${nc}</b><small>عقد يُرحَّل</small></div><div><b>${dup}</b><small>عقد موجود مسبقاً (يُتجاهل)</small></div></div>
    <p class="muted">العقود تُرحَّل كعقود قائمة معتمدة، مع جدول الأقساط والمسدد منها. الوحدات الخالية تُسجَّل «شاغرة تحتاج مطابقة». مواقع العمائر تحددها لاحقاً من الخريطة.</p>
    <button class="btn" onclick="bulkApply()">✔ اعتماد الاستيراد</button>`);
};
// بلا جدول أقساط: الدفعات التي حلّ موعدها تُعتبر مسددة، إلا ما تذكره ملاحظة المستحق (مثل «7125 متأخر»)
function notePaid(start, cyc, rent, note) {
  const today = todayStr(), due = Array.from({ length: cyc }, (_, k) => start ? addMonths(start, Math.round(k * 12 / cyc)) <= today : false), past = due.filter(Boolean).length;
  const m = String(note || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/(\d[\d,]*(?:\.\d+)?)/), late = /متأخر|متاخر|مشكي|عليه/.test(note || '');
  let amt = m ? +m[1].replace(/,/g, '') : 0; if (/^\d{1,3}\.\d{3}$/.test(m ? m[1] : '')) amt = +m[1].replace('.', '');
  const unpaid = late && amt > 0 && rent > 0 ? Math.min(past, Math.ceil(amt / (rent / cyc) - 0.05)) : 0;
  return due.map((d, k) => d && k < past - unpaid);
}
const cycOf = n => n >= 10 ? 12 : n >= 3 ? 4 : n === 1 ? 1 : 2;
window.bulkApply = async () => {
  if (!BULK) return; const { rows, inst } = BULK; BULK = null; document.querySelectorAll('.modal').forEach(m => m.remove());
  let nb = 0, nu = 0, nc = 0;
  rows.forEach(r => {
    let b = S.buildings.find(b => b.name.trim() === r.b);
    if (!b) { b = { id: uid(), name: r.b, district: '', lat: null, lng: null, radius: 100, collector: r.g || '' }; S.buildings.push(b); nb++; }
    else if (r.g && !b.collector) b.collector = r.g;
    const rented = r.st === 'مؤجرة' && (r.tn || r.no), type = r.t || 'شقة';
    let u = S.units.find(u => u.bId === b.id && String(u.no).trim() === r.u);
    if (!u) { u = { id: uid(), bId: b.id, no: r.u, type, rent: r.v || 0, status: rented ? 'rented' : 'vacant_check' }; S.units.push(u); nu++; }
    else { u.status = rented ? 'rented' : (u.status === 'rented' ? 'vacant_check' : u.status); if (r.v) u.rent = r.v; }
    if (!rented || (r.no && S.contracts.some(c => c.ejarNo === r.no || c.no === r.no)) || (!r.no && S.contracts.some(c => c.unitId === u.id && cActive(c)))) return;
    const L = (inst[r.b + '|' + r.u + '|' + r.no] || []).filter(x => x.amount > 0).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const end = r.e || '', start = r.s || (end ? new Date(new Date(end).getTime() - 364 * 864e5).toISOString().slice(0, 10) : '');
    const kind = /محل|معرض/.test(type) ? 'shop' : /غرف/.test(type) ? 'room' : 'apartment', cyc = L.length ? cycOf(L.length) : 2, rent = r.v || L.reduce((t, x) => t + x.amount, 0);
    S.contracts.push({ id: uid(), no: r.no || ctNewNo(), ejarNo: r.no || '', kind, unitId: u.id, tenant: r.tn || '—', phone: r.ph ? '0' + r.ph.slice(-9) : '', rent, vat: 0, total: rent, deposit: 0, cycle: cyc,
      start, end, extra: {}, terms: CTERMS[kind], legacy: true, approved: true, signed: true, received: true, imported: true, note: r.note,
      ledger: L.length ? L : undefined, paidMap: L.length ? L.map(x => x.paid >= x.amount * 0.98) : notePaid(start, cyc, rent, r.note),
      paidUnknown: !L.length && !/\d/.test(r.note || '') || undefined,
      issuedAt: Date.now(), issuedBy: ME.id });
    nc++;
  });
  await save(); if (CLOUD) sync(true);
  openSettings('b');
  modal(`<h2>⚡ تم الاستيراد</h2><p>${nb} عمارة جديدة • ${nu} وحدة جديدة • ${nc} عقد مُرحّل</p><p class="muted">حدّد موقع كل عمارة من «تعديل» ← الخريطة حتى تعمل البصمة والرادار.</p>`);
};

/* ---------- وثيقة العقد (للإدارة والمستأجر) ---------- */
function contractPaper(c) {
  const u = unit(c.unitId) || {}, b = bld(u.bId), m = cMoney(c), P = payPlan(c), ex = c.extra || {}, st = cState(c), K = CK[cKind(c)];
  const exTxt = [ex.furn, ex.meter && 'عداد الكهرباء: ' + ex.meter, ex.activity && 'النشاط: ' + ex.activity, ex.area && 'المساحة: ' + ex.area + ' م²', +ex.grace ? 'فترة سماح للديكور: ' + ex.grace + ' يوماً' : '', ex.cap && 'الإشغال: ' + ex.cap, ex.bills && 'الخدمات: ' + ex.bills].filter(Boolean).join(' • ');
  const old = c.transferredFrom ? S.contracts.find(x => x.id === c.transferredFrom) : null;
  return `<div class="paper">
    <div class="pp-head"><div class="pp-co">${LOGO('pp-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>إدارة الأملاك والتأجير • الرياض</small></div></div>${c.ejarNo ? `<div class="pp-ej"><small>رقم عقد منصة إيجار</small><b>${esc(c.ejarNo)}</b></div>` : ''}</div>
    <div class="pp-title"><b>${c.transferredFrom ? 'اتفاقية تقبيل — ' : c.renewedFrom ? 'تجديد — ' : ''}${K.doc}${c.legacy ? ' (عقد قائم مُرحّل)' : ''}</b><small>رقم العقد ${esc(c.no)} • صدر ${fmtD(c.issuedAt ? new Date(c.issuedAt).toISOString().slice(0, 10) : c.start)}</small></div>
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
    <div class="pp-sign">${c.legacy ? `<div class="g">✔ عقد قائم مُرحّل إلى النظام — موقّع مسبقاً${c.ejarNo ? ' ومسجّل في منصة إيجار' : ''}</div>` : (c.approved || c.signed) ? `<div class="g">✔ وافق المستأجر على العقد ووقّعه إلكترونياً${c.approvedAt ? ' بتاريخ ' + fmtDT(c.approvedAt) : c.signedAt ? ' بتاريخ ' + fmtDT(c.signedAt) : ''}</div>${c.signature ? `<img data-ctph="${esc(c.signature)}" alt="توقيع المستأجر">` : ''}` : `<div style="color:#b45309">⏳ بانتظار موافقة المستأجر وتوقيعه إلكترونياً</div>`}</div>
    ${c.ejarNo ? '' : '<div class="pp-note">هذه الوثيقة صادرة من نظام الشركة. يُوثَّق العقد في منصة إيجار وفق الأنظمة.</div>'}
  </div>`;
}
function ctLoad() { document.querySelectorAll('img[data-ctph]').forEach(im => { photoGet(im.dataset.ctph).then(d => { if (d && im.isConnected) im.src = d; }); im.removeAttribute('data-ctph'); }); }
function contractDoc(id) {
  const c = S.contracts.find(x => x.id === id); if (!c) return contractsCenter('list');
  const P = payPlan(c), np = nextPayOf(c);
  $('#app').innerHTML = hdr('وثيقة العقد') + `<div class="wrap tn-x">${contractPaper(c)}
    ${P.length && !c.transferred && !c.vacated && np && !np.all ? `<button class="btn grn" onclick="ctPaid('${c.id}')">✔ تسجيل سداد الدفعة ${np.idx} من ${np.n} (${money(np.amount)})</button>` : ''}
    ${P.some(p => p.paid) ? `<button class="btn sec" onclick="ctUnpaid('${c.id}')">↶ التراجع عن آخر دفعة مسددة</button>` : ''}
    ${c.fileId ? `<button class="btn sec" onclick="ctOpenFile('${c.fileId}','عقد-${esc(c.no)}')">📎 نسخة العقد المرفقة</button>` : can('contracts') ? `<label class="btn sec" style="display:block;text-align:center">📎 إرفاق نسخة العقد (PDF أو صورة)<input type="file" accept="application/pdf,image/*" hidden onchange="ctAttachTo('${c.id}',this)"></label>` : ''}
    ${cActive(c) && !c.renewedTo && can('contracts') ? `<button class="btn sec" onclick="ctRenew('${c.id}')">🔄 تجديد العقد لسنة</button>` : ''}
    ${!(c.approved || c.signed) && can('contracts') ? `<button class="btn sec" onclick="ctShare('${c.id}')">📲 إرسال رابط الدخول للمستأجر (واتساب)</button>` : ''}
    ${can('contracts') ? `<button class="btn sec" onclick="editC('${c.id}')">✎ تعديل بيانات العقد</button>` : ''}
    <button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('عقد-${esc(c.no)}'):print()">${ic('pdf')} حفظ PDF / طباعة</button></div>`;
  ctLoad();
}
window.contractDoc = contractDoc;
window.ctPaid = async id => { const c = S.contracts.find(x => x.id === id), P = payPlan(c); c.paidMap = P.map(p => p.paid); const i = c.paidMap.indexOf(false); if (i < 0) return; c.paidMap[i] = true; await save(); toast('تم تسجيل السداد ✅'); contractDoc(id); };
window.ctUnpaid = async id => { const c = S.contracts.find(x => x.id === id), P = payPlan(c); c.paidMap = P.map(p => p.paid); const i = c.paidMap.lastIndexOf(true); if (i < 0) return; c.paidMap[i] = false; await save(); contractDoc(id); };
window.ctAttachTo = async (id, inp) => { await ctAttach(inp); const c = S.contracts.find(x => x.id === id); c.fileId = await ctStoreFile(); await save(); toast('أُرفقت نسخة العقد ✅'); contractDoc(id); };
window.ctShare = id => {
  const c = S.contracts.find(x => x.id === id), url = 'https://abdr5381-lang.github.io/alrusais-pro/';
  const txt = `السلام عليكم ${c.tenant}\nصدر عقد إيجار ${unitLabel(unit(c.unitId))} من شركة منصور عبدالمحسن الرصيص العقارية.\nللمراجعة والتوقيع الإلكتروني ادخل بوابة المستأجر:\n${url}\nرقم العقد: ${c.no}\nرقم الجوال: المسجل في العقد`;
  const ph = '966' + String(c.phone || '').replace(/\D/g, '').replace(/^0/, '').slice(-9);
  if (A && A.shareWhatsApp) A.shareWhatsApp(txt); else location.href = `https://wa.me/${ph}?text=${encodeURIComponent(txt)}`;
};
function ctHomeBtn() {
  if (!can('contracts')) return '';
  const w = S.contracts.filter(c => !(c.approved || c.signed || c.legacy) && cActive(c)).length;
  const late = S.contracts.filter(c => cActive(c) && (() => { const n = nextPayOf(c); return n && !n.paid && !n.all && n.date < todayStr(); })()).length;
  const urg = S.contracts.filter(c => cActive(c) && !c.renewedTo && cMeta(c).cat !== 'safe').length;
  return `<button class="act gold" style="grid-column:span 2;min-height:90px" onclick="ctTab='radar';view(contractsCenter)">${hexIc('lease', true)}<b>إدارة العقود والتنبيهات</b><small>${urg ? `🔔 ${urg} عقد منتهي أو ينتهي خلال 60 يوماً` : 'العقود والتنبيهات • إضافة / ترحيل • تقبيل'}${w ? ` • ${w} بانتظار التوقيع` : ''}${late ? ` • ⚠ ${late} دفعة متأخرة` : ''}</small></button>`;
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
