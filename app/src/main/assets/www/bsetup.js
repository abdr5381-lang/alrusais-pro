/* تجهيز بيانات العمائر: الموقع (إحداثيات)، الحي، نطاق التحقق، رسوم الصيانة — في شاشة واحدة سريعة */
let BSF = { only: true };
const bsMissing = () => S.buildings.filter(b => b.lat == null || b.lng == null).length;
window.bsMissing = bsMissing;
// يقبل: "24.71,46.67" أو "24.71 46.67" أو رابط خرائط جوجل (@lat,lng أو q=lat,lng أو !3d..!4d..)
function parseCoords(t) {
  t = String(t || '').trim(); if (!t) return null;
  const pats = [/@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /(-?\d+\.\d+)\s*[,،\s]\s*(-?\d+\.\d+)/];
  for (const p of pats) { const m = t.match(p); if (m) { const la = +m[1], ln = +m[2]; if (la > 16 && la < 33 && ln > 34 && ln < 56) return { lat: la, lng: ln }; } }
  return null;
}
function bldSetup() {
  if (!(can('settings') || ME.keyMaster)) return home();
  const all = S.buildings.slice().sort((a, z) => a.name.localeCompare(z.name, 'ar')), done = all.filter(b => b.lat != null && b.lng != null).length;
  const list = all.filter(b => !BSF.only || b.lat == null || b.lng == null || !b.district);
  $('#app').innerHTML = hdr('تجهيز بيانات العمائر') + `<div class="wrap tn-x bs-wrap">
    <div class="bs-prog"><div><b>${done} / ${all.length}</b> عمارة بموقع محدد</div><div class="bs-bar"><i style="width:${all.length ? Math.round(done / all.length * 100) : 0}%"></i></div>
      <label class="bs-chk"><input type="checkbox" ${BSF.only ? 'checked' : ''} onchange="BSF.only=this.checked;bldSetup()"> عرض الناقص فقط</label></div>
    <p class="muted" style="font-size:12.5px">طرق تحديد الموقع: (1) 📍 وأنت واقف عند العمارة، (2) الخريطة، (3) الصق الإحداثيات أو رابط موقع جوجل ماب في الخانة.</p>
    <div class="bs-list">${list.map(b => { const ok = b.lat != null && b.lng != null; return `<div class="bs-row ${ok ? 'ok' : ''}">
      <div class="bs-h"><b>${esc(b.name)}</b><span>${ok ? `✔ ${(+b.lat).toFixed(5)}, ${(+b.lng).toFixed(5)}` : '⚠ بلا موقع'}</span></div>
      <div class="bs-g"><button class="btn sm" onclick="bsHere('${b.id}')">📍 موقعي الآن</button><button class="btn sm sec" onclick="pickBuilding('${b.id}')">🗺 الخريطة</button>
        <input placeholder="الصق الإحداثيات أو رابط جوجل ماب" onchange="bsPaste('${b.id}',this)"></div>
      <div class="bs-f"><label>الحي<input value="${esc(b.district || '')}" onchange="bsSet('${b.id}','district',this.value)"></label>
        <label>نطاق التحقق (م)<input type="number" min="10" value="${b.radius || ''}" placeholder="50" onchange="bsSet('${b.id}','radius',+this.value||0)"></label>
        <label>رسوم الصيانة/وحدة/سنة<input type="number" min="0" value="${b.mfee || ''}" placeholder="0" onchange="bsSet('${b.id}','mfee',+this.value||0)"></label></div></div>`; }).join('') || '<p style="text-align:center;margin:30px 0">✔ اكتملت بيانات كل العمائر</p>'}</div></div>`;
}
window.bldSetup = bldSetup; window.BSF = BSF;
window.bsSet = async (id, k, v) => { const b = S.buildings.find(x => x.id === id); if (!b) return; b[k] = v; await save(); toast('حُفظ'); };
window.bsPaste = async (id, el) => {
  const c = parseCoords(el.value); if (!c) { if (el.value.trim()) toast('لم أفهم الإحداثيات — انسخها من جوجل ماب (مثل 24.7136, 46.6753) داخل السعودية'); return; }
  const b = S.buildings.find(x => x.id === id); b.lat = c.lat; b.lng = c.lng; if (!b.radius) b.radius = 50; await save(); toast('تم حفظ موقع ' + b.name); bldSetup();
};
window.bsHere = async id => {
  const b = S.buildings.find(x => x.id === id); toast('جارٍ تحديد موقعك…');
  try { const f = await getFix(); if (!f || f.lat == null) throw 0;
    if (f.acc && f.acc > 60 && !confirm(`دقة الموقع ${Math.round(f.acc)} م فقط — الأفضل الوقوف أمام العمارة في مكان مكشوف. حفظه رغم ذلك؟`)) return;
    b.lat = f.lat; b.lng = f.lng; if (!b.radius) b.radius = 50; await save(); toast('تم حفظ موقع ' + b.name); bldSetup();
  } catch (e) { toast('تعذّر تحديد موقعك — فعّل الموقع (GPS) وأعد المحاولة'); }
};
