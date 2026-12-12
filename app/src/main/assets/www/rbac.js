/* ================= الموارد البشرية والصلاحيات الذكية (RBAC) =================
   المسمى الوظيفي ← شاشة الدخول التلقائية + الأقسام المفعّلة + نطاق العمائر
   إدارة المستخدمين والصلاحيات بيد المهندس عبدالرؤوف فقط (keyMaster) */

const MODS = {
  dash: 'لوحة القيادة والمؤشرات', units: 'المطابقة والجرد الميداني', contracts: 'العقود والتقبيل والترحيل', collect: 'التحصيل وتسجيل السداد',
  handover: 'التسليم والاستلام', maint: 'إدارة الصيانة والبلاغات', leasing: 'التأجير والشواغر والإعلانات', field: 'المعاينات الميدانية (GPS)',
  hr: 'الموارد البشرية والرواتب', acct: 'المحاسبة والفواتير', settings: 'الإعدادات ولائحة الأسعار'
};
const ROLE_MATRIX = {
  general_manager: { title: 'المدير العام', base: 'admin', landing: 'لوحة القيادة التنفيذية والتقارير', go: 'home', mods: ['dash', 'units', 'contracts', 'collect', 'handover', 'maint', 'leasing', 'hr', 'acct'] },
  director: { title: 'مدير إدارة الأملاك والمشاريع', base: 'admin', landing: 'لوحة التحكم الشاملة (صلاحية كاملة)', go: 'home', mods: Object.keys(MODS) },
  engineer: { title: 'مهندس مشاريع / تشغيل', base: 'inspector', landing: 'الصيانة والبلاغات واعتماد الأعمال', go: 'maint', mods: ['maint', 'units', 'handover'] },
  supervisor: { title: 'مشرف تشغيل وصيانة', base: 'inspector', landing: 'رادار العمليات الميدانية وتوزيع المهام', go: 'maint', mods: ['maint', 'handover', 'units'], approvals: ['supervisor'] },
  marketing_head: { title: 'رئيس قسم التسويق والعقود', base: 'inspector', landing: 'مركز العقود والتقبيل والتسويق', go: 'contracts', mods: ['contracts', 'collect', 'leasing', 'handover'] },
  marketer: { title: 'مسوق عقاري', base: 'inspector', landing: 'قسم التسويق والشقق الشاغرة', go: 'leasing', mods: ['leasing'] },
  field_marketer: { title: 'مسوق ميداني', base: 'inspector', landing: 'رادار المعاينات الميدانية والشواغر القريبة (GPS)', go: 'field', mods: ['field', 'leasing'] },
  accountant: { title: 'محاسب', base: 'inspector', landing: 'مركز المحاسبة والفواتير', go: 'acct', mods: ['acct', 'collect', 'dash'] },
  collector: { title: 'محصل مالي', base: 'inspector', landing: 'قسم التحصيل وجدولة الدفعات', go: 'collect', mods: ['collect'] },
  inspector: { title: 'مراقب جرد وتسليم', base: 'inspector', landing: 'قسم الجرد والتسليم والإخلاء', go: 'handover', mods: ['handover', 'units'] },
  technician: { title: 'فني صيانة (سباك/كهربائي/دهان)', base: 'tech', landing: 'قسم الصيانة والبلاغات الفنية', go: 'tech', mods: [] },
  guard: { title: 'حارس عمارة', base: 'marketing', landing: 'بوابة الحارس: البصمة الجغرافية والبلاغات', go: 'att', mods: [] },
  worker: { title: 'عامل نظافة / خدمات', base: 'marketing', landing: 'البصمة الجغرافية ومهام التجهيز', go: 'att', mods: [] }
};
const BASE_NOTE = { tech: 'مهامه وبلاغاته فقط + المحادثة مع المستأجر', marketing: 'الحضور والانصراف بالبصمة الجغرافية وطلباته وراتبه' };
// هل القسم مفعّل للمستخدم الحالي؟ (المستخدمون القدامى بلا مصفوفة صلاحيات: كل شيء كما كان)
const can = m => !!(ME && (ME.keyMaster || !Array.isArray(ME.perms) || ME.perms.includes(m)));
const inScope = bId => !!(!ME || ME.keyMaster || !Array.isArray(ME.scope) || !ME.scope.length || ME.scope.includes(bId));
const roleOf = u => ROLE_MATRIX[u && u.jobRole] || null;
function landingFn(u) {
  const r = roleOf(u), g = r ? r.go : null;
  if (u.role === 'tech') return techHome;
  if (u.role === 'marketing') return marketingHome;
  return { acct: acctHub, maint: maintAdmin, contracts: contractsCenter, leasing: leasing, field: fieldRadar, collect: collectView, handover: handoverCenter }[g] || home;
}

