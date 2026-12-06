/* ================= بلاغات الصيانة: المحادثة والمرفقات وعرض السعر =================
   مشتركة بين المستأجر والإدارة والفني — تعتمد على دوال app.js العامة */

const TK_ST = { open: ['جديد', 'new'], progress: ['قيد التنفيذ', 'run'], quote: ['بانتظار موافقة السعر', 'quote'], arrived: ['الفني في الموقع', 'run'], closed: ['تم الإصلاح ✔', 'done'], cancelled: ['ملغي', 'cancel'] };
const TK_MT = { warranty: '🆕 عقد جديد', emergency: '🚨 طارئة', paid: '💳 مدفوعة' };
const tkSt = t => TK_ST[t.status] || TK_ST.open;
const tkMsgs = t => (t.messages && t.messages.length) ? t.messages : [{ id: 'first', by: t.from === 'tenant' ? 'tenant' : 'staff', name: t.from === 'tenant' ? 'المستأجر' : 'الإدارة', text: t.title, media: t.media || [], at: t.createdAt }];
const tkLast = t => { const L = tkMsgs(t); return (L[L.length - 1] || {}).at || t.createdAt; };
const tkMine = () => ME ? 'staff' : 'tenant';
async function tkSeenMap() { return (await kvGet('tkSeen')) || {}; }
function tkUnread(t, seen) { const L = tkMsgs(t), side = tkMine(); const n = seen[t.id] || 0; return L.slice(n).filter(m => m.by !== side).length; }

/* --- تجهيز المرفقات: ضغط الصور تلقائياً (يحل بطء وفشل رفع صور الكاميرا عالية الدقة) والفيديو حتى 15 ميجا --- */
async function tkPrepare(files, label) {
  const out = [];
  for (const f of Array.from(files || []).slice(0, 4)) {
    const vid = /^video\//.test(f.type);
    if (vid && f.size > 15 * 1024 * 1024) { toast('الفيديو كبير — الحد 15 ميجا (حوالي 20–30 ثانية)', 4000); continue; }
    let d = await new Promise(res => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => res(null); rd.readAsDataURL(f); });
    if (!d) continue;
    if (vid) d = d.replace(/^data:[^;]*/, m => /video\/(mp4|webm|quicktime|3gpp)/.test(m) ? m : 'data:video/mp4');
    else { d = await stampImage(d, [label, fmtDT(Date.now())]); if (!d) continue; }
    out.push({ data: d, type: vid ? 'video' : 'image' });
  }
  return out;
}
async function tkUploadAll(list) {
  const out = [];
  for (const m of list) {
    const id = await storePhoto({ data: m.data }, 'maintenance', 'ticket');
    if (CLOUD && navigator.onLine) {
      const r = await api('upPhoto', { id, data: m.data }).catch(() => null);
      if (r && r.ok) { pendingPhotos = pendingPhotos.filter(x => x !== id); await kvSet('pendingPhotos', pendingPhotos); }
      else { toast('تعذّر رفع أحد المرفقات — سيُعاد رفعه تلقائياً'); }
    }
    out.push({ id, type: m.type });
  }
  return out;
}
function tkPreview(list, onRemove) {
  return list.map((m, i) => `<div class="tk-pv">${m.type === 'video' ? `<video src="${m.data}" muted playsinline></video><span class="tk-vi">▶</span>` : `<img src="${m.data}">`}<button onclick="${onRemove}(${i})">×</button></div>`).join('');
}
function tkThumbs(media) {
  return (media || []).map(m => `<div class="tk-th" onclick="showMedia('${esc(m.id)}','${m.type}')">${m.type === 'video' ? '<span class="tk-vi">▶ فيديو</span>' : `<img data-tkph="${esc(m.id)}">`}</div>`).join('');
}
function tkLoadThumbs(root) { (root || document).querySelectorAll('img[data-tkph]').forEach(im => { photoGet(im.dataset.tkph).then(d => { if (d && im.isConnected) im.src = d; }); im.removeAttribute('data-tkph'); }); }

