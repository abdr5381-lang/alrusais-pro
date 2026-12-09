/* مركز الإشعارات المؤسسي: تبويبات بالأقسام، عدّاد، إعدادات، ملخص مجمّع، ساعات هدوء */
(function () {
  const CATS = [['all', 'الكل'], ['maintenance', 'الصيانة'], ['contracts', 'العقود'], ['handover', 'التسليم والجرد'], ['collections', 'التحصيل'], ['admin', 'الإدارة'], ['security', 'الأمان']];
  const CN = Object.fromEntries(CATS), SEV = { critical: ['حرج', '#ef4444'], warning: ['تنبيه', '#f59e0b'], info: ['معلومة', '#3b82f6'] };
  const PK = 'rs_nprefs', SK = 'rs_nseen', D = 864e5;
  const defP = () => ({ cats: { maintenance: 1, contracts: 1, handover: 1, collections: 1, admin: 1, security: 1 }, digest: 0, quiet: 0, qFrom: 22, qTo: 7, badge: 'all' });
  let P = null, TAB = 'all', ONLY_UNREAD = false;
  const prefs = () => { if (!P) { let s = {}; try { s = JSON.parse(localStorage.getItem(PK) || '{}'); } catch (e) {} P = Object.assign(defP(), s); P.cats = Object.assign(defP().cats, s.cats || {}); } return P; };
  const savePrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} };
  const seenMap = () => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch (e) { return {}; } };
  const pick = (list, rest) => (list || []).find(e => e && e.id && rest.startsWith(e.id));
  const unitProp = u => { if (!u) return null; const b = S.buildings.find(x => x.id === u.bId) || {}; return { n: b.district || '', b: b.name || '', u: u.no }; };
  // قواعد التصنيف: بادئة المفتاح ← (تصنيف، خطورة، ربط بالكيان للتحقق واستخراج العمارة/الوحدة)
  const RULES = [
    { p: 'doc', cat: 'admin', sev: 'warning', f: () => true },
    { p: 'hd', cat: 'handover', sev: 'critical', f: r => pick(S.handovers, r), prop: h => unitProp(unit(h.unitId)), go: h => `view(hoView,'${h.id}')` },
    { p: 'hs', cat: 'handover', sev: 'info', f: r => pick(S.handovers, r), prop: h => unitProp(unit(h.unitId)), go: h => `view(hoView,'${h.id}')` },
    { p: 'ur', cat: 'maintenance', sev: 'critical', f: r => pick(S.tickets, r), prop: t => unitProp(unit(t.unitId)), go: () => 'view(maintAdmin)' },
    { p: 'rn', cat: 'collections', sev: 'info', f: r => (S.contracts || []).find(c => (c.receiptNotes || []).some(n => r === n.id)), prop: c => unitProp(unit(c.unitId)) },
    { p: 'rq', cat: 'admin', sev: 'warning', f: () => true },
    { p: 'pd', cat: 'security', sev: 'critical', f: () => true },
    { p: 'bk', cat: 'admin', sev: 'warning', f: () => true },
    { p: 'ar', cat: 'admin', sev: 'info', f: () => true },
    { p: 'vs', cat: 'collections', sev: 'info', f: r => pick(S.visits, r), prop: v => ({ n: '', b: v.bName, u: v.unitNo }) },
    { p: 'vr', cat: 'collections', sev: 'critical', f: r => pick(S.visits, r), prop: v => ({ n: '', b: v.bName, u: v.unitNo }) },
    { p: 'va', cat: 'collections', sev: 'critical', f: r => pick(S.visits, r), prop: v => ({ n: '', b: v.bName, u: v.unitNo }) },
    { p: 'pr', cat: 'collections', sev: 'warning', f: r => pick(S.visits, r), prop: v => ({ n: '', b: v.bName, u: v.unitNo }) },
    { p: 'c', cat: 'contracts', sev: 'info', f: r => pick(S.contracts, r), prop: c => unitProp(unit(c.unitId)), sevf: c => { const l = (new Date(c.end) - Date.now()) / D; return l <= 7 ? 'critical' : l <= 30 ? 'warning' : 'info'; }, go: () => "ctTab='radar';view(contractsCenter)" },
    { p: 'u', cat: 'handover', sev: 'warning', f: r => pick(S.units, r), prop: u => unitProp(u) },
    { p: 'i', cat: 'handover', sev: 'warning', f: r => pick(S.inspections, r), prop: i => unitProp(unit(i.unitId)) },
    { p: 't', cat: 'maintenance', sev: 'info', f: r => pick(S.tickets, r), prop: t => unitProp(unit(t.unitId)), go: () => 'view(maintAdmin)' }
  ];
  function classify(x) {
    for (const R of RULES) {
      if (!x.k.startsWith(R.p)) continue;
      let e; try { e = R.f(x.k.slice(R.p.length)); } catch (er) { e = null; }
      if (!e) continue;
      let prop = null; try { prop = R.prop && R.prop(e); } catch (er) {}
      return { cat: R.cat, sev: (R.sevf && R.sevf(e)) || R.sev, prop, go: x.go || (R.go && R.go(e)) || '' };
    }
    return { cat: 'admin', sev: 'info', prop: null, go: x.go || '' };
  }
  const canSec = () => !!(ME && (ME.keyMaster || (typeof isGM === 'function' && isGM(ME))));
  function all() {
    const seen = seenMap(), now = Date.now(); let ch = false;
    const raw = notifications().map(x => { const c = classify(x); if (!seen[x.k]) { seen[x.k] = now; ch = true; } return Object.assign({}, x, c, { at: seen[x.k] }); });
    if (ch) { const ks = Object.keys(seen); if (ks.length > 600) ks.sort((a, b) => seen[a] - seen[b]).slice(0, ks.length - 500).forEach(k => delete seen[k]); try { localStorage.setItem(SK, JSON.stringify(seen)); } catch (e) {} }
    const p = prefs();
    return raw.filter(x => (x.cat !== 'security' || canSec()) && (p.cats[x.cat] || x.sev === 'critical'))
      .sort((a, b) => ({ critical: 0, warning: 1, info: 2 }[a.sev] - { critical: 0, warning: 1, info: 2 }[b.sev]) || b.at - a.at);
  }
  const isRead = x => S.notifRead.includes(x.k);
  window.notifUnread = () => { try { const p = prefs(); if (p.badge === 'off') return 0; return all().filter(x => !isRead(x) && (p.badge !== 'critical' || x.sev === 'critical')).length; } catch (e) { return 0; } };
  const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'الآن' : m < 60 ? `قبل ${m} د` : m < 1440 ? `قبل ${Math.floor(m / 60)} س` : `قبل ${Math.floor(m / 1440)} يوم`; };
  const inQuiet = () => { const p = prefs(); if (!p.quiet) return false; const h = new Date().getHours(); return p.qFrom > p.qTo ? (h >= p.qFrom || h < p.qTo) : (h >= p.qFrom && h < p.qTo); };

  function draw() {
    const m = document.getElementById('nc'); if (!m) return;
    const list = all(), cnt = {}; CATS.forEach(([k]) => cnt[k] = 0);
    list.forEach(x => { if (!isRead(x)) { cnt.all++; cnt[x.cat]++; } });
    const vis = list.filter(x => (TAB === 'all' || x.cat === TAB) && (!ONLY_UNREAD || !isRead(x)));
    const tabs = CATS.filter(([k]) => k === 'all' || k !== 'security' || canSec()).map(([k, l]) => `<button class="nc-tab${TAB === k ? ' on' : ''}" onclick="ncTab('${k}')">${l}${cnt[k] ? `<i>${cnt[k]}</i>` : ''}</button>`).join('');
    const dig = prefs().digest && TAB === 'all' && list.length ? `<div class="nc-dig"><b>ملخص اليوم</b><div>${CATS.slice(1).filter(([k]) => list.some(x => x.cat === k)).map(([k, l]) => `<span>${l}: <b>${list.filter(x => x.cat === k).length}</b></span>`).join('')}</div></div>` : '';
    const cards = vis.map(x => `<div class="nc-it${isRead(x) ? ' rd' : ''}" style="border-inline-start-color:${SEV[x.sev][1]}">
      <div class="nc-top"><b>${esc(x.t)}</b><span class="nc-sev" style="background:${SEV[x.sev][1]}22;color:${SEV[x.sev][1]}">${SEV[x.sev][0]}</span></div>
      <div class="nc-b">${esc(x.b)}</div>
      ${x.prop && (x.prop.b || x.prop.u) ? `<div class="nc-loc">📍 ${[x.prop.n, x.prop.b, x.prop.u ? 'وحدة ' + x.prop.u : ''].filter(Boolean).map(esc).join(' › ')}</div>` : ''}
      <div class="nc-ft"><span>${CN[x.cat]} · ${ago(x.at)}</span><span>${isRead(x) ? '' : `<button class="nc-lk" onclick="ncRead('${x.k}')">تم</button>`}${x.go ? `<button class="nc-lk go" onclick="ncGo('${x.k}')">فتح السجل ›</button>` : ''}</span></div></div>`).join('');
    m.querySelector('.nc-tabs').innerHTML = tabs;
    m.querySelector('.nc-body').innerHTML = dig + (cards || '<div class="nc-empty">لا توجد إشعارات في هذا القسم ✔</div>');
    m.querySelector('#nc-unr').classList.toggle('on', ONLY_UNREAD);
  }
  const persist = async () => { try { await kvSet('state', S); } catch (e) {} };
  window.ncTab = k => { TAB = k; draw(); };
  window.ncRead = async k => { if (!S.notifRead.includes(k)) S.notifRead.push(k); await persist(); draw(); };
  window.ncGo = async k => { const x = all().find(n => n.k === k); if (!x) return; await ncRead(k); closeNc(); try { new Function(x.go)(); } catch (e) {} };
  window.ncAll = async () => { all().filter(x => (TAB === 'all' || x.cat === TAB) && !isRead(x)).forEach(x => S.notifRead.push(x.k)); await persist(); draw(); };
  window.ncUnr = () => { ONLY_UNREAD = !ONLY_UNREAD; draw(); };
  function closeNc() { const m = document.getElementById('nc'); if (m) m.remove(); try { const t = stack[stack.length - 1]; if (t) Promise.resolve(t[0](...t[1])).then(renderHeaderSync); } catch (e) {} }
  window.ncClose = closeNc;
  window.showNotifs = () => {
    document.getElementById('nc')?.remove(); TAB = 'all'; ONLY_UNREAD = false;
    const m = document.createElement('div'); m.className = 'modal nc-modal'; m.id = 'nc';
    m.innerHTML = `<div class="sheet nc-sheet"><div class="nc-h"><h2>${ic('bell')} الإشعارات</h2><div><button class="nc-ib" onclick="ncSettings()" aria-label="إعدادات الإشعارات">⚙️</button><button class="nc-ib" onclick="ncClose()" aria-label="إغلاق">✕</button></div></div>
      <div class="nc-tabs"></div><div class="nc-act"><button class="nc-lk" onclick="ncAll()">✔ تحديد ${'الكل'} كمقروء</button><button class="nc-lk" id="nc-unr" onclick="ncUnr()">غير المقروء فقط</button></div><div class="nc-body"></div></div>`;
    m.onclick = e => { if (e.target === m) closeNc(); };
    document.body.appendChild(m); draw();
  };
  window.ncSettings = () => {
    const p = prefs(), m = document.getElementById('nc'); if (!m) return;
    const sw = (id, on, label) => `<label class="nc-sw"><span>${label}</span><input type="checkbox" ${on ? 'checked' : ''} onchange="ncSet('${id}',this.checked)"></label>`;
    m.querySelector('.nc-sheet').innerHTML = `<div class="nc-h"><h2>⚙️ إعدادات الإشعارات</h2><button class="nc-ib" onclick="showNotifs()">‹ رجوع</button></div><div class="nc-body">
      <div class="nc-sec">الأقسام المفعّلة</div>${CATS.slice(1).filter(([k]) => k !== 'security' || canSec()).map(([k, l]) => sw('c.' + k, p.cats[k], l)).join('')}
      <div class="nc-note">الحالات الحرجة تصلك دائماً حتى لو أُوقف قسمها.</div>
      <div class="nc-sec">طريقة التنبيه</div>${sw('digest', p.digest, 'ملخص مجمّع بدل تنبيهات متفرقة')}
      ${sw('quiet', p.quiet, 'ساعات الهدوء (لا إزعاج لغير الحرج)')}
      <div class="nc-row"><span>من</span><select onchange="ncSet('qFrom',+this.value)">${[...Array(24).keys()].map(h => `<option value="${h}" ${h === p.qFrom ? 'selected' : ''}>${h}:00</option>`).join('')}</select><span>إلى</span><select onchange="ncSet('qTo',+this.value)">${[...Array(24).keys()].map(h => `<option value="${h}" ${h === p.qTo ? 'selected' : ''}>${h}:00</option>`).join('')}</select></div>
      <div class="nc-sec">عدّاد الجرس</div><div class="nc-row"><select onchange="ncSet('badge',this.value)"><option value="all" ${p.badge === 'all' ? 'selected' : ''}>كل غير المقروء</option><option value="critical" ${p.badge === 'critical' ? 'selected' : ''}>الحرجة فقط</option><option value="off" ${p.badge === 'off' ? 'selected' : ''}>إخفاء العدّاد</option></select></div>
      <div class="nc-note">تُحفظ هذه التفضيلات على هذا الجهاز.</div></div>`;
  };
  window.ncSet = (k, v) => { const p = prefs(); if (k.startsWith('c.')) p.cats[k.slice(2)] = v ? 1 : 0; else p[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v; savePrefs(); };
  // تنبيهات الجهاز: تحترم ساعات الهدوء والملخص المجمّع
  window.pushAlerts = function () {
    if (!A || !ME || ['tech', 'marketing'].includes(ME.role)) return;
    const p = prefs(); let fresh = all().filter(x => !isRead(x));
    if (inQuiet()) fresh = fresh.filter(x => x.sev === 'critical');
    if (!fresh.length) return;
    if (p.digest && fresh.length > 1) { const c = {}; fresh.forEach(x => c[CN[x.cat]] = (c[CN[x.cat]] || 0) + 1); return A.notify('شركة منصور الرصيص — ملخص', Object.entries(c).map(([k, v]) => `${k} ${v}`).join(' • ')); }
    A.notify('شركة منصور الرصيص', fresh.length === 1 ? `${fresh[0].t}: ${fresh[0].b}` : `لديك ${fresh.length} تنبيهات جديدة: ${fresh.slice(0, 3).map(x => x.t).join('، ')}`);
  };
})();
