/* ================= التسليم والاستلام الذكي =================
   رادار العقود (جديدة / منتهية / بانتظار التوقيع) ← محضر تسليم أو إخلاء مع العدادات وحصر التلفيات
   مربوط بأسعار بنود العهدة في الإعدادات ← اعتماد المستأجر وتوقيعه إلكترونياً */

const HO_ST = { draft: ['مسودة', 'wait'], pending_sign: ['⏳ بانتظار توقيع المستأجر', 'wait'], disputed: ['⚠ اعتراض من المستأجر', 'out'], signed: ['✔ معتمد من المستأجر', 'done'] };
const hoOf = (cid, mode) => (S.handovers || []).filter(h => h.contractId === cid && h.mode === mode && !h.deleted).sort((a, b) => b.at - a.at)[0] || null;
const hoDays = d => Math.round((Date.parse(d) - Date.parse(todayStr())) / 864e5);
// مرجع عقد منصة إيجار: يظهر فقط عند إدخال رقم العقد المسجل في المنصة (لا يُدّعى توثيق غير موجود)
const EJ_IC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"/><path d="M9 11l2 2 4-4"/></svg>';
const ejNo = c => c && c.ejarNo ? String(c.ejarNo) : '';
const ejRef = c => ejNo(c) ? `عقد إيجار #${esc(ejNo(c))}` : `عقد ${esc(c.no || '')}`;
function ejStrip(c) {
  return ejNo(c) ? `<div class="ej-strip"><span class="ej-dot"></span><span>عقد مسجّل في منصة إيجار</span><b>#${esc(ejNo(c))}</b></div>` : '';
}
function ejBar(c, ref) {
  return `<div class="ej-bar"><div><span>العقد:</span> <b>${ejNo(c) ? '✔ مسجّل في إيجار #' + esc(ejNo(c)) : esc(c.no || '—')}</b></div><div><span>المرجع:</span> <b>${esc(ref)}</b></div></div>`;
}
const canHO = () => !!(ME && ME.role !== 'tech' && ME.role !== 'marketing' && can('handover'));
let hoTab = 'in';

function hoLists() {
  const C = S.contracts.filter(c => (c.start || c.end) && inScope((unit(c.unitId) || {}).bId));
  const inL = C.filter(c => c.start && !c.vacated && !c.transferred && !c.legacy && !c.renewedFrom && hoDays(c.start) <= 14 && hoDays(c.start) >= -45 && !hoOf(c.id, 'in')).map(c => {
    const d = hoDays(c.start); return { c, mode: 'in', alert: d > 0 ? `عقد جديد يبدأ بعد ${d} يوم • جهّز التسليم` : d === 0 ? 'عقد جديد يبدأ اليوم • جاهز للتسليم' : `بدأ العقد منذ ${-d} يوم • لم يُسلَّم بمحضر` };
  });
  const outL = C.filter(c => c.end && !c.vacated && !c.transferred && !c.renewedTo && hoDays(c.end) <= 7 && hoDays(c.end) >= -60 && !hoOf(c.id, 'out')).map(c => {
    const d = hoDays(c.end); return { c, mode: 'out', alert: d > 0 ? `ينتهي العقد خلال ${d} ${d === 1 ? 'يوم' : 'أيام'} • إشعار استباقي` : d === 0 ? 'انتهى العقد اليوم • مطلوب جرد إخلاء وحصر تلفيات' : `انتهى العقد منذ ${-d} يوم • مطلوب جرد إخلاء` };
  });
  const pend = (S.handovers || []).filter(h => !h.deleted && (h.status === 'pending_sign' || h.status === 'disputed' || (h.status === 'signed' && Date.now() - (h.signedAt || 0) < 30 * 864e5))).sort((a, b) => (a.status === 'disputed' ? -1 : 0) - (b.status === 'disputed' ? -1 : 0) || b.at - a.at);
  return { inL, outL, pend };
}
function hoHomeBtn() {
  if (!canHO()) return '';
  const L = hoLists(), n = L.inL.length + L.outL.length, d = L.pend.filter(h => h.status === 'disputed').length;
  return `<button class="act" style="grid-column:span 2;min-height:90px" onclick="view(handoverCenter)">${hexIc('field')}<b>التسليم والاستلام</b><small>${n ? `${n} وحدة بانتظار محضر` : 'لا توجد مهام معلقة'}${d ? ` · ⚠ ${d} اعتراض` : ''}</small></button>`;
}

