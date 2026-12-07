import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { AR, type Attachment, type Profile, type Ticket, type TicketEvent, type TicketStatus } from "../../lib/types";
import { d, dt, sar } from "../../lib/format";
import { Badge, Empty, ErrorBox, Field, Modal, PrivateImage, Spinner, useAsync } from "../../components/ui";

const tone = (s: string) => (s === "done" ? "green" : s === "cancelled" ? "gray" : s === "new" ? "gold" : "blue") as "green" | "gray" | "gold" | "blue";

function Detail({ t, techs, onClose, onSaved }: { t: Ticket; techs: Profile[]; onClose: () => void; onSaved: () => void }) {
  const { profile } = useAuth(); const mgr = profile && ["gm", "property_director", "supervisor"].includes(profile.role);
  const [f, set] = useState({ status: t.status, assigned_to: t.assigned_to ?? "", cost: t.cost ?? "", charge_tenant: t.charge_tenant, note: "", visible: true });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const info = useAsync(async () => {
    const [ev, at] = await Promise.all([supabase.from("ticket_events").select("*").eq("ticket_id", t.id).order("at"), supabase.from("attachments").select("*").eq("ticket_id", t.id)]);
    return { ev: (ev.data ?? []) as TicketEvent[], at: (at.data ?? []) as Attachment[] };
  }, [t.id]);
  async function save() {
    setBusy(true); setErr("");
    try {
      const patch: Record<string, unknown> = { status: f.assigned_to && f.status === "new" ? "assigned" : f.status };
      if (mgr) Object.assign(patch, { assigned_to: f.assigned_to || null, cost: f.cost === "" ? null : +f.cost, charge_tenant: f.charge_tenant });
      if (patch.status === "done" || patch.status === "cancelled") patch.closed_at = new Date().toISOString();
      const { error } = await supabase.from("maintenance_tickets").update(patch).eq("id", t.id);
      if (error) throw error;
      if (f.note.trim() || patch.status !== t.status)
        await supabase.from("ticket_events").insert({ ticket_id: t.id, status: patch.status, note: f.note.trim() || null, visible_to_tenant: f.visible });
      onSaved(); onClose();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal title={`${t.ref_no} — ${t.category}`} onClose={onClose}>
      <p className="text-sm text-slate-400">{t.units?.buildings?.name} / {t.units?.unit_no} • {dt(t.created_at)} • {AR.priority[t.priority]}</p>
      <p className="my-3 whitespace-pre-line">{t.description}</p>
      {!!info.data?.at.length && <div className="mb-3 grid grid-cols-3 gap-2">{info.data.at.map((a) => <PrivateImage key={a.id} k={a.r2_key} className="h-24 w-full rounded-xl" />)}</div>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="الحالة"><select value={f.status} onChange={(e) => set({ ...f, status: e.target.value as TicketStatus })}>{Object.entries(AR.ticket).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {mgr && <Field label="إسناد إلى فني"><select value={f.assigned_to} onChange={(e) => set({ ...f, assigned_to: e.target.value })}><option value="">— غير مُسند —</option>{techs.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></Field>}
        {mgr && <Field label="التكلفة (ر.س)"><input type="number" value={f.cost} onChange={(e) => set({ ...f, cost: e.target.value })} /></Field>}
        {mgr && <label className="m-0 flex items-end gap-2 pb-3 !text-slate-200"><input type="checkbox" className="!w-5" checked={f.charge_tenant} onChange={(e) => set({ ...f, charge_tenant: e.target.checked })} />تُحمَّل على المستأجر</label>}
      </div>
      <Field label="ملاحظة / تحديث"><textarea rows={2} value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field>
      <label className="m-0 mb-3 flex items-center gap-2 !text-slate-300"><input type="checkbox" className="!w-5" checked={f.visible} onChange={(e) => set({ ...f, visible: e.target.checked })} />يظهر التحديث للمستأجر</label>
      {!!info.data?.ev.length && <ol className="mb-3 space-y-1 border-r border-line pr-3 text-sm">{info.data.ev.map((e) => <li key={e.id}><b>{e.status ? AR.ticket[e.status] : "ملاحظة"}</b> <span className="text-slate-500">{dt(e.at)}{!e.visible_to_tenant && " • داخلي"}</span>{e.note && <div className="text-slate-300">{e.note}</div>}</li>)}</ol>}
      {err && <ErrorBox msg={err} />}
      <button className="btn w-full" disabled={busy} onClick={save}>{busy ? "…" : "حفظ"}</button>
    </Modal>
  );
}

export default function Tickets() {
  const { profile } = useAuth(); const [st, setSt] = useState(""); const [open, setOpen] = useState<Ticket | null>(null);
  const { data, loading, reload } = useAsync(async () => (await supabase.from("maintenance_tickets").select("*, units(unit_no, buildings(name))").order("created_at", { ascending: false }).limit(400)).data as Ticket[] ?? [], []);
  const techs = useAsync(async () => profile && ["gm", "property_director"].includes(profile.role) ? ((await supabase.from("profiles").select("*").eq("role", "technician").eq("active", true)).data ?? []) as Profile[] : [], [profile?.role]);
  const rows = (data ?? []).filter((t) => !st || t.status === st);
  const nameOf = (id: string | null) => techs.data?.find((p) => p.id === id)?.full_name;
  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">{profile?.role === "technician" ? "مهامي" : "بلاغات الصيانة"}</h1>
      <select className="mb-3 max-w-xs" value={st} onChange={(e) => setSt(e.target.value)}><option value="">كل الحالات</option>{Object.entries(AR.ticket).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      {loading ? <Spinner /> : rows.length ? <div className="space-y-2">{rows.map((t) => (
        <button key={t.id} onClick={() => setOpen(t)} className="card block w-full text-right hover:border-gold/60">
          <div className="flex items-center justify-between gap-2"><b>{t.units?.buildings?.name} / {t.units?.unit_no} — {t.category}</b><span className="flex gap-1.5">{t.priority === "urgent" && <Badge t="red">عاجل</Badge>}<Badge t={tone(t.status)}>{AR.ticket[t.status]}</Badge></span></div>
          <div className="mt-1 line-clamp-1 text-sm text-slate-400">{t.description}</div>
          <div className="mt-1 text-xs text-slate-500">{t.ref_no} • {d(t.created_at)}{nameOf(t.assigned_to) && ` • الفني: ${nameOf(t.assigned_to)}`}{t.cost != null && ` • ${sar(t.cost)}`}</div>
        </button>))}</div> : <Empty>لا توجد بلاغات</Empty>}
      {open && <Detail t={open} techs={techs.data ?? []} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
