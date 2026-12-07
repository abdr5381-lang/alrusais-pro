import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { uploadBlob } from "../../lib/r2";
import { AR, type Unit, type UnitStatus } from "../../lib/types";
import { sar } from "../../lib/format";
import { Badge, ErrorBox, Field, Modal, PhotoPicker, PublicImage, Spinner, useAsync } from "../../components/ui";

const stTone = { vacant: "gold", rented: "green", maintenance: "red", reserved: "blue" } as const;

function Editor({ u, onClose, onSaved }: { u: Unit; onClose: () => void; onSaved: () => void }) {
  const { isManager } = useAuth();
  const [f, set] = useState({ status: u.status, annual_rent: u.annual_rent ?? "", listed: u.listed, listing_title: u.listing_title ?? "", listing_description: u.listing_description ?? "", rooms: u.rooms ?? "", area_m2: u.area_m2 ?? "" });
  const [photos, setPhotos] = useState<string[]>(u.listing_photos ?? []); const [newPh, setNewPh] = useState<Blob[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  async function save() {
    setBusy(true); setErr("");
    try {
      const keys = [...photos];
      for (const b of newPh) keys.push((await uploadBlob(b, "listing", u.id)).key);
      const patch: Record<string, unknown> = { status: f.status, annual_rent: f.annual_rent === "" ? null : +f.annual_rent, rooms: f.rooms === "" ? null : +f.rooms, area_m2: f.area_m2 === "" ? null : +f.area_m2, updated_at: new Date().toISOString() };
      if (isManager) Object.assign(patch, { listed: f.listed, listing_title: f.listing_title || null, listing_description: f.listing_description || null, listing_photos: keys });
      const { error } = await supabase.from("units").update(patch).eq("id", u.id);
      if (error) throw error; onSaved(); onClose();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal title={`${u.unit_no} — ${u.buildings?.name ?? ""}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="الحالة"><select value={f.status} onChange={(e) => set({ ...f, status: e.target.value as UnitStatus })}>{Object.entries(AR.unit).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="الإيجار السنوي"><input type="number" value={f.annual_rent} onChange={(e) => set({ ...f, annual_rent: e.target.value })} /></Field>
        <Field label="الغرف"><input type="number" value={f.rooms} onChange={(e) => set({ ...f, rooms: e.target.value })} /></Field>
        <Field label="المساحة م²"><input type="number" value={f.area_m2} onChange={(e) => set({ ...f, area_m2: e.target.value })} /></Field>
      </div>
      {isManager && (
        <div className="mt-2 rounded-2xl border border-line p-3">
          <label className="m-0 flex items-center gap-2 !text-slate-200"><input type="checkbox" className="!w-5" checked={f.listed} onChange={(e) => set({ ...f, listed: e.target.checked })} />عرض هذه الشقة للإيجار على الموقع العام {u.status !== "vacant" && f.status !== "vacant" && <span className="text-xs text-amber-300">(لن تظهر إلا إذا كانت شاغرة)</span>}</label>
          {f.listed && <>
            <Field label="عنوان الإعلان"><input value={f.listing_title} onChange={(e) => set({ ...f, listing_title: e.target.value })} placeholder="شقة 3 غرف في حي النرجس" /></Field>
            <Field label="الوصف"><textarea rows={4} value={f.listing_description} onChange={(e) => set({ ...f, listing_description: e.target.value })} /></Field>
            <label>الصور (تظهر للعموم)</label>
            <div className="mb-2 flex flex-wrap gap-2">{photos.map((p) => <div key={p} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line"><PublicImage k={p} className="h-full w-full" /><button className="absolute left-0 top-0 bg-black/70 px-1.5" onClick={() => setPhotos(photos.filter((x) => x !== p))}>✕</button></div>)}</div>
            <PhotoPicker value={newPh} onChange={setNewPh} max={8} />
          </>}
        </div>
      )}
      {err && <ErrorBox msg={err} />}
      <button className="btn mt-4 w-full" disabled={busy} onClick={save}>{busy ? "جارٍ الحفظ…" : "حفظ"}</button>
    </Modal>
  );
}

export default function Units() {
  const [q, setQ] = useState(""); const [st, setSt] = useState(""); const [b, setB] = useState(""); const [edit, setEdit] = useState<Unit | null>(null);
  const { data, loading, reload } = useAsync(async () => {
    const r = await supabase.from("units").select("*, buildings(name, district)").is("deleted_at", null).order("unit_no").limit(1500);
    return (r.data ?? []) as Unit[];
  }, []);
  const buildings = [...new Set((data ?? []).map((u) => u.buildings?.name).filter(Boolean))] as string[];
  const rows = (data ?? []).filter((u) => (!st || u.status === st) && (!b || u.buildings?.name === b) && (!q || (u.unit_no + (u.buildings?.name ?? "")).includes(q)));
  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">الشقق <span className="text-base text-slate-500">({rows.length})</span></h1>
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <input placeholder="بحث برقم الشقة أو العمارة" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={b} onChange={(e) => setB(e.target.value)}><option value="">كل العمائر</option>{buildings.map((x) => <option key={x}>{x}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">كل الحالات</option>{Object.entries(AR.unit).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      {loading ? <Spinner /> : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-panel text-slate-400"><tr>{["العمارة", "الحي", "الشقة", "الحالة", "الإيجار السنوي", "معروضة"].map((h) => <th key={h} className="p-3 text-right font-bold">{h}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 400).map((u) => (
              <tr key={u.id} onClick={() => setEdit(u)} className="cursor-pointer border-t border-line hover:bg-panel/60">
                <td className="p-3">{u.buildings?.name}</td><td className="p-3 text-slate-400">{u.buildings?.district ?? "—"}</td><td className="p-3 font-bold">{u.unit_no}</td>
                <td className="p-3"><Badge t={stTone[u.status]}>{AR.unit[u.status]}</Badge></td><td className="p-3">{sar(u.annual_rent)}</td><td className="p-3">{u.listed ? "✅" : ""}</td>
              </tr>))}</tbody>
          </table>
          {rows.length > 400 && <div className="p-3 text-center text-xs text-slate-500">يُعرض أول 400 — استخدم الفلاتر لتضييق النتائج</div>}
        </div>
      )}
      {edit && <Editor u={edit} onClose={() => setEdit(null)} onSaved={reload} />}
    </div>
  );
}
