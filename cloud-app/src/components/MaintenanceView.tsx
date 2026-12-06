import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { AR, CATEGORIES, type Ticket, type TicketPriority, type TicketStatus, type Unit } from "../lib/types";
import { r2ObjectUrl } from "../lib/uploadToR2";
import PhotoUploader from "./PhotoUploader";
import { Badge, Btn, C, card, Field, input, Pills } from "./ui";

const NEXT: Partial<Record<TicketStatus, TicketStatus[]>> = {
  new: ["assigned", "cancelled"], assigned: ["in_progress"], in_progress: ["waiting_parts", "done"], waiting_parts: ["in_progress", "done"],
};

/** بلاغ جديد لوحدة محددة */
export function NewTicket({ unit, onDone }: { unit: Unit; onDone: () => void }) {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("normal");
  const [charge, setCharge] = useState(false);
  const [saved, setSaved] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false);

  if (saved) return (
    <div>
      <div style={card}>✅ سُجّل البلاغ <b style={{ color: C.gold }}>{saved.ref_no}</b> — أرفق صور العطل/التالف.</div>
      <PhotoUploader kind="maintenance" refNo={saved.ref_no}
        onUploaded={(keys) => keys.forEach((k) => api.attach(k, { ticket_id: saved.id, unit_id: unit.id }))} />
      <Btn onClick={onDone}>تم</Btn>
    </div>
  );
  return (
    <div>
      <div style={{ ...card, color: C.gold, fontWeight: 700 }}>{unit.buildings?.name} — {unit.unit_no}</div>
      <Field label="التصنيف">
        <select style={input} value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <textarea style={{ ...input, height: 100, paddingTop: 10 }} placeholder="وصف المشكلة" value={description} onChange={(e) => setDescription(e.target.value)} />
      <Pills value={priority} onChange={setPriority} options={[["low", "منخفضة"], ["normal", "عادية"], ["urgent", "عاجلة 🔴"]]} />
      <label style={{ display: "flex", gap: 8, alignItems: "center", color: C.text, marginBottom: 8 }}>
        <input type="checkbox" checked={charge} onChange={(e) => setCharge(e.target.checked)} /> تالف على حساب المستأجر
      </label>
      <Btn disabled={busy || !description.trim()} onClick={async () => {
        setBusy(true);
        setSaved(await api.createTicket({ unit_id: unit.id, category, description, priority, charge_tenant: charge }));
        setBusy(false);
      }}>تسجيل البلاغ</Btn>
    </div>
  );
}

/** لوحة البلاغات ومتابعة الحالة */
export default function MaintenanceView() {
  const [filter, setFilter] = useState<TicketStatus | "open">("open");
  const [list, setList] = useState<Ticket[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [cost, setCost] = useState("");

  const load = () => api.tickets(filter === "open" ? undefined : filter)
    .then((t) => setList(filter === "open" ? t.filter((x) => !["done", "cancelled"].includes(x.status)) : t));
  useEffect(() => { load(); }, [filter]);
  useEffect(() => {
    setPhotos([]);
    if (open) api.attachments({ ticket_id: open }).then((a) => Promise.all(a.map((x) => r2ObjectUrl(x.r2_key))).then(setPhotos));
  }, [open]);

  return (
    <div>
      <Pills value={filter} onChange={setFilter}
        options={[["open", "المفتوحة"], ["new", "جديد"], ["in_progress", "قيد التنفيذ"], ["waiting_parts", "بانتظار قطع"], ["done", "مكتمل"]]} />
      {list.map((t) => (
        <div key={t.id} style={card}>
          <div style={{ display: "flex", justifyContent: "space-between" }} onClick={() => setOpen(open === t.id ? null : t.id)}>
            <b>{t.ref_no} • {t.category}</b>
            <span>{t.priority === "urgent" && <Badge tone="red">عاجل</Badge>} <Badge tone={t.status === "done" ? "green" : "gold"}>{AR.ticket[t.status]}</Badge></span>
          </div>
          <div style={{ color: C.muted, fontSize: 13, margin: "6px 0" }}>{t.units?.buildings?.name} — {t.units?.unit_no} • {t.created_at.slice(0, 10)}</div>
          <div>{t.description}</div>
          {open === t.id && (
            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
                {photos.map((p) => <img key={p} src={p} style={{ height: 90, borderRadius: 10 }} />)}
              </div>
              {(NEXT[t.status] ?? []).includes("done") &&
                <input style={{ ...input, marginTop: 8 }} inputMode="decimal" placeholder="التكلفة (ر.س)" value={cost} onChange={(e) => setCost(e.target.value)} />}
              {(NEXT[t.status] ?? []).map((s) => (
                <Btn key={s} ghost={s === "cancelled"} onClick={async () => {
                  await api.setTicketStatus(t.id, s, undefined, s === "done" && cost ? Number(cost) : undefined);
                  setCost(""); load();
                }}>← {AR.ticket[s]}</Btn>
              ))}
            </div>
          )}
        </div>
      ))}
      {!list.length && <div style={{ color: C.muted, textAlign: "center", padding: 30 }}>لا توجد بلاغات</div>}
    </div>
  );
}