// الدخول التلقائي لشاشة المسمى، مع بقاء «الرئيسية» خلفها للتنقل بين أقسامه
function goLanding(u) { const fn = landingFn(u); stack = []; window._landed = false; if (fn !== home && u.role !== 'tech' && u.role !== 'marketing') { stack.push([home, []]); window._landed = true; } view(fn); }
/* ---------- شاشة الموارد البشرية والصلاحيات (للمهندس) ---------- */
let rbTab = 'add', rbForm = null;
function rbacCenter(tab) {
  if (!ME || !ME.keyMaster) return home();
  if (tab) rbTab = tab;
  const T = (k, l) => `<button class="${rbTab === k ? 'on' : ''}" onclick="rbacCenter('${k}')">${l}</button>`;
  $('#app').innerHTML = hdr('الموارد البشرية والصلاحيات') + `<div class="wrap tn-x">
    <div class="ho-head"><div>${LOGO('tn-logo')}</div><div class="sp"><b>الموارد البشرية والصلاحيات</b><small>المسمى الوظيفي يحدد شاشة الدخول والأقسام المتاحة</small></div></div>
    <button class="btn sec" style="margin:0 0 8px" onclick="view(liveMonitor)">📡 المراقبة المباشرة للموظفين</button><button class="btn sec" style="margin:0 0 8px" onclick="view(tnAccess)">🔑 بيانات دخول المستأجرين (نسيان الدخول)</button><div class="ct-tabs" style="grid-template-columns:1fr 1fr">${T('add', '+ إضافة موظف وصلاحية')}${T('dir', `👥 دليل الموظفين (${S.users.filter(u => !u.disabled).length})`)}</div>
    ${rbTab === 'dir' ? `<input class="tn-in" placeholder="🔍 ابحث بالاسم أو اسم الدخول أو الجوال" oninput="rbFind(this.value)">` + rbDir() : rbAdd()}</div>`;
}
window.rbacCenter = rbacCenter;
function rbAdd() {
  const e = rbForm && rbForm.id ? S.users.find(x => x.id === rbForm.id) : null;
  if (!rbForm) rbForm = { jobRole: 'marketer', mods: [...ROLE_MATRIX.marketer.mods], scope: [] };
  const F = rbForm, r = ROLE_MATRIX[F.jobRole];
  return `<div class="ho-box"><div class="ho-sec">${e ? 'تعديل صلاحيات: ' + esc(e.name) : 'بيانات الموظف والمسمى الوظيفي'}</div>
    <div class="rb-photo"><span class="rb-pw" onclick="rbPhoto()">${avatarHTML({ name: F.name || '', photo: F.photo }, 'rb-pav')}<i>📷</i></span><div class="sp"><b>صورة الموظف</b><small>تظهر في دليل الموظفين وسجل الرقابة والقائمة الجانبية</small>
      <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm sec" onclick="rbPhoto()">${F.photo ? 'تغيير الصورة' : '📷 التقاط / اختيار صورة'}</button>${F.photo ? '<button class="btn sm red" onclick="rbPhoto(1)">حذف</button>' : ''}</div></div></div>
    <div class="tk-g2"><div><label class="ct-l">اسم الموظف الكامل</label><input id="rb_name" class="tn-in" value="${esc(F.name || '')}" placeholder="مثال: مصعب / فخري / إسلام"></div>
      <div><label class="ct-l">رقم الجوال (اسم الدخول)</label><input id="rb_phone" class="tn-in" inputmode="tel" value="${esc(F.phone || '')}" placeholder="05xxxxxxxx" ${e ? 'disabled' : ''}></div></div>
    <div class="tk-g2"><div><label class="ct-l">المسمى الوظيفي</label><select id="rb_role" class="tn-in" onchange="rbRole(this.value)">${Object.entries(ROLE_MATRIX).map(([k, v]) => `<option value="${k}" ${F.jobRole === k ? 'selected' : ''}>${v.title}</option>`).join('')}</select></div>
      <div><label class="ct-l">الراتب الشهري الأساسي (ريال)</label><input id="rb_sal" type="number" class="tn-in" value="${esc(F.salary || '')}"></div></div>
    <label class="ct-l">نطاق العمائر المخصصة للموظف</label>
    <div class="rb-scope"><label><input type="checkbox" ${!F.scope.length ? 'checked' : ''} onchange="rbScope('all',this.checked)"> جميع العمائر (${S.buildings.length})</label>${S.buildings.map(b => `<label><input type="checkbox" ${F.scope.includes(b.id) ? 'checked' : ''} onchange="rbScope('${b.id}',this.checked)"> ${esc(b.name)}</label>`).join('')}</div>
    <div class="rb-route"><b>🎯 شاشة الدخول التلقائية: ${r.landing}</b>
      ${r.base === 'admin' || r.base === 'inspector' ? `<small>الأقسام المفعّلة لهذا المسمى (اضغط للتعديل المرن):</small><div class="rb-chips">${Object.entries(MODS).map(([k, l]) => `<button class="${F.mods.includes(k) ? 'on' : ''}" onclick="rbMod('${k}')">${F.mods.includes(k) ? '✔' : '＋'} ${l}</button>`).join('')}</div>`
      : `<small>${BASE_NOTE[r.base]}</small>${r.base === 'marketing' ? '<small class="gold">بعد الحفظ تُحدَّد مواعيد الدوام وموقع البصمة (نطاق العمارة).</small>' : ''}`}
      ${r.approvals ? `<small class="ok">+ اعتماد الطلبات والتحقق المفاجئ (مستوى مشرف)</small>` : ''}</div>
    <button class="tn-gold" onclick="rbSave()">✔ ${e ? 'حفظ التعديلات' : 'حفظ الموظف وتفعيل حسابه وصلاحياته فوراً'}</button>
    ${e ? `<button class="btn sec" style="margin-top:8px" onclick="rbForm=null;rbacCenter('dir')">إلغاء</button>` : ''}</div>
    <p class="tn-mut">🔒 الإعدادات العليا وإدارة المستخدمين وخزنة الأصول وكشوف الحضور ومسيرات الرواتب لا تظهر إلا لمن فُعّلت له.</p>`;
}
window.rbPhoto = async rm => { rbKeep(); if (rm) rbForm.photo = null; else { const d = await pickPhoto(); if (!d) return; rbForm.photo = d; } rbacCenter('add'); };
const rbKeep = () => { const v = id => ($('#' + id) || {}).value || ''; Object.assign(rbForm, { name: v('rb_name'), phone: v('rb_phone') || rbForm.phone, salary: v('rb_sal') }); };
window.rbRole = k => { rbKeep(); rbForm.jobRole = k; rbForm.mods = [...ROLE_MATRIX[k].mods]; rbacCenter('add'); };
window.rbMod = k => { rbKeep(); const M = rbForm.mods, i = M.indexOf(k); if (i >= 0) M.splice(i, 1); else M.push(k); rbacCenter('add'); };
window.rbScope = (id, on) => { rbKeep(); if (id === 'all') rbForm.scope = []; else { rbForm.scope = rbForm.scope.filter(x => x !== id); if (on) rbForm.scope.push(id); } rbacCenter('add'); };
const rbPass = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; let p = ''; const a = crypto.getRandomValues(new Uint8Array(8)); a.forEach(x => p += c[x % c.length]); return p + '7'; };
window.rbSave = async () => {
  rbKeep();
  const F = rbForm, r = ROLE_MATRIX[F.jobRole], phone = String(F.phone || '').replace(/\D/g, ''), name = String(F.name || '').trim();
  const e = F.id ? S.users.find(x => x.id === F.id) : null;
  if (!name) return toast('أدخل اسم الموظف');
  if (!e && phone.length < 9) return toast('أدخل رقم جوال صحيح — يُستخدم كاسم دخول');
  if (!navigator.onLine || !CLOUD) return toast('إدارة الموظفين تحتاج اتصالاً بالإنترنت');
  const user = e ? e.user : '0' + phone.slice(-9);
  if (!e && S.users.some(x => String(x.user) === user)) return toast('هذا الجوال مسجّل لمستخدم آخر');
  const mods = r.base === 'admin' || r.base === 'inspector' ? F.mods.filter(k => MODS[k]) : [];
  const rec = Object.assign(e || { id: 'u_' + uid(), deviceId: null, mustChange: true, user }, {
    name, title: r.title, jobRole: F.jobRole, role: r.base, perms: mods, scope: F.scope.slice(), phone: '0' + (phone || String((e || {}).phone || '').replace(/\D/g, '')).slice(-9),
    payroll: mods.includes('hr') || !!(e && e.payroll && mods.includes('hr')),
    approvals: r.approvals ? r.approvals.slice() : ((e && e.approvals) || []).filter(a => a !== 'supervisor' || F.jobRole === 'supervisor')
  });
  if (F.photo) rec.photo = F.photo; else delete rec.photo;
  const pin = e ? null : rbPass();
  toast('جاري الحفظ…');
  const r1 = await api('push', { records: [{ type: 'users', id: rec.id, data: cleanRec('users', rec) }] });
  if (!r1 || !r1.ok || (r1.rejected || []).length) return toast((r1 && (r1.reasons || [])[0]) || 'تعذّر حفظ الموظف');
  if (pin) { const r2 = await api('setCreds', { userId: rec.id, pin }); if (!r2 || !r2.ok) return toast((r2 && r2.error) || 'تعذّر حفظ الرمز'); }
  if (!e) S.users.push(rec);
  SNAP['users|' + rec.id] = JSON.stringify(cleanRec('users', rec)); await kvSet('state', S); await kvSet('snap', SNAP);
  const sal = +F.salary;
  if (sal > 0) { const h = Object.assign({}, (S.hrProfiles || []).find(x => x.id === rec.id) || { id: rec.id }, { basic: sal }); const r3 = await api('push', { records: [{ type: 'hrProfiles', id: rec.id, data: h }] }).catch(() => null); if (r3 && r3.ok) { const L = S.hrProfiles || (S.hrProfiles = []), i = L.findIndex(x => x.id === rec.id); if (i >= 0) L[i] = h; else L.push(h); } }
  rbForm = null; rbTab = 'dir'; rbacCenter('dir');
  if (pin) rbCreds(rec, pin);
  else toast('تم حفظ الصلاحيات ✅');
  if (r.base === 'marketing' && !e) setTimeout(() => toast('حدّد مواعيد دوامه وموقع البصمة من «الحضور والانصراف»', 5000), 3500);
};
function rbCreds(u, pin) {
  modal(`<h2>✔ تم تفعيل حساب ${esc(u.name)}</h2><div class="card"><div>اسم الدخول: <b style="direction:ltr;display:inline-block">${esc(u.user)}</b></div><div>الرمز المؤقت: <b style="direction:ltr;display:inline-block">${esc(pin)}</b></div><div class="muted">يُطلب منه تغييره عند أول دخول.</div></div>
    <p class="muted">🎯 يفتح له تلقائياً: ${roleOf(u) ? roleOf(u).landing : ''}</p><button class="btn" id="rbWa">📲 إرسال بيانات الدخول عبر واتساب</button>`).querySelector('#rbWa').onclick = () => rbSend(u, pin);
}
function rbSend(u, pin) {
  const txt = `السلام عليكم ${u.name}\nتم تفعيل حسابك في تطبيق شركة منصور عبدالمحسن الرصيص العقارية (${roleOf(u) ? roleOf(u).title : ''}).\nالرابط: https://abdr5381-lang.github.io/alrusais-pro/\nتطبيق الأندرويد: https://github.com/abdr5381-lang/alrusais-pro/releases/latest/download/AlRusaisPro.apk\nاسم الدخول: ${u.user}${pin ? `\nالرمز المؤقت: ${pin} (غيّره عند أول دخول)` : ''}`;
  const ph = '966' + String(u.phone || u.user || '').replace(/\D/g, '').replace(/^0/, '').slice(-9);
  if (A && A.shareWhatsApp && !pin) return A.shareWhatsApp(txt);
  location.href = `https://wa.me/${ph}?text=${encodeURIComponent(txt)}`;
}
window.rbResend = async id => {
  const u = S.users.find(x => x.id === id); if (!u) return;
  form('إرسال بيانات الدخول — ' + esc(u.name), [{ k: 'reset', l: 'الرمز السري', v: '1', opts: [['1', 'إنشاء رمز مؤقت جديد وإرساله'], ['', 'إرسال الرابط واسم الدخول فقط']] }], async o => {
    if (!o.reset) { setTimeout(() => rbSend(u, null), 50); return; }
    const pin = rbPass(); u.mustChange = true;
    const r1 = await api('push', { records: [{ type: 'users', id: u.id, data: cleanRec('users', u) }] }); const r2 = r1 && r1.ok ? await api('setCreds', { userId: u.id, pin }) : null;
    if (!r2 || !r2.ok) { toast('تعذّر إنشاء الرمز'); return false; }
    SNAP['users|' + u.id] = JSON.stringify(cleanRec('users', u)); setTimeout(() => rbCreds(u, pin), 60);
  });
};
function rbDir() {
  const L = S.users.filter(u => !u.disabled).sort((a, b) => (b.keyMaster ? 1 : 0) - (a.keyMaster ? 1 : 0));
  const scopeTxt = u => !Array.isArray(u.scope) || !u.scope.length ? 'جميع العمائر' : u.scope.map(id => bld(id).name).join('، ');
  return L.map(u => { const r = roleOf(u);
    return `<div class="rb-card"><div class="ho-top"><span class="rb-pw sm" onclick="setUserPhoto('${u.id}')" title="صورة الموظف">${avatarHTML(u, 'rb-dav')}<i>📷</i></span><div class="sp"><b>${esc(u.name)}</b><div class="tn-mut">دخول: ${esc(u.user)}${u.phone && u.phone !== u.user ? ' • ' + esc(u.phone) : ''} • النطاق: ${esc(scopeTxt(u))}</div></div><span class="rb-badge">${esc(u.keyMaster ? 'المهندس — صلاحية كاملة' : r ? r.title : (u.title || ROLES[u.role]))}</span></div>
      <div class="rb-land">🎯 يفتح له تلقائياً: <b>${u.keyMaster ? 'لوحة التحكم الكاملة' : r ? r.landing : 'الرئيسية (صلاحيات النظام السابقة)'}</b></div>
      ${!u.keyMaster ? `<div class="ct-acts"><button class="wa" onclick="rbPreview('${u.id}')">👁️ معاينة شاشته</button><button onclick="rbEdit('${u.id}')">✎ الصلاحيات</button><button class="gold" onclick="rbResend('${u.id}')">📲 إرسال الدخول</button><button class="wa" style="background:#ef4444;color:#fff" onclick="rbPurge('${u.id}')">🗑 حذف نهائي</button></div>` : ''}</div>`; }).join('');
}
window.rbEdit = id => {
  const u = S.users.find(x => x.id === id); if (!u) return;
  const jr = u.jobRole && ROLE_MATRIX[u.jobRole] ? u.jobRole : u.role === 'tech' ? 'technician' : u.role === 'marketing' ? 'worker' : u.role === 'admin' ? 'director' : 'inspector';
  rbForm = { id, name: u.name, phone: u.phone || u.user, jobRole: jr, mods: Array.isArray(u.perms) ? u.perms.slice() : [...ROLE_MATRIX[jr].mods], scope: Array.isArray(u.scope) ? u.scope.slice() : [], photo: u.photo || null, salary: ((S.hrProfiles || []).find(x => x.id === id) || {}).basic || '' };
  rbacCenter('add');
};
window.rbPreview = id => {
  const u = S.users.find(x => x.id === id), r = roleOf(u), mods = Array.isArray(u.perms) ? u.perms : null;
  const hidden = Object.entries(MODS).filter(([k]) => mods && !mods.includes(k)).map(([, l]) => l);
  const ov = document.createElement('div'); ov.className = 'tk-ov'; ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.innerHTML = `<div class="tk-dr tn-x" style="border-top-color:#34d399;height:85vh"><div class="tk-dh"><div class="sp"><div class="tk-dt" style="color:#34d399">شاشة الموظف: ${esc(u.name)} (${esc(r ? r.title : u.title || ROLES[u.role])})</div><div class="tk-ds">النطاق المصرح: ${!Array.isArray(u.scope) || !u.scope.length ? 'جميع العمائر' : esc(u.scope.map(b => bld(b).name).join('، '))}</div></div><button class="tn-ib" onclick="this.closest('.tk-ov').remove()">✕</button></div>
    <div class="tk-body"><div class="ho-box" style="border:1.5px solid var(--g)"><div class="tn-mut">القسم المفتوح تلقائياً عند تسجيل الدخول:</div><div class="gold" style="font-size:16px;font-weight:900;margin-top:4px">${r ? r.landing : 'الرئيسية'}</div></div>
      <div class="ho-box"><div class="ho-sec ok">✔ الأقسام المتاحة في شاشته:</div>${u.role === 'tech' || u.role === 'marketing' ? `<div class="rb-li">• ${BASE_NOTE[u.role]}</div>` : (mods || Object.keys(MODS)).map(k => `<div class="rb-li">• ${MODS[k]}</div>`).join('')}${u.payroll ? '<div class="rb-li">• مسيرات الرواتب</div>' : ''}${u.attManager ? '<div class="rb-li">• كشوف الحضور والسلفي</div>' : ''}${u.vault ? '<div class="rb-li">• خزنة الجرد والأصول</div>' : ''}${(u.approvals || []).length ? '<div class="rb-li">• اعتماد الطلبات والتحقق المفاجئ</div>' : ''}</div>
      <div class="rb-lock">🔒 <b>الحماية والخصوصية:</b> مخفي عنه: إدارة المستخدمين والصلاحيات${hidden.length ? '، ' + hidden.join('، ') : ''}${u.vault ? '' : '، الخزنة'}${u.payroll ? '' : '، مسيرات الرواتب'}${u.attManager ? '' : '، كشوف الحضور'}. والخادم يرفض أي تعديل خارج أقسامه.</div></div></div>`;
  document.body.appendChild(ov);
};

