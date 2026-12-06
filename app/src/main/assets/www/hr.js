/* ================= الموارد البشرية والرواتب (HRIS) — شركة منصور الرصيص =================
   يعتمد على دوال app.js العامة (S, ME, view, form, modal, api, sync ...)
   الأنظمة المطبّقة (نظام العمل السعودي والتأمينات):
   - العمل الإضافي (المادة 107): أجر الساعة + 50% من أجر الساعة الأساسي
   - رمضان (المادة 98): 6 ساعات يومياً للمسلمين
   - الإجازة المرضية (المادة 117): 30 يوماً بأجر كامل، 60 يوماً بثلاثة أرباع الأجر، 30 يوماً دون أجر خلال السنة
   - مكافأة نهاية الخدمة (المادتان 84 و85)
   - التأمينات: الوعاء = الأساسي + السكن بحد أقصى 45,000 ر.س */

const APPR_AR = { supervisor: 'مشرف الصيانة', ops: 'مدير العمليات', hr: 'الموارد البشرية' };
const ADJ_AR = { bonus: 'مكافأة', allowance: 'بدل إضافي', deduction: 'خصم', advance: 'قسط سلفة' };
const DOCS_AR = { iqamaEnd: 'الإقامة', contractEnd: 'العقد', probationEnd: 'فترة التجربة', passportEnd: 'الجواز' };
const LEAVE_KINDS = ['annual', 'sick', 'emergency'];
const hp = id => (S.hrProfiles || []).find(x => x.id === id) || {};
const canHR = () => !!(ME && (ME.keyMaster || ME.payroll));
const canSites = () => !!(ME && (ME.keyMaster || ME.attManager));
const r2 = n => Math.round((+n || 0) * 100) / 100;
const sar = n => (+n || 0).toLocaleString(numLoc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const staffList = () => S.users.filter(u => !u.disabled && u.role !== 'tenant' && (u.role === 'marketing' || hp(u.id).basic || hp(u.id).id));

function canDecide(r) {
  if (!ME || r.status !== 'pending' || r.userId === ME.id) return false;
  const lv = (r.levels || ['hr'])[+r.step || 0];
  return !!(ME.keyMaster || (ME.approvals || []).includes(lv) || (lv === 'hr' && ME.attManager));
}
function chainTxt(r) {
  const L = r.levels || ['hr'], st = +r.step || 0;
  return '<small class="muted">' + L.map((l, i) => (i < st ? '✅ ' : i === st ? '⏳ ' : '◻️ ') + APPR_AR[l]).join(' ← ') + '</small>';
}
function hrBtn(big) {
  if (!ME || !(isApprover(ME) || ME.payroll)) return '';
  const n = (S.attRequests || []).filter(canDecide).length;
  return big ? `<button class="act gold" style="grid-column:span 2;min-height:90px" onclick="view(hrCenter,'live')">${hexIc('users', true)}<b>الموارد البشرية والرواتب</b><small>لوحة مباشرة، الطلبات${n ? ` (${n} بانتظارك)` : ''}، الرواتب، المواقع</small></button>`
    : `<button class="btn" onclick="view(hrCenter,'live')">🏢 الموارد البشرية${n ? ` — ${n} طلب بانتظارك` : ''}</button>`;
}
function docAlerts() {
  const today = todayStr(), out = [];
  (S.hrProfiles || []).forEach(h => {
    const u = S.users.find(x => x.id === h.id); if (!u || u.disabled) return;
    Object.keys(DOCS_AR).forEach(k => { if (!/^\d{4}-\d{2}-\d{2}$/.test(h[k] || '')) return; const d = daysBetween(today, h[k]); if (d <= 30 && d >= -7) out.push({ userId: h.id, name: u.name, doc: DOCS_AR[k], key: k, date: h[k], days: d }); });
  });
  return out.sort((a, b) => a.days - b.days);
}

/* ---------- الطلبات الذاتية (إجازات، استئذان، إضافي، تصحيح) ---------- */
function reqButtons() {
  const mk = ME.role === 'marketing';
  return `<div class="grid" style="grid-template-columns:1fr 1fr;gap:8px">
    <button class="btn" style="margin:0" onclick="reqForm('annual')">🌴 إجازة سنوية</button><button class="btn" style="margin:0" onclick="reqForm('sick')">🩺 إجازة مرضية</button>
    <button class="btn sec" style="margin:0" onclick="reqForm('emergency')">⚡ إجازة اضطرارية</button><button class="btn sec" style="margin:0" onclick="reqForm('overtime')">⏱ عمل إضافي</button>
    ${mk ? `<button class="btn sec" style="margin:0" onclick="reqForm('leave')">🕐 استئذان (ساعات)</button><button class="btn sec" style="margin:0" onclick="reqForm('correction')">✎ تصحيح بصمة نسيتها</button>` : ''}</div>`;
}
function fileToData(inp) {
  return new Promise(res => { const f = inp && inp.files && inp.files[0]; if (!f) return res(null); const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => res(null); rd.readAsDataURL(f); });
}
async function uploadAttachment(dataUrl, label) {
  const data = await stampImage(dataUrl, [label, fmtDT(Date.now())]); if (!data) return null;
  const pid = await storePhoto({ data, at: Date.now() });
  const up = await api('upPhoto', { id: pid, data }); if (!up || !up.ok) return null;
  pendingPhotos = pendingPhotos.filter(x => x !== pid); await kvSet('pendingPhotos', pendingPhotos);
  return pid;
}
window.reqForm = kind => {
  const days = LEAVE_KINDS.includes(kind), hours = kind === 'leave' || kind === 'overtime', T = REQ_AR[kind];
  const f = [`<label>${days ? 'من تاريخ' : 'التاريخ'}</label><input id="rq_date" type="date" value="${todayStr()}">`];
  if (days) f.push(`<label>إلى تاريخ</label><input id="rq_to" type="date" value="${todayStr()}">`);
  else f.push(`<label>الفترة</label><select id="rq_shift"><option value="1">الأولى</option><option value="2">الثانية</option></select>`);
  if (kind === 'correction') f.push(`<label>التصحيح على</label><select id="rq_field"><option value="in">الحضور</option><option value="out" selected>الانصراف</option></select><label>الوقت الصحيح</label><input id="rq_time" type="time">`);
  if (hours) f.push(`<label>من الساعة</label><input id="rq_from" type="time"><label>إلى الساعة</label><input id="rq_tto" type="time">`);
  f.push(`<label>${kind === 'correction' ? 'المبرر (إلزامي)' : 'السبب'}</label><input id="rq_reason">`);
  if (days) f.push(`<label>مرفق ${kind === 'sick' ? '(التقرير الطبي — مطلوب للمرضية)' : '(اختياري)'}</label><input id="rq_file" type="file" accept="image/*">`);
  const m = modal(`<h2>طلب ${T}</h2>${f.join('')}<p class="muted">يمر الطلب على: ${['supervisor', 'ops', 'hr'].filter(l => S.users.some(u => !u.disabled && ((u.approvals || []).includes(l) || (l === 'hr' && u.attManager)))).map(l => APPR_AR[l]).join(' ← ') || APPR_AR.hr}</p><button class="btn" id="rq_go">إرسال الطلب</button>`);
  const v = id => { const e = m.querySelector('#' + id); return e ? e.value : ''; };
  m.querySelector('#rq_go').onclick = async () => {
    if (!navigator.onLine) return toast('الطلبات تحتاج اتصالاً بالإنترنت');
    const rec = { userId: ME.id, kind, date: v('rq_date'), reason: v('rq_reason').trim() };
    if (!rec.reason) return toast('اكتب السبب');
    if (days) { rec.dateTo = v('rq_to') || rec.date; if (rec.dateTo < rec.date) return toast('تاريخ النهاية قبل البداية'); }
    else rec.shift = +v('rq_shift') || 1;
    if (kind === 'correction') { rec.field = v('rq_field'); rec.time = v('rq_time'); if (!rec.time) return toast('حدد الوقت الصحيح'); }
    if (hours) { rec.from = v('rq_from'); rec.to = v('rq_tto'); if (!rec.from || !rec.to) return toast('حدد الوقت من وإلى'); }
    const b = m.querySelector('#rq_go'); b.disabled = true; b.textContent = 'جاري الإرسال…';
    try {
      if (days) {
        const d = await fileToData(m.querySelector('#rq_file'));
        if (kind === 'sick' && !d) { toast('أرفق صورة التقرير الطبي'); return; }
        if (d) { rec.attachment = await uploadAttachment(d, `مرفق ${T} — ${ME.name}`); if (!rec.attachment) { toast('تعذّر رفع المرفق'); return; } }
      }
      const r = await api('push', { records: [{ type: 'attRequests', id: 'req_' + ME.id + '_' + uid(), data: rec }] });
      if (!r || !r.ok || (r.rejected || []).length) { toast((r && (r.reasons || [])[0]) || 'تعذّر إرسال الطلب', 5000); return; }
      m.remove(); await sync(true); toast('أُرسل الطلب ✅ — بانتظار الاعتماد');
      const top = stack[stack.length - 1]; if (top) top[0](...top[1]);
    } finally { if (b.isConnected) { b.disabled = false; b.textContent = 'إرسال الطلب'; } }
  };
};

/* ---------- التحقق المفاجئ ---------- */
function mySpot() { return (S.spotChecks || []).filter(x => x.userId === ME.id && x.status === 'pending' && x.deadline > Date.now()).sort((a, b) => a.deadline - b.deadline)[0] || null; }
function spotBanner() {
  const sc = mySpot(); if (!sc) return '';
  const left = Math.max(0, Math.ceil((sc.deadline - Date.now()) / 60000));
  return `<div class="card" style="border:2px solid #e07070;background:#3a1a24"><b class="bad">⚠ تحقق مفاجئ من التواجد</b><div>طلب منك ${esc(user(sc.createdBy).name)} إثبات تواجدك في موقع العمل — باقي ${left} دقيقة.${sc.note ? '<br>' + esc(sc.note) : ''}</div>
    <button class="btn red" onclick="spotAnswer('${sc.id}')">إثبات التواجد الآن (وجه + موقع)</button></div>`;
}
window.spotAnswer = async id => {
  const sc = (S.spotChecks || []).find(x => x.id === id); if (!sc) return;
  if (!navigator.onLine) return toast('التحقق يحتاج اتصالاً بالإنترنت');
  const p = prof(ME.id), hq = p.mode === 'hq';
  const g = await attGuard2(); if (!g) return;
  let nonce = null, wa = null;
  if (g.web) { nonce = await nonceWithGesture(); if (!nonce) return; try { wa = await waAssert(nonce); } catch (e) { return toast('لم يتم التحقق ببصمة الجهاز'); } }
  const fP = freshFix();
  const lv = await captureFace(g, 'التحقق المفاجئ'); if (!lv) return;
  const f = await fP; if (!f && !hq) return;
  let sec = null;
  if (!g.web) { sec = secInfo() || {}; sec.mock = !!(sec.mock || (f && f.mock)); const b2 = deviceBlock(sec); if (b2) return modal(`<h2 class="bad">⛔ جهاز غير آمن</h2><p>${b2}</p>`); }
  toast('جاري الإرسال…');
  const pid = await uploadSelfie(lv, f, [fmtDT(Date.now()), f ? `GPS: ${f.lat.toFixed(6)}, ${f.lng.toFixed(6)} (±${Math.round(f.acc)}م)` : '', `تحقق مفاجئ: ${ME.name}`]); if (!pid) return;
  if (!g.web) { const nn = await api('attNonce'); if (!nn || !nn.ok) return toast((nn && nn.error) || 'تعذّر الاتصال'); nonce = nn.nonce; }
  const data = { nonce, live: lv.info, face: lv.descriptor, gps: f ? { lat: f.lat, lng: f.lng, acc: Math.round(f.acc) } : null, photo: pid };
  if (g.web) Object.assign(data, { path: 'web', wa, ua: navigator.userAgent }); else Object.assign(data, { sec, deviceId: g.dev });
  const r = await api('spotAnswer', { id, data });
  await sync(true);
  if (!r || !r.ok) return modal(`<h2 class="bad">لم يُقبل التحقق</h2><p>${esc((r && r.error) || 'تعذّر الاتصال')}</p>`);
  toast('تم إثبات التواجد ✅', 4000); marketingHome();
};
let spotSeen = null;
function spotAlerts() {
  if (!ME || ME.role !== 'marketing') return;
  spotSeen = spotSeen || new Set();
  const sc = mySpot(); if (!sc || spotSeen.has(sc.id)) return; spotSeen.add(sc.id);
  if (A && A.notify) A.notify('⚠ تحقق مفاجئ من التواجد', `أثبت تواجدك خلال ${sc.minutes} دقائق`);
  const top = stack[stack.length - 1]; if (top && top[0] === marketingHome) marketingHome();
}
window.sendSpot = uid0 => {
  form('تحقق مفاجئ — ' + esc(user(uid0).name), [{ k: 'minutes', l: 'المهلة بالدقائق', v: hrCfg().spotMinutes || 10, t: 'number' }, { k: 'note', l: 'ملاحظة للموظف (اختياري)', v: '' }], async o => {
    if (!navigator.onLine) { toast('يحتاج اتصالاً بالإنترنت'); return false; }
    const r = await api('push', { records: [{ type: 'spotChecks', id: 'sc_' + uid(), data: { userId: uid0, minutes: o.minutes, note: o.note } }] });
    if (!r || !r.ok || (r.rejected || []).length) { toast((r && (r.reasons || [])[0]) || 'تعذّر الإرسال', 5000); return false; }
    await sync(true); toast('أُرسل طلب التحقق ✅ — سيصل للموظف فوراً');
  });
};

/* ---------- محرك الرواتب ---------- */
// نسبة المعاش في نظام التأمينات الجديد (للمسجلين لأول مرة من 2024-07-03): ترتفع تدريجياً كل يوليو
function gosiPensionRate(h, ym) {
  if (!(h.gosiDate && h.gosiDate >= '2024-07-03')) return 9;
  const steps = [['2028-07', 11], ['2027-07', 10.5], ['2026-07', 10], ['2025-07', 9.5]];
  for (const [d, r] of steps) if (ym >= d) return r;
  return 9;
}
function gosiOf(h, ym) {
  const base = Math.min(45000, (+h.basic || 0) + (+h.housing || 0));
  if (h.nationality !== 'sa') return { base, emp: 0, er: r2(base * 0.02), note: 'غير سعودي: أخطار مهنية 2% على صاحب العمل' };
  const pr = gosiPensionRate(h, ym);
  return { base, emp: r2(base * (pr + 0.75) / 100), er: r2(base * (pr + 2 + 0.75) / 100), note: `معاش ${pr}% + ساند 0.75% (الموظف) — معاش ${pr}% + أخطار 2% + ساند 0.75% (صاحب العمل)` };
}
function sickBefore(uid0, ym, reqs) {
  const yStart = ym.slice(0, 4) + '-01-01', mStart = ym + '-01'; let n = 0;
  reqs.filter(r => r.userId === uid0 && r.kind === 'sick' && r.status === 'approved').forEach(r => {
    for (let d = r.date; d <= (r.dateTo || r.date); d = dayStr(Date.parse(d + 'T12:00:00') + 864e5)) if (d >= yStart && d < mStart) n++;
  });
  return n;
}
function costCenterOf(uid0) {
  const h = hp(uid0), p = prof(uid0);
  const id = h.costCenter || (p.siteIds || [])[0] || '';
  const st = (S.sites || []).find(x => x.id === id);
  return st ? st.name : (p.place || 'عام');
}
function payrollRun(ym, att) {
  const users = staffList(), reqs = (att && att.requests) || S.attRequests || [];
  const stats = {}; payrollCalc(ym, (att && att.records) || S.attendance || [], users.filter(u => u.role === 'marketing'), reqs).forEach(x => stats[x.id] = x);
  const [Y, M] = ym.split('-').map(Number), dim = new Date(Y, M, 0).getDate(), cfg = hrCfg();
  return users.map(u => {
    const h = hp(u.id), st = stats[u.id] || null;
    const basic = +h.basic || 0, housing = +h.housing || 0, transport = +h.transport || 0, other = +h.other || 0, full = basic + housing + transport + other;
    let factor = 1;
    if (h.hireDate && h.hireDate.slice(0, 7) === ym) factor = (dim - (+h.hireDate.slice(8, 10)) + 1) / dim;
    if (h.hireDate && h.hireDate.slice(0, 7) > ym) factor = 0;
    const gross = r2(full * factor), dayW = full / 30, hourW = full / 240, hourB = basic / 240;
    const row = { id: u.id, name: u.name, idNo: h.idNo || prof(u.id).idNo || '', iban: h.iban || '', nat: h.nationality || '', cc: costCenterOf(u.id), basic: r2(basic * factor), housing: r2(housing * factor), transport: r2(transport * factor), other: r2(other * factor), gross, st, missing: !full };
    // العمل الإضافي المعتمد (المادة 107): أجر الساعة الفعلي + 50% من أجر الساعة الأساسي
    row.otHours = st ? r2(st.otApproved / 60) : r2(reqs.filter(r => r.userId === u.id && r.kind === 'overtime' && r.status === 'approved' && r.date.slice(0, 7) === ym).reduce((t, r) => { let x = mins(r.to) - mins(r.from); if (x < 0) x += 1440; return t + x; }, 0) / 60);
    row.ot = r2(row.otHours * (hourW + 0.5 * hourB));
    // الغياب والتأخير
    row.absDed = st ? r2(st.absentDays * dayW + (st.absent - st.absentDays * (st.shiftsPerDay || 1)) * (dayW / (st.shiftsPerDay || 1))) : 0;
    const minW = st && st.dayMin ? dayW / st.dayMin : 0;
    row.lateDed = st && cfg.deductLate !== false ? r2((st.late + st.early) * minW) : 0;
    // الإجازة المرضية (المادة 117)
    let sickDed = 0;
    const sd = st ? st.leaveDays.sick : 0;
    if (sd) { let before = sickBefore(u.id, ym, reqs); for (let i = 0; i < sd; i++, before++) sickDed += before < 30 ? 0 : before < 90 ? dayW * 0.25 : dayW; }
    row.sickDed = r2(sickDed);
    const adj = (S.payAdjust || []).filter(a => a.userId === u.id && a.ym === ym);
    row.adds = r2(adj.filter(a => a.kind === 'bonus' || a.kind === 'allowance').reduce((t, a) => t + (+a.amount || 0), 0));
    row.deds = r2(adj.filter(a => a.kind === 'deduction' || a.kind === 'advance').reduce((t, a) => t + (+a.amount || 0), 0));
    row.adj = adj;
    const g = gosiOf(h, ym); row.gosiEmp = factor ? g.emp : 0; row.gosiEr = factor ? g.er : 0; row.gosiNote = g.note;
    row.totalDed = r2(row.absDed + row.lateDed + row.sickDed + row.gosiEmp + row.deds);
    row.otherEarn = r2(row.transport + row.other + row.ot + row.adds);
    row.net = r2(gross + row.ot + row.adds - row.totalDed);
    row.cost = r2(gross + row.ot + row.adds - row.absDed - row.lateDed - row.sickDed + row.gosiEr);
    return row;
  });
}
// مكافأة نهاية الخدمة — المادة 84 (نصف شهر عن كل سنة من الخمس الأولى، وشهر عن كل سنة بعدها) والمادة 85 (الاستقالة)
function eosCalc(start, end, wage, reason) {
  const days = Math.max(0, daysBetween(start, end) + 1), years = days / 365;
  const full = (Math.min(years, 5) * 0.5 + Math.max(0, years - 5)) * wage;
  let frac = 1, why = 'انتهاء العقد أو إنهاؤه من صاحب العمل — المادة 84 (المكافأة كاملة)';
  if (reason === 'resign') {
    if (years < 2) { frac = 0; why = 'استقالة قبل سنتين — لا مكافأة (المادة 85)'; }
    else if (years < 5) { frac = 1 / 3; why = 'استقالة بعد سنتين وأقل من 5 — ثلث المكافأة (المادة 85)'; }
    else if (years < 10) { frac = 2 / 3; why = 'استقالة بعد 5 وأقل من 10 سنوات — ثلثا المكافأة (المادة 85)'; }
    else why = 'استقالة بعد 10 سنوات فأكثر — المكافأة كاملة (المادة 85)';
  }
  return { days, years, full: r2(full), amount: r2(full * frac), frac, why };
}

/* ---------- مركز الموارد البشرية ---------- */
let HRA = null, hrMonth = null, liveMap = null;
async function hrAtt(from, to) {
  const key = from + '|' + to;
  if (HRA && HRA.key === key && Date.now() - HRA.t < 60000) return HRA;
  if (ME.attManager) { HRA = { key, t: Date.now(), records: (S.attendance || []).filter(a => a.date >= from && a.date <= to), requests: S.attRequests || [] }; return HRA; }
  if (!navigator.onLine) return { records: [], requests: S.attRequests || [], offline: true };
  const r = await api('attMonth', { from, to }).catch(() => null);
  if (!r || !r.ok) return { records: [], requests: S.attRequests || [], error: (r && r.error) || 'تعذّر الاتصال' };
  HRA = { key, t: Date.now(), records: r.records || [], requests: r.requests || [] }; return HRA;
}
function hrCenter(tab = 'live') {
  if (!ME || !(isApprover(ME) || ME.payroll)) return home();
  const T = (k, l) => `<button class="btn sm ${tab === k ? '' : 'sec'}" onclick="hrTab('${k}')">${l}</button>`;
  const pend = (S.attRequests || []).filter(canDecide).length;
  const tabs = [T('live', 'اللوحة المباشرة'), T('approvals', 'الطلبات' + (pend ? ` (${pend})` : '')), T('spot', 'التحقق المفاجئ')];
  if (canHR()) tabs.push(T('people', 'ملفات الموظفين'), T('payroll', 'الرواتب'), T('eos', 'نهاية الخدمة'));
  if (canSites()) tabs.push(T('sites', 'مواقع العمل'));
  if (canHR()) tabs.push(T('settings', 'سياسات الدوام'));
  let body = '';
  if (tab === 'approvals') body = hrApprovals();
  else if (tab === 'spot') body = hrSpot();
  else if (tab === 'people' && canHR()) body = hrPeople();
  else if (tab === 'payroll' && canHR()) body = '<div id="hrpay"><p class="muted">جاري الحساب…</p></div>';
  else if (tab === 'eos' && canHR()) body = hrEos();
  else if (tab === 'sites' && canSites()) body = hrSites();
  else if (tab === 'settings' && canHR()) body = hrSettings();
  else { tab = 'live'; body = '<div id="hrlive"><p class="muted">جاري التحميل…</p></div>'; }
  $('#app').innerHTML = hdr('الموارد البشرية والرواتب') + `<div class="wrap"><div class="tabs" style="flex-wrap:wrap">${tabs.join('')}</div>${body}</div>`;
  if (tab === 'live') hrLive();
  if (tab === 'payroll') hrPayroll();
}
window.hrCenter = hrCenter;
window.hrTab = t => { stack[stack.length - 1] = [hrCenter, [t]]; hrCenter(t); };

// --- اللوحة المباشرة: خريطة المواقع + مؤشرات + رسم بياني لآخر 14 يوماً ---
async function hrLive() {
  const today = todayStr(), from = dayStr(Date.now() - 13 * 864e5);
  const att = await hrAtt(from, today), el = document.getElementById('hrlive'); if (!el) return;
  const recs = att.records || [], emps = marketers().filter(u => !u.disabled), nm = nowMin();
  let present = 0, late = 0, absent = 0, waiting = 0, off = 0, leave = 0; const grace = +hrCfg().grace || 0, bySite = {};
  const lvToday = (att.requests || []).filter(r => r.status === 'approved' && LEAVE_KINDS.includes(r.kind) && today >= r.date && today <= (r.dateTo || r.date));
  emps.forEach(u => {
    const p = prof(u.id);
    if (isOffDay(p) || isHoliday(today)) { off++; return; }
    if (lvToday.some(r => r.userId === u.id)) { leave++; return; }
    shiftsOf(p, today).forEach(sh => {
      const a = recs.find(x => x.userId === u.id && x.date === today && (x.shift || 1) === sh.n), st = mins(sh.start);
      const sid = (a && a.siteId) || (mySites(p)[0] || {}).id || 'none';
      const b = bySite[sid] = bySite[sid] || { in: 0, exp: 0 }; b.exp++;
      if (a) { present++; b.in++; if (mins(hm(a.inAt)) - st > grace) late++; } else if (nm > st + 5) absent++; else waiting++;
    });
  });
  // آخر 14 يوماً: نسبة الحضور
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const d = dayStr(Date.now() - i * 864e5); let exp = 0, got = 0;
    if (!isHoliday(d)) emps.forEach(u => { const p = prof(u.id); if (isOffDay(p, d) || d < (p.since || '')) return; shiftsOf(p, d).forEach(sh => { if (d === today && nm <= mins(sh.start) + 5) return; exp++; if (recs.some(x => x.userId === u.id && x.date === d && (x.shift || 1) === sh.n)) got++; }); });
    series.push({ d, exp, got, pct: exp ? Math.round(got / exp * 100) : null });
  }
  const W = 320, Hh = 120, bw = W / 14;
  const chart = `<svg viewBox="0 0 ${W} ${Hh + 22}" style="width:100%;height:auto" role="img" aria-label="نسبة الحضور لآخر 14 يوماً">
    <line x1="0" y1="${Hh}" x2="${W}" y2="${Hh}" stroke="rgba(201,164,92,.35)"/>
    ${series.map((x, i) => { const h = x.pct == null ? 0 : Math.max(2, x.pct / 100 * (Hh - 14)); return `<g><title>${x.d}: ${x.pct == null ? 'لا دوام' : x.pct + '% (' + x.got + '/' + x.exp + ')'}</title><rect x="${W - (i + 1) * bw + 3}" y="${Hh - h}" width="${bw - 6}" height="${h}" rx="3" fill="${x.pct == null ? 'transparent' : x.pct >= 90 ? '#2fa36b' : x.pct >= 70 ? '#C9A45C' : '#d9534f'}"/>${x.pct != null && i % 2 === 0 ? `<text x="${W - (i + 0.5) * bw}" y="${Hh - h - 3}" font-size="8" fill="#9aa6c2" text-anchor="middle">${x.pct}</text>` : ''}<text x="${W - (i + 0.5) * bw}" y="${Hh + 14}" font-size="8" fill="#9aa6c2" text-anchor="middle">${x.d.slice(8)}</text></g>`; }).join('')}</svg>`;
  el.innerHTML = `${att.error ? `<div class="card bad">${esc(att.error)}</div>` : ''}
  <div class="kpis"><div class="kpi"><div class="n" style="color:#2fa36b">${present}</div><div class="l">حاضر الآن</div></div><div class="kpi"><div class="n" style="color:#e0a040">${late}</div><div class="l">متأخر (بعد السماح ${grace} د)</div></div>
  <div class="kpi"><div class="n" style="color:#e07070">${absent}</div><div class="l">غائب</div></div><div class="kpi"><div class="n">${waiting}</div><div class="l">لم تبدأ فترته</div></div>
  <div class="kpi"><div class="n">${leave}</div><div class="l">في إجازة معتمدة</div></div><div class="kpi"><div class="n">${off}</div><div class="l">راحة / عطلة</div></div></div>
  <div class="card"><b>خريطة مواقع العمل</b><div class="muted">الدائرة = نطاق الموقع · الرقم = حاضر/متوقع اليوم</div><div id="livemap" style="height:260px;border-radius:10px;margin-top:8px;background:#0003"></div></div>
  <div class="card"><b>نسبة الحضور — آخر 14 يوماً</b><div class="muted"><span style="color:#2fa36b">■</span> 90% فأكثر <span style="color:#C9A45C">■</span> 70–89% <span style="color:#d9534f">■</span> أقل من 70%</div>${series.some(x => x.pct != null) ? chart : '<p class="muted center">لا توجد فترات دوام مسجلة في آخر 14 يوماً بعد</p>'}</div>
  ${docAlerts().length && canHR() ? `<div class="card" style="border-color:#e0a040"><b>⚠ وثائق تنتهي خلال 30 يوماً</b>${docAlerts().map(a => `<div class="muted">${esc(a.name)} — ${a.doc}: ${a.date} (${a.days < 0 ? 'منتهية' : 'باقي ' + a.days + ' يوم'})</div>`).join('')}</div>` : ''}`;
  if (!window.L) return;
  try {
    if (liveMap) { try { liveMap.remove(); } catch (e) {} liveMap = null; }
    const sites = (S.sites || []).filter(x => x.active !== false && x.lat != null).concat((S.marketers || []).filter(p => !(p.siteIds || []).length && p.lat != null).map(p => ({ id: 'p_' + p.id, name: p.place || user(p.id).name, lat: p.lat, lng: p.lng, radius: 20 })));
    const uniq = []; sites.forEach(x => { if (!uniq.some(y => y.id === x.id)) uniq.push(x); });
    liveMap = L.map('livemap', { zoomControl: true, attributionControl: true }).setView([24.7136, 46.6753], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(liveMap);
    const pts = [];
    uniq.forEach(x => {
      const b = bySite[x.id] || { in: 0, exp: 0 }, col = !b.exp ? '#9aa6c2' : b.in >= b.exp ? '#2fa36b' : b.in ? '#C9A45C' : '#d9534f';
      L.circle([+x.lat, +x.lng], { radius: Math.max(+x.radius || 20, 25), color: col, weight: 2, fillOpacity: .25 }).addTo(liveMap);
      L.marker([+x.lat, +x.lng], { icon: L.divIcon({ className: '', html: `<div style="background:${col};color:#0B1730;font:700 11px Tahoma;padding:2px 6px;border-radius:8px;white-space:nowrap;transform:translate(-50%,-130%)">${esc(x.name)} ${b.in}/${b.exp}</div>` }) }).addTo(liveMap);
      pts.push([+x.lat, +x.lng]);
    });
    if (pts.length === 1) liveMap.setView(pts[0], 16); else if (pts.length) liveMap.fitBounds(pts, { padding: [30, 30] });
  } catch (e) {}
}

// --- الطلبات والموافقات متعددة المستويات ---
function hrApprovals() {
  const mine = (S.attRequests || []).filter(canDecide).sort((a, b) => a.createdAt - b.createdAt);
  const rest = (S.attRequests || []).filter(r => !canDecide(r)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 40);
  setTimeout(async () => { for (const im of document.querySelectorAll('img[data-ph]')) { const d = await photoGet(im.dataset.ph); if (d && im.isConnected) im.src = d; } }, 0);
  const card = (r, act) => { const ph = r.attachment || (r.evidence && r.evidence.photo); return `<div class="card"><div class="row" style="gap:10px;align-items:center">${ph ? `<img data-ph="${esc(ph)}" onclick="showPhoto('${esc(ph)}')" style="width:60px;height:60px;object-fit:cover;border-radius:10px;background:#0003">` : ''}
    <div class="sp"><b>${esc(user(r.userId).name || '')}</b> — ${REQ_AR[r.kind] || r.kind}<div class="muted">${esc(r.date)}${LEAVE_KINDS.includes(r.kind) ? '' : ' · ' + (r.shift === 2 ? 'الفترة الثانية' : 'الفترة الأولى')} · ${reqDetail(r)}</div>
    <div>${ST_AR[r.status]} ${chainTxt(r)}</div>${(r.approvals || []).map(a => `<div class="muted"><small>${a.decision === 'approved' ? '✅' : '❌'} ${APPR_AR[a.level]}: ${esc(user(a.by).name)} — ${fmtDT(a.at)}${a.note ? ' — ' + esc(a.note) : ''}</small></div>`).join('')}</div></div>
    ${act ? `<div class="row" style="gap:8px"><button class="btn grn sm sp" onclick="decideReq('${r.id}','approved')">اعتماد (${APPR_AR[(r.levels || ['hr'])[+r.step || 0]]})</button><button class="btn red sm sp" onclick="decideReq('${r.id}','rejected')">رفض</button></div>` : ''}</div>`; };
  return `<h3>بانتظار اعتمادك (${mine.length})</h3>${mine.map(r => card(r, true)).join('') || '<p class="muted">لا توجد طلبات بانتظارك 👍</p>'}
  <h3>السجل</h3>${rest.map(r => card(r, false)).join('') || '<p class="muted">لا يوجد</p>'}
  <p class="muted">التسلسل: مشرف الصيانة ← مدير العمليات ← الموارد البشرية. يُتخطى المستوى الذي لا يوجد له معتمد، ويحدد المهندس المعتمدين من «المستخدمون».</p>`;
}
// --- التحقق المفاجئ (للمشرفين) ---
function hrSpot() {
  const L = (S.spotChecks || []).slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
  const SC = { pending: '<span style="color:#e0a040">بانتظار الموظف</span>', passed: '<span class="ok">✅ متواجد</span>', failed: '<span class="bad">❌ فشل</span>', missed: '<span class="bad">⌛ لم يستجب</span>' };
  setTimeout(async () => { for (const im of document.querySelectorAll('img[data-ph]')) { const d = await photoGet(im.dataset.ph); if (d && im.isConnected) im.src = d; } }, 0);
  return `<p class="muted">أرسل طلب تحقق لموظف على رأس العمل؛ يصله تنبيه ويجب أن يثبت تواجده (وجه حي + موقع) خلال المهلة (الافتراضي ${hrCfg().spotMinutes || 10} دقائق).</p>
  ${marketers().filter(u => !u.disabled).map(u => `<div class="card row" style="align-items:center"><b class="sp">${esc(u.name)}</b><button class="btn sm" style="width:auto;margin:0" onclick="sendSpot('${u.id}')">تحقق الآن</button></div>`).join('') || '<p class="muted">لا يوجد موظفون</p>'}
  <h3>آخر عمليات التحقق</h3>${L.map(x => `<div class="card row" style="gap:10px;align-items:center">${x.photo ? `<img data-ph="${esc(x.photo)}" onclick="showPhoto('${esc(x.photo)}')" style="width:54px;height:54px;object-fit:cover;border-radius:10px;background:#0003">` : ''}<div class="sp"><b>${esc(user(x.userId).name)}</b> — ${SC[x.status] || x.status}<div class="muted">${fmtDT(x.createdAt)} · بواسطة ${esc(user(x.createdBy).name)}${x.siteName ? ' · ' + esc(x.siteName) + ' (' + x.dist + ' م)' : ''}${x.reason ? ' · ' + esc(x.reason) : ''}</div></div></div>`).join('') || '<p class="muted">لا يوجد</p>'}`;
}
// --- ملفات الموظفين ---
function hrPeople() {
  const L = staffList(), today = todayStr();
  return `<p class="muted">الملف الوظيفي والراتب ومواعيد الوثائق — تنبيه تلقائي بالإيميل قبل 30 يوماً من انتهاء الإقامة أو العقد أو فترة التجربة.</p>
  ${L.map(u => { const h = hp(u.id), al = Object.keys(DOCS_AR).filter(k => h[k] && daysBetween(today, h[k]) <= 30).map(k => `<span class="bad">⚠ ${DOCS_AR[k]} ${h[k]}</span>`).join(' ');
    return `<div class="card hr-pc" onclick="hrEdit('${u.id}')">${avatarHTML(u, 'hr-av')}<div class="sp"><b>${esc(u.name)}</b> <small class="muted">${esc(u.title || ROLES[u.role])}</small><div class="muted">${h.basic ? `الأساسي ${sar(h.basic)} · السكن ${sar(h.housing)} · ${h.nationality === 'sa' ? 'سعودي' : h.nationality ? 'غير سعودي' : '—'} · ${esc(costCenterOf(u.id))}` : '<span style="color:#e0a040">لم يُستكمل الملف</span>'}</div>${al ? `<div>${al}</div>` : ''}</div></div>`; }).join('')}
  <button class="btn sec" onclick="hrPick()">+ إضافة ملف لموظف آخر</button>`;
}
window.hrPick = () => { const L = S.users.filter(u => !u.disabled && !hp(u.id).id); if (!L.length) return toast('كل المستخدمين لهم ملفات'); form('اختر الموظف', [{ k: 'u', l: 'الموظف', v: L[0].id, opts: L.map(u => [u.id, u.name]) }], o => { setTimeout(() => hrEdit(o.u), 50); }); };
window.hrEdit = id => {
  if (!canHR()) return toast('ملفات الرواتب للمهندس عبدالرؤوف ومسؤول الرواتب فقط');
  const h = Object.assign({}, hp(id)), u = user(id), sites = [['', '— تلقائي (حسب موقع العمل) —']].concat((S.sites || []).map(x => [x.id, x.name]));
  form('الملف الوظيفي — ' + esc(u.name), [
    { k: 'nationality', l: 'الجنسية', v: h.nationality || 'sa', opts: [['sa', 'سعودي'], ['other', 'غير سعودي']] },
    { k: 'idNo', l: 'رقم الهوية / الإقامة', v: h.idNo || prof(id).idNo || '' }, { k: 'iban', l: 'الآيبان (SA…)', v: h.iban || '' },
    { k: 'hireDate', l: 'تاريخ المباشرة', v: h.hireDate || '', t: 'date' }, { k: 'gosiDate', l: 'تاريخ أول تسجيل في التأمينات (يحدد النظام القديم/الجديد)', v: h.gosiDate || '', t: 'date' },
    { k: 'basic', l: 'الراتب الأساسي', v: h.basic || '', t: 'number' }, { k: 'housing', l: 'بدل السكن', v: h.housing || '', t: 'number' },
    { k: 'transport', l: 'بدل النقل', v: h.transport || '', t: 'number' }, { k: 'other', l: 'بدلات أخرى ثابتة', v: h.other || '', t: 'number' },
    { k: 'costCenter', l: 'مركز التكلفة (الموقع)', v: h.costCenter || '', opts: sites }, { k: 'annualDays', l: 'رصيد الإجازة السنوية (يوم/سنة)', v: h.annualDays || 21, opts: [['21', '21 يوماً'], ['30', '30 يوماً (بعد 5 سنوات)']] },
    { k: 'iqamaEnd', l: 'انتهاء الإقامة', v: h.iqamaEnd || '', t: 'date' }, { k: 'passportEnd', l: 'انتهاء الجواز', v: h.passportEnd || '', t: 'date' },
    { k: 'contractEnd', l: 'انتهاء العقد', v: h.contractEnd || '', t: 'date' }, { k: 'probationEnd', l: 'نهاية فترة التجربة', v: h.probationEnd || '', t: 'date' }],
  async o => {
    if (!navigator.onLine) { toast('يحتاج اتصالاً بالإنترنت'); return false; }
    o.iban = String(o.iban || '').replace(/\s/g, '').toUpperCase();
    if (o.iban && !/^SA\d{22}$/.test(o.iban)) { toast('الآيبان السعودي: SA + 22 رقماً'); return false; }
    ['basic', 'housing', 'transport', 'other'].forEach(k => o[k] = Math.max(0, +o[k] || 0)); o.annualDays = +o.annualDays || 21;
    const rec = Object.assign(h, o, { id });
    const r = await api('push', { records: [{ type: 'hrProfiles', id, data: rec }] });
    if (!r || !r.ok || (r.rejected || []).length) { toast((r && (r.reasons || [])[0]) || 'تعذّر الحفظ'); return false; }
    const L = S.hrProfiles || (S.hrProfiles = []), i = L.findIndex(x => x.id === id); if (i >= 0) L[i] = rec; else L.push(rec);
    toast('تم حفظ الملف ✅');
  });
};
// --- الرواتب ---
async function hrPayroll() {
  const ym = hrMonth || todayStr().slice(0, 7), [Y, M] = ym.split('-').map(Number);
  const att = await hrAtt(ym + '-01', `${ym}-${String(new Date(Y, M, 0).getDate()).padStart(2, '0')}`);
  const el = document.getElementById('hrpay'); if (!el) return;
  const rows = payrollRun(ym, att), tot = k => r2(rows.reduce((t, r) => t + (r[k] || 0), 0)), cc = {};
  rows.forEach(r => { const c = cc[r.cc] = cc[r.cc] || { n: 0, cost: 0, net: 0 }; c.n++; c.cost += r.cost; c.net += r.net; });
  window._payRows = rows; window._payYm = ym;
  el.innerHTML = `<label>الشهر</label><input type="month" value="${ym}" onchange="hrMonth=this.value;hrTab('payroll')">
  ${att.error ? `<div class="card bad">بيانات الحضور: ${esc(att.error)}</div>` : ''}
  <div class="kpis"><div class="kpi"><div class="n" style="font-size:18px">${sar(tot('net'))}</div><div class="l">صافي الرواتب</div></div><div class="kpi"><div class="n" style="font-size:18px">${sar(tot('cost'))}</div><div class="l">التكلفة الكلية (مع حصة التأمينات)</div></div>
  <div class="kpi"><div class="n" style="font-size:18px">${sar(tot('ot'))}</div><div class="l">العمل الإضافي</div></div><div class="kpi"><div class="n" style="font-size:18px">${sar(tot('gosiEmp') + tot('gosiEr'))}</div><div class="l">التأمينات (موظف + منشأة)</div></div></div>
  <div class="card" style="overflow-x:auto"><table><tr><th>الموظف</th><th>الإجمالي</th><th>إضافي</th><th>إضافات</th><th>غياب/تأخير</th><th>تأمينات</th><th>خصومات</th><th>الصافي</th><th></th></tr>
  ${rows.map(r => `<tr><td>${esc(r.name)}${r.missing ? '<br><small class="bad">لا راتب في الملف</small>' : ''}${r.st ? `<br><small class="muted">غياب ${r.st.absent} فترة · تأخير ${r.st.late} د</small>` : ''}</td><td>${sar(r.gross)}</td><td>${r.otHours ? sar(r.ot) + `<br><small>${r.otHours} س</small>` : '—'}</td><td>${r.adds ? sar(r.adds) : '—'}</td><td>${r.absDed + r.lateDed + r.sickDed ? sar(r.absDed + r.lateDed + r.sickDed) : '—'}</td><td>${sar(r.gosiEmp)}</td><td>${r.deds ? sar(r.deds) : '—'}</td><td><b>${sar(r.net)}</b></td><td><button class="btn sm sec" style="margin:0" onclick="view(payslip,'${r.id}')">القسيمة</button></td></tr>`).join('') || '<tr><td colspan="9" class="muted">أضف ملفات الموظفين أولاً</td></tr>'}</table></div>
  <h3>مراكز التكلفة (حسب الموقع)</h3><div class="card"><table><tr><th>المركز</th><th>عدد</th><th>الصافي</th><th>التكلفة</th></tr>${Object.keys(cc).map(k => `<tr><td>${esc(k)}</td><td>${cc[k].n}</td><td>${sar(cc[k].net)}</td><td>${sar(cc[k].cost)}</td></tr>`).join('')}</table></div>
  <div class="row" style="gap:8px"><button class="btn sp" onclick="payAdj()">+ مكافأة / خصم / سلفة</button></div>
  ${(S.payAdjust || []).filter(a => a.ym === ym).map(a => `<div class="card row" style="align-items:center"><div class="sp"><b>${ADJ_AR[a.kind]}</b> — ${esc(user(a.userId).name)}: ${sar(a.amount)}<div class="muted">${esc(a.note || '')}</div></div><button class="btn sm red" style="width:auto;margin:0" onclick="payAdjDel('${a.id}')">حذف</button></div>`).join('')}
  <div class="row" style="gap:8px"><button class="btn sp" onclick="exportMudad()">${ic('excel')} ملف مُدد / حماية الأجور (WPS)</button><button class="btn sec sp" onclick="exportPayDetail()">${ic('excel')} كشف تفصيلي Excel</button></div>
  <p class="muted">العمل الإضافي = الساعات المعتمدة × (أجر الساعة + 50% من أجر الساعة الأساسي) — المادة 107. التأمينات على الأساسي + السكن بحد أقصى 45,000. الغياب يُخصم بأجر اليوم (الإجمالي ÷ 30). راجع الأرقام قبل الصرف.</p>`;
}
window.payAdj = () => {
  const L = staffList(); if (!L.length) return;
  form('إضافة على راتب ' + (hrMonth || todayStr().slice(0, 7)), [{ k: 'userId', l: 'الموظف', v: L[0].id, opts: L.map(u => [u.id, u.name]) }, { k: 'kind', l: 'النوع', v: 'bonus', opts: Object.entries(ADJ_AR) }, { k: 'amount', l: 'المبلغ (ر.س)', v: '', t: 'number' }, { k: 'note', l: 'البيان', v: '' }], async o => {
    if (!(o.amount > 0)) { toast('أدخل المبلغ'); return false; }
    const rec = { id: 'adj_' + uid(), userId: o.userId, ym: hrMonth || todayStr().slice(0, 7), kind: o.kind, amount: r2(o.amount), note: o.note, by: ME.id, at: Date.now() };
    const r = await api('push', { records: [{ type: 'payAdjust', id: rec.id, data: rec }] });
    if (!r || !r.ok || (r.rejected || []).length) { toast('تعذّر الحفظ'); return false; }
    (S.payAdjust || (S.payAdjust = [])).push(rec); toast('تمت الإضافة ✅');
  });
};
window.payAdjDel = async id => {
  const r = await api('push', { records: [{ type: 'payAdjust', id, deleted: true }] });
  if (!r || !r.ok || (r.rejected || []).length) return toast('تعذّر الحذف');
  S.payAdjust = (S.payAdjust || []).filter(x => x.id !== id); await kvSet('state', S); hrTab('payroll');
};
function saveCsv(name, rows) { const b64 = csvB64(rows); if (A) A.saveFile(name, b64, 'text/csv'); else { const x = document.createElement('a'); x.href = 'data:text/csv;base64,' + b64; x.download = name; x.click(); } }
window.exportMudad = () => {
  const rows = window._payRows || [], ym = window._payYm, bad = rows.filter(r => !r.iban || !r.idNo);
  if (bad.length) toast(`تنبيه: ${bad.length} موظف بلا آيبان أو رقم هوية — أكمل ملفاتهم`, 5000);
  saveCsv(`مدد-حماية-الأجور-${ym}.csv`, [['رقم الهوية / الإقامة', 'اسم الموظف', 'رقم الآيبان', 'الراتب الأساسي', 'بدل السكن', 'مستحقات أخرى', 'الخصومات', 'صافي الراتب', 'شهر الراتب']]
    .concat(rows.filter(r => r.gross > 0).map(r => [r.idNo, r.name, r.iban, r.basic.toFixed(2), r.housing.toFixed(2), r.otherEarn.toFixed(2), r.totalDed.toFixed(2), r.net.toFixed(2), ym])));
};
window.exportPayDetail = () => {
  const rows = window._payRows || [], ym = window._payYm;
  saveCsv(`كشف-الرواتب-التفصيلي-${ym}.csv`, [['الموظف', 'مركز التكلفة', 'الأساسي', 'السكن', 'النقل', 'بدلات أخرى', 'الإجمالي', 'ساعات إضافية', 'قيمة الإضافي', 'مكافآت وبدلات', 'خصم الغياب', 'خصم التأخير والخروج المبكر', 'خصم المرضية', 'تأمينات الموظف', 'خصومات وسلف', 'الصافي', 'تأمينات المنشأة', 'التكلفة الكلية', 'فترات غياب', 'دقائق تأخير']]
    .concat(rows.map(r => [r.name, r.cc, r.basic, r.housing, r.transport, r.other, r.gross, r.otHours, r.ot, r.adds, r.absDed, r.lateDed, r.sickDed, r.gosiEmp, r.deds, r.net, r.gosiEr, r.cost, r.st ? r.st.absent : '', r.st ? r.st.late : ''])));
};
function payslip(id, ymArg) {
  const ym = ymArg || window._payYm || todayStr().slice(0, 7);
  const r = (window._payRows || []).find(x => x.id === id && window._payYm === ym) || payrollRun(ym).find(x => x.id === id);
  if (!r) return home();
  const line = (l, v, neg) => v ? `<tr><td>${l}</td><td style="text-align:left${neg ? ';color:#d9534f' : ''}">${neg ? '−' : ''}${sar(v)}</td></tr>` : '';
  $('#app').innerHTML = hdr('قسيمة الراتب') + `<div class="wrap"><div class="card" id="slip">
    <div class="center"><b>شركة منصور عبدالمحسن الرصيص العقارية</b><div class="muted">قسيمة راتب شهر ${ym}</div></div>
    <p><b>${esc(r.name)}</b><br><span class="muted">رقم الهوية: ${esc(r.idNo || '—')} · الآيبان: ${esc(r.iban || '—')} · مركز التكلفة: ${esc(r.cc)}</span></p>
    <table><tr><th colspan="2">المستحقات</th></tr>${line('الراتب الأساسي', r.basic)}${line('بدل السكن', r.housing)}${line('بدل النقل', r.transport)}${line('بدلات أخرى', r.other)}${line(`عمل إضافي (${r.otHours} ساعة)`, r.ot)}${r.adj.filter(a => a.kind === 'bonus' || a.kind === 'allowance').map(a => line(ADJ_AR[a.kind] + (a.note ? ' — ' + esc(a.note) : ''), +a.amount)).join('')}
    <tr><th colspan="2">الاستقطاعات</th></tr>${line('الغياب', r.absDed, 1)}${line('التأخير والخروج المبكر', r.lateDed, 1)}${line('الإجازة المرضية (المادة 117)', r.sickDed, 1)}${line('التأمينات الاجتماعية (حصة الموظف)', r.gosiEmp, 1)}${r.adj.filter(a => a.kind === 'deduction' || a.kind === 'advance').map(a => line(ADJ_AR[a.kind] + (a.note ? ' — ' + esc(a.note) : ''), +a.amount, 1)).join('')}
    <tr><th>صافي الراتب</th><th style="text-align:left">${sar(r.net)} ر.س</th></tr></table>
    ${r.st ? `<p class="muted">الحضور: ${r.st.present}/${r.st.sched} فترة · غياب ${r.st.absent} · تأخير ${r.st.late} د · خروج مبكر ${r.st.early} د · إجازات: سنوية ${r.st.leaveDays.annual} / مرضية ${r.st.leaveDays.sick} / اضطرارية ${r.st.leaveDays.emergency} يوم</p>` : ''}
    <p class="muted"><small>${esc(r.gosiNote)}</small></p></div>
    <button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('قسيمة-${esc(r.name)}-${ym}'):print()">${ic('pdf')} حفظ PDF / طباعة</button></div>`;
}
window.payslip = payslip;
// --- نهاية الخدمة ---
function hrEos() {
  const L = staffList();
  return `<div class="card"><label>الموظف</label><select id="eo_u" onchange="eosFill()"><option value="">— إدخال يدوي —</option>${L.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
  <label>تاريخ المباشرة</label><input id="eo_s" type="date"><label>تاريخ انتهاء الخدمة</label><input id="eo_e" type="date" value="${todayStr()}">
  <label>الأجر الشهري الأخير (الأساسي + البدلات الثابتة)</label><input id="eo_w" type="number">
  <label>سبب انتهاء العلاقة</label><select id="eo_r"><option value="end">انتهاء العقد / إنهاء من صاحب العمل (م84)</option><option value="resign">استقالة (م85)</option></select>
  <button class="btn" onclick="eosRun()">احسب المكافأة</button><div id="eo_out"></div></div>
  <p class="muted">المادة 84: أجر نصف شهر عن كل سنة من السنوات الخمس الأولى، وأجر شهر عن كل سنة بعدها، وتُحسب أجزاء السنة. المادة 85 (الاستقالة): لا شيء قبل سنتين، الثلث من 2 إلى أقل من 5، الثلثان من 5 إلى أقل من 10، وكاملة بعد 10 سنوات. الحساب استرشادي.</p>`;
}
window.eosFill = () => { const id = $('#eo_u').value; if (!id) return; const h = hp(id); $('#eo_s').value = h.hireDate || ''; $('#eo_w').value = (+h.basic || 0) + (+h.housing || 0) + (+h.transport || 0) + (+h.other || 0) || ''; };
window.eosRun = () => {
  const s = $('#eo_s').value, e = $('#eo_e').value, w = +$('#eo_w').value;
  if (!s || !e || !(w > 0) || e < s) return toast('أكمل التواريخ والأجر');
  const x = eosCalc(s, e, w, $('#eo_r').value);
  $('#eo_out').innerHTML = `<div class="card" style="margin-top:10px"><div class="muted">مدة الخدمة: ${Math.floor(x.years)} سنة و${Math.round((x.years % 1) * 12)} شهر (${x.days} يوم)</div><div>المكافأة الكاملة: ${sar(x.full)} ر.س</div><div class="muted">${x.why}</div><h2 style="margin:8px 0 0">${sar(x.amount)} ر.س</h2></div>`;
};
// --- مواقع العمل ---
function hrSites() {
  const L = S.sites || [];
  return `<p class="muted">مواقع العمل في الرياض — لكل موقع نطاقه الخاص. يُعيَّن الموظف لموقع ثابت أو عدة مواقع من «بيانات الموظف» (للمهندس).</p>
  ${L.map(x => { const n = (S.marketers || []).filter(p => (p.siteIds || []).includes(x.id)).length; return `<div class="card" onclick="siteEdit('${x.id}')"><b>${esc(x.name)}</b> ${x.active === false ? '<span class="bad">موقوف</span>' : ''}<div class="muted">النطاق ${+x.radius || 20} م · ${n} موظف${x.requireCode ? ' · يشترط رمز الموقع' : ''}${x.lat != null ? '' : ' · <span class="bad">بلا إحداثيات</span>'}</div></div>`; }).join('') || '<p class="muted">لا توجد مواقع بعد</p>'}
  <button class="btn" onclick="siteEdit()">+ إضافة موقع</button>`;
}
window.siteEdit = id => {
  const x = Object.assign({ radius: 20, active: true }, id ? (S.sites || []).find(s => s.id === id) : {});
  form(id ? 'تعديل موقع' : 'موقع عمل جديد', [{ k: 'name', l: 'اسم الموقع (مثال: عمارة الملز 3)', v: x.name || '' }, { k: 'lat', l: 'خط العرض', v: x.lat ?? '' }, { k: 'lng', l: 'خط الطول', v: x.lng ?? '' },
    { k: 'radius', l: 'نطاق الحضور (متر)', v: x.radius, t: 'number' }, { k: 'requireCode', l: 'اشتراط رمز الموقع المتغيّر', v: x.requireCode ? '1' : '', opts: [['', 'لا'], ['1', 'نعم']] }, { k: 'active', l: 'الحالة', v: x.active === false ? '' : '1', opts: [['1', 'فعّال'], ['', 'موقوف']] }],
  async o => {
    if (!navigator.onLine) { toast('يحتاج اتصالاً بالإنترنت'); return false; }
    const lat = parseFloat(o.lat), lng = parseFloat(o.lng);
    if (!String(o.name).trim() || isNaN(lat) || isNaN(lng)) { toast('أكمل الاسم والموقع'); return false; }
    const rad = Math.round(+o.radius || 20); if (rad < 10 || rad > 500) { toast('النطاق من 10 إلى 500 متر'); return false; }
    const rec = { id: x.id || 'site_' + uid(), name: String(o.name).trim(), lat, lng, radius: rad, requireCode: !!o.requireCode, active: !!o.active };
    const r = await api('push', { records: [{ type: 'sites', id: rec.id, data: rec }] });
    if (!r || !r.ok || (r.rejected || []).length) { toast('تعذّر الحفظ'); return false; }
    const L = S.sites || (S.sites = []), i = L.findIndex(s => s.id === rec.id); if (i >= 0) L[i] = rec; else L.push(rec);
    toast('تم حفظ الموقع ✅');
  }, `<button class="btn sec" onclick="pickInto('#f_lat','#f_lng','موقع العمل')">📍 تحديد على الخريطة</button>`);
};
// --- سياسات الدوام ---
function hrSettings() {
  const c = hrCfg(), lv = c.approvalLevels || ['supervisor', 'ops', 'hr'];
  return `<div class="card"><label>فترة السماح للتأخير (دقائق — لا يُحتسب تأخيراً)</label><input id="cf_grace" type="number" value="${+c.grace || 0}">
  <label>مهلة التحقق المفاجئ (دقائق)</label><input id="cf_spot" type="number" value="${c.spotMinutes || 10}">
  <label>خصم التأخير والخروج المبكر من الراتب</label><select id="cf_ded"><option value="1" ${c.deductLate !== false ? 'selected' : ''}>نعم</option><option value="" ${c.deductLate === false ? 'selected' : ''}>لا</option></select>
  <label>شهر رمضان — من</label><input id="cf_rf" type="date" value="${(c.ramadan || {}).from || ''}"><label>إلى</label><input id="cf_rt" type="date" value="${(c.ramadan || {}).to || ''}">
  <p class="muted">في رمضان يصبح الدوام 6 ساعات من بداية الفترة الأولى (المادة 98)، ما لم يُحدَّد دوام رمضان خاص للموظف.</p>
  <label>مستويات الاعتماد</label>${['supervisor', 'ops', 'hr'].map(l => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="cf_lv" value="${l}" style="width:auto;margin:0" ${lv.includes(l) ? 'checked' : ''}>${APPR_AR[l]}</label>`).join('')}</div>
  <h3>العطل الرسمية</h3><div class="card">${(c.holidays || []).map((h, i) => `<div class="row" style="align-items:center"><span class="sp">${esc(h.name)} — ${h.from}${h.to && h.to !== h.from ? ' ← ' + h.to : ''}</span><button class="btn sm red" style="width:auto;margin:0" onclick="holDel(${i})">حذف</button></div>`).join('') || '<p class="muted">لا توجد عطل مسجلة</p>'}
  <label>اسم العطلة</label><input id="hl_n" placeholder="عيد الفطر / يوم التأسيس / اليوم الوطني"><div class="row" style="gap:8px"><div class="sp"><label>من</label><input id="hl_f" type="date"></div><div class="sp"><label>إلى</label><input id="hl_t" type="date"></div></div>
  <button class="btn sec" onclick="holAdd()">+ إضافة العطلة</button></div>
  <button class="btn" onclick="cfgSave()">حفظ السياسات</button>`;
}
async function cfgPush(c) {
  if (!navigator.onLine) { toast('يحتاج اتصالاً بالإنترنت'); return false; }
  const r = await api('push', { records: [{ type: 'config', id: 'hr', data: { hr: c } }] });
  if (!r || !r.ok || (r.rejected || []).length) { toast('تعذّر الحفظ'); return false; }
  S.hrCfg = c; await kvSet('state', S); return true;
}
window.cfgSave = async () => {
  const c = Object.assign({}, hrCfg());
  c.grace = Math.min(60, Math.max(0, Math.round(+$('#cf_grace').value || 0))); c.spotMinutes = Math.min(60, Math.max(3, Math.round(+$('#cf_spot').value || 10)));
  c.deductLate = !!$('#cf_ded').value; const rf = $('#cf_rf').value, rt = $('#cf_rt').value;
  if ((rf || rt) && !(rf && rt && rt >= rf)) return toast('حدد بداية رمضان ونهايته');
  c.ramadan = rf ? { from: rf, to: rt } : null;
  c.approvalLevels = [...document.querySelectorAll('.cf_lv:checked')].map(x => x.value); if (!c.approvalLevels.length) return toast('اختر مستوى اعتماد واحداً على الأقل');
  if (await cfgPush(c)) { toast('تم حفظ السياسات ✅'); hrTab('settings'); }
};
window.holAdd = async () => {
  const n = $('#hl_n').value.trim(), f = $('#hl_f').value, t = $('#hl_t').value || f;
  if (!n || !f || t < f) return toast('أكمل اسم العطلة وتاريخها');
  const c = Object.assign({}, hrCfg()); c.holidays = (c.holidays || []).concat([{ name: n, from: f, to: t }]).sort((a, b) => a.from < b.from ? -1 : 1);
  if (await cfgPush(c)) { toast('أُضيفت العطلة ✅'); hrTab('settings'); }
};
window.holDel = async i => { const c = Object.assign({}, hrCfg()); c.holidays = (c.holidays || []).filter((_, j) => j !== i); if (await cfgPush(c)) hrTab('settings'); };

/* ---------- بوابة الموظف: راتبي ---------- */
function myPay() {
  const ym = todayStr().slice(0, 7), h = hp(ME.id);
  const L = (S.attRequests || []).filter(r => r.userId === ME.id && r.status === 'approved' && r.kind === 'annual' && r.date.slice(0, 4) === ym.slice(0, 4)).reduce((t, r) => t + (r.days || 1), 0);
  let body;
  if (!h.basic) body = '<p class="muted">لم يُستكمل ملف راتبك بعد — تواصل مع الموارد البشرية.</p>';
  else {
    const r = payrollRun(ym).find(x => x.id === ME.id);
    body = `<div class="kpis"><div class="kpi"><div class="n" style="font-size:20px">${sar(r.net)}</div><div class="l">الصافي المتوقع لشهر ${ym} (حتى اليوم)</div></div><div class="kpi"><div class="n">${Math.max(0, (+h.annualDays || 21) - L)}</div><div class="l">رصيد الإجازة السنوية المتبقي هذا العام (تقريبي)</div></div></div>
    <button class="btn" onclick="view(payslip,'${ME.id}','${ym}')">عرض قسيمة الشهر</button>
    ${Object.keys(DOCS_AR).filter(k => h[k]).map(k => `<div class="muted">${DOCS_AR[k]}: ${h[k]}</div>`).join('')}`;
  }
  $('#app').innerHTML = hdr('راتبي') + `<div class="wrap">${body}<p class="muted">الرقم تقديري ويُعتمد نهائياً من الموارد البشرية.</p></div>`;
}
window.myPay = myPay;
