/* ================= لوحة القيادة الرئيسية + القائمة الجانبية + شريط التنقل السفلي ================= */
const HI = {
  menu: '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="15" y2="18"/></svg>',
  bell: '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  cam: '<svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  doc: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  radar: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
  key: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>',
  wrench: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  users: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  shield: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>',
  mega: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
  lock: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  wallet: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/></svg>',
  audit: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  cash: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  list: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  grid: '<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
  bld: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>',
  money: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  gear: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  eye: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  out: '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'
};
const shortName = n => String(n || '').replace(/^المهندس\s+/, 'م. ').replace(/^الأستاذ\s+/, 'أ. ');
const meTitle = u => u.keyMaster ? 'مدير عام' : roleOf(u) ? roleOf(u).title : u.title || ROLES[u.role];
const initialsOf = n => String(n || '').replace(/^(المهندس|الشيخ|الأستاذ|م\.|أ\.)\s+/, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join(' ') || 'م';
// صورة الموظف (أو الأحرف الأولى إن لم تُضف صورة)
window.avatarHTML = (u, cls = 'av') => u && u.photo ? `<img class="${cls} av-img" src="${esc(u.photo)}" alt="">` : `<span class="${cls}">${esc(initialsOf(u && u.name))}</span>`;
// التقاط/اختيار صورة وضغطها إلى مربع 220px (يُخزَّن داخل سجل الموظف)
window.pickPhoto = () => new Promise(res => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return res(null);
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => { const S2 = 220, c = document.createElement('canvas'); c.width = c.height = S2; const g = c.getContext('2d'), m = Math.min(img.width, img.height);
      g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2 * 0.6, m, m, 0, 0, S2, S2); URL.revokeObjectURL(url);
      let q = .8, d = c.toDataURL('image/jpeg', q); while (d.length > 30000 && q > .35) { q -= .1; d = c.toDataURL('image/jpeg', q); } res(d); };
    img.onerror = () => { URL.revokeObjectURL(url); toast('تعذّر قراءة الصورة'); res(null); }; img.src = url; };
  inp.click();
});
// تغيير صورة موظف مباشرة (للمهندس فقط) — من الدليل أو القائمة الجانبية
window.setUserPhoto = async (id, remove) => {
  if (!ME || !ME.keyMaster) return toast('إضافة صور الموظفين للمهندس عبدالرؤوف فقط');
  const u = S.users.find(x => x.id === id); if (!u) return;
  if (!navigator.onLine || !CLOUD) return toast('تحتاج اتصالاً بالإنترنت');
  const d = remove ? null : await pickPhoto(); if (!remove && !d) return;
  const rec = Object.assign({}, u); if (d) rec.photo = d; else delete rec.photo;
  toast('جاري حفظ الصورة…');
  const r = await api('push', { records: [{ type: 'users', id: u.id, data: cleanRec('users', rec) }] });
  if (!r || !r.ok || (r.rejected || []).length) return toast((r && (r.reasons || [])[0]) || 'تعذّر حفظ الصورة');
  if (d) u.photo = d; else delete u.photo; if (ME.id === u.id) { ME.photo = u.photo; if (!d) delete ME.photo; }
  SNAP['users|' + u.id] = JSON.stringify(cleanRec('users', u)); await kvSet('state', S); await kvSet('snap', SNAP);
  toast(d ? 'تم حفظ صورة ' + u.name + ' ✅' : 'تم حذف الصورة');
  const top = stack[stack.length - 1]; if (top) top[0](...top[1]); if (document.querySelector('#drw.open')) openDrawer();
};
const isStaffUI = () => !!(ME && ME.role !== 'tech' && ME.role !== 'marketing');