/* ---------- رادار المعاينات الميدانية (المسوق الميداني) ---------- */
const holdActive = u => u && u.hold && u.hold.until > Date.now();
async function fieldRadar() {
  $('#app').innerHTML = hdr('رادار المعاينات الميدانية', !!(stack.length > 1)) + `<div class="wrap tn-x"><p class="tn-mut">جاري تحديد موقعك عبر GPS…</p></div>`;
  const fix = await freshFix();
  const B = S.buildings.filter(b => inScope(b.id)).map(b => ({ b, d: fix && b.lat != null ? dist(fix, b) : null, vac: S.units.filter(u => u.bId === b.id && (u.status === 'vacant_ready' || u.status === 'vacant_check')) })).filter(x => x.vac.length).sort((x, y) => (x.d ?? 1e12) - (y.d ?? 1e12));
  const guards = bId => S.users.filter(u => !u.disabled && u.jobRole === 'guard' && (!Array.isArray(u.scope) || !u.scope.length || u.scope.includes(bId)) && u.phone);
  const myLeads = (S.leads || []).filter(l => l.by === ME.id).sort((a, b) => b.at - a.at).slice(0, 5);
  $('#app').innerHTML = hdr('رادار المعاينات الميدانية', !!(stack.length > 1)) + `<div class="wrap tn-x">
    ${fix ? `<div class="ej-bar" style="margin-bottom:12px"><div><span>موقعك:</span> <b>${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}</b></div><div><span>الدقة:</span> <b>±${Math.round(fix.acc)} م</b></div></div>` : '<div class="ho-box bad">تعذّر تحديد الموقع — فعّل GPS</div>'}
    <div class="tn-title"><span>الشواغر القريبة منك</span><button class="tn-link" onclick="fieldRadar()">↻ تحديث</button></div>
    ${B.map(({ b, d, vac }) => { const G = guards(b.id), inside = d != null && d <= (b.radius || 100);
      return `<div class="ho-box"><div class="ho-top"><div><b class="gold">${esc(b.name)}</b><div class="tn-mut">${esc(b.district || '')} • ${vac.length} وحدة شاغرة</div></div><span class="ho-tag ${inside ? 'in' : 'wait'}">${d == null ? 'بلا موقع' : inside ? '📍 داخل النطاق' : d > 1000 ? (d / 1000).toFixed(1) + ' كم' : Math.round(d) + ' م'}</span></div>
        <div class="ct-acts" style="margin-top:0;padding-top:0;border:none">${b.lat != null ? `<button onclick="location.href='https://maps.google.com/?daddr=${b.lat},${b.lng}'">🧭 الاتجاهات</button>` : ''}${G.map(g => `<button class="wa" onclick="location.href='tel:${esc(g.phone)}'">📞 الحارس ${esc(g.name.split(' ')[0])}</button>`).join('')}${G[0] ? `<button class="wa" onclick="fieldGuardWa('${G[0].id}','${b.id}')">💬 فتح الشقة</button>` : ''}</div>
        ${vac.map(u => { const h = holdActive(u); return `<div class="fr-unit"><div class="sp"><b>${esc(u.no)}</b> <small class="tn-mut">${esc(u.type || '')}${u.rent ? ' • ' + money(u.rent) + '/سنة' : ''}</small>${h ? `<div class="warn" style="font-size:11.5px">⏳ محجوزة مبدئياً${h && u.hold.by !== ME.id ? ' لمسوق آخر' : ''} حتى ${fmtDT(u.hold.until)}${u.hold.name ? ' — ' + esc(u.hold.name) : ''}</div>` : ''}</div>
          <div class="fr-acts"><button onclick="fieldVisit('${u.id}')">📍 معاينة</button>${!h || u.hold.by === ME.id ? `<button onclick="fieldHold('${u.id}')">${h ? 'إلغاء الحجز' : '⏳ حجز 24س'}</button>` : ''}<button class="gold" onclick="fieldLead('${u.id}')">📤 مستأجر</button><button onclick="shareUnit('${u.id}')">📲</button></div></div>`; }).join('')}</div>`; }).join('') || '<div class="tn-mut center" style="padding:30px">لا توجد وحدات شاغرة في نطاقك حالياً</div>'}
    ${myLeads.length ? `<div class="tn-title" style="margin-top:6px"><span>آخر طلباتي لقسم العقود</span></div>${myLeads.map(l => `<div class="ct-item"><b>${esc(l.name)}</b> — ${esc(unitLabel(unit(l.unitId)))}<div class="tn-mut">${fmtDT(l.at)} • ${l.status === 'done' ? '<span class="ok">✔ صدر العقد</span>' : l.status === 'rejected' ? '<span class="bad">مرفوض</span>' : '⏳ لدى قسم العقود'}</div></div>`).join('')}` : ''}</div>`;
}
window.fieldRadar = fieldRadar;
window.fieldGuardWa = (gid, bId) => { const g = S.users.find(x => x.id === gid), b = bld(bId); const ph = '966' + String(g.phone).replace(/\D/g, '').replace(/^0/, '').slice(-9);
  location.href = `https://wa.me/${ph}?text=${encodeURIComponent(`السلام عليكم ${g.name}، معك ${ME.name} (مسوق ميداني) — عندي معاينة في ${b.name} الآن، أرجو فتح الشقة. شكراً`)}`; };