function handoverCenter(tab) {
  if (!canHO()) return home();
  if (tab) hoTab = tab;
  const L = hoLists();
  const card = (o) => { const c = o.c, u = unit(c.unitId);
    return `<div class="ho-card" onclick="view(hoForm,'${c.id}','${o.mode}')"><div class="ho-top"><div><b>${esc(unitLabel(u))}</b><div class="tn-mut">المستأجر: ${esc(c.tenant)} • ${ejRef(c)}</div></div>
      <span class="ho-tag ${o.mode === 'in' ? 'in' : 'out'}">${o.mode === 'in' ? 'تسليم عقد جديد' : 'إخلاء وحصر تلفيات'}</span></div><div class="ho-alert">🔔 ${o.alert}</div></div>`; };
  const pcard = h => { const c = S.contracts.find(x => x.id === h.contractId) || {}, u = unit(h.unitId), st = HO_ST[h.status] || HO_ST.pending_sign;
    return `<div class="ho-card" onclick="view(hoView,'${h.id}')"><div class="ho-top"><div><b>${esc(unitLabel(u))}</b><div class="tn-mut">${h.mode === 'in' ? 'محضر تسليم' : 'محضر إخلاء'} • ${esc(c.tenant || '')} • ${ejRef(c)}</div></div><span class="ho-tag ${st[1]}">${st[0]}</span></div>
      <div class="ho-alert">${h.status === 'signed' ? `✔ وُقّع إلكترونياً ${fmtDT(h.signedAt)}${h.mode === 'out' ? ` • التلفيات: ${money(h.total)}` : ''}` : h.status === 'disputed' ? `⚠ ${esc((h.disputes || []).slice(-1)[0]?.note || '')}` : `أُرسل ${fmtDT(h.sentAt || h.at)}${h.mode === 'out' ? ` • التلفيات: ${money(h.total)}` : ''}`}</div></div>`; };
  const list = hoTab === 'in' ? L.inL.map(card) : hoTab === 'out' ? L.outL.map(card) : L.pend.map(pcard);
  const ejCount = S.contracts.filter(c => ejNo(c)).length;
  $('#app').innerHTML = hdr('التسليم والاستلام الذكي') + `${ejCount ? `<div class="ej-strip"><span class="ej-dot"></span><span>${ejCount} من ${S.contracts.length} عقداً مربوطة برقم عقد منصة إيجار</span><b>Ejar</b></div>` : ''}<div class="wrap tn-x">
    <div class="ho-head"><div>${LOGO('tn-logo')}</div><div class="sp"><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>إدارة العقود والتسليم والاستلام الموحد</small></div></div>
    <div class="ho-radar">
      <button class="${hoTab === 'in' ? 'on' : ''}" onclick="handoverCenter('in')"><b style="color:#10b981">${L.inL.length}</b><small>عقود إيجار جديدة</small></button>
      <button class="${hoTab === 'out' ? 'on' : ''}" onclick="handoverCenter('out')"><b style="color:#ef4444">${L.outL.length}</b><small>عقود منتهية (إخلاء)</small></button>
      <button class="${hoTab === 'pend' ? 'on' : ''}" onclick="handoverCenter('pend')"><b style="color:#f59e0b">${L.pend.filter(h => h.status !== 'signed').length}</b><small>بانتظار التوقيع</small></button></div>
    ${list.join('') || '<div class="tn-mut center" style="padding:30px">لا توجد مهام معلقة في هذا المسار حالياً ✔</div>'}
    <button class="btn sec" style="margin-top:10px" onclick="hoManual()">+ محضر يدوي لعقد آخر</button>
    <p class="tn-mut" style="margin-top:8px">أسعار التلفيات مأخوذة من الإعدادات ← بنود العهدة وأسعارها.</p></div>`;
}
window.handoverCenter = handoverCenter;
window.hoManual = () => {
  if (!S.contracts.length) return toast('لا توجد عقود');
  form('محضر جديد', [{ k: 'c', l: 'العقد', v: S.contracts[0].id, opts: S.contracts.map(c => [c.id, `${c.no} — ${c.tenant} — ${unitLabel(unit(c.unitId))}`]) }, { k: 'm', l: 'نوع المحضر', v: 'in', opts: [['in', 'تسليم (عقد جديد)'], ['out', 'إخلاء وحصر تلفيات']] }], o => { setTimeout(() => view(hoForm, o.c, o.m), 50); });
};