function homeV2() {
  const U = S.units.filter(u => inScope(u.bId)), act = S.contracts.filter(c => cActive(c) && !c.renewedTo && inScope((unit(c.unitId) || {}).bId));
  const ready = U.filter(u => u.status === 'vacant_ready').length, ending = act.filter(c => { const d = cDays(c); return d != null && d >= 0 && d <= 60; }).length, expired = act.filter(c => (cDays(c) ?? 1) < 0).length;
  const pendIns = S.inspections.filter(i => i.status === 'pending').length, waitSign = act.filter(c => !(c.approved || c.signed || c.legacy)).length;
  const urgentT = S.tickets.filter(t => t.priority === 'urgent' && t.status !== 'closed' && t.status !== 'cancelled').length, openT = S.tickets.filter(t => t.status !== 'closed' && t.status !== 'cancelled').length;
  const disputes = (S.handovers || []).filter(h => h.status === 'disputed').length, hoL = can('handover') ? hoLists() : { inL: [], outL: [], pend: [] }, hoN = hoL.inL.length + hoL.outL.length;
  const late = act.filter(c => { const n = nextPayOf(c); return n && !n.paid && !n.all && n.date < todayStr(); }).length;
  const leadsN = (S.leads || []).filter(l => l.kind === 'lead' && l.status === 'new').length;
  const unread = window.notifUnread ? notifUnread() : notifications().filter(x => !S.notifRead.includes(x.k)).length;
  // التنبيه الذكي حسب الأولوية
  let al = null;
  if (urgentT && can('maint')) al = ['🚨', `${urgentT} بلاغ صيانة طارئ مفتوح`, 'اضغط لمتابعة البلاغات وتعيين الفني', "view(maintAdmin)"];
  else if (disputes && can('handover')) al = ['⚠', `${disputes} اعتراض من مستأجر على محضر`, 'راجع المحضر وعدّله ثم أعد إرساله', "view(handoverCenter,'pend')"];
  else if ((ending || expired) && can('contracts')) al = ['⚡', `تنبيه استباقي: ${expired ? expired + ' عقد منتهي' + (ending ? ' و' : '') : ''}${ending ? ending + ' عقد ينتهي خلال 60 يوماً' : ''}`, 'اضغط لمراجعة العقود وإرسال إشعار التجديد أو الإخلاء', "ctTab='radar';ctF.t='soon';view(contractsCenter)"];
  else if (late && (can('collect') || can('contracts'))) al = ['💰', `${late} عقد عليه دفعة متأخرة`, 'اضغط لمتابعة التحصيل', 'view(collectView)'];
  else if (leadsN && can('contracts')) al = ['📤', `${leadsN} طلب تأجير جديد من المسوقين`, 'اضغط لإنشاء العقود', "ctTab='radar';view(contractsCenter)"];
  const card = (show, cls, ic, badge, bcls, title, desc, go) => show ? `<button class="hm-card" onclick="${go}"><div class="hm-top"><span class="hm-ic ${cls}">${ic}</span>${badge ? `<span class="hm-badge ${bcls}">${badge}</span>` : ''}</div><div><b>${title}</b><small>${desc}</small></div></button>` : '';
  const ops = [
    card((can('settings') || ME.keyMaster) && typeof bsMissing === 'function' && bsMissing() > 0, 'e', HI.bld, `${bsMissing()} ناقص`, 'warn', 'تجهيز بيانات العمائر', 'الموقع والحي ونطاق الزيارة ورسوم الصيانة', 'view(bldSetup)'),
    card(typeof monOk === 'function' && monOk(), 'm', HI.eye || HI.bld, 'مباشر', 'live', 'المراقبة المباشرة', 'من المتصل الآن، وأي شاشة يفتح، وماذا نفّذ', 'view(liveMonitor)'),
    card(typeof acctOk === 'function' && acctOk(), 'a', HI.money, window.acctBadge && acctBadge() ? `${acctBadge()} إجراء` : 'محدّث', window.acctBadge && acctBadge() ? 'warn' : 'live', 'المحاسبة والفواتير', 'فواتير الإيجار ورسوم الصيانة وكشوف الحساب', 'view(acctHub)'),
    card(can('contracts'), 'g', HI.doc, ending + expired ? `${ending + expired} تنبيه` : waitSign ? `${waitSign} بانتظار توقيع` : 'محدّث', ending + expired ? 'warn' : '', 'إدارة العقود والتقبيل', 'إنشاء، ترحيل العقود السابقة، والتنبيهات', "ctTab='radar';view(contractsCenter)"),
    card(can('field'), 'e', HI.radar, 'GPS', 'live', 'رادار المعاينات الميدانية', 'الشواغر القريبة والحجز المبدئي 24 ساعة', 'view(fieldRadar)'),
    card(can('handover'), 'b', HI.key, hoN ? `${hoN} مهمة` : disputes ? `${disputes} اعتراض` : 'لا مهام معلقة', hoN || disputes ? 'warn' : '', 'التسليم والاستلام', 'محاضر الإخلاء، العدادات، وحصر التلفيات', 'view(handoverCenter)'),
    card(can('maint'), 'a', HI.wrench, urgentT ? `${urgentT} طارئ` : openT ? `${openT} مفتوح` : 'مكتمل', urgentT ? 'bad' : openT ? 'warn' : 'live', 'الصيانة والبلاغات', 'توزيع أوامر العمل والمحادثة وعروض الأسعار', 'view(maintAdmin)'),
    card(can('leasing'), 'b', HI.mega, `${ready} شواغر`, '', 'التأجير والإعلانات', 'مشاركة الشواغر الجاهزة عبر واتساب', 'view(leasing)'),
    card(can('collect') || can('contracts'), 'g', HI.wallet, late ? `${late} متأخر` : 'منتظم', late ? 'warn' : 'live', 'التحصيل والدفعات', 'متابعة الأقساط، السداد، وتذكيرات الدفع', 'view(collectView)')
  ].filter(Boolean);
  const hrPend = (S.attRequests || []).filter(canDecide).length, legacy = !Array.isArray(ME.perms) || ME.keyMaster;
  const team = [
    card(isApprover(ME) || ME.payroll || ME.keyMaster, 'g', HI.users, hrPend ? `${hrPend} بانتظارك` : 'RBAC', hrPend ? 'warn' : '', 'الموارد البشرية والرواتب', 'الطلبات، الرواتب، المواقع، والتحقق المفاجئ', "view(hrCenter,'live')"),
    card(legacy, 'e', HI.shield, 'يتجدد 30ث', 'live', 'البصمة ورمز الموقع', 'دوام الحراس والعمال والرمز الديناميكي', 'view(attHub)'),
    card(ME.attManager, 'a', HI.list, `${(S.attReports || []).filter(r => r.date === todayStr()).length} كشف اليوم`, '', 'كشوف الحضور والانصراف', 'للمسؤول فقط — مع صور السلفي', 'openAttCenter()'),
    card(ME.vault, 'a', HI.lock, 'قفل البصمة', '', 'خزنة الجرد والأصول', `أرشيف الصور المحمي (لـ ${S.vaultLimit || 3} أشخاص فقط)`, 'openVault()'),
    card(can('units') && !can('dash'), 'b', HI.list, pendIns ? `${pendIns} معلّق` : '', '', 'المطابقات المرفوعة', 'بانتظار الاعتماد', 'view(pendingList)')
  ].filter(Boolean);
  const hero = can('units') ? ['بدء مطابقة وجرد ميداني', 'الجرد الإلزامي بالصور • العمائر القريبة (GPS)', 'view(fieldStart)'] : can('field') ? ['رادار المعاينات الميدانية', 'الشواغر القريبة منك الآن (GPS)', 'view(fieldRadar)'] : can('collect') ? ['قسم التحصيل', 'الدفعات المتأخرة والمستحقة', 'view(collectView)'] : null;
  $('#app').innerHTML = `<div class="hm">
  <header class="hm-bar"><button class="hm-ib" onclick="openDrawer()" aria-label="القائمة">${HI.menu}</button>
    <div class="hm-brand">${LOGO('hm-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>${esc(shortName(ME.name))} • ${esc(meTitle(ME))}</small></div></div>
    <button class="hm-ib hm-sync" id="sync" onclick="syncNow()" aria-label="المزامنة"></button><button class="hm-ib" onclick="showNotifs()" aria-label="التنبيهات">${HI.bell}${unread ? `<span class="hm-dot">${unread > 9 ? '9+' : unread}</span>` : ''}</button></header>
  <main class="hm-wrap">
    ${can('dash') ? `<section class="hm-kpi"><button onclick="view(unitList,'all')"><b>${U.length}</b><small>إجمالي الوحدات</small></button><button onclick="view(unitList,'vacant_ready')"><b style="color:#10b981">${ready}</b><small>شاغرة وجاهزة</small></button>
      <button onclick="ctTab='radar';ctF.t='soon';view(contractsCenter)"><b style="color:#f59e0b">${ending}</b><small>ينتهي قريباً</small></button><button onclick="view(pendingList)"><b style="color:#60a5fa">${pendIns + waitSign}</b><small>بانتظار اعتماد</small></button></section>` : ''}
    ${al ? `<button class="hm-alert" onclick="${al[3]}"><span>${al[0]}</span><div class="sp"><b>${al[1]}</b><small>${al[2]}</small></div><span class="gold flip">←</span></button>` : ''}
    ${hero ? `<button class="hm-hero" onclick="${hero[2]}"><span class="hm-hic">${HI.cam}</span><div class="sp"><b>${hero[0]}</b><small>${hero[1]}</small></div><span class="flip">←</span></button>` : ''}
    ${ops.length ? `<div class="hm-sec"><b>العقود والتأجير والتشغيل</b><small>${ops.length} أقسام</small></div><section class="hm-grid">${ops.join('')}</section>` : ''}
    ${team.length ? `<div class="hm-sec"><b>الموارد البشرية والرقابة الميدانية</b><small>إدارة الفريق والأصول</small></div><section class="hm-grid">${team.join('')}</section>` : ''}
    <div class="hm-hint">💡 اسحب من حافة الشاشة اليمنى أو اضغط ☰ لفتح ${ME.keyMaster ? 'المستخدمين والإعدادات' : 'القائمة'}</div>
  </main></div>`;
  renderHeaderSync();
}
// مركز البصمة: الحضور والانصراف + رمز الموقع
function attHub() {
  $('#app').innerHTML = hdr('البصمة ورمز الموقع') + `<div class="wrap tn-x"><section class="hm-grid">
    <button class="hm-card" onclick="view(marketingTeam)"><div class="hm-top"><span class="hm-ic e">${HI.users}</span></div><div><b>الحضور والانصراف</b><small>الموظفون، الدوام، مواقع العمل</small></div></button>
    <button class="hm-card" onclick="view(siteCodeView)"><div class="hm-top"><span class="hm-ic g">${HI.shield}</span><span class="hm-badge live">30ث</span></div><div><b>رمز الموقع المتغيّر</b><small>يُعرض للموظفين عند الحضور</small></div></button></section></div>`;
}
window.attHub = attHub;

