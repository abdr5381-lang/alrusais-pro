import { useState } from "react";
import { uploadToR2, type UploadKind } from "../lib/uploadToR2";

interface Props { kind: UploadKind; refNo: string; onUploaded?: (keys: string[]) => void }
interface Item { name: string; pct: number; key?: string; err?: string }

export default function PhotoUploader({ kind, refNo, onUploaded }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    const start = items.length;
    setItems((p) => [...p, ...files.map((f) => ({ name: f.name, pct: 0 }))]);
    const keys: string[] = [];
    await Promise.all(files.map(async (f, i) => {
      const idx = start + i;
      const set = (patch: Partial<Item>) => setItems((p) => p.map((it, j) => (j === idx ? { ...it, ...patch } : it)));
      try {
        const r = await uploadToR2(f, kind, refNo, (pct) => set({ pct }));
        keys.push(r.key);
        set({ pct: 100, key: r.key });
      } catch (err) {
        set({ err: String((err as Error).message || err) });
      }
    }));
    setBusy(false);
    onUploaded?.(keys);
  }

  return (
    <div dir="rtl" style={{ background: "#0F1930", border: "1px solid rgba(255,255,255,.08)", borderRadius: 14, padding: 14 }}>
      <label style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 44, borderRadius: 12,
        background: "#D4AF37", color: "#070D1C", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
        📷 {busy ? "جارٍ الرفع…" : "إضافة صور"}
        <input type="file" accept="image/*" capture="environment" multiple hidden disabled={busy} onChange={pick} />
      </label>
      <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0" }}>
        {items.map((it, i) => (
          <li key={i} style={{ fontSize: 13, color: "#CBD5E1", margin: "6px 0" }}>
            {it.err ? "⚠️" : it.key ? "✅" : "⏳"} {it.name}
            {!it.key && !it.err && <progress value={it.pct} max={100} style={{ width: "100%" }} />}
            {it.err && <div style={{ color: "#f87171" }}>{it.err}</div>}
          </li>
        ))}
      </ul>
      <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>تُحفظ الصور في التخزين السحابي فوراً، وتُنسخ إلى Google Drive تلقائياً كل ليلة.</p>
    </div>
  );
}