async function leadPush(rec) { const r = await api('push', { records: [{ type: 'leads', id: rec.id, data: rec }] }).catch(() => null); if (!r || !r.ok || (r.rejected || []).length) { toast((r && (r.reasons || [])[0]) || 'تعذّر الإرسال'); return false; } const L = S.leads || (S.leads = []), i = L.findIndex(x => x.id === rec.id); if (i >= 0) L[i] = rec; else L.push(rec); return true; }
window.fieldHold = async id => {
  const u = unit(id); if (!u) return;
  if (holdActive(u) && u.hold.by === ME.id) { delete u.hold; await save(); toast('أُلغي الحجز'); return fieldRadar(); }
  form('حجز مبدئي 24 ساعة — ' + esc(unitLabel(u)), [{ k: 'name', l: 'اسم العميل', v: '' }, { k: 'phone', l: 'جوال العميل', v: '' }], async o => {
    if (!o.name) { toast('أدخل اسم العميل'); return false; }
    u.hold = { by: ME.id, byName: ME.name, name: o.name, phone: o.phone, at: Date.now(), until: Date.now() + 24 * 3600e3 }; await save(); toast('⏳ تم الحجز المبدئي لمدة 24 ساعة'); setTimeout(fieldRadar, 50);
  });
};
window.fieldVisit = async id => {
  const u = unit(id), b = bld(u.bId); toast('جاري التحقق من موقعك…');
  const f = await freshFix(); if (!f) return;
  const d = b.lat != null ? Math.round(dist(f, b)) : null;
  if (d != null && d > (b.radius || 100) + Math.min(f.acc || 0, 30)) return modal(`<h2 class="bad">⛔ خارج نطاق العمارة</h2><p>المسافة عن ${esc(b.name)}: ${d} م — المسموح ${b.radius || 100} م.</p>`);
  form('تسجيل معاينة — ' + esc(unitLabel(u)), [{ k: 'name', l: 'اسم العميل', v: (u.hold && u.hold.by === ME.id && u.hold.name) || '' }, { k: 'phone', l: 'جوال العميل', v: (u.hold && u.hold.by === ME.id && u.hold.phone) || '' }, { k: 'result', l: 'نتيجة المعاينة', v: 'interested', opts: [['interested', 'مهتم'], ['thinking', 'يفكر'], ['no', 'غير مهتم']] }, { k: 'note', l: 'ملاحظات', v: '' }], async o => {
    if (!navigator.onLine) { toast('يحتاج اتصالاً بالإنترنت'); return false; }
    const ok = await leadPush({ id: 'ld_' + uid(), kind: 'visit', unitId: id, bId: u.bId, name: o.name || 'عميل', phone: o.phone, result: o.result, note: o.note, by: ME.id, byName: ME.name, at: Date.now(), gps: { lat: f.lat, lng: f.lng, acc: Math.round(f.acc) }, dist: d, status: 'visit' });
    if (!ok) return false; toast('📍 سُجّلت المعاينة بالبصمة الجغرافية');
  });
};
window.fieldLead = id => {
  const u = unit(id);
  form('رفع بيانات المستأجر لقسم العقود — ' + esc(unitLabel(u)), [{ k: 'name', l: 'اسم المستأجر الكامل', v: (u.hold && u.hold.by === ME.id && u.hold.name) || '' }, { k: 'idNo', l: 'رقم الهوية / الإقامة', v: '' }, { k: 'phone', l: 'رقم الجوال', v: (u.hold && u.hold.by === ME.id && u.hold.phone) || '' }, { k: 'rent', l: 'الإيجار المتفق عليه (سنوي)', v: u.rent || '', t: 'number' }, { k: 'cycle', l: 'دورية السداد المطلوبة', v: '2', opts: [1, 2, 4, 12].map(n => [String(n), CYC[n]]) }, { k: 'note', l: 'ملاحظات', v: '' }], async o => {
    if (!o.name || String(o.phone).replace(/\D/g, '').length < 9) { toast('أدخل اسم المستأجر وجواله'); return false; }
    if (!navigator.onLine) { toast('يحتاج اتصالاً بالإنترنت'); return false; }
    const ok = await leadPush({ id: 'ld_' + uid(), kind: 'lead', unitId: id, bId: u.bId, name: o.name, idNo: o.idNo, phone: String(o.phone).replace(/\D/g, ''), rent: +o.rent || 0, cycle: +o.cycle || 2, note: o.note, by: ME.id, byName: ME.name, at: Date.now(), status: 'new' });
    if (!ok) return false;
    if (!holdActive(u)) { u.hold = { by: ME.id, byName: ME.name, name: o.name, phone: o.phone, at: Date.now(), until: Date.now() + 24 * 3600e3 }; await save(); }
    toast('📤 أُرسلت بيانات المستأجر لقسم العقود'); setTimeout(fieldRadar, 50);
  });
};
// طلبات المسوقين داخل قسم العقود
function leadsBox() {
  const L = (S.leads || []).filter(l => l.kind === 'lead' && l.status === 'new').sort((a, b) => b.at - a.at);
  if (!L.length) return '';
  return `<div class="ho-box" style="border-color:#3b82f6"><div class="ho-sec" style="color:#93c5fd">📤 طلبات تأجير من المسوقين (${L.length})</div>${L.map(l => `<div class="fr-unit"><div class="sp"><b>${esc(l.name)}</b> <small class="tn-mut">${esc(l.phone)}</small><div class="tn-mut" style="font-size:11.5px">${esc(unitLabel(unit(l.unitId)))} • ${l.rent ? money(l.rent) + ' • ' : ''}${esc(l.byName || '')} • ${fmtDT(l.at)}</div></div><div class="fr-acts"><button class="gold" onclick="leadToContract('${l.id}')">إنشاء عقد</button><button onclick="leadReject('${l.id}')">✕</button></div></div>`).join('')}</div>`;
}
window.leadToContract = id => {
  const l = (S.leads || []).find(x => x.id === id); if (!l) return;
  ctMode = 'new'; window._lead = l; contractsCenter('create');
  setTimeout(() => { const s = (k, v) => { const e = $('#' + k); if (e && v != null) e.value = v; }; s('c_unit', l.unitId); s('c_tenant', l.name); s('c_id', l.idNo); s('c_phone', l.phone); s('c_rent', l.rent || ''); s('c_cyc', String(l.cycle || 2)); ctCalc(); window.scrollTo(0, 0); }, 50);
};
window.leadReject = async id => { const l = (S.leads || []).find(x => x.id === id); if (!l) return; await leadPush(Object.assign({}, l, { status: 'rejected', decidedBy: ME.id, decidedAt: Date.now() })); contractsCenter(); };

