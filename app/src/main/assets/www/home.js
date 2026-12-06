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
  cash: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  list: '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  grid: '<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
  bld: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>',
  money: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  gear: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  eye: '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  out: '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'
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
  const unread = notifications().filter(x => !S.notifRead.includes(x.k)).length;
  // التنبيه الذكي حسب الأولوية
  let al = null;
  if (urgentT && can('maint')) al = ['🚨', `${urgentT} بلاغ صيانة طارئ مفتوح`, 'اضغط لمتابعة البلاغات وتعيين الفني', "view(maintAdmin)"];
  else if (disputes && can('handover')) al = ['⚠', `${disputes} اعتراض من مستأجر على محضر`, 'راجع المحضر وعدّله ثم أعد إرساله', "view(handoverCenter,'pend')"];
  else if ((ending || expired) && can('contracts')) al = ['⚡', `تنبيه استباقي: ${expired ? expired + ' عقد منتهي' + (ending ? ' و' : '') : ''}${ending ? ending + ' عقد ينتهي خلال 60 يوماً' : ''}`, 'اضغط لمراجعة العقود وإرسال إشعار التجديد أو الإخلاء', "ctTab='radar';ctF.t='soon';view(contractsCenter)"];
  else if (late && (can('collect') || can('contracts'))) al = ['💰', `${late} عقد عليه دفعة متأخرة`, 'اضغط لمتابعة التحصيل', 'view(collectView)'];
  else if (leadsN && can('contracts')) al = ['📤', `${leadsN} طلب تأجير جديد من المسوقين`, 'اضغط لإنشاء العقود', "ctTab='radar';view(contractsCenter)"];
  const card = (show, cls, ic, badge, bcls, title, desc, go) => show ? `<button class="hm-card" onclick="${go}"><div class="hm-top"><span class="hm-ic ${cls}">${ic}</span>${badge ? `<span class="hm-badge ${bcls}">${badge}</span>` : ''}</div><div><b>${title}</b><small>${desc}</small></div></button>` : '';
  const ops = [
    card(can('contracts'), 'g', HI.doc, ending + expired ? `${ending + expired} تنبيه` : waitSign ? `${waitSign} بانتظار توقيع` : 'محدّث', ending + expired ? 'warn' : '', 'إدارة العقود والتقبيل', 'إنشاء، ترحيل العقود السابقة، والتنبيهات', "ctTab='radar';view(contractsCenter)"),
    card(can('field'), 'e', HI.radar, 'GPS', 'live', 'رادار المعاينات الميدانية', 'الشواغر القريبة والحجز المبدئي 24 ساعة', 'view(fieldRadar)'),
    card(can('handover'), 'b', HI.key, hoN ? `${hoN} مهمة` : disputes ? `${disputes} اعتراض` : 'لا مهام معلقة', hoN || disputes ? 'warn' : '', 'التسليم والاستلام', 'محاضر الإخلاء، العدادات، وحصر التلفيات', 'view(handoverCenter)'),
    card(can('maint'), 'a', HI.wrench, urgentT ? `${urgentT} طارئ` : openT ? `${openT} مفتوح` : 'مكتمل', urgentT ? 'bad' : openT ? 'warn' : 'live', 'الصيانة والبلاغات', 'توزيع أوامر العمل والمحادثة وعروض الأسعار', 'view(maintAdmin)'),
    card(can('collect') && Array.isArray(ME.perms), 'g', HI.cash, late ? `${late} متأخر` : '', late ? 'warn' : '', 'التحصيل وجدولة الدفعات', 'المتأخرات والتذكيرات وتسجيل السداد', 'view(collectView)'),
    card(can('leasing'), 'b', HI.mega, `${ready} شواغر`, '', 'التأجير والإعلانات', 'مشاركة الشواغر الجاهزة عبر واتساب', 'view(leasing)')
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
    <div class="hm-brand">${LOGO('hm-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><small>${esc(ME.name)} • ${esc(ME.keyMaster ? 'مدير النظام (صلاحية كاملة)' : roleOf(ME) ? roleOf(ME).title : ME.title || ROLES[ME.role])}</small></div></div>
    <button class="hm-ib hm-sync" id="sync" onclick="syncNow()" aria-label="المزامنة"></button><button class="hm-ib" onclick="showNotifs()" aria-label="التنبيهات">${HI.bell}${unread ? `<span class="hm-dot">${unread > 9 ? '9+' : unread}</span>` : ''}</button></header>
  <main class="hm-wrap">
    ${can('dash') ? `<section class="hm-kpi"><button onclick="view(unitList,'all')"><b>${U.length}</b><small>إجمالي الوحدات</small></button><button onclick="view(unitList,'vacant_ready')"><b style="color:#10b981">${ready}</b><small>شاغرة وجاهزة</small></button>
      <button onclick="ctTab='radar';ctF.t='soon';view(contractsCenter)"><b style="color:#f59e0b">${ending}</b><small>ينتهي قريباً</small></button><button onclick="view(pendingList)"><b style="color:#60a5fa">${pendIns + waitSign}</b><small>بانتظار اعتماد</small></button></section>` : ''}
    ${al ? `<button class="hm-alert" onclick="${al[3]}"><span>${al[0]}</span><div class="sp"><b>${al[1]}</b><small>${al[2]}</small></div><span class="gold">➔</span></button>` : ''}
    ${hero ? `<button class="hm-hero" onclick="${hero[2]}"><span class="hm-hic">${HI.cam}</span><div class="sp"><b>${hero[0]}</b><small>${hero[1]}</small></div><span>←</span></button>` : ''}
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
  const initials = String(ME.name || '').replace(/^(المهندس|الشيخ|الأستاذ)\s+/, '').split(/\s+/).slice(0, 2).map(w => w[0]).join(' ');
  const g1 = [it(ME.keyMaster, HI.users, 'المستخدمون والصلاحيات', "view(rbacCenter,'dir')", 'RBAC'), it(isApprover(ME) || ME.payroll, HI.cash, 'الموارد البشرية والرواتب', "view(hrCenter,'live')"), it(ME.keyMaster, HI.eye, 'معاينة شاشة موظف', "view(rbacCenter,'dir')", '', '#34d399'), it(ME.keyMaster || !Array.isArray(ME.perms), HI.shield, 'الحضور والانصراف', 'view(marketingTeam)')].join('');
  const adm = ME.role === 'admin' && can('settings');
  const g2 = [it(adm, HI.bld, 'العمائر والوحدات', "openSettings('b')"), it(adm, HI.money, 'لائحة أسعار التلفيات', "openSettings('p')"), it(adm, HI.doc, 'العقود (الإعدادات)', "openSettings('c')"), it(ME.keyMaster, HI.gear, 'الخادم والتحديثات', "openSettings('s')")].join('');
  const g3 = [it(can('contracts'), HI.doc, 'إدارة العقود والتنبيهات', "ctTab='radar';view(contractsCenter)"), it(can('handover'), HI.key, 'التسليم والاستلام', 'view(handoverCenter)'), it(can('maint'), HI.wrench, 'الصيانة والبلاغات', 'view(maintAdmin)'), it(can('collect'), HI.cash, 'التحصيل', 'view(collectView)'), it(can('field'), HI.radar, 'رادار المعاينات', 'view(fieldRadar)'), it(can('leasing'), HI.mega, 'التأجير والإعلانات', 'view(leasing)'), it(can('units'), HI.list, 'المطابقات بانتظار الاعتماد', 'view(pendingList)')].join('');
  return `<div class="dr-bd" onclick="closeDrawer()"></div><aside class="dr" role="dialog" aria-label="القائمة">
    <div class="dr-hd"><div class="dr-prof"><span class="dr-av">${esc(initials || 'م')}</span><div><b>${esc(ME.name)}</b><small>${esc(ME.keyMaster ? 'مدير إدارة الأملاك والمشاريع' : roleOf(ME) ? roleOf(ME).title : ME.title || ROLES[ME.role])}</small><span class="dr-role">${ME.keyMaster || ME.role === 'admin' && !Array.isArray(ME.perms) ? '✔ صلاحية كاملة' : '✔ صلاحيات المسمى الوظيفي'}</span></div></div></div>
    <div class="dr-body">${g1 ? `<div class="dr-grp">الموارد البشرية والمستخدمون</div>${g1}` : ''}${g3 ? `<div class="dr-grp">الأقسام</div>${g3}` : ''}${g2 ? `<div class="dr-grp">إعدادات النظام واللوائح</div>${g2}` : ''}</div>
    <div class="dr-ft"><div class="tn-mut" style="font-size:10.5px;margin-bottom:8px;text-align:center">${esc(APP_VERSION)}</div><button class="dr-out" onclick="closeDrawer();logout()">${HI.out} تسجيل الخروج الآمن</button></div></aside>`;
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
    if (!open && sx > innerWidth - 28 && dx > 55 && dy < 60) openDrawer();
    else if (open && dx < -55 && dy < 60) closeDrawer();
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
