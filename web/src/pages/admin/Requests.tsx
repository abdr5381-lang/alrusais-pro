import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { AR, type ViewingRequest } from "../../lib/types";
import { d, dt } from "../../lib/format";
import { Badge, Empty, ErrorBox, Field, Modal, Spinner, useAsync } from "../../components/ui";

type Row = ViewingRequest & { units?: { unit_no: string; buildings?: { name: string } } };
const tone = { new: "gold", contacted: "blue", scheduled: "blue", done: "green", rejected: "gray" } as const;

function Detail({ r, onClose, onSaved }: { r: Row; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState(r.status); const [notes, setNotes] = useState(r.staff_notes ?? ""); const [err, setErr] = useState("");
  async function save() {
    const { error } = await supabase.from("viewing_requests").update({ status, staff_notes: notes || null }).eq("id", r.id);
    if (error) return setErr(error.message); onSaved(); onClose();
  }
  return (
    <Modal title={`${r.kind === "rent" ? "طلب استئجار" : "طلب معاينة"} — ${r.ref_no}`} onClose={onClose}>
      <dl className="mb-3 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-slate-500">الاسم</dt><dd className="font-bold">{r.full_name}</dd></div>
        <div><dt className="text-slate-500">الجوال</dt><dd className="font-bold" dir="ltr"><a className="text-gold" href={`tel:${r.phone}`}>{r.phone}</a> • <a className="text-emerald-300" href={`https://wa.me/966${r.phone.slice(1)}`} target="_blank" rel="noreferrer">واتساب</a></dd></div>
        <div><dt className="text-slate-500">البريد</dt><dd>{r.email ?? "—"}</dd></div>
        <div><dt className="text-slate-500">موعد المعاينة</dt><dd>{d(r.preferred_date)}</dd></div>
        <div className="col-span-2"><dt className="text-slate-500">الشقة</dt><dd>{r.units ? `${r.units.buildings?.name} / ${r.units.unit_no}` : "طلب عام"}</dd></div>
        {r.message && <div className="col-span-2"><dt className="text-slate-500">ملاحظات العميل</dt><dd>{r.message}</dd></div>}
      </dl>
      <Field label="الحالة"><select value={status} onChange={(e) => setStatus(e.target.value as Row["status"])}>{Object.entries(AR.req).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="ملاحظات الموظف (داخلية)"><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {err && <ErrorBox msg={err} />}<button className="btn w-full" onClick={save}>حفظ</button>
    </Modal>
  );
}

export default function Requests() {
  const [st, setSt] = useState(""); const [open, setOpen] = useState<Row | null>(null);
  const { data, loading, reload } = useAsync(async () => (await supabase.from("viewing_requests").select("*, units(unit_no, buildings(name))").order("created_at", { ascending: false }).limit(300)).data as Row[] ?? [], []);
  const rows = (data ?? []).filter((r) => !st || r.status === st);
  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">طلبات الاستئجار والمعاينة</h1>
      <select className="mb-3 max-w-xs" value={st} onChange={(e) => setSt(e.target.value)}><option value="">كل الحالات</option>{Object.entries(AR.req).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      {loading ? <Spinner /> : rows.length ? <div className="space-y-2">{rows.map((r) => (
        <button key={r.id} onClick={() => setOpen(r)} className="card block w-full text-right hover:border-gold/60">
          <div className="flex items-center justify-between"><b>{r.full_name} <span className="text-sm font-normal text-slate-400" dir="ltr">{r.phone}</span></b><Badge t={tone[r.status]}>{AR.req[r.status]}</Badge></div>
          <div className="text-sm text-slate-400">{r.kind === "rent" ? "استئجار" : "معاينة"} • {r.units ? `${r.units.buildings?.name} / ${r.units.unit_no}` : "عام"} • {dt(r.created_at)}</div>
        </button>))}</div> : <Empty>لا توجد طلبات</Empty>}
      {open && <Detail r={open} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