/* --- معالج المحضر (للموظف) --- */
let HO = null;
function hoForm(cid, mode) {
  const c = S.contracts.find(x => x.id === cid); if (!c) return handoverCenter();
  const prev = hoOf(cid, mode);
  if (prev && prev.status === 'signed') return hoView(prev.id);
  if (!HO || HO.contractId !== cid || HO.mode !== mode) {
    const base = prev ? JSON.parse(JSON.stringify(prev)) : { id: 'ho_' + uid(), contractId: cid, unitId: c.unitId, mode, elec: '', water: '', items: [] };
    const have = {}; (base.items || []).forEach(it => have[it.name] = it);
    base.items = S.custody.map(n => have[n] || { name: n, status: 'ok', qty: 1, price: +S.prices[n] || 0, photo: null }).concat((base.items || []).filter(it => !S.custody.includes(it.name)));
    HO = base; HO.thumbs = {};
  }
  const out = mode === 'out', tot = hoTotal();
  $('#app').innerHTML = hdr(out ? 'محضر إخلاء وحصر تلفيات' : 'محضر تسليم شقة (عقد جديد)') + `<div class="wrap tn-x" style="padding-bottom:150px">
    ${ejBar(c, unitLabel(unit(c.unitId)))}<div class="tn-mut" style="margin:8px 0 10px">المستأجر: ${esc(c.tenant)}</div>
    ${prev && prev.status === 'disputed' ? `<div class="ho-box" style="border-color:#ef4444"><b class="bad">⚠ اعتراض المستأجر:</b>${(prev.disputes || []).map(d => `<div class="tn-mut">${esc(d.note)} — ${fmtDT(d.at)}</div>`).join('')}<div class="tn-mut">عدّل المحضر ثم أعد إرساله.</div></div>` : ''}
    <div class="ho-box"><div class="ho-sec">1. توثيق العدادات لحظة المحضر</div><div class="tk-g2">
      ${[['elec', '⚡ عداد الكهرباء'], ['water', '💧 عداد المياه']].map(([k, l]) => `<div><input class="tn-in" style="margin-bottom:6px" type="number" inputmode="numeric" placeholder="قراءة ${l.slice(2)}" value="${esc(HO[k] || '')}" onchange="HO.${k}=this.value">
        <button class="ho-cam ${HO[k + 'Photo'] ? 'done' : ''}" onclick="hoShootMeter('${k}')">${HO[k + 'Photo'] ? '✅ تم التصوير — إعادة' : '📸 تصوير ' + l.slice(2)}</button></div>`).join('')}</div></div>
    <div class="ho-box"><div class="ho-sec" style="display:flex;justify-content:space-between"><span>2. فحص البنود ${out ? 'وحصر التلفيات' : 'وحالة التجهيزات'}</span><small class="tn-mut">${out ? 'مربوط بأسعار الإعدادات' : 'العيوب تُوثَّق دون تكلفة'}</small></div>
      ${HO.items.map((it, i) => { const bad = it.status !== 'ok'; return `<div class="ho-row ${bad ? 'bad' : ''}"><div class="ho-main"><div><b>${esc(it.name)}</b>${out ? ` <small class="gold">(${money(it.price)})</small>` : ''}</div>
        <div class="ho-pair"><button class="${!bad ? 'on ok' : ''}" onclick="hoSet(${i},'ok')">سليم ✔</button><button class="${it.status === 'bad' ? 'on bad' : ''}" onclick="hoSet(${i},'bad')">${out ? 'تالف ✕' : 'به عيب'}</button>${out ? `<button class="${it.status === 'missing' ? 'on bad' : ''}" onclick="hoSet(${i},'missing')">مفقود</button>` : ''}</div></div>
        ${bad ? `<div class="ho-dmg"><div>${out ? `العدد: <input type="number" min="1" max="50" value="${it.qty}" onchange="hoQty(${i},this.value)"> <b class="bad">= ${money(it.qty * it.price)}</b>` : `<input class="ho-note" placeholder="وصف العيب" value="${esc(it.note || '')}" onchange="HO.items[${i}].note=this.value">`}</div>
          <button class="ho-cam ${it.photo ? 'done' : ''}" onclick="hoShootItem(${i})">${it.photo ? '✅ تم تصوير ' + (it.status === 'missing' ? 'المكان' : 'التلف') : '📸 صورة ' + (out ? 'التلف' : 'العيب') + ' (إلزامي)'}</button></div>` : ''}</div>`; }).join('')}</div>
    <div class="ho-box"><div class="ho-sec">3. ملاحظات (اختياري)</div><textarea class="tn-in" rows="2" onchange="HO.note=this.value" placeholder="أي ملاحظة إضافية على حالة الشقة">${esc(HO.note || '')}</textarea></div>
  </div>
  <div class="ho-foot">${out ? `<div class="ho-tot"><span class="tn-mut">إجمالي التلفيات المحتسبة:</span><b class="gold" id="hoTot">${money(tot)}</b></div>${c.deposit ? `<div class="ho-tot" style="font-size:12px"><span class="tn-mut">التأمين ${money(c.deposit)} — ${tot > c.deposit ? 'مبلغ إضافي على المستأجر' : 'المتبقي للمستأجر'}:</span><b class="${tot > c.deposit ? 'bad' : ''}">${money(Math.abs((+c.deposit || 0) - tot))}</b></div>` : ''}` : ''}
    <button class="tn-gold" id="hoSend" onclick="hoSend()">إرسال المحضر للمستأجر للاعتماد الإلكتروني ➔</button></div>`;
  HO.items.forEach((it, i) => {});
}
window.hoForm = hoForm;
const hoTotal = () => HO && HO.mode === 'out' ? HO.items.reduce((t, it) => t + (it.status === 'ok' ? 0 : it.qty * it.price), 0) : 0;
window.hoSet = (i, st) => { HO.items[i].status = st; if (st === 'ok') HO.items[i].photo = null; hoForm(HO.contractId, HO.mode); };
window.hoQty = (i, v) => { HO.items[i].qty = Math.max(1, Math.min(50, parseInt(v) || 1)); hoForm(HO.contractId, HO.mode); };
async function hoShoot(title) { const u = unit(HO.unitId); return liveCamera(title, [`${unitLabel(u)} — ${title}`, `${HO.mode === 'out' ? 'محضر إخلاء' : 'محضر تسليم'} — ${ME.name}`]); }
window.hoShootMeter = async k => { const p = await hoShoot(k === 'elec' ? 'عداد الكهرباء' : 'عداد المياه'); if (!p) return; HO[k + 'Photo'] = await storePhoto(p, 'handover', 'meter-' + k); HO.gps = HO.gps || p.gps || null; hoForm(HO.contractId, HO.mode); };
window.hoShootItem = async i => { const it = HO.items[i]; const p = await hoShoot(`${it.name} — ${it.status === 'missing' ? 'مفقود' : 'تالف'}`); if (!p) return; it.photo = await storePhoto(p, 'handover', 'item'); HO.gps = HO.gps || p.gps || null; hoForm(HO.contractId, HO.mode); };
window.hoSend = async () => {
  if (!HO.elec || !HO.water) return toast('أدخل قراءتي عداد الكهرباء والمياه');
  if (!HO.elecPhoto || !HO.waterPhoto) return toast('صوّر العدادين أولاً');
  const miss = HO.items.filter(it => it.status !== 'ok' && !it.photo);
  if (miss.length) return toast(`⚠️ صوّر البنود: ${miss.map(x => x.name).join('، ')}`, 4500);
  if (!CLOUD || !navigator.onLine) return toast('إرسال المحضر يحتاج اتصالاً بالإنترنت');
  const b = $('#hoSend'); b.disabled = true; b.textContent = 'جاري رفع الصور والإرسال…';
  try {
    await sync(true); // يرفع الصور أولاً
    const rec = { id: HO.id, contractId: HO.contractId, mode: HO.mode, elec: HO.elec, water: HO.water, elecPhoto: HO.elecPhoto, waterPhoto: HO.waterPhoto, items: HO.items.map(({ name, status, qty, price, photo, note }) => ({ name, status, qty, price, photo, note })), note: HO.note || '', gps: HO.gps || null, status: 'pending_sign' };
    const r = await api('push', { records: [{ type: 'handovers', id: rec.id, data: rec }] });
    if (!r || !r.ok || (r.rejected || []).length) return toast((r && (r.reasons || [])[0]) || 'تعذّر الإرسال');
    await sync(true); const id = HO.id; HO = null;
    toast('تم إرسال المحضر للمستأجر للاعتماد الإلكتروني 🚀', 4000);
    stack.pop(); view(hoView, id);
  } finally { if (b.isConnected) { b.disabled = false; b.textContent = 'إرسال المحضر للمستأجر للاعتماد الإلكتروني ➔'; } }
};