/* --- بطاقة البلاغ في القوائم --- */
function tkCard(t, seen, staff) {
  const st = tkSt(t), un = seen ? tkUnread(t, seen) : 0, n = tkMsgs(t).length;
  return `<div class="tk-card ${t.priority === 'urgent' && t.status !== 'closed' ? 'urgent' : ''}" onclick="openTicket('${t.id}')">
    <div class="sp"><div class="tk-k">${t.mtype ? TK_MT[t.mtype] + ' • ' : ''}${staff ? 'الزيارة: ' : ''}${esc(t.visit || fmtDT(t.createdAt))}</div>
    <div class="tk-t">${esc(t.title.length > 70 ? t.title.slice(0, 70) + '…' : t.title)}</div>
    <div class="tk-m">${t.rating ? '<span style="color:#d4af37">' + '★'.repeat(t.rating) + '</span> • ' : ''}${staff ? esc(unitLabel(unit(t.unitId))) + ' • الفني: ' + esc(t.techId ? user(t.techId).name : 'غير معيّن') : `💬 ${n} ${n === 1 ? 'رسالة' : 'رسائل'} • اضغط للرد أو إرفاق صور`}</div></div>
    <div class="tk-side"><span class="tk-st ${st[1]}">${st[0]}</span>${un ? `<span class="tk-un">${un} جديد</span>` : ''}</div></div>`;
}

