import { useState } from "react";
import { api } from "../lib/api";
import { AR, DEFAULT_ITEMS, type HandoverItem, type HandoverType, type ItemCondition, type Unit } from "../lib/types";
import PhotoUploader from "./PhotoUploader";
import { Btn, C, card, Field, input, Pills } from "./ui";

export default function HandoverForm({ unit, onDone }: { unit: Unit; onDone: () => void }) {
  const [type, setType] = useState<HandoverType>(unit.status === "rented" ? "move_out" : "move_in");
  const [f, setF] = useState({ tenant_name: "", tenant_phone: "", electricity_reading: "", water_reading: "", keys_count: "2", notes: "" });
  const [items, setItems] = useState<HandoverItem[]>(DEFAULT_ITEMS.map((i) => ({ ...i })));
  const [saved, setSaved] = useState<{ id: string; ref_no: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const setItem = (i: number, patch: Partial<HandoverItem>) => setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const num = (v: string) => (v === "" ? undefined : Number(v));

  async function save() {
    setBusy(true); setErr("");
    try {
      const h = await api.createHandover({
        unit_id: unit.id, type, tenant_name: f.tenant_name || undefined, tenant_phone: f.tenant_phone || undefined,
        electricity_reading: num(f.electricity_reading), water_reading: num(f.water_reading),
        keys_count: Number(f.keys_count || 0), notes: f.notes || undefined, signed_by_tenant: false,
      }, items);
      setSaved({ id: h.id, ref_no: h.ref_no });
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  if (saved) return (
    <div>
      <div style={card}>✅ حُفظ المحضر <b style={{ color: C.gold }}>{saved.ref_no}</b> — أضف صور الوحدة ثم اعتمد المحضر.</div>
      <PhotoUploader kind="handover" refNo={saved.ref_no}
        onUploaded={(keys) => keys.forEach((k) => api.attach(k, { handover_id: saved.id, unit_id: unit.id }))} />
      <Btn onClick={async () => { await api.lockHandover(saved.id); onDone(); }}>اعتماد المحضر وقفله</Btn>
      <Btn ghost onClick={onDone}>لاحقاً</Btn>
    </div>
  );

  return (
    <div>
      <div style={{ ...card, color: C.gold, fontWeight: 700 }}>{unit.buildings?.name} — {unit.unit_no}</div>
      <Pills value={type} onChange={setType} options={(Object.keys(AR.handover) as HandoverType[]).map((k) => [k, AR.handover[k]])} />
      <div style={card}>
        {type !== "inventory" && <>
          <Field label="اسم المستأجر"><input style={input} value={f.tenant_name} onChange={set("tenant_name")} /></Field>
          <Field label="جوال المستأجر"><input style={input} inputMode="tel" value={f.tenant_phone} onChange={set("tenant_phone")} /></Field>
        </>}
        <div style={{ display: "flex", gap: 8 }}>
          <Field label="عداد الكهرباء"><input style={input} inputMode="decimal" value={f.electricity_reading} onChange={set("electricity_reading")} /></Field>
          <Field label="عداد المياه"><input style={input} inputMode="decimal" value={f.water_reading} onChange={set("water_reading")} /></Field>
          <Field label="المفاتيح"><input style={input} inputMode="numeric" value={f.keys_count} onChange={set("keys_count")} /></Field>
        </div>
      </div>

      <div style={card}>
        <b>بنود الجرد</b>
        {items.map((it, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 56px 96px", gap: 6, marginTop: 8 }}>
            <input style={{ ...input, marginBottom: 0 }} value={it.room} onChange={(e) => setItem(i, { room: e.target.value })} />
            <input style={{ ...input, marginBottom: 0 }} value={it.item} onChange={(e) => setItem(i, { item: e.target.value })} />
            <input style={{ ...input, marginBottom: 0 }} inputMode="numeric" value={it.qty} onChange={(e) => setItem(i, { qty: Number(e.target.value) || 0 })} />
            <select style={{ ...input, marginBottom: 0, padding: "0 4px",
              color: it.condition === "damaged" || it.condition === "missing" ? "#fca5a5" : C.text }}
              value={it.condition} onChange={(e) => setItem(i, { condition: e.target.value as ItemCondition })}>
              {(Object.keys(AR.condition) as ItemCondition[]).map((k) => <option key={k} value={k}>{AR.condition[k]}</option>)}
            </select>
          </div>
        ))}
        <Btn ghost onClick={() => setItems([...items, { room: "", item: "", qty: 1, condition: "good" }])}>+ بند</Btn>
      </div>
      <textarea style={{ ...input, height: 80, paddingTop: 10 }} placeholder="ملاحظات" value={f.notes} onChange={set("notes")} />
      {err && <div style={{ color: "#fca5a5", marginBottom: 8 }}>{err}</div>}
      <Btn onClick={save} disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ المحضر"}</Btn>
    </div>
  );
}
