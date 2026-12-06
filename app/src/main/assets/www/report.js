/* ================= كشوف العقود: تصدير Excel / PDF / طباعة مع التحكم بالنطاق والأعمدة ================= */
const RP_SCOPES = { active: 'كل العقود السارية', soon: 'تقترب من الانتهاء (60 يوماً)', expired: 'العقود المنتهية', late: 'عليها متأخرات', all: 'كل العقود (مع الأرشيف)', archive: 'الأرشيف (إخلاء/تقبيل/تجديد)', current: 'القائمة الحالية في الرادار' };
const RP_COLS = [
  ['bld', 'العمارة', 1], ['unit', 'الوحدة', 1], ['tenant', 'المستأجر', 1], ['phone', 'الجوال', 1], ['no', 'رقم العقد', 1], ['kind', 'النوع', 0],
  ['start', 'البداية', 1], ['end', 'النهاية', 1], ['days', 'الأيام المتبقية', 1], ['status', 'الحالة', 1], ['value', 'قيمة العقد', 1],
  ['paid', 'المسدد', 1], ['late', 'المتأخر', 1], ['rest', 'المتبقي', 0], ['next', 'الدفعة القادمة', 0], ['collector', 'المحصل', 0]
];
let RP = { scope: 'soon', b: 'all', group: true, cols: RP_COLS.filter(c => c[2]).map(c => c[0]) };
try { const sv = JSON.parse(localStorage.getItem('rs_rp') || 'null'); if (sv && sv.cols) RP = Object.assign(RP, sv); } catch (e) {}
const rpSave = () => { try { localStorage.setItem('rs_rp', JSON.stringify(RP)); } catch (e) {} };

const ctRadarList = () => window._ctL || [];
function rpRows() {
  const today = todayStr();
  let L = S.contracts.filter(c => inScope((unit(c.unitId) || {}).bId));
  const act = c => cActive(c) && !c.renewedTo;
  if (RP.scope === 'current' && typeof ctRadarList === 'function') L = ctRadarList();
  else L = L.filter(c => RP.scope === 'all' ? true : RP.scope === 'archive' ? (!cActive(c) || c.renewedTo) : act(c) && (
    RP.scope === 'active' ? true : RP.scope === 'soon' ? cDays(c) != null && cDays(c) >= 0 && cDays(c) <= 60 : RP.scope === 'expired' ? (cDays(c) ?? 1) < 0 : RP.scope === 'late' ? rpLate(c, today) > 0 : true));
  if (RP.b !== 'all') L = L.filter(c => (unit(c.unitId) || {}).bId === RP.b);
  return L.map(c => {
    const u = unit(c.unitId) || {}, b = bld(u.bId), P = payPlan(c), m = cMoney(c), d = cDays(c), np = nextPayOf(c);
    const paid = P.filter(p => p.paid).reduce((t, p) => t + (p.full || p.amount), 0) + P.filter(p => !p.paid).reduce((t, p) => t + (p.part || 0), 0);
    return { c, bld: b.name || '—', unit: String(u.no || ''), tenant: c.tenant || '', phone: c.phone || '', no: c.ejarNo || c.no || '', kind: (CK[cKind(c)] || {}).l ? CK[cKind(c)].l.replace('إيجار ', '') : '',
      start: c.start || '', end: c.end || '', days: d, status: !cActive(c) ? (c.vacated ? 'مُخلى' : 'مُقبَّل') : c.renewedTo ? 'جُدِّد' : d == null ? 'بدون تاريخ' : d < 0 ? 'منتهي' : d <= 60 ? 'قرب الانتهاء' : 'ساري',
      value: m.total || 0, paid, late: rpLate(c, today), rest: cUnpaid(c), next: np && !np.all && !np.paid ? np.date : '', collector: b.collector || '' };
  }).sort((a, b) => a.bld.localeCompare(b.bld, 'ar') || (a.days ?? 1e6) - (b.days ?? 1e6));
}
const rpLate = (c, today) => payPlan(c).filter(p => !p.paid && p.date <= (today || todayStr())).reduce((t, p) => t + p.amount, 0);
const rpVal = (r, k) => k === 'days' ? (r.days == null ? '' : r.days) : r[k];
const rpNum = k => ['value', 'paid', 'late', 'rest', 'days'].includes(k);