/* --- القائمة الجانبية (سحب من الحافة اليمنى) --- */
function drawerHTML() {
  const it = (show, ic, l, go, tag, col) => show ? `<button class="dr-it" onclick="closeDrawer();${go}"><span class="dr-l"><span class="dr-ic"${col ? ` style="color:${col}"` : ''}>${ic}</span>${l}</span>${tag ? `<span class="dr-tag">${tag}</span>` : ''}</button>` : '';
  const km = !!ME.keyMaster, adm = ME.role === 'admin' && can('settings');
  const g1 = [it(km, HI.users, 'المستخدمون والصلاحيات', "view(rbacCenter,'dir')", 'RBAC'), it(isApprover(ME) || ME.payroll || km, HI.cash, 'الموارد البشرية والرواتب', "view(hrCenter,'live')"), it(km, HI.eye, 'معاينة شاشة موظف', "view(rbacCenter,'dir')", '', '#34d399'), it(km || !Array.isArray(ME.perms), HI.shield, 'الحضور والانصراف', 'view(marketingTeam)')].join('');
  const g2 = [it(typeof monOk === 'function' && monOk(), HI.bld, 'المراقبة المباشرة للموظفين', "view(liveMonitor)"), it(adm || km, HI.bld, 'تجهيز بيانات العمائر' + (typeof bsMissing === 'function' && bsMissing() ? ' (' + bsMissing() + ' ناقص)' : ''), "view(bldSetup)"), it(typeof acctOk === 'function' && acctOk(), HI.money, 'المحاسبة والفواتير', "view(acctHub)"), it(adm, HI.bld, 'العمائر والوحدات', "openSettings('b')"), it(adm, HI.money, 'لائحة أسعار التلفيات', "openSettings('p')"), it(adm, HI.doc, 'إعدادات العقود وإيجار', "openSettings('c')"), it(can('contracts') || can('collect'), HI.list, 'كشوف العقود (Excel / PDF)', "RP.scope='soon';reportPanel()", 'تصدير', '#34d399'), it(isGM(ME), HI.shield, 'مركز الأمان والحماية', "view(secCenter)", (S.users.filter(u => u.pendingDevice && !u.disabled).length && km) ? 'جهاز جديد' : '', '#60a5fa'), it(km, HI.audit, 'سجل الرقابة', 'view(auditLog)', 'Audit Log', '#f87171'), it(km, HI.gear, 'الخادم والتحديثات', "openSettings('s')")].join('');
  return `<div class="dr-bd" onclick="closeDrawer()"></div><aside class="dr" role="dialog" aria-label="القائمة">
    <div class="dr-hd"><div class="dr-brand">${BrandLogo('header')}<b>${CO_NAME}</b></div><div class="dr-prof"><span class="dr-avw"${km ? ` onclick="setUserPhoto('${ME.id}')" title="تغيير الصورة"` : ''}>${avatarHTML(ME, 'dr-av')}${km ? '<i>📷</i>' : ''}</span><div><b>${esc(ME.name)}</b><small>${esc(km ? 'مدير عام — إدارة الأملاك والمشاريع' : meTitle(ME))}</small><span class="dr-role">${km || ME.role === 'admin' && !Array.isArray(ME.perms) ? '✔ صلاحية كاملة' : '✔ صلاحيات المسمى الوظيفي'}</span></div></div></div>
    <div class="dr-body">${g1 ? `<div class="dr-grp">الموارد البشرية والمستخدمون</div>${g1}` : ''}${g2 ? `<div class="dr-grp">إعدادات النظام واللوائح</div>${g2}` : ''}${!g1 && !g2 ? '<p class="tn-mut" style="text-align:center;margin-top:30px">أقسامك متاحة من الشاشة الرئيسية والشريط السفلي</p>' : ''}</div>
    <div class="dr-ft">${quickPrefs()}<div class="tn-mut" style="font-size:10.5px;margin:8px 0;text-align:center">${esc(APP_VERSION)}</div><button class="dr-out" onclick="closeDrawer();logout()">${HI.out} تسجيل الخروج الآمن</button></div></aside>`;
}
window.openDrawer = () => {
  if (!isStaffUI()) return;
  let w = document.getElementById('drw'); if (!w) { w = document.createElement('div'); w.id = 'drw'; document.body.appendChild(w); }
  w.innerHTML = drawerHTML(); requestAnimationFrame(() => w.classList.add('open'));
};
window.closeDrawer = () => { const w = document.getElementById('drw'); if (w) { w.classList.remove('open'); setTimeout(() => { if (!w.classList.contains('open')) w.innerHTML = ''; }, 320); } };
(() => {
  let sx = null, sy = 0;
  document.addEventListener('touchstart', e => { const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (sx == null || !isStaffUI() || document.querySelector('.modal,.tk-ov,.tn-zoom') || $('#overlay').style.display === 'block') { sx = null; return; }
    const t = e.changedTouches[0], dx = sx - t.clientX, dy = Math.abs(t.clientY - sy), open = document.querySelector('#drw.open');
    const ltr = document.documentElement.dir === 'ltr', d = ltr ? -dx : dx, edge = ltr ? sx < 28 : sx > innerWidth - 28;
    if (!open && edge && d > 55 && dy < 60) openDrawer();
    else if (open && d < -55 && dy < 60) closeDrawer();
    sx = null;
  }, { passive: true });
})();

