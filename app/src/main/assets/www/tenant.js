/* ================= بوابة المستأجر (التصميم الجديد) =================
   يعتمد على دوال app.js العامة (S, TENANT, api, save, photoGet ...) */

const TN_MT = {
  warranty: { ic: '🆕', l: 'صيانة عقد جديد', sub: 'ضمان استلام', hint: 'مشمولة بضمان الاستلام — مجانية خلال أول 14 يوماً من بداية العقد.' },
  emergency: { ic: '🚨', l: 'صيانة طارئة', sub: 'أولوية قصوى 24/7', hint: 'للحالات العاجلة: تسريب مياه، انقطاع كهرباء، تعطل التكييف. يُبلَّغ فريق الصيانة فوراً.' },
  paid: { ic: '💳', l: 'صيانة مدفوعة', sub: 'حسب التسعيرة', hint: 'للطلبات الإضافية أو الناتجة عن الاستخدام — تصلك التسعيرة للموافقة قبل التنفيذ.' }
};
const TN_IC = {
  sync: '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
  wrench: '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  img: '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  doc: '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15l2 2 4-4"/></svg>',
  cam: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  bolt: '<svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>'
};
const TN_VISIT = ['في أقرب وقت ممكن', 'صباحاً (9 ص – 12 م)', 'ظهراً (12 م – 4 م)', 'مساءً (4 م – 9 م)'];
const TN_ST = t => t.status === 'closed' ? ['تم الإنجاز ✓', 'ok'] : t.status === 'arrived' ? ['قيد التنفيذ', 'run'] : t.techId ? ['تم تعيين فني', 'run'] : ['قيد المراجعة', ''];
let tnTab = 'maint', tnType = null, tnMedia = [], tnTag = 'all', tnPhotos = [], tnAll = false;

const tnContract = () => S.contracts.find(x => x.id === TENANT.id) || TENANT;
const tnApproved = c => !!(c.approved || c.signed);
const tnReceived = c => !!(c.received || c.signed);
const tnWarrantyOk = c => { const st = Date.parse(c.start || ''); return !!st && Date.now() - st <= 14 * 864e5 && Date.now() >= st - 30 * 864e5; };
const tnTickets = c => S.tickets.filter(t => t.unitId === c.unitId && t.from === 'tenant').sort((a, b) => b.createdAt - a.createdAt);