/* --- لوحة الخيارات --- */
window.reportPanel = () => {
  const m = modal(`<h2>📊 تصدير كشف العقود</h2>
    <label>النطاق</label><select id="rp_scope">${Object.entries(RP_SCOPES).map(([k, l]) => `<option value="${k}" ${RP.scope === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label>العمارة</label><select id="rp_b"><option value="all">كل العمائر</option>${S.buildings.filter(b => inScope(b.id)).map(b => `<option value="${b.id}" ${RP.b === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
    <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="rp_g" style="width:auto;min-height:0;margin:0" ${RP.group ? 'checked' : ''}> تجميع حسب العمارة مع إجمالي لكل عمارة (في PDF)</label>
    <label>الأعمدة</label><div class="rp-cols">${RP_COLS.map(([k, l]) => `<button class="${RP.cols.includes(k) ? 'on' : ''}" data-k="${k}" onclick="this.classList.toggle('on')">${l}</button>`).join('')}</div>
    <div class="rp-acts"><button class="btn" onclick="rpGo('view')">👁️ معاينة وطباعة / PDF</button><button class="btn sec" onclick="rpGo('xlsx')">📗 تنزيل Excel</button></div>`);
  m.classList.add('rp-modal');
};
window.rpGo = how => {
  RP.scope = $('#rp_scope').value; RP.b = $('#rp_b').value; RP.group = $('#rp_g').checked;
  RP.cols = [...document.querySelectorAll('.rp-cols button.on')].map(b => b.dataset.k); if (!RP.cols.length) return toast('اختر عموداً واحداً على الأقل');
  rpSave(); document.querySelectorAll('.modal').forEach(x => x.remove());
  if (how === 'xlsx') rpExcel(); else view(ctReportView);
};

/* --- معاينة الكشف (قابلة للطباعة وحفظ PDF) --- */
function ctReportView() {
  const R = rpRows(), cols = RP_COLS.filter(c => RP.cols.includes(c[0])), bName = RP.b === 'all' ? 'كل العمائر' : bld(RP.b).name;
  const tot = k => R.reduce((t, r) => t + (+r[k] || 0), 0), fmt = (k, v) => v === '' || v == null ? '' : ['value', 'paid', 'late', 'rest'].includes(k) ? money(v) : k === 'days' ? (v < 0 ? `منتهي منذ ${-v}` : v) : esc(String(v));
  const head = `<tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr>`;
  const row = r => `<tr class="${r.days != null && r.days < 0 ? 'rp-exp' : r.days != null && r.days <= 60 ? 'rp-soon' : ''}">${cols.map(c => `<td class="${rpNum(c[0]) ? 'n' : ''}">${fmt(c[0], rpVal(r, c[0]))}</td>`).join('')}</tr>`;
  const sumRow = (L, label) => { const s = k => L.reduce((t, r) => t + (+r[k] || 0), 0); return `<tr class="rp-sum">${cols.map((c, i) => `<td class="n">${i === 0 ? label + ` (${L.length})` : ['value', 'paid', 'late', 'rest'].includes(c[0]) ? money(s(c[0])) : ''}</td>`).join('')}</tr>`; };
  let body = '';
  if (RP.group && RP.b === 'all') {
    const G = {}; R.forEach(r => (G[r.bld] = G[r.bld] || []).push(r));
    body = Object.entries(G).map(([b, L]) => `<tr class="rp-grp"><td colspan="${cols.length}">🏢 ${esc(b)}</td></tr>${L.map(row).join('')}${sumRow(L, 'إجمالي ' + esc(b))}`).join('');
  } else body = R.map(row).join('');
  $('#app').innerHTML = hdr('كشف العقود') + `<div class="wrap"><div class="paper rp-paper" id="rpPrint">
    ${docHead('كشف العقود — ' + RP_SCOPES[RP.scope], bName + ' • ' + fmtD(Date.now()))}
    <div class="rp-kpi"><div><b>${R.length}</b><small>عقد</small></div><div><b>${money(tot('value'))}</b><small>قيمة العقود</small></div><div><b>${money(tot('paid'))}</b><small>المسدد</small></div><div><b style="color:#b91c1c">${money(tot('late'))}</b><small>المتأخر</small></div></div>
    <div class="rp-tw"><table class="rp-t"><thead>${head}</thead><tbody>${body || `<tr><td colspan="${cols.length}" style="text-align:center;padding:16px">لا توجد عقود ضمن هذا النطاق</td></tr>`}</tbody>${R.length ? `<tfoot>${sumRow(R, 'الإجمالي العام')}</tfoot>` : ''}</table></div>
    <div class="rp-foot">صدر من نظام شركة منصور عبدالمحسن الرصيص العقارية • ${esc(ME.name)} • ${fmtDT(Date.now())}</div></div>
    <div class="rp-acts noprint"><button class="btn" onclick="rpPrint()">🖨️ طباعة / حفظ PDF</button><button class="btn sec" onclick="rpExcel()">📗 Excel</button><button class="btn sec" onclick="reportPanel()">⚙️ تعديل الخيارات</button></div></div>`;
}
window.ctReportView = ctReportView;
window.rpPrint = () => { const n = 'كشف-العقود-' + todayStr(); if (A && A.printPdf) A.printPdf(n); else print(); };

/* --- Excel حقيقي (xlsx) يُبنى على الجهاز بلا إنترنت --- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) { // [{name, data:string}] — بدون ضغط (STORE)
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  files.forEach(f => {
    const nm = enc.encode(f.name), d = enc.encode(f.data), crc = crc32(d), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, d);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cd.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + d.length;
  });
  const cdLen = cd.reduce((t, x) => t + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdLen, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cd, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colL = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
function xlsxBlob(title, sub, header, rows, numCols) {
  const cell = (r, c, v, st) => {
    const ref = colL(c) + r;
    if (v === '' || v == null) return `<c r="${ref}"${st ? ` s="${st}"` : ''}/>`;
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}" s="${st || 3}"><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${st ? ` s="${st}"` : ''}><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
  };
  const hr = 4, last = hr + rows.length;
  let x = `<row r="1">${cell(1, 0, title, 1)}</row><row r="2">${cell(2, 0, sub, 4)}</row><row r="${hr}">${header.map((h, i) => cell(hr, i, h, 2)).join('')}</row>`;
  rows.forEach((r, ri) => { x += `<row r="${hr + 1 + ri}">${r.map((v, i) => cell(hr + 1 + ri, i, numCols.includes(i) && v !== '' && v != null ? +v : v)).join('')}</row>`; });
  const sumCols = numCols.filter(i => !/الأيام/.test(header[i]));
  if (rows.length) x += `<row r="${last + 1}">${header.map((h, i) => i === 0 ? cell(last + 1, 0, 'الإجمالي', 5) : sumCols.includes(i) ? `<c r="${colL(i)}${last + 1}" s="5"><f>SUM(${colL(i)}${hr + 1}:${colL(i)}${last})</f></c>` : cell(last + 1, i, '', 5)).join('')}</row>`;
  const widths = header.map((h, i) => Math.min(40, Math.max(h.length + 4, ...rows.slice(0, 200).map(r => String(r[i] ?? '').length + 2))));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="${hr}" topLeftCell="A${hr + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${x}</sheetData>${rows.length ? `<autoFilter ref="A${hr}:${colL(header.length - 1)}${last}"/>` : ''}<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
    <fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><color rgb="FF0F1930"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts>
    <fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F1930"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF8E1"/></patternFill></fill></fills>
    <borders count="2"><border/><border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom></border></borders>
    <cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf borderId="1" applyBorder="1"/><xf fontId="1" applyFont="1"/><xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1"/><xf/><xf numFmtId="164" fontId="3" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs></styleSheet>`;
  return zipStore([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="كشف العقود" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: sheet }, { name: 'xl/styles.xml', data: styles }
  ]);
}
async function saveBlob(name, blob) {
  if (A && A.saveFile) { const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); A.saveFile(name, b64, blob.type); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
window.saveBlob = saveBlob; window.xlsxBlob = xlsxBlob;
window.rpExcel = async () => {
  const R = rpRows(), cols = RP_COLS.filter(c => RP.cols.includes(c[0]));
  if (!R.length) return toast('لا توجد عقود ضمن هذا النطاق');
  const numCols = cols.map((c, i) => rpNum(c[0]) ? i : -1).filter(i => i >= 0);
  const blob = xlsxBlob('كشف العقود — ' + RP_SCOPES[RP.scope], `شركة منصور عبدالمحسن الرصيص العقارية • ${RP.b === 'all' ? 'كل العمائر' : bld(RP.b).name} • ${fmtD(Date.now())} • ${R.length} عقد`,
    cols.map(c => c[1] + (['value', 'paid', 'late', 'rest'].includes(c[0]) ? ' (ريال)' : '')), R.map(r => cols.map(c => { const v = rpVal(r, c[0]); return rpNum(c[0]) ? (v === '' ? '' : Math.round(+v)) : v; })), numCols);
  await saveBlob(`كشف-العقود-${RP.scope}-${todayStr()}.xlsx`, blob);
  toast('تم تجهيز ملف Excel ✅');
};