/* --- شريط التنقل السفلي --- */
function bnavItems() {
  const L = [['home', HI.grid, 'الرئيسية', () => true, 'home'], ['contracts', HI.doc, 'العقود', () => can('contracts'), "ctTab='radar';contractsCenter"],
    ['radar', HI.radar, can('field') ? 'الرادار' : 'التسليم', () => can('field') || can('handover'), can('field') ? 'fieldRadar' : 'handoverCenter'],
    ['maint', HI.wrench, 'الصيانة', () => can('maint'), 'maintAdmin'], ['team', HI.users, 'الموظفين', () => ME.keyMaster || isApprover(ME) || ME.payroll, ME.keyMaster ? 'rbacCenter' : 'hrCenter'],
    ['collect', HI.cash, 'التحصيل', () => can('collect') && Array.isArray(ME.perms) && !can('contracts'), 'collectView']];
  return L.filter(x => x[3]()).slice(0, 5);
}
const BNAV_OF = { home: 'home', contractsCenter: 'contracts', contractDoc: 'contracts', fieldRadar: 'radar', handoverCenter: 'radar', hoForm: 'radar', hoView: 'radar', maintAdmin: 'maint', rbacCenter: 'team', hrCenter: 'team', collectView: 'collect' };
function renderBnav() {
  let n = document.getElementById('bnav');
  const top = stack[stack.length - 1], name = top && top[0] && top[0].name;
  const show = isStaffUI() && !TENANT && name !== 'hoForm' && bnavItems().length > 1;
  if (!show) { if (n) n.remove(); document.body.classList.remove('has-bnav'); return; }
  if (!n) { n = document.createElement('nav'); n.id = 'bnav'; document.body.appendChild(n); }
  const act = BNAV_OF[name] || '';
  n.innerHTML = bnavItems().map(([k, ic, l, , go]) => `<button class="${act === k ? 'on' : ''}" onclick="bnavGo('${k}')">${ic}<span>${l}</span></button>`).join('');
  n.style.gridTemplateColumns = `repeat(${bnavItems().length},1fr)`;
  document.body.classList.add('has-bnav');
}
window.bnavGo = k => {
  const it = bnavItems().find(x => x[0] === k); if (!it) return;
  document.querySelectorAll('.tk-ov').forEach(x => x.remove());
  if (k === 'home') { stack = []; return view(home); }
  if (k === 'contracts') ctTab = 'radar';
  const fn = window[String(it[4]).split(';').pop()]; stack = [[home, []]]; view(fn);
};