async function tnSeen() { return (await kvGet('tnSeen')) || {}; }
async function tenantHome() {
  const c = tnContract(); TENANT = c;
  const u = unit(c.unitId), ph = (u && (u.approvedPhotos || u.beforePhotos)) || [];
  tnPhotos = ph.map((id, k) => ({ id, tag: STEPS[k] || 'صورة' })).filter(x => x.id);
  if (!tnType) tnType = tnWarrantyOk(c) ? 'warranty' : 'paid';
  const seen = await tnSeen(), ts = await tkSeenMap(), T = tnTickets(c), unread = T.filter(t => t.status !== 'open' || t.techId).filter(t => seen[t.id] !== (t.status + (t.techId ? 1 : 0))).length + T.reduce((n, t) => n + tkUnread(t, ts), 0);
  const tags = [...new Set(tnPhotos.map(x => x.tag))];
  const appr = tnApproved(c), recv = tnReceived(c), notes = c.receiptNotes || [];
  const mtCard = k => { const m = TN_MT[k], dis = k === 'warranty' && !tnWarrantyOk(c);
    return `<button class="tn-opt ${tnType === k ? 'on' : ''} ${dis ? 'dis' : ''}" onclick="tnPick('${k}')" ${dis ? 'aria-disabled="true"' : ''}><span class="i">${m.ic}</span><b>${m.l}</b><small>${dis ? 'انتهت فترة الضمان' : m.sub}</small></button>`; };
  const last = T[0];
  const tItem = t => { const s = TN_ST(t); return `<div class="tn-tk"><div class="sp"><b>${esc(t.title.length > 60 ? t.title.slice(0, 60) + '…' : t.title)}</b><small>${t.mtype ? TN_MT[t.mtype].l + ' • ' : ''}${fmtDT(t.createdAt)}${t.visit ? ' • ' + esc(t.visit) : ''}</small></div><span class="tn-tag ${s[1]}">${s[0]}</span></div>`; };

  const D = 864e5, now = Date.now(), cs = Date.parse(c.start || ''), ce = Date.parse(c.end || '');
  const left = ce ? Math.ceil((ce - now) / D) : null;
  const cState = !ce ? '—' : cs && now < cs ? `يبدأ بعد ${Math.ceil((cs - now) / D)} يوماً` : left < 0 ? 'منتهي' : `نشط • متبقي ${left} يوماً`;
  const np = nextPayOf(c), pay = !np ? '<span class="tn-mut">لم تُحدد بعد</span>' : np.all ? '<span class="ok">جميع الدفعات مسددة ✔</span>' : `${fmtD(np.date)} ${np.paid ? '<span class="ok">(مسدد ✔)</span>' : Date.parse(np.date) < now - 864e5 ? '<span class="bad">(متأخرة)</span>' : '(غير مسددة)'}${np.amount ? `<br><small style="display:inline;color:var(--mt)">${money(np.amount)} • دفعة ${np.idx}/${np.n}</small>` : ''}`;
  const TB = (k, icon, l) => `<button class="${tnTab === k ? 'on' : ''}" onclick="tnTabGo('${k}')">${icon}${l}</button>`;
  $('#app').innerHTML = `${ejStrip(c)}<div class="tn">
  <header class="tn-hdr">
    <div class="tn-brand">${LOGO('tn-logo')}<div><div class="tn-unit">${esc(unitLabel(u).replace(' — ', ' – '))}</div><div class="tn-who">${esc(c.tenant)} • مستأجر</div></div></div>
    <div class="tn-acts"><button class="tn-ib" id="tnSync" onclick="tnSyncNow()" aria-label="مزامنة">${TN_IC.sync}</button><button class="tn-ib" onclick="tnNotifs()" aria-label="الإشعارات">${ic('bell')}${unread ? `<span class="tn-dot">${unread}</span>` : ''}</button><button class="tn-ib" onclick="langSheet()" aria-label="اللغة">🌐</button><button class="tn-ib" onclick="logout()" aria-label="تسجيل الخروج">${ic('logout')}</button></div>
  </header>

  <div class="tn-sum"><div><small>حالة العقد (${ejNo(c) ? 'إيجار #' + esc(ejNo(c)) : '#' + esc(c.no)})</small><strong class="${left != null && left < 0 ? 'bad' : 'gold'}">${cState}</strong></div><div><small>الدفعة القادمة</small><strong>${pay}</strong></div></div>

  ${hoTenantBanner(c)}
  <nav class="tn-tabs">${TB('maint', TN_IC.wrench, 'الصيانة')}${TB('inv', TN_IC.img, 'صور الجرد')}${TB('contract', TN_IC.doc, 'العقد')}</nav>
  <button class="tg-open" onclick="view(tourView)">🎬 شرح الاستخدام بالصوت — خطوة بخطوة</button>

  <div class="tn-view" id="tv-maint" ${tnTab === 'maint' ? '' : 'hidden'}>
  <section class="tn-card">
    <div class="tn-title"><span>رفع طلب صيانة</span></div>
    <div class="tn-grid">${['warranty', 'emergency', 'paid'].map(mtCard).join('')}</div>
    <div class="tn-hint" id="tnHint">${TN_MT[tnType].hint}</div>
    <textarea id="tnDesc" rows="3" class="tn-in" placeholder="اكتب وصف العطل ومكانه…"></textarea>
    <select id="tnVisit" class="tn-in">${TN_VISIT.map((v, i) => `<option value="${v}" ${tnType === 'emergency' ? (i === 0 ? 'selected' : '') : (i === 1 ? 'selected' : '')}>الزيارة: ${v}</option>`).join('')}</select>
    <div class="tn-media"><label class="tn-mb">${TN_IC.cam} تصوير بالكاميرا<input type="file" accept="image/*" capture="environment" hidden onchange="tnFile(this)"></label><label class="tn-mb">${TN_IC.img} الاستوديو / فيديو<input type="file" id="tnFile" accept="image/*,video/*" multiple hidden onchange="tnFile(this)"></label></div>
    <div class="tk-pvs" id="tnPv">${tkPreview(tnMedia, 'tnRm')}</div>
    <button class="tn-gold" id="tnSend" onclick="tnSubmit()">${TN_IC.bolt} إرسال البلاغ فوراً</button>
  </section>
  <section class="tn-card">
    <div class="tn-title"><span>بلاغاتي والردود</span><small>اضغط للرد أو التقييم</small></div>
    ${T.length ? (tnAll ? T : T.slice(0, 4)).map(t => tkCard(t, ts, false)).join('') + (T.length > 4 ? `<button class="tn-link" style="width:100%;padding:6px" onclick="tnAll=!tnAll;tenantHome()">${tnAll ? 'إخفاء القديمة' : 'عرض الكل (' + T.length + ')'}</button>` : '') : '<p class="tn-mut">لا توجد بلاغات بعد</p>'}
  </section>
  </div>

  <div class="tn-view" id="tv-inv" ${tnTab === 'inv' ? '' : 'hidden'}>
  <section class="tn-card">
    <div class="tn-title"><span>صور الشقة المعتمدة لحظة الجرد</span><small class="${recv ? 'ok' : 'gold'}">${recv ? '✔ معتمد' : 'بانتظار الاعتماد'}</small></div>
    ${tnPhotos.length ? `${tags.length > 1 ? `<div class="tn-chips"><button class="${tnTag === 'all' ? 'on' : ''}" onclick="tnFilter('all')">الكل</button>${tags.map(t => `<button class="${tnTag === t ? 'on' : ''}" onclick="tnFilter('${esc(t)}')">${esc(t)}</button>`).join('')}</div>` : ''}
    <div class="tn-igrid">${tnPhotos.map((x, i) => (tnTag === 'all' || tnTag === x.tag) ? `<div class="tn-ph" onclick="tnZoom(${i})"><img data-ph="${esc(x.id)}" alt="${esc(x.tag)}" loading="lazy"><span>${esc(x.tag)}</span></div>` : '').join('')}</div>` : '<p class="tn-mut" style="margin-bottom:10px">لم تُعتمد صور الجرد بعد — ستظهر هنا فور اعتمادها من الإدارة.</p>'}
    ${recv ? `<div class="tn-okline">تم اعتماد صور الجرد واستلام الشقة${c.receivedAt ? ' بتاريخ ' + fmtDT(c.receivedAt) : c.signedAt ? ' بتاريخ ' + fmtDT(c.signedAt) : ''}.</div>` : ''}
    <div class="tn-dual">${!recv && tnPhotos.length ? `<button class="tn-gold sm" onclick="tnReceive()">✔ اعتماد الصور واستلام الشقة</button>` : ''}<button class="tn-sec" onclick="tnNote()">رفع ملاحظة استلام</button></div>
    ${notes.length ? `<div class="tn-notes">${notes.map(n => `<div>📝 ${esc(n.text)} <small>${fmtDT(n.at)}${n.photo ? ' · 📎' : ''}</small></div>`).join('')}</div>` : ''}
  </section>
  </div>

  <div class="tn-view" id="tv-contract" ${tnTab === 'contract' ? '' : 'hidden'}>
  <section class="tn-card">
    <div class="tn-row"><div><div class="tn-cno">عقد الإيجار #${esc(c.no)}</div><div class="tn-mut">من ${fmtD(c.start)} إلى ${fmtD(c.end)}</div></div>
      <span class="tn-badge ${appr ? 'ok' : ''}">${appr ? '✔ موقّع ومعتمد' : 'بانتظار التوقيع'}</span></div>
    <div class="tn-terms" style="margin-top:12px">• <b>الوحدة:</b> ${esc(unitLabel(u))}<br>• <b>فترة العقد:</b> من ${fmtD(c.start)} إلى ${fmtD(c.end)}<br>• <b>الضمان:</b> الأعطال التأسيسية والطارئة على المؤجر، وأعطال أول 14 يوماً مجانية.</div>
    <div class="tn-sep">
      <button class="tn-outline" onclick="tnContractView()">📄 عرض ملف العقد</button>
      ${appr ? `<div class="tn-okline">تم توقيع واعتماد العقد إلكترونياً${c.approvedAt ? ' بتاريخ ' + fmtDT(c.approvedAt) : ''}.</div>` : `
      <label class="tn-check"><input type="checkbox" id="tnAgree" onchange="$('#tnSign').disabled=!this.checked"><span>أقر بقراءة عقد الإيجار والموافقة على كافة شروطه وأحكامه</span></label>
      <button id="tnSign" class="tn-gold" disabled onclick="tnSignContract()">توقيع واعتماد العقد إلكترونياً</button>`}
    </div>
  </section>
  ${hoTenantList(c)}
  </div>
  </div>`;
  for (const im of document.querySelectorAll('.tn img[data-ph]')) { photoGet(im.dataset.ph).then(d => { if (d && im.isConnected) im.src = d; }); }
}
window.tenantHome = tenantHome;
window.tnPick = k => {
  if (k === 'warranty' && !tnWarrantyOk(tnContract())) return toast('انتهت فترة ضمان الاستلام (14 يوماً من بداية العقد)');
  tnType = k; document.querySelectorAll('.tn-opt').forEach((b, i) => b.classList.toggle('on', ['warranty', 'emergency', 'paid'][i] === k));
  $('#tnHint').textContent = TN_MT[k].hint; if (k === 'emergency') $('#tnVisit').selectedIndex = 0;
};
window.tnFilter = t => { tnTag = t; tenantHome(); };
window.tnTabGo = k => { tnTab = k; document.querySelectorAll('.tn-tabs button').forEach(b => b.classList.toggle('on', b.getAttribute('onclick').includes("'" + k + "'"))); document.querySelectorAll('.tn-view').forEach(v => v.hidden = v.id !== 'tv-' + k); window.scrollTo(0, 0); };
window.tnSyncNow = async () => { const b = $('#tnSync'); if (b) b.classList.add('spin'); const ok = await sync(true); if (b) b.classList.remove('spin'); if (ok) { toast('تمت المزامنة ⚡'); tenantHome(); } };