/* --- عرض المحضر (للموظف وللمستأجر) --- */
function hoBody(h) {
  const c = S.contracts.find(x => x.id === h.contractId) || {}, bad = (h.items || []).filter(i => i.status !== 'ok'), out = h.mode === 'out';
  const ph = id => id ? `<img class="ho-ph" data-hoph="${esc(id)}" onclick="showPhoto('${esc(id)}')">` : '';
  return `<div class="ho-box"><div class="ho-sec">قراءات العدادات الموثقة</div><div class="tk-g2">
      <div>⚡ الكهرباء: <b>${esc(h.elec || '—')}</b>${ph(h.elecPhoto)}</div><div>💧 المياه: <b>${esc(h.water || '—')}</b>${ph(h.waterPhoto)}</div></div></div>
    <div class="ho-box"><div class="ho-sec">${out ? 'تفاصيل حصر التلفيات (وفق لائحة الأسعار المعتمدة)' : 'حالة تجهيزات الوحدة عند الاستلام'}</div>
      ${bad.length ? bad.map(d => `<div class="ho-li"><div class="sp"><span>❌ ${esc(d.name)} — ${d.status === 'missing' ? 'مفقود' : out ? 'تالف' : 'به عيب'}${out ? ` (العدد: ${d.qty})` : ''}</span>${d.note ? `<div class="tn-mut">${esc(d.note)}</div>` : ''}<small class="ok">[موثق بالصورة]</small></div>${ph(d.photo)}${out ? `<b class="bad">${money(d.qty * d.price)}</b>` : ''}</div>`).join('')
        : `<div class="ok">✔ تم فحص ${(h.items || []).length} بنداً وجميعها بحالة سليمة.</div>`}
      ${bad.length ? `<div class="tn-mut" style="margin-top:8px">بقية البنود (${(h.items || []).length - bad.length}) سليمة.</div>` : ''}
      ${out ? `<div class="ho-li" style="border:none;font-size:15px"><b class="sp">الإجمالي المستحق:</b><b class="gold">${money(h.total)}</b></div>${h.deposit ? `<div class="ho-li" style="border:none"><span class="sp tn-mut">التأمين ${money(h.deposit)} — ${h.total > h.deposit ? 'مبلغ إضافي مستحق على المستأجر' : 'المتبقي للمستأجر بعد الخصم'}</span><b class="${h.total > h.deposit ? 'bad' : ''}">${money(Math.abs(h.deposit - h.total))}</b></div>` : ''}` : ''}</div>
    ${h.note ? `<div class="ho-box"><div class="ho-sec">ملاحظات</div>${esc(h.note)}</div>` : ''}
    ${(h.disputes || []).length ? `<div class="ho-box" style="border-color:#ef4444"><div class="ho-sec bad">اعتراضات المستأجر</div>${h.disputes.map(d => `<div>${esc(d.note)} <small class="tn-mut">${fmtDT(d.at)}</small></div>`).join('')}</div>` : ''}
    ${h.status === 'signed' ? `<div class="ho-signed">✔ تم التوقيع والاعتماد الإلكتروني بتاريخ ${fmtDT(h.signedAt)}${h.signature ? `<img data-hoph="${esc(h.signature)}" style="display:block;margin:8px auto 0;max-height:70px;background:#fff;border-radius:8px">` : ''}</div>` : ''}`;
}
function hoLoad() { document.querySelectorAll('img[data-hoph]').forEach(im => { photoGet(im.dataset.hoph).then(d => { if (d && im.isConnected) im.src = d; }); im.removeAttribute('data-hoph'); }); }
function hoView(id) {
  const h = (S.handovers || []).find(x => x.id === id); if (!h) return handoverCenter();
  const c = S.contracts.find(x => x.id === h.contractId) || {}, st = HO_ST[h.status] || HO_ST.pending_sign;
  $('#app').innerHTML = hdr(h.mode === 'in' ? 'محضر استلام وحدة سكنية' : 'محضر إخلاء وحصر تلفيات') + `<div class="wrap tn-x" id="hoPrint">
    ${docHead(h.mode === 'in' ? 'محضر استلام وحدة سكنية' : 'محضر إخلاء وحصر تلفيات', fmtD(h.at), c.ejarNo)}
    <div class="ho-top" style="margin-bottom:10px"><div><b>${esc(unitLabel(unit(h.unitId)))}</b><div class="tn-mut">المستأجر: ${esc(c.tenant || '')} • ${ejRef(c)}<br>أعدّه: ${esc(user(h.by).name || '')} • ${fmtDT(h.at)}</div></div><span class="ho-tag ${st[1]}">${st[0]}</span></div>
    ${hoBody(h)}
    ${h.status !== 'signed' ? `<button class="btn sec" onclick="HO=null;view(hoForm,'${h.contractId}','${h.mode}')">✎ تعديل المحضر وإعادة الإرسال</button>` : ''}
    <button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('محضر-${esc(c.no || '')}'):print()">${ic('pdf')} حفظ PDF / طباعة</button></div>`;
  hoLoad();
}
window.hoView = hoView;