/* --- سجل الرقابة والأمان (للمهندس فقط) --- */
let auF = { t: 'all', q: '' }, auRows = null;
const AU_T = { buildings: 'عمارة', units: 'وحدة', inspections: 'مطابقة', tickets: 'بلاغ', contracts: 'عقد', users: 'مستخدم', config: 'إعدادات', marketers: 'موظف ميداني', attendance: 'بصمة', attRequests: 'طلب موظف', sites: 'موقع عمل', hrProfiles: 'ملف وظيفي', payAdjust: 'تعديل راتب', spotChecks: 'تحقق مفاجئ', handovers: 'محضر', leads: 'عميل', login: 'دخول', vault: 'خزنة' };
const AU_F = [['all', 'الكل'], ['contracts', 'العقود'], ['users', 'المستخدمون'], ['login', 'الدخول'], ['att', 'الحضور'], ['tickets', 'الصيانة'], ['units', 'الوحدات'], ['bad', '⚠ مرفوض/فاشل']];
const AU_C = { 'إضافة': '#34d399', 'تعديل': '#60a5fa', 'حذف': '#f87171', 'مرفوض': '#f87171', 'دخول فاشل': '#f87171', 'محاولة خزنة فاشلة': '#f87171', 'تسجيل دخول': '#94a3b8' };
const AU_K = { status: 'الحالة', rent: 'الإيجار', tenant: 'المستأجر', phone: 'الجوال', end: 'النهاية', start: 'البداية', paidMap: 'الدفعات', perms: 'الصلاحيات', scope: 'النطاق', role: 'الدور', jobRole: 'المسمى', title: 'المسمى', name: 'الاسم', approved: 'الاعتماد', techId: 'الفني', photo: 'الصورة', disabled: 'التعطيل', vault: 'الخزنة', price: 'السعر', total: 'الإجمالي', basic: 'الأساسي', no: 'الرقم', deviceId: 'الجهاز', note: 'ملاحظة' };
async function auditLog(reload) {
  if (!ME || !ME.keyMaster) return home();
  $('#app').innerHTML = hdr('سجل الرقابة والأمان') + `<div class="wrap tn-x"><div class="ho-head"><div>${LOGO('tn-logo')}</div><div class="sp"><b>سجل الرقابة والأمان (Audit Log)</b><small>كل إضافة وتعديل وحذف ودخول — يُسجَّل في الخادم ولا يمكن تعديله أو حذفه من التطبيق</small></div></div><div id="auBody"><p class="tn-mut" style="text-align:center">⏳ جاري جلب السجل من الخادم…</p></div></div>`;
  if (!auRows || reload) {
    if (!CLOUD || !navigator.onLine) { $('#auBody').innerHTML = '<p class="tn-mut" style="text-align:center">السجل محفوظ في الخادم — يحتاج اتصالاً بالإنترنت</p>'; return; }
    const r = await api('auditList', { limit: 800 }).catch(() => null);
    if (!r || !r.ok) { $('#auBody').innerHTML = `<p class="tn-mut" style="text-align:center">${esc((r && r.error) || 'تعذّر جلب السجل')}${r && r.error === 'unknown_action' ? ' — حدّث الخادم من «الخادم والتحديثات»' : ''}</p>`; return; }
    auRows = r.rows || [];
  }
  auRender();
}
window.auditLog = auditLog;
const auTr = s => esc(s).replace(/\b[a-z_]+\b/g, w => STATUS[w] || (TK_ST[w] && TK_ST[w][0]) || ({ approved: 'معتمد', rejected: 'مرفوض', pending: 'معلّق', disputed: 'معترض', signed: 'موقّع', draft: 'مسودة', new: 'جديد', in: 'حضور', out: 'انصراف' })[w] || w);
function auRender() {
  const q = auF.q.trim(), bad = x => /مرفوض|فاشل/.test(x.action);
  const L = auRows.filter(x => auF.t === 'all' || (auF.t === 'bad' ? bad(x) : auF.t === 'att' ? /^att|spot|payAdjust/.test(x.type) : x.type === auF.t))
    .filter(x => !q || [x.name, x.summary, x.changes, x.action, AU_T[x.type]].join(' ').includes(q));
  const ch = s => esc(s).replace(/(^|\| )([a-zA-Z]+):/g, (m, p, k) => `${p}<b>${AU_K[k] || k}:</b>`);
  const dn = new Date().toDateString(), nT = auRows.filter(x => new Date(x.at).toDateString() === dn).length;
  $('#auBody').innerHTML = `<div class="ct-kpi" style="grid-template-columns:repeat(3,1fr)"><div><b>${auRows.length}</b><small>آخر العمليات</small></div><div><b>${nT}</b><small>اليوم</small></div><div><b style="color:#f87171">${auRows.filter(bad).length}</b><small>مرفوض / فاشل</small></div></div>
    <input class="tn-in" placeholder="🔍 بحث بالاسم أو العقد أو الوحدة…" value="${esc(auF.q)}" oninput="auF.q=this.value;clearTimeout(window._auT);window._auT=setTimeout(auRender,250)" style="margin:10px 0">
    <div class="au-f">${AU_F.map(([k, l]) => `<button class="${auF.t === k ? 'on' : ''}" onclick="auF.t='${k}';auRender()">${l}</button>`).join('')}</div>
    <button class="btn sm sec" style="margin:8px 0" onclick="auditLog(true)">↻ تحديث</button>
    ${L.slice(0, 300).map(x => { const u = S.users.find(y => y.id === x.uid); return `<div class="au-it"><div class="au-av">${u ? avatarHTML(u, 'au-a') : `<span class="au-a">${String(x.uid).startsWith('t:') ? '🏠' : '?'}</span>`}</div><div class="sp">
      <div class="au-h"><b>${esc(x.name || '—')}</b><span style="color:${AU_C[x.action] || '#fbbf24'}">${esc(x.action)}</span><span class="au-t">${esc(AU_T[x.type] || x.type)}</span></div>
      <div class="au-s">${auTr(x.summary || '')}</div>${x.changes ? `<div class="au-c">${ch(x.changes)}</div>` : ''}<div class="au-d">${fmtDT(x.at)}${x.device ? ` • 📱 ${esc(x.device)}` : ''}</div></div></div>`; }).join('') || '<p class="tn-mut" style="text-align:center">لا توجد عمليات مطابقة</p>'}
    ${L.length > 300 ? `<p class="tn-mut" style="text-align:center">يُعرض أحدث 300 من ${L.length} — استخدم البحث للتضييق</p>` : ''}`;
}
window.auRender = auRender;

/* --- نظام التصميم الموحد: إبراز التبويب النشط داخل الشريط الأفقي تلقائياً --- */
(() => {
  let t = null;
  const fix = () => document.querySelectorAll('.tabs,.ct-tabs,.tn-tabs').forEach(bar => {
    const on = bar.querySelector('.btn:not(.sec),.on'); if (!on || bar.scrollWidth <= bar.clientWidth + 2) return;
    const r = on.getBoundingClientRect(), br = bar.getBoundingClientRect();
    if (r.left < br.left || r.right > br.right) bar.scrollLeft += (r.left + r.width / 2) - (br.left + br.width / 2);
  });
  const go = () => { clearTimeout(t); t = setTimeout(fix, 30); };
  const start = () => { const app = document.getElementById('app'); if (app) new MutationObserver(go).observe(app, { childList: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