/* --- عرض الصور بملء الشاشة مع التكبير (قرص بإصبعين أو نقرتين) والتنقل --- */
window.tnZoom = async i => {
  const L = tnPhotos.filter(x => tnTag === 'all' || tnTag === x.tag), start = tnPhotos[i];
  let k = Math.max(0, L.indexOf(start));
  const ov = document.createElement('div'); ov.className = 'tn-zoom';
  ov.innerHTML = `<div class="tn-zbar"><b id="tzT"></b><span id="tzN"></span><button class="tn-ib" id="tzX">✕</button></div><div class="tn-zstage" id="tzS"><img id="tzI"></div>
    <div class="tn-znav"><button class="tn-ib" id="tzP">‹</button><small>قرّب بإصبعين أو انقر مرتين</small><button class="tn-ib" id="tzF">›</button></div>`;
  document.body.appendChild(ov);
  const img = ov.querySelector('#tzI'); let sc = 1, tx = 0, ty = 0;
  const apply = () => { img.style.transform = `translate(${tx}px,${ty}px) scale(${sc})`; };
  const show = async () => { sc = 1; tx = ty = 0; apply(); ov.querySelector('#tzT').textContent = L[k].tag; ov.querySelector('#tzN').textContent = `${k + 1} / ${L.length}`; img.src = ''; img.src = (await photoGet(L[k].id)) || ''; };
  ov.querySelector('#tzX').onclick = () => ov.remove();
  ov.querySelector('#tzP').onclick = () => { k = (k + 1) % L.length; show(); };
  ov.querySelector('#tzF').onclick = () => { k = (k - 1 + L.length) % L.length; show(); };
  const st = ov.querySelector('#tzS'); let last = 0, p0 = null, d0 = 0, s0 = 1, sx = 0, sy = 0;
  const dd = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  st.addEventListener('touchstart', e => {
    if (e.touches.length === 2) { d0 = dd(e.touches); s0 = sc; }
    else { const now = Date.now(); if (now - last < 300) { sc = sc > 1 ? 1 : 2.5; tx = ty = 0; apply(); } last = now; p0 = [e.touches[0].clientX, e.touches[0].clientY]; sx = tx; sy = ty; }
  }, { passive: true });
  st.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && d0) { sc = Math.min(5, Math.max(1, s0 * dd(e.touches) / d0)); apply(); e.preventDefault(); }
    else if (p0 && sc > 1) { tx = sx + e.touches[0].clientX - p0[0]; ty = sy + e.touches[0].clientY - p0[1]; apply(); e.preventDefault(); }
  }, { passive: false });
  st.addEventListener('touchend', e => {
    if (e.touches.length < 2) d0 = 0;
    if (!e.touches.length && p0 && sc === 1 && e.changedTouches[0]) { const dx = e.changedTouches[0].clientX - p0[0]; if (Math.abs(dx) > 60) { k = dx > 0 ? (k + 1) % L.length : (k - 1 + L.length) % L.length; show(); } p0 = null; }
  });
  st.addEventListener('dblclick', () => { sc = sc > 1 ? 1 : 2.5; tx = ty = 0; apply(); });
  show();
};