/* ---------- قسم التحصيل (المحصل المالي) ---------- */
let colTab = 'late';
function collectView(tab) {
  if (tab) colTab = tab;
  const today = todayStr(), rows = [];
  S.contracts.filter(c => !c.vacated && !c.transferred && inScope((unit(c.unitId) || {}).bId)).forEach(c => payPlan(c).forEach(p => { if (!p.paid) rows.push({ c, p, late: p.date < today, soon: p.date >= today && p.date <= addDaysS(today, 30) }); }));
  const late = rows.filter(r => r.late), soon = rows.filter(r => r.soon), L = (colTab === 'late' ? late : colTab === 'soon' ? soon : rows).sort((a, b) => a.p.date < b.p.date ? -1 : 1);
  const sum = A_ => A_.reduce((t, r) => t + r.p.amount, 0);
  $('#app').innerHTML = hdr('التحصيل وجدولة الدفعات', !!(stack.length > 1)) + `<div class="wrap tn-x">
    <div class="ct-kpi" style="grid-template-columns:repeat(3,1fr)"><button class="${colTab === 'late' ? 'on' : ''}" onclick="collectView('late')"><b style="color:#ef4444">${late.length}</b><small>متأخرة • ${money(sum(late))}</small></button><button class="${colTab === 'soon' ? 'on' : ''}" onclick="collectView('soon')"><b style="color:#f59e0b">${soon.length}</b><small>خلال 30 يوماً • ${money(sum(soon))}</small></button><button class="${colTab === 'all' ? 'on' : ''}" onclick="collectView('all')"><b>${rows.length}</b><small>كل المتبقي • ${money(sum(rows))}</small></button></div>
    <button class="btn" style="margin:0 0 8px" onclick="view(colHub)">💼 مركز التحصيل — بحث وكشف الدفعات وتسجيل السداد</button><button class="btn gold" style="margin:0 0 8px" onclick="view(delinqView)">🚶 المتابعة الميدانية للمتعثرين</button>${typeof dqIsAdmin === 'function' && dqIsAdmin() ? `<button class="btn" style="margin:0 0 8px" onclick="view(dqAdmin)">🛡 رقابة الإدارة والإنجاز (تحصيل • زيارات • صيانة)</button>` : ''}
    <button class="btn sec rp-open" style="margin:0 0 12px" onclick="RP.scope='late';reportPanel()">📊 كشف المتأخرات — Excel / PDF / طباعة</button>
    ${L.map(({ c, p, late }) => `<div class="ct-card ${late ? 'urg' : 'warn'}"><div class="ho-top"><div><b class="gold">${esc(unitLabel(unit(c.unitId)))}</b><div class="tn-mut">${esc(c.tenant)} • ${esc(c.phone || '')}</div></div><span class="ct-days ${late ? 'exp' : 'soon'}">${late ? `متأخرة ${Math.round((Date.parse(today) - Date.parse(p.date)) / 864e5)} يوم` : 'تستحق ' + fmtD(p.date)}</span></div>
      <div class="ct-strip"><span>الدفعة ${p.k + 1} من ${payPlan(c).length}</span><span>${fmtD(p.date)}</span><b class="warn">${money(p.amount)}</b></div>
      <div class="ct-acts"><button class="gold" onclick="colPay('${c.id}',${p.k})">✔ تسجيل السداد</button><button onclick="payForm('${c.id}',${p.k})">🧾 رفع إيصال إيجار</button><button class="wa" onclick="ctRemind('${c.id}')">📲 تذكير</button><button onclick="view(contractDoc,'${c.id}')">📄 كشف الحساب</button></div></div>`).join('') || '<div class="tn-mut center" style="padding:30px">لا توجد دفعات في هذا التبويب ✔</div>'}</div>`;
}
window.collectView = collectView;
window.colPay = async (id, k) => {
  const c = S.contracts.find(x => x.id === id); if (!c) return;
  const P = payPlan(c); c.paidMap = P.map(p => p.paid); c.paidMap[k] = true; (c.payLog = c.payLog || []).push({ k, at: Date.now(), by: ME.id, amount: P[k].amount });
  await save(); toast(`تم تسجيل سداد ${money(P[k].amount)} ✅`); collectView();
};

