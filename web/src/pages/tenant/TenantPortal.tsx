import { useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { ProtectedArea } from "../../lib/protect";
import { enqueue, isNetworkError, runJob } from "../../lib/offlineQueue";
import { AR, CATEGORIES, type Attachment, type TenantOverview, type Ticket, type TicketEvent } from "../../lib/types";
import { d, dt } from "../../lib/format";
import { Badge, Empty, ErrorBox, Field, Modal, PhotoPicker, PrivateImage, Spinner, useAsync } from "../../components/ui";

const tone = (s: string) => (s === "done" ? "green" : s === "cancelled" ? "gray" : s === "new" ? "gold" : "blue") as "green" | "gray" | "gold" | "blue";

function NewTicket({ ov, onClose, onDone }: { ov: TenantOverview; onClose: () => void; onDone: () => void }) {
  const { userId } = useAuth();
  const [f, set] = useState({ category: CATEGORIES[0], description: "", priority: "normal" });
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [queued, setQueued] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (f.description.trim().length < 5) return setErr("اشرح المشكلة بإيجاز (5 أحرف على الأقل)");
    setBusy(true);
    const job = { type: "ticket" as const, uid: userId!, unit_id: ov.unit_id, category: f.category, description: f.description.trim(), priority: f.priority, photos, created: Date.now() };
    try { await runJob(job); onDone(); onClose(); }
    catch (x) {
      if (isNetworkError(x)) { await enqueue(job); setQueued(true); setTimeout(() => { onDone(); onClose(); }, 1800); }
      else setErr("تعذّر إرسال البلاغ: " + (x as Error).message);
    } finally { setBusy(false); }
  }
  return (
    <Modal title="بلاغ صيانة جديد" onClose={onClose}>
      {queued ? <div className="py-8 text-center"><div className="text-4xl">📥</div><p className="mt-2 font-bold text-gold">حُفظ البلاغ على جهازك وسيُرسل عند عودة الاتصال</p></div> : (
        <form onSubmit={submit}>
          <Field label="نوع المشكلة"><select value={f.category} onChange={(e) => set({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="الأولوية"><select value={f.priority} onChange={(e) => set({ ...f, priority: e.target.value })}><option value="normal">عادية</option><option value="urgent">عاجلة (تسرّب/انقطاع)</option></select></Field>
          <Field label="وصف المشكلة"><textarea rows={4} maxLength={1500} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} /></Field>
          <Field label="صور المشكلة"><PhotoPicker value={photos} onChange={setPhotos} /></Field>
          {err && <ErrorBox msg={err} />}
          <button className="btn mt-3 w-full" disabled={busy}>{busy ? "جارٍ الإرسال…" : "إرسال البلاغ"}</button>
        </form>
      )}
    </Modal>
  );
}

function TicketView({ t, onClose }: { t: Ticket; onClose: () => void }) {
  const { data, loading } = useAsync(async () => {
    const [ev, at] = await Promise.all([
      supabase.from("ticket_events").select("*").eq("ticket_id", t.id).order("at"),
      supabase.from("attachments").select("*").eq("ticket_id", t.id),
    ]);
    return { ev: (ev.data ?? []) as TicketEvent[], at: (at.data ?? []) as Attachment[] };
  }, [t.id]);
  return (
    <Modal title={`بلاغ ${t.ref_no}`} onClose={onClose}>
      <div className="mb-2 flex items-center gap-2"><Badge t={tone(t.status)}>{AR.ticket[t.status]}</Badge><span className="text-sm text-slate-400">{t.category} • {dt(t.created_at)}</span></div>
      <p className="mb-4 whitespace-pre-line text-slate-200">{t.description}</p>
      {loading ? <Spinner /> : (
        <>
          {!!data?.at.length && <div className="mb-4 grid grid-cols-3 gap-2">{data.at.map((a) => <PrivateImage key={a.id} k={a.r2_key} className="h-24 w-full rounded-xl" />)}</div>}
          <h4 className="mb-2 font-bold text-gold">سجل المتابعة</h4>
          {data?.ev.length ? <ol className="space-y-2 border-r border-line pr-4">{data.ev.map((e) => (
            <li key={e.id} className="text-sm"><b>{e.status ? AR.ticket[e.status] : "تحديث"}</b><span className="text-slate-500"> • {dt(e.at)}</span>{e.note && <div className="text-slate-300">{e.note}</div>}</li>
          ))}</ol> : <p className="text-sm text-slate-500">لا توجد تحديثات بعد — سنوافيك فور الإسناد لفني.</p>}
        </>
      )}
    </Modal>
  );
}

export default function TenantPortal() {
  const { kind, loading: authLoading, signOut } = useAuth();
  const [open, setOpen] = useState<Ticket | null>(null); const [creating, setCreating] = useState(false);
  const ov = useAsync(async () => (await supabase.rpc("tenant_overview")).data as TenantOverview | null, [kind]);
  const tk = useAsync(async () => (await supabase.from("maintenance_tickets").select("*").order("created_at", { ascending: false }).limit(100)).data as Ticket[] ?? [], [kind]);

  if (authLoading) return <Spinner />;
  if (kind !== "tenant") return <Navigate to="/tenant/login" replace />;
  if (ov.loading) return <Spinner />;
  if (!ov.data) return <Empty>لا توجد شقة مرتبطة بحسابك. تواصل مع الإدارة.</Empty>;
  const o = ov.data;
  return (
    <ProtectedArea label={o.full_name}>
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex items-start justify-between">
          <div><h1 className="text-2xl font-extrabold">أهلاً {o.full_name}</h1><p className="text-sm text-slate-400">{o.kind} {o.unit_no} — {o.building}{o.district ? `، حي ${o.district}` : ""}</p></div>
          <button className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => signOut()}>خروج</button>
        </div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-gold">بلاغات الصيانة</h2>
          <button className="btn" onClick={() => setCreating(true)}>+ بلاغ جديد</button>
        </div>
        {tk.loading ? <Spinner /> : tk.data?.length ? (
          <div className="space-y-3">{tk.data.map((t) => (
            <button key={t.id} onClick={() => setOpen(t)} className="card block w-full text-right transition hover:border-gold/60">
              <div className="flex items-center justify-between"><b>{t.category}</b><Badge t={tone(t.status)}>{AR.ticket[t.status]}</Badge></div>
              <div className="mt-1 line-clamp-2 text-sm text-slate-400">{t.description}</div>
              <div className="mt-1 text-xs text-slate-500">{t.ref_no} • {d(t.created_at)}</div>
            </button>
          ))}</div>
        ) : <Empty>لا توجد بلاغات. إن واجهت مشكلة في شقتك اضغط «بلاغ جديد».</Empty>}
      </div>
      {creating && <NewTicket ov={o} onClose={() => setCreating(false)} onDone={tk.reload} />}
      {open && <TicketView t={open} onClose={() => setOpen(null)} />}
    </ProtectedArea>
  );
}