/* --- المستأجر: مراجعة المحضر والتوقيع أو الاعتراض --- */
function hoTenantPending(c) { return (S.handovers || []).filter(h => h.contractId === c.id && h.status === 'pending_sign'); }
function hoTenantBanner(c) {
  const P = hoTenantPending(c);
  return P.map(h => `<button class="ho-banner" onclick="hoTenant('${h.id}')"><b>📋 ${h.mode === 'in' ? 'محضر استلام الشقة' : 'محضر الإخلاء وحصر التلفيات'} بانتظار توقيعك</b><small>${h.mode === 'out' ? `التلفيات المحتسبة: ${money(h.total)} • ` : ''}اضغط للمراجعة والتوقيع</small></button>`).join('');
}
function hoTenantList(c) {
  const L = (S.handovers || []).filter(h => h.contractId === c.id && h.status !== 'draft').sort((a, b) => b.at - a.at);
  if (!L.length) return '';
  return `<section class="tn-card"><div class="tn-title"><span>محاضر الاستلام والإخلاء</span></div>${L.map(h => { const st = h.status === 'signed' ? ['✔ موقع ومعتمد', 'done'] : h.status === 'disputed' ? ['تم الاعتراض', 'out'] : ['بانتظار توقيعك', 'wait'];
    return `<div class="ho-card" onclick="hoTenant('${h.id}')"><div class="ho-top"><div><b>${h.mode === 'in' ? 'محضر استلام وحدة' : 'محضر إخلاء وحصر تلفيات'}</b><div class="tn-mut">${fmtDT(h.sentAt || h.at)}</div></div><span class="ho-tag ${st[1]}">${st[0]}</span></div>${h.mode === 'out' ? `<div class="ho-alert">إجمالي التلفيات: ${money(h.total)}</div>` : ''}</div>`; }).join('')}</section>`;
}
window.hoTenant = id => {
  const h = (S.handovers || []).find(x => x.id === id); if (!h) return;
  const can = h.status === 'pending_sign';
  let ov = document.createElement('div'); ov.className = 'tk-ov'; ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.innerHTML = `<div class="tk-dr tn-x"><div class="tk-dh"><div class="sp"><div class="tk-dt">${h.mode === 'in' ? 'محضر استلام وحدة سكنية' : 'محضر إخلاء وحصر تلفيات'}</div><div class="tk-ds">${esc(unitLabel(unit(h.unitId)))}</div></div><button class="tn-ib" onclick="this.closest('.tk-ov').remove()">✕</button></div>
    <div class="tk-body">${ejBar(S.contracts.find(x => x.id === h.contractId) || {}, unitLabel(unit(h.unitId)))}<div style="height:10px"></div>${hoBody(h)}${h.status === 'disputed' ? '<div class="tn-mut center">أُرسل اعتراضك للإدارة — ستصلك نسخة معدّلة للتوقيع.</div>' : ''}</div>
    ${can ? `<div class="ho-foot" style="position:static"><label class="tn-check"><input type="checkbox" id="hoAg"><span>أقر بصحة ما ورد في المحضر${h.mode === 'out' ? ` وأوافق على مبلغ التلفيات ${money(h.total)}` : ' وباستلام الوحدة بالحالة الموضحة'}</span></label>
      <canvas class="sig" id="sig" style="height:110px"></canvas><div class="tk-g2"><button class="tn-sec" onclick="sigClear()">مسح التوقيع</button><button class="tn-sec" onclick="hoDispute('${h.id}')">اعتراض على المحضر</button></div>
      <button class="tn-gold" id="hoSg" style="margin-top:8px" onclick="hoSign('${h.id}')">✍️ تأكيد الموافقة والتوقيع الإلكتروني النهائي</button></div>` : ''}</div>`;
  document.body.appendChild(ov); hoLoad(); const cv = ov.querySelector('#sig'); if (cv) sigInit(cv);
};
window.hoSign = async id => {
  if (!$('#hoAg').checked) return toast('أكّد الإقرار بصحة المحضر أولاً');
  if (!sigDirty) return toast('وقّع داخل المربع أولاً');
  if (!navigator.onLine) return toast('التوقيع يحتاج اتصالاً بالإنترنت');
  const b = $('#hoSg'); b.disabled = true; b.textContent = 'جاري التوقيع…';
  try {
    const sid = await tnUpload($('#sig').toDataURL('image/png'));
    const r = await api('handoverSign', { id, agree: true, signature: sid }).catch(() => null);
    if (!r || !r.ok) return toast((r && r.error) || 'تعذّر التوقيع');
    await sync(true); document.querySelectorAll('.tk-ov').forEach(x => x.remove());
    toast('✔ تم التوقيع الإلكتروني وإرسال إشعار للإدارة', 4000); tenantHome();
  } finally { if (b.isConnected) { b.disabled = false; b.textContent = '✍️ تأكيد الموافقة والتوقيع الإلكتروني النهائي'; } }
};
window.hoDispute = id => {
  const m = modal(`<h2>اعتراض على المحضر</h2><textarea id="hoDn" class="tn-in" rows="4" placeholder="اكتب سبب الاعتراض بالتفصيل (مثال: المكيف كان معطلاً عند الاستلام)…"></textarea><button class="btn" id="hoDg">إرسال الاعتراض</button>`);
  m.querySelector('#hoDg').onclick = async () => {
    const note = m.querySelector('#hoDn').value.trim(); if (!note) return toast('اكتب سبب الاعتراض');
    const r = await api('handoverDispute', { id, note }).catch(() => null);
    if (!r || !r.ok) return toast((r && r.error) || 'تعذّر الإرسال');
    await sync(true); m.remove(); document.querySelectorAll('.tk-ov').forEach(x => x.remove()); toast('أُرسل اعتراضك للإدارة'); tenantHome();
  };
};