/* حذف موظف نهائياً — للمهندس فقط، مع كتابة اسمه للتأكيد */
window.rbPurge = id => {
  const u = S.users.find(x => x.id === id); if (!u || u.keyMaster || !ME.keyMaster) return;
  form('🗑 حذف نهائي — ' + esc(u.name), [{ k: 'c', l: 'اكتب اسم الموظف للتأكيد: ' + esc(u.name) }], async o => {
    if (String(o.c || '').trim() !== String(u.name).trim()) { toast('الاسم غير مطابق'); return false; }
    if (!confirm('سيُحذف ' + u.name + ' ورمزه وملفه الوظيفي نهائياً ولا يمكن التراجع. متابعة؟')) return false;
    const r = await api('userPurge', { userId: id, confirm: o.c }).catch(() => null);
    if (!r || !r.ok) { toast((r && r.error) === 'unknown_action' ? 'حدّث الخادم أولاً' : ((r && r.error) || 'تعذّر — تأكد من الاتصال')); return false; }
    S.users = S.users.filter(x => x.id !== id); S.hrProfiles = (S.hrProfiles || []).filter(x => x.id !== id); await kvSet('state', S); toast('تم حذف الموظف نهائياً'); rbacCenter('dir');
  }, '<p class="muted" style="font-size:12px">يُمحى حسابه ورمزه وبياناته الوظيفية. تبقى سجلات التدقيق والحضور والتذاكر القديمة للمحاسبة.</p>');
};

