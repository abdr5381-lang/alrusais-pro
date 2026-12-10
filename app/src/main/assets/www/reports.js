/* ===== الكشوفات الدورية والتقارير المحاسبية: معاينة رسمية + طباعة A4 + CSV. للمحاسب والمدير العام. العرض والطباعة والتصدير تُسجَّل في سجل التدقيق ===== */
let RPT = { type: 'col', per: 'month', from: '', to: '', exp: 0 };
const RT = { col: 'كشف التحصيل', inv: 'كشف الفواتير الصادرة', sum: 'الملخص المالي' };
const RPER = { day: 'يومي', two: 'يومان', week: 'أسبوعي', month: 'شهري', year: 'سنوي', custom: 'فترة مخصصة' };
const dAdd = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dOf = ms => new Date(+ms + 3 * 3600e3).toISOString().slice(0, 10);
function rptRange(per, f, t) {
  const td = todayStr();
  if (per === 'day') return [td, td];
  if (per === 'two') return [dAdd(td, -1), td];
  if (per === 'week') { const wd = new Date(td + 'T12:00:00Z').getUTCDay(), back = (wd + 1) % 7; return [dAdd(td, -back), td]; } // الأسبوع يبدأ السبت
  if (per === 'month') return [td.slice(0, 8) + '01', td];
  if (per === 'year') return [td.slice(0, 4) + '-01-01', td];
  return [f || td, t || td];
}
function rptData(from, to) {
  const inR = d => d && d >= from && d <= to, vk = new Set(), col = [];
  (S.payments || []).forEach(p => { if (p.status !== 'verified_paid') return; vk.add(p.cid + ':' + p.k); if (inR(p.payDate)) { const c = S.contracts.find(x => x.id === p.cid) || {}; col.push({ date: p.payDate, c, u: unit(p.unitId || c.unitId) || {}, bId: p.bId, tenant: p.tenant || c.tenant, k: p.k, amt: +p.amountPaid || 0, ref: p.ref || '', src: (CH && CH[p.channel]) || 'إيجار' }); } });
  S.contracts.forEach(c => (c.payLog || []).forEach(l => { if (vk.has(c.id + ':' + l.k)) return; const d = dOf(l.at); if (inR(d)) col.push({ date: d, c, u: unit(c.unitId) || {}, bId: (unit(c.unitId) || {}).bId, tenant: c.tenant, k: l.k, amt: +l.amount || 0, ref: '', src: 'تحصيل مسجّل' }); }));
  col.sort((a, z) => a.date < z.date ? -1 : 1);
  const iv = (S.invoices || []).filter(i => inR(dOf(i.at))).sort((a, z) => a.at - z.at), ok = iv.filter(i => i.status === 'issued');
  const mf = ok.reduce((t, i) => t + (i.lines || []).filter(l => l.kind === 'mfee').reduce((s2, l) => s2 + (+l.amt || 0), 0), 0);
  return { col, iv, ok, mf, collected: col.reduce((t, x) => t + x.amt, 0), billed: ok.reduce((t, i) => t + (+i.total || 0), 0) };
}
function acctReports() {
  if (!acctOk()) return home();
  const Pk = Object.entries(RPER), Tk = Object.entries(RT);
  $('#app').innerHTML = hdr('الكشوفات والتقارير المحاسبية') + `<div class="wrap tn-x ac-wrap"><div class="ac-row"><b>نوع التقرير</b><div class="nc-tabs" style="padding:8px 0">${Tk.map(([k, l]) => `<button class="nc-tab${RPT.type === k ? ' on' : ''}" onclick="RPT.type='${k}';acctReports()">${l}</button>`).join('')}</div>
    <b>الفترة</b><div class="nc-tabs" style="padding:8px 0">${Pk.map(([k, l]) => `<button class="nc-tab${RPT.per === k ? ' on' : ''}" onclick="RPT.per='${k}';acctReports()">${l}</button>`).join('')}</div>
    ${RPT.per === 'custom' ? `<div class="tk-g2"><div><label class="ct-l">من</label><input id="rp_f" type="date" class="tn-in" value="${RPT.from || todayStr()}"></div><div><label class="ct-l">إلى</label><input id="rp_t" type="date" class="tn-in" value="${RPT.to || todayStr()}"></div></div>` : ''}
    <button class="btn" onclick="rptOpen()">👁 عرض / طباعة</button></div></div>`;
}
window.acctReports = acctReports; window.RPT = RPT;
window.rptOpen = () => {
  if (RPT.per === 'custom') { RPT.from = $('#rp_f').value; RPT.to = $('#rp_t').value; if (!RPT.from || !RPT.to || RPT.from > RPT.to) return toast('تحقق من تاريخي الفترة'); }
  const [f, t] = rptRange(RPT.per, RPT.from, RPT.to); view(rptView, { type: RPT.type, per: RPT.per, from: f, to: t });
};
const hh = s => esc(String(s == null ? '' : s));
function rptView(a) {
  if (!acctOk()) return home(); const { type, per, from, to } = a, D = rptData(from, to), n = +(localStorage.getItem('rs_rptn') || 0) + 1; try { localStorage.setItem('rs_rptn', n); } catch (e) {}
  const no = 'RPT-' + todayStr().replace(/-/g, '') + '-' + String(n).padStart(3, '0'), title = `${RT[type]} — ${RPER[per]}`, exp = +RPT.exp || 0;
  window.__rpt = { type, from, to, no, D };
  if (typeof secLog === 'function') secLog('عرض تقرير مالي', no, `${title} ${from}→${to}`);
  let body = '';
  if (type === 'col') body = `<table class="pp-t rpt-t"><thead><tr><th>#</th><th>التاريخ</th><th>العقار / الوحدة</th><th>المستأجر</th><th>الدفعة</th><th>المرجع</th><th>المصدر</th><th>المبلغ</th></tr></thead><tbody>${D.col.map((x, i) => `<tr><td>${i + 1}</td><td>${hh(x.date)}</td><td>${hh(bld(x.bId).name)} / ${hh(x.u.no)}</td><td>${hh(x.tenant)}</td><td>${+x.k + 1}</td><td dir="ltr">${hh(x.ref)}</td><td>${hh(x.src)}</td><td>${money(x.amt)}</td></tr>`).join('') || '<tr><td colspan="8">لا توجد مقبوضات في هذه الفترة</td></tr>'}</tbody><tfoot><tr class="tt"><td colspan="7">إجمالي التحصيل</td><td>${money(D.collected)}</td></tr></tfoot></table>`;
  else if (type === 'inv') body = `<table class="pp-t rpt-t"><thead><tr><th>رقم الفاتورة</th><th>التاريخ</th><th>العقار / الوحدة</th><th>المستأجر</th><th>قبل الضريبة</th><th>الضريبة</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>${D.iv.map(i => `<tr${i.status === 'void' ? ' class="rpt-void"' : ''}><td dir="ltr">${hh(i.no)}</td><td>${dOf(i.at)}</td><td>${hh(i.bName)} / ${hh(i.unitNo)}</td><td>${hh(i.tenant)}</td><td>${money(i.sub)}</td><td>${money(i.vat)}</td><td>${money(i.total)}</td><td>${i.status === 'void' ? 'ملغاة' : 'سارية'}</td></tr>`).join('') || '<tr><td colspan="8">لا توجد فواتير في هذه الفترة</td></tr>'}</tbody><tfoot><tr class="tt"><td colspan="6">إجمالي الفواتير السارية (${D.ok.length})</td><td colspan="2">${money(D.billed)}</td></tr></tfoot></table>`;
  else { const g = {}; D.col.forEach(x => { const k = bld(x.bId).name || '—'; (g[k] = g[k] || { n: 0, s: 0 }); g[k].n++; g[k].s += x.amt; });
    body = `<table class="pp-t rpt-t"><thead><tr><th>العمارة</th><th>عدد المقبوضات</th><th>إجمالي التحصيل</th></tr></thead><tbody>${Object.entries(g).sort((a2, b2) => b2[1].s - a2[1].s).map(([k, v]) => `<tr><td>${hh(k)}</td><td>${v.n}</td><td>${money(v.s)}</td></tr>`).join('') || '<tr><td colspan="3">لا توجد بيانات</td></tr>'}</tbody><tfoot><tr class="tt"><td>الإجمالي</td><td>${D.col.length}</td><td>${money(D.collected)}</td></tr></tfoot></table>`; }
  $('#app').innerHTML = hdr('معاينة التقرير') + `<div class="wrap tn-x">
    <div class="rpt-bar noprint"><button class="btn" onclick="typeof Android!=='undefined'?Android.printPdf('${no}'):print()">🖨️ طباعة الآن</button><button class="btn sec" onclick="rptCsv()">⬇ تصدير CSV</button><button class="btn sec" onclick="appBack()">✕ إغلاق</button>
      <label class="rpt-exp">المصروفات للفترة (اختياري، للطباعة فقط)<input type="number" min="0" step="0.01" value="${exp || ''}" onchange="RPT.exp=+this.value||0;rptView(window.__rptArgs)"></label></div>
    <div class="paper rpt-paper" dir="rtl"><div class="pp-head"><div class="pp-co">${LOGO('pp-logo')}<div><b>شركة منصور عبدالمحسن الرصيص العقارية</b><div class="muted">${hh(title)}</div></div></div>
      <div class="rpt-meta"><div>رقم التقرير: <b dir="ltr">${no}</b></div><div>الفترة: ${hh(from)} إلى ${hh(to)}</div><div>تاريخ الطباعة: ${fmtDT(Date.now())}</div><div>أعدّه: ${hh(ME.name)}</div></div></div>
      <div class="rpt-cards"><div><small>إجمالي الدخل / التحصيل</small><b>${money(D.collected)}</b></div><div><small>رسوم صيانة العمائر (المفوترة)</small><b>${money(D.mf)}</b></div><div><small>المصروفات</small><b>${money(exp)}</b></div><div class="net"><small>الصافي (التحصيل − المصروفات)</small><b>${money(D.collected - exp)}</b></div></div>
      ${body}
      <div class="rpt-sign"><div>المحاسب<br><br>الاسم / التوقيع: ______________</div><div>المدير العام<br><br>الاسم / التوقيع: ______________</div></div>
      <p class="muted" style="font-size:10.5px">يشمل التحصيل المقبوضات المعتمدة المؤرَّخة والمسجّلة من النظام ضمن الفترة. المبالغ المستوردة من كشوف قديمة بلا تاريخ سداد غير مشمولة. الفواتير الملغاة لا تدخل في الإجماليات.</p></div></div>`;
  window.__rptArgs = a;
}
window.rptView = rptView;
window.rptCsv = () => {
  const r = window.__rpt; if (!r) return; const D = r.D, rows = r.type === 'inv' ? [['رقم الفاتورة', 'التاريخ', 'العمارة', 'الوحدة', 'المستأجر', 'قبل الضريبة', 'الضريبة', 'الإجمالي', 'الحالة']].concat(D.iv.map(i => [i.no, dOf(i.at), i.bName, i.unitNo, i.tenant, i.sub, i.vat, i.total, i.status === 'void' ? 'ملغاة' : 'سارية']))
    : [['التاريخ', 'العمارة', 'الوحدة', 'المستأجر', 'الدفعة', 'المرجع', 'المصدر', 'المبلغ']].concat(D.col.map(x => [x.date, bld(x.bId).name, x.u.no, x.tenant, +x.k + 1, x.ref, x.src, x.amt]));
  if (typeof secLog === 'function') secLog('تصدير كشف', r.no, 'CSV ' + r.type);
  saveCsv(r.no + '.csv', rows);
};
