import { useState } from "react";
import { supabase, callFn } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { d } from "../../lib/format";
import { Badge, Empty, ErrorBox, Field, Modal, Spinner, useAsync } from "../../components/ui";

interface T { id: string; full_name: string; phone: string | null; contract_no: string | null; active: boolean; created_at: string; units?: { unit_no: string; buildings?: { name: string } } }

function Creds({ pw, ident, onClose }: { pw: string; ident: string; onClose: () => void }) {
  return (
    <Modal title="بيانات دخول المستأجر" onClose={onClose}>
      <div className="card text-center"><div className="text-sm text-slate-400">اسم الدخول: <b className="text-slate-100" dir="ltr">{ident}</b></div>
        <div className="mt-2 text-sm text-slate-400">كلمة المرور المؤقتة</div><div className="my-2 select-all text-3xl font-extrabold tracking-wider text-gold" dir="ltr">{pw}</div></div>
      <p className="mt-3 text-sm text-amber-300">تظهر مرة واحدة فقط — سلّمها للمستأجر الآن. يمكنك إعادة تعيينها لاحقاً.</p>
      <button className="btn mt-3 w-full" onClick={onClose}>تم</button>
    </Modal>
  );
}

export default function Tenants() {
  const { isManager } = useAuth();
  const [creating, setCreating] = useState(false); const [creds, setCreds] = useState<{ pw: string; ident: string } | null>(null);
  const { data, loading, reload } = useAsync(async () => (await supabase.from("tenants").select("*, units(unit_no, buildings(name))").order("created_at", { ascending: false }).limit(500)).data as T[] ?? [], []);
  const units = useAsync(async () => (await supabase.from("units").select("id, unit_no, buildings(name)").is("deleted_at", null).order("unit_no").limit(1500)).data as unknown as { id: string; unit_no: string; buildings: { name: string } }[] ?? [], []);
  const [f, setF] = useState({ unit_id: "", full_name: "", phone: "", contract_no: "", national_id: "" }); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [uq, setUq] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await callFn<{ password: string }>("admin-tenant", f);
      setCreds({ pw: r.password, ident: f.contract_no || f.phone || "رقم الهوية" }); setCreating(false);
      setF({ unit_id: "", full_name: "", phone: "", contract_no: "", national_id: "" }); reload();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  async function reset(t: T) {
    if (!confirm(`إعادة تعيين كلمة مرور ${t.full_name}؟`)) return;
    try { const r = await callFn<{ password: string }>("admin-tenant", { action: "reset", tenant_id: t.id }); setCreds({ pw: r.password, ident: t.contract_no || t.phone || "" }); } catch (x) { alert((x as Error).message); }
  }
  async function toggle(t: T) { await supabase.from("tenants").update({ active: !t.active }).eq("id", t.id); reload(); }
  const ulist = (units.data ?? []).filter((u) => !uq || (u.unit_no + u.buildings.name).includes(uq)).slice(0, 80);
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><h1 className="text-2xl font-extrabold">المستأجرون</h1>{isManager && <button className="btn" onClick={() => setCreating(true)}>+ حساب مستأجر</button>}</div>
      {loading ? <Spinner /> : data?.length ? <div className="space-y-2">{data.map((t) => (
        <div key={t.id} className="card flex items-center justify-between gap-2">
          <div><b>{t.full_name}</b> {!t.active && <Badge t="gray">موقوف</Badge>}<div className="text-sm text-slate-400">{t.units?.buildings?.name} / {t.units?.unit_no} • عقد {t.contract_no ?? "—"} • <span dir="ltr">{t.phone ?? "—"}</span> • {d(t.created_at)}</div></div>
          {isManager && <div className="flex shrink-0 gap-3 text-sm"><button className="text-gold" onClick={() => reset(t)}>كلمة مرور جديدة</button><button className="text-slate-400" onClick={() => toggle(t)}>{t.active ? "إيقاف" : "تفعيل"}</button></div>}
        </div>))}</div> : <Empty>لا توجد حسابات مستأجرين بعد</Empty>}
      {creating && (
        <Modal title="حساب مستأجر جديد" onClose={() => setCreating(false)}>
          <form onSubmit={create}>
            <Field label="ابحث عن الشقة (رقم أو عمارة)"><input value={uq} onChange={(e) => setUq(e.target.value)} /></Field>
            <Field label="الشقة"><select value={f.unit_id} onChange={(e) => setF({ ...f, unit_id: e.target.value })} required><option value="">— اختر —</option>{ulist.map((u) => <option key={u.id} value={u.id}>{u.buildings.name} / {u.unit_no}</option>)}</select></Field>
            <Field label="اسم المستأجر"><input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} required /></Field>
            <Field label="رقم العقد"><input value={f.contract_no} onChange={(e) => setF({ ...f, contract_no: e.target.value })} dir="ltr" /></Field>
            <Field label="الجوال"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} dir="ltr" placeholder="05XXXXXXXX" /></Field>
            <Field label="رقم الهوية (لا يُحفظ — بصمة مشفّرة فقط)"><input value={f.national_id} onChange={(e) => setF({ ...f, national_id: e.target.value })} dir="ltr" /></Field>
            {err && <ErrorBox msg={err} />}<button className="btn mt-2 w-full" disabled={busy}>{busy ? "…" : "إنشاء الحساب"}</button>
          </form>
        </Modal>
      )}
      {creds && <Creds pw={creds.pw} ident={creds.ident} onClose={() => setCreds(null)} />}
    </div>
  );
}