/* --- العقد --- */
window.tnContractView = () => {
  const c = tnContract(), u = unit(c.unitId);
  modal(`<h2>عقد الإيجار رقم ${esc(c.no)}</h2>
  ${c.fileUrl ? `<a class="btn" href="${esc(c.fileUrl)}" target="_blank" rel="noopener">📄 فتح ملف العقد الكامل</a>` : ''}
  <div class="tn-terms">
    <p><b>المؤجر:</b> شركة منصور عبدالمحسن الرصيص العقارية</p><p><b>المستأجر:</b> ${esc(c.tenant)} — ${esc(c.phone || '')}</p>
    <p><b>الوحدة:</b> ${esc(unitLabel(u))}${u && u.type ? ' (' + esc(u.type) + ')' : ''}</p><p><b>المدة:</b> من ${fmtD(c.start)} إلى ${fmtD(c.end)}</p>
    ${u && u.rent ? `<p><b>الإيجار السنوي:</b> ${money(u.rent)}</p>` : ''}${c.deposit ? `<p><b>مبلغ التأمين:</b> ${money(c.deposit)}</p>` : ''}
    <p><b>الاستلام والجرد:</b> يلتزم المستأجر بمراجعة صور الجرد المعتمدة واعتمادها أو رفع ملاحظاته عليها، وتُعد الصور مرجعاً لحالة الشقة عند التسليم.</p>
    <p><b>الصيانة:</b> الصيانة التأسيسية والطارئة على المؤجر، والصيانة الناتجة عن سوء الاستخدام أو الاستهلاكية على المستأجر وفق التسعيرة.</p>
    <p><b>ضمان الاستلام:</b> أعطال الشقة المكتشفة خلال أول 14 يوماً من بداية العقد تُصلح مجاناً.</p>
  </div>${c.fileUrl ? '' : '<p class="muted">النسخة الكاملة الموثقة متاحة على منصة إيجار.</p>'}`);
};
window.tnSignContract = (agreed) => {
  if (!agreed && (!$('#tnAgree') || !$('#tnAgree').checked)) return toast('أكّد الموافقة على شروط العقد أولاً');
  const m = modal(`<h2>توقيع عقد الإيجار</h2><p class="muted">وقّع بإصبعك داخل المربع لاعتماد العقد رقم ${esc(tnContract().no)} إلكترونياً.</p><canvas class="sig" id="sig"></canvas>
    <div class="row" style="gap:8px"><button class="btn sec sp" onclick="sigClear()">مسح</button><button class="btn sp" id="tnSigGo">اعتماد التوقيع</button></div>`);
  sigInit(m.querySelector('#sig'));
  m.querySelector('#tnSigGo').onclick = async () => {
    if (!sigDirty) return toast('وقّع داخل المربع أولاً');
    const b = m.querySelector('#tnSigGo'); b.disabled = true;
    const sig = await storePhoto({ data: m.querySelector('#sig').toDataURL('image/png') });
    const c = tnContract(); Object.assign(c, { approved: true, approvedAt: Date.now(), agreed: true, signature: sig });
    TENANT = c; await save(); if (CLOUD) await sync(true);
    m.remove(); toast('تم توقيع واعتماد العقد ✅'); tenantHome();
  };
};
/* --- الاستلام --- */
window.tnReceive = () => {
  const m = modal(`<h2>اعتماد صور الجرد واستلام الشقة</h2><p>أقر أنا <b>${esc(tnContract().tenant)}</b> باستلام الشقة بالحالة الموضحة في صور الجرد المعتمدة.</p>
    <canvas class="sig" id="sig"></canvas><div class="row" style="gap:8px"><button class="btn sec sp" onclick="sigClear()">مسح</button><button class="btn sp" id="tnRcGo">توقيع واستلام</button></div>
    <p class="muted">لديك ملاحظة على حالة الشقة؟ أغلق هذه النافذة واختر «رفع ملاحظة استلام» أولاً.</p>`);
  sigInit(m.querySelector('#sig'));
  m.querySelector('#tnRcGo').onclick = async () => {
    if (!sigDirty) return toast('وقّع داخل المربع أولاً');
    m.querySelector('#tnRcGo').disabled = true;
    const sig = await storePhoto({ data: m.querySelector('#sig').toDataURL('image/png') });
    const c = tnContract(); Object.assign(c, { received: true, receivedAt: Date.now(), receiptSignature: sig, signed: true, signedAt: c.signedAt || Date.now() });
    TENANT = c; await save(); if (CLOUD) await sync(true);
    m.remove(); toast('تم اعتماد الجرد واستلام الشقة ✅'); tenantHome();
  };
};
async function tnUpload(dataUrl) {
  const id = await storePhoto({ data: dataUrl }, 'maintenance', 'tenant');
  if (CLOUD && navigator.onLine) {
    const r = await api('upPhoto', { id, data: dataUrl }).catch(() => null);
    if (r && r.ok) { pendingPhotos = pendingPhotos.filter(x => x !== id); await kvSet('pendingPhotos', pendingPhotos); }
  }
  return id;
}
window.tnNote = () => {
  const m = modal(`<h2>ملاحظة على حالة الشقة عند الاستلام</h2><textarea id="tnNt" class="tn-in" rows="4" placeholder="مثال: كسر في بلاط المطبخ، تسريب تحت المغسلة…"></textarea>
    <label class="tn-up"><input type="file" id="tnNf" accept="image/*"><span>📷 إرفاق صورة (اختياري)</span></label><button class="btn" id="tnNgo">إرسال الملاحظة</button>`);
  m.querySelector('#tnNf').onchange = e => { const f = e.target.files[0]; if (f) e.target.nextElementSibling.textContent = '✅ ' + f.name; };
  m.querySelector('#tnNgo').onclick = async () => {
    const t = m.querySelector('#tnNt').value.trim(); if (!t) return toast('اكتب الملاحظة');
    const b = m.querySelector('#tnNgo'); b.disabled = true; b.textContent = 'جاري الإرسال…';
    let photo = null; const f = m.querySelector('#tnNf').files[0];
    if (f) { const d = await fileToData(m.querySelector('#tnNf')); const st = d && await stampImage(d, [`ملاحظة استلام — ${tnContract().tenant}`, fmtDT(Date.now())]); if (st) photo = await tnUpload(st); }
    const c = tnContract(); (c.receiptNotes = c.receiptNotes || []).push({ id: 'n_' + uid(), text: t, photo, at: Date.now() });
    TENANT = c; await save(); if (CLOUD) await sync(true);
    m.remove(); toast('أُرسلت الملاحظة للإدارة ✅'); tenantHome();
  };
};
/* --- بلاغ الصيانة --- */
window.tnFile = async inp => {
  const L = await tkPrepare(inp.files, `بلاغ صيانة — ${unitLabel(unit(tnContract().unitId))}`); inp.value = '';
  tnMedia = tnMedia.concat(L).slice(0, 4); if (tnMedia.length >= 4 && L.length) toast('الحد 4 مرفقات للبلاغ');
  $('#tnPv').innerHTML = tkPreview(tnMedia, 'tnRm');
};
window.tnRm = i => { tnMedia.splice(i, 1); $('#tnPv').innerHTML = tkPreview(tnMedia, 'tnRm'); };
window.tnSubmit = async () => {
  const c = tnContract(), desc = $('#tnDesc').value.trim(), visit = $('#tnVisit').value;
  if (!desc) return toast('يرجى كتابة وصف العطل أولاً');
  if (tnType === 'warranty' && !tnWarrantyOk(c)) return toast('انتهت فترة ضمان الاستلام — اختر نوعاً آخر');
  // إرسال فوري: يُحفظ البلاغ ويظهر مباشرة، وتُرفع الصور والبلاغ في الخلفية
  const media = [];
  for (const m of tnMedia) media.push({ id: await storePhoto({ data: m.data }, 'maintenance', 'tenant'), type: m.type });
  S.tickets.push({ id: uid(), unitId: c.unitId, contractId: c.id, title: desc, mtype: tnType, priority: tnType === 'emergency' ? 'urgent' : 'normal', visit, media, techId: null, status: 'open', createdAt: Date.now(), from: 'tenant' });
  tnMedia = []; tnAll = false; await kvSet('state', S);
  toast(tnType === 'emergency' ? 'تم رفع البلاغ الطارئ فوراً 🚨 — سيتواصل معك الفريق' : 'تم رفع البلاغ فوراً ⚡', 3500);
  tenantHome();
  save(); if (CLOUD) sync(true).then(ok => { if (ok && tnTab === 'maint' && TENANT) tenantHome(); });
};
/* --- إشعارات المستأجر: تحديثات حالة البلاغات --- */
window.tnNotifs = async () => {
  const c = tnContract(), seen = await tnSeen(), T = tnTickets(c).filter(t => t.status !== 'open' || t.techId);
  modal(`<h2>الإشعارات</h2>${T.map(t => { const s = TN_ST(t), nw = seen[t.id] !== (t.status + (t.techId ? 1 : 0)); return `<div class="card"${nw ? ' style="border-color:#d4af37"' : ''}><b>${esc(t.title.slice(0, 50))}</b><div class="muted">${s[0]}${t.closedAt ? ' — ' + fmtDT(t.closedAt) : t.arrivedAt ? ' — ' + fmtDT(t.arrivedAt) : ''}</div></div>`; }).join('') || '<p class="muted">لا توجد إشعارات جديدة</p>'}`);
  T.forEach(t => seen[t.id] = t.status + (t.techId ? 1 : 0)); await kvSet('tnSeen', seen);
  const d = document.querySelector('.tn-dot'); if (d) d.remove();
};
// عرض الصورة أو الفيديو المرفق (للفريق)
window.showMedia = async (id, type) => {
  const d = await photoGet(id); if (!d) return toast('تعذّر تحميل المرفق');
  modal(type === 'video' || /^data:video/.test(d) ? `<video src="${d}" controls playsinline style="width:100%;border-radius:10px"></video>` : `<img src="${d}" style="width:100%;border-radius:10px">`);
};