/* --- نافذة البلاغ (محادثة + أدوات الإدارة) --- */
let tkOpen = null, tkReply = [], tkPoll = null;
window.openTicket = id => { tkOpen = id; tkReply = []; tkRender(true); clearInterval(tkPoll); tkPoll = setInterval(tkRefresh, 12000); };
async function tkRefresh() {
  if (!document.querySelector('.tk-ov')) { clearInterval(tkPoll); return; }
  const t0 = S.tickets.find(x => x.id === tkOpen), n0 = t0 ? tkMsgs(t0).length + t0.status : '';
  await sync(); const t1 = S.tickets.find(x => x.id === tkOpen);
  if (t1 && tkMsgs(t1).length + t1.status !== n0 && document.querySelector('.tk-ov')) tkRender(false);
}
window.tkClose = () => { clearInterval(tkPoll); document.querySelectorAll('.tk-ov').forEach(x => x.remove()); tkOpen = null; const top = stack[stack.length - 1]; if (top) top[0](...top[1]); };
async function tkRender(first) {
  const t = S.tickets.find(x => x.id === tkOpen); if (!t) return;
  const staff = !!ME, admin = staff && ME.role !== 'tech', st = tkSt(t), L = tkMsgs(t), side = tkMine();
  const techs = S.users.filter(u => u.role === 'tech' && !u.disabled);
  const draft = document.getElementById('tkTxt') ? document.getElementById('tkTxt').value : '';
  let ov = document.querySelector('.tk-ov');
  if (!ov) { ov = document.createElement('div'); ov.className = 'tk-ov'; ov.onclick = e => { if (e.target === ov) tkClose(); }; document.body.appendChild(ov); }
  const q = t.quote;
  ov.innerHTML = `<div class="tk-dr">
    <div class="tk-dh"><div class="sp"><div class="tk-dt">${esc(t.title.length > 40 ? t.title.slice(0, 40) + '…' : t.title)}${t.mtype ? ` <small>(${TK_MT[t.mtype]})</small>` : ''}</div><div class="tk-ds">${esc(unitLabel(unit(t.unitId)))}${t.visit ? ' • ' + esc(t.visit) : ''} • <span class="tk-st ${st[1]}">${st[0]}</span></div></div><button class="tn-ib" onclick="tkClose()">✕</button></div>
    ${admin ? `<div class="tk-ctl"><div class="tk-g2">
      <select id="tkS" onchange="tkSet({status:this.value})">${['open', 'progress', 'arrived', 'closed', 'cancelled'].map(k => `<option value="${k}" ${t.status === k ? 'selected' : ''}>الحالة: ${TK_ST[k][0]}</option>`).join('')}${t.status === 'quote' ? '<option value="quote" selected>بانتظار موافقة السعر</option>' : ''}</select>
      <select id="tkT" onchange="tkSet({techId:this.value})"><option value="">اختر الفني…</option>${techs.map(u => `<option value="${u.id}" ${t.techId === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>
      <div class="tk-g2" style="margin-top:8px"><input id="tkP" type="number" inputmode="decimal" placeholder="مبلغ عرض السعر (ر.س)"><button class="tn-sec" onclick="tkQuoteSend()">💰 إرسال عرض سعر</button></div></div>` : ''}
    ${q && q.status === 'pending' ? `<div class="tk-q"><b>عرض سعر: ${money(q.amount)}</b>${q.note ? `<div class="tn-mut">${esc(q.note)}</div>` : ''}${!staff ? `<div class="tk-g2" style="margin-top:8px"><button class="tn-gold sm" onclick="tkQuote('approve')">✔ موافق — ابدأوا</button><button class="tn-sec" onclick="tkQuote('reject')">✕ إلغاء الطلب</button></div>` : '<div class="tn-mut">بانتظار موافقة المستأجر</div>'}</div>` : q ? `<div class="tk-q ${q.status}">${q.status === 'approved' ? '✔ وافق المستأجر على' : '✕ رفض المستأجر'} عرض السعر: ${money(q.amount)}</div>` : ''}
    <div class="tk-body" id="tkBody">${L.map(m => m.sys ? `<div class="tk-sys">${esc(m.text)} · ${fmtDT(m.at)}</div>` : `<div class="tk-msg ${m.by === side ? 'me' : 'them'}"><div class="tk-bb"><div class="tk-nm">${esc(m.name || '')}</div>${m.text ? `<div>${esc(m.text).replace(/\n/g, '<br>')}</div>` : ''}${(m.media || []).length ? `<div class="tk-ths">${tkThumbs(m.media)}</div>` : ''}</div><div class="tk-tm">${fmtDT(m.at)}</div></div>`).join('')}${t.status === 'closed' ? `<div class="tk-rate"><b>${staff ? 'تقييم المستأجر' : 'قيّم جودة خدمة الصيانة'}</b><div class="tk-stars">${[1, 2, 3, 4, 5].map(n => `<button class="${(t.rating || 0) >= n ? 'lit' : ''}" ${staff ? 'disabled' : `onclick="tkRate(${n})"`}>★</button>`).join('')}</div><small>${t.rating ? (staff ? t.rating + '/5' : 'شكراً لتقييمك (' + t.rating + '/5)') : staff ? 'لم يقيّم بعد' : 'اختر عدد النجوم'}</small></div>` : ''}</div>
    <div class="tk-pvs" id="tkPv">${tkPreview(tkReply, 'tkRm')}</div>
    ${(t.status === 'closed' || t.status === 'cancelled') && !staff ? '<div class="tk-closed">أُغلق البلاغ — لطلب جديد ارفع بلاغاً آخر</div>' : `<div class="tk-rb">
      <label class="tn-ib" title="تصوير بالكاميرا">📸<input type="file" accept="image/*" capture="environment" hidden onchange="tkAdd(this)"></label>
      <label class="tn-ib" title="إرفاق صورة أو فيديو">📎<input type="file" accept="image/*,video/*" multiple hidden onchange="tkAdd(this)"></label>
      <input id="tkTxt" placeholder="${admin ? 'اكتب رداً أو تحديثاً…' : 'اكتب رسالة…'}" onkeydown="if(event.key==='Enter')tkSend()">
      <button class="tk-send" id="tkGo" onclick="tkSend()">➤</button></div>`}
  </div>`;
  const tx = document.getElementById('tkTxt'); if (tx) tx.value = draft;
  const b = document.getElementById('tkBody'); b.scrollTop = b.scrollHeight; tkLoadThumbs(ov);
  const seen = await tkSeenMap(); seen[t.id] = L.length; await kvSet('tkSeen', seen);
}
window.tkAdd = async inp => {
  const L = await tkPrepare(inp.files, `بلاغ صيانة — ${unitLabel(unit((S.tickets.find(x => x.id === tkOpen) || {}).unitId))}`); inp.value = '';
  tkReply = tkReply.concat(L).slice(0, 4); document.getElementById('tkPv').innerHTML = tkPreview(tkReply, 'tkRm');
};
window.tkRm = i => { tkReply.splice(i, 1); document.getElementById('tkPv').innerHTML = tkPreview(tkReply, 'tkRm'); };
async function tkAct(action, data) {
  if (!CLOUD) return toast('المحادثة تحتاج الاتصال بالخادم');
  if (!navigator.onLine) return toast('لا يوجد اتصال بالإنترنت');
  let r = await api(action, Object.assign({ id: tkOpen }, data)).catch(() => null);
  if (r && !r.ok && r.error === 'البلاغ غير موجود') { await sync(true); r = await api(action, Object.assign({ id: tkOpen }, data)).catch(() => null); } // بلاغ أُرسل للتو ولم يصل للخادم بعد
  if (!r || !r.ok) { toast((r && r.error) || 'تعذّر الإرسال'); return false; }
  await sync(true); tkRender(false); return true;
}
window.tkSend = async () => {
  const tx = document.getElementById('tkTxt'), text = tx.value.trim();
  if (!text && !tkReply.length) return;
  const b = document.getElementById('tkGo'); b.disabled = true; b.textContent = '…';
  try {
    const media = await tkUploadAll(tkReply);
    tx.value = ''; tkReply = [];
    if (!(await tkAct('ticketMsg', { text, media }))) { tx.value = text; }
  } finally { if (b.isConnected) { b.disabled = false; b.textContent = '➤'; } }
};
window.tkSet = d => tkAct('ticketUpdate', { data: d }).then(ok => { if (ok) toast('تم التحديث وإشعار المستأجر ✅'); });
window.tkQuoteSend = () => {
  const v = +document.getElementById('tkP').value; if (!(v > 0)) return toast('أدخل مبلغ عرض السعر');
  form('عرض سعر ' + money(v), [{ k: 'note', l: 'تفاصيل العرض (المواد، المدة…)', v: '' }], o => { tkAct('ticketUpdate', { data: { price: v, priceNote: o.note } }).then(ok => { if (ok) toast('أُرسل عرض السعر للمستأجر ✅'); }); });
};
window.tkRate = n => tkAct('ticketRate', { stars: n }).then(ok => { if (ok) toast('تم حفظ تقييمك ⭐'); });
window.tkQuote = d => tkAct('ticketQuote', { decision: d }).then(ok => { if (ok) toast(d === 'approve' ? 'تمت الموافقة — سيبدأ الفريق ✅' : 'تم إبلاغ الإدارة'); });

/* --- قائمة الإدارة مع الفلاتر --- */
let tkFilter = 'all';
async function tkAdminList() {
  const seen = await tkSeenMap(), F = { all: () => true, open: t => t.status !== 'closed' && t.status !== 'cancelled', emergency: t => t.mtype === 'emergency' || t.priority === 'urgent', paid: t => t.mtype === 'paid', warranty: t => t.mtype === 'warranty', quote: t => t.status === 'quote', closed: t => t.status === 'closed' || t.status === 'cancelled' };
  const L = S.tickets.filter(t => inScope((unit(t.unitId) || {}).bId)).filter(F[tkFilter] || F.all).sort((a, b) => (b.priority === 'urgent' && b.status !== 'closed') - (a.priority === 'urgent' && a.status !== 'closed') || tkLast(b) - tkLast(a));
  const el = document.getElementById('tkList'); if (!el) return;
  el.innerHTML = `<div class="tn-chips">${[['all', 'الكل'], ['open', 'المفتوحة'], ['emergency', 'طارئة 🚨'], ['paid', 'مدفوعة 💳'], ['warranty', 'عقد جديد 🆕'], ['quote', 'بانتظار السعر'], ['closed', 'المغلقة']].map(([k, l]) => `<button class="${tkFilter === k ? 'on' : ''}" onclick="tkFilter='${k}';tkAdminList()">${l}</button>`).join('')}</div>
    ${L.map(t => tkCard(t, seen, true)).join('') || '<p class="muted center">لا توجد بلاغات</p>'}`;
}
window.tkAdminList = tkAdminList;
