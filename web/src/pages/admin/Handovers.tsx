import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { AR, type HandoverRow } from "../../lib/types";
import { d, dt } from "../../lib/format";
import { Badge, Empty, Modal, PrivateImage, Spinner, useAsync } from "../../components/ui";

interface Dmg { id: number; room: string; item: string; qty: number; condition: string; note: string | null; handovers: { ref_no: string; tenant_name: string | null; created_at: string; units?: { unit_no: string; buildings?: { name: string } } } }

function Detail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { profile } = useAuth(); const canLock = profile && ["gm", "property_director", "supervisor"].includes(profile.role);
  const { data: h, loading, reload } = useAsync(async () => (await supabase.from("handovers").select("*, handover_items(*), units(unit_no, buildings(name))").eq("id", id).single()).data as HandoverRow, [id]);
  const ph = useAsync(async () => (await supabase.from("attachments").select("id, r2_key").eq("handover_id", id)).data ?? [], [id]);
  const [busy, setBusy] = useState(false);
  async function lock() {
    if (!confirm("اعتماد المحضر وقفله؟ لن يمكن تعديل بنوده بعد ذلك إلا من المدير.")) return;
    setBusy(true); await supabase.from("handovers").update({ locked_at: new Date().toISOString() }).eq("id", id); setBusy(false); reload(); onChanged();
  }
  return (
    <Modal title={h ? `${AR.handover[h.type]} — ${h.ref_no}` : "محضر"} onClose={onClose}>
      {loading || !h ? <Spinner /> : <>
        <p className="mb-1 text-sm text-slate-400">{h.units?.buildings?.name} / {h.units?.unit_no} • {dt(h.created_at)}</p>
        <p className="mb-3 text-sm">المستأجر: <b>{h.tenant_name ?? "—"}</b> • كهرباء: {h.electricity_reading ?? "—"} • ماء: {h.water_reading ?? "—"} • مفاتيح: {h.keys_count ?? 0}</p>
        <div className="mb-3 flex items-center gap-2">{h.locked_at ? <Badge t="green">معتمد {d(h.locked_at)}</Badge> : <Badge t="gold">غير معتمد</Badge>}{h.signed_by_tenant && <Badge t="blue">موقّع من المستأجر</Badge>}</div>
        <table className="mb-3 w-full text-sm"><thead className="text-slate-400"><tr><th className="p-1.5 text-right">الغرفة</th><th className="p-1.5 text-right">البند</th><th className="p-1.5">العدد</th><th className="p-1.5">الحالة</th></tr></thead>
          <tbody>{h.handover_items?.map((i) => <tr key={i.id} className="border-t border-line"><td className="p-1.5">{i.room}</td><td className="p-1.5">{i.item}{i.note && <div className="text-xs text-slate-500">{i.note}</div>}</td><td className="p-1.5 text-center">{i.qty}</td><td className="p-1.5 text-center"><Badge t={i.condition === "good" ? "green" : i.condition === "fair" ? "gold" : "red"}>{AR.cond[i.condition]}</Badge></td></tr>)}</tbody></table>
        {h.notes && <p className="mb-3 text-sm text-slate-300">{h.notes}</p>}
        {!!ph.data?.length && <div className="mb-3 grid grid-cols-3 gap-2">{ph.data.map((a: { id: number; r2_key: string }) => <PrivateImage key={a.id} k={a.r2_key} className="h-24 w-full rounded-xl" />)}</div>}
        {canLock && !h.locked_at && <button className="btn w-full" disabled={busy} onClick={lock}>اعتماد المحضر</button>}
      </>}
    </Modal>
  );
}

export default function Handovers() {
  const [tab, setTab] = useState<"list" | "damage">("list"); const [type, setType] = useState(""); const [open, setOpen] = useState<string | null>(null);
  const list = useAsync(async () => (await supabase.from("handovers").select("*, units(unit_no, buildings(name))").order("created_at", { ascending: false }).limit(300)).data as HandoverRow[] ?? [], []);
  const dmg = useAsync(async () => {
    const r = await supabase.from("handover_items").select("*, handovers!inner(ref_no, type, tenant_name, created_at, units(unit_no, buildings(name)))")
      .in("condition", ["damaged", "missing"]).eq("handovers.type", "move_out").order("id", { ascending: false }).limit(500);
    return (r.data ?? []) as unknown as Dmg[];
  }, []);
  const rows = (list.data ?? []).filter((h) => !type || h.type === type);
  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">محاضر التسليم والجرد</h1>
      <div className="mb-4 flex gap-2">{([["list", "المحاضر"], ["damage", "حصر التالف بعد الخروج"]] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${tab === k ? "bg-gold text-ink" : "border border-line"}`}>{l}</button>)}</div>
      {tab === "list" ? <>
        <select className="mb-3 max-w-xs" value={type} onChange={(e) => setType(e.target.value)}><option value="">كل الأنواع</option>{Object.entries(AR.handover).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {list.loading ? <Spinner /> : rows.length ? <div className="space-y-2">{rows.map((h) => (
          <button key={h.id} onClick={() => setOpen(h.id)} className="card block w-full text-right hover:border-gold/60">
            <div className="flex items-center justify-between"><b>{h.units?.buildings?.name} / {h.units?.unit_no}</b>{h.locked_at ? <Badge t="green">معتمد</Badge> : <Badge t="gold">بانتظار الاعتماد</Badge>}</div>
            <div className="text-sm text-slate-400">{AR.handover[h.type]} • {h.tenant_name ?? "—"} • {d(h.created_at)} • {h.ref_no}</div>
          </button>))}</div> : <Empty>لا توجد محاضر</Empty>}
      </> : dmg.loading ? <Spinner /> : dmg.data?.length ? (
        <div className="overflow-x-auto rounded-2xl border border-line"><table className="w-full min-w-[640px] text-sm">
          <thead className="bg-panel text-slate-400"><tr>{["الشقة", "المستأجر", "البند", "الغرفة", "الحالة", "المحضر"].map((h) => <th key={h} className="p-3 text-right">{h}</th>)}</tr></thead>
          <tbody>{dmg.data.map((i) => <tr key={i.id} className="border-t border-line"><td className="p-3">{i.handovers.units?.buildings?.name} / {i.handovers.units?.unit_no}</td><td className="p-3">{i.handovers.tenant_name ?? "—"}</td><td className="p-3">{i.item} ×{i.qty}</td><td className="p-3">{i.room}</td><td className="p-3"><Badge t="red">{AR.cond[i.condition]}</Badge></td><td className="p-3 text-xs text-slate-500">{i.handovers.ref_no}</td></tr>)}</tbody>
        </table></div>) : <Empty>لا يوجد تالف أو مفقود مسجّل في محاضر الخروج</Empty>}
      {open && <Detail id={open} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </div>
  );
}