/* بيانات دخول المستأجر (رقم العقد + الجوال) — للإدارة والتأجير */
const tnCanSee = () => !!(ME && (ME.keyMaster || (typeof isGM === 'function' && isGM(ME)) || can('leasing') || can('contracts')));
window.tnCanSee = tnCanSee;
let TNQ = '';
function tnAccess() {
  if (!tnCanSee()) return home();
  $('#app').innerHTML = hdr('بيانات دخول المستأجرين') + `<div class="wrap tn-x ac-wrap"><p class="muted" style="font-size:12.5px">المستأجر يدخل البوابة برقم العقد + رقم الجوال المسجّل في العقد. ابحث عنه وأرسل له بياناته.</p><input class="tn-in" placeholder="🔍 اسم المستأجر / الجوال / رقم العقد / الوحدة" value="${esc(TNQ)}" oninput="TNQ=this.value;tnList()"><div id="tn_l"></div></div>`; tnList();
}
window.tnAccess = tnAccess;
window.tnList = () => {
  const q = String(TNQ).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase().trim(), L = S.contracts.filter(c => !c.vacated && !c.transferred && inScope((unit(c.unitId) || {}).bId)).filter(c => !q || [c.tenant, c.phone, c.no, c.ejarNo, unitLabel(unit(c.unitId))].join(' ').toLowerCase().includes(q)).slice(0, 40);
  $('#tn_l').innerHTML = L.map(c => { const ph = String(c.phone || '').replace(/\D/g, ''); return `<div class="ac-row"><div class="ac-r1"><b>${esc(c.tenant)}</b></div><div class="ac-r2">${esc(unitLabel(unit(c.unitId)))}</div>
    <div class="ac-r3"><span>رقم العقد: <b dir="ltr">${esc(c.no || '—')}</b></span><span>الجوال: <b dir="ltr">${ph ? esc(c.phone) : '<span style="color:#ef4444">غير مسجّل</span>'}</b></span></div>
    <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" ${ph && c.no ? '' : 'disabled'} onclick="tnSend('${c.id}')">📲 إرسال البيانات واتساب</button><button class="btn sm sec" onclick="tnPhone('${c.id}')">✎ الجوال</button></div></div>`; }).join('') || '<p class="muted" style="text-align:center;margin:24px 0">لا نتائج</p>';
};
window.tnSend = id => {
  const c = S.contracts.find(x => x.id === id); if (!c) return; let ph = String(c.phone || '').replace(/\D/g, ''); if (ph.length === 10 && ph[0] === '0') ph = '966' + ph.slice(1);
  const txt = `مرحباً ${c.tenant}،\nبيانات دخولك لبوابة المستأجر — شركة منصور عبدالمحسن الرصيص العقارية:\nالرابط: https://alrusais-web.alrusais.workers.dev/app/\nرقم العقد: ${c.no}\nرقم الجوال: ${c.phone}\n(الدخول يكون برقم العقد والجوال المسجّل في العقد)`;
  if (typeof secLog === 'function') secLog('عرض دخول مستأجر', c.id, c.tenant);
  if (typeof A !== 'undefined' && A && A.shareWhatsApp) A.shareWhatsApp(txt); else location.href = `https://wa.me/${ph}?text=${encodeURIComponent(txt)}`;
};
window.tnPhone = async id => { const c = S.contracts.find(x => x.id === id); if (!c) return; const v = prompt('جوال المستأجر الجديد (يُستخدم للدخول):', c.phone || ''); if (v == null) return; if (String(v).replace(/\D/g, '').length < 9) return toast('رقم غير صحيح'); c.phone = v.trim(); await save(); toast('تم تحديث الجوال'); tnList(); };

window.rbFind = q => { q = String(q || '').trim().toLowerCase(); document.querySelectorAll('.rb-card').forEach(e => { e.style.display = !q || e.textContent.toLowerCase().includes(q) ? '' : 'none'; }); };
