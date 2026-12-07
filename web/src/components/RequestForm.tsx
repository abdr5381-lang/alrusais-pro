import { useState } from "react";
import { supabase } from "../lib/supabase";
import { enqueue, isNetworkError } from "../lib/offlineQueue";
import { isPhone, normPhone } from "../lib/format";
import { ErrorBox } from "./ui";
import { ICheck } from "./icons";

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="mb-4"><label className="flab">{label}</label>{children}</div>;
}

export default function RequestForm({ unitId, title, sub }: { unitId?: string; title?: string; sub?: string }) {
  const [f, set] = useState({ kind: "viewing" as "viewing" | "rent", full_name: "", phone: "", email: "", preferred_date: "", message: "", website: "" });
  const [state, setState] = useState<"idle" | "busy" | "done" | "queued">("idle");
  const [err, setErr] = useState("");
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const today = new Date().toISOString().slice(0, 10);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (f.website) return setState("done");                       // فخ للروبوتات (حقل مخفي)
    const phone = normPhone(f.phone);
    if (f.full_name.trim().length < 2) return setErr("اكتب الاسم");
    if (!isPhone(phone)) return setErr("رقم الجوال يجب أن يكون بصيغة 05XXXXXXXX");
    setState("busy");
    const row = {
      unit_id: unitId ?? null, kind: f.kind, full_name: f.full_name.trim(), phone,
      email: f.email.trim() || null, preferred_date: f.kind === "viewing" && f.preferred_date ? f.preferred_date : null,
      message: f.message.trim() || null,
    };
    const { error } = await supabase.from("viewing_requests").insert(row).then((r) => r, (x) => ({ error: x as Error }));
    if (!error) return setState("done");
    if (isNetworkError(error)) { await enqueue({ type: "viewing", row, created: Date.now() }); return setState("queued"); }
    setState("idle"); setErr(error.message.includes("rate_limited") ? "أرسلتَ عدة طلبات خلال وقت قصير، اتصل بنا مباشرة أو حاول بعد ساعة" : error.message.includes("تجاوز") ? error.message : "تعذّر إرسال الطلب، تأكد من البيانات وحاول مجدداً");
  }

  if (state === "done" || state === "queued")
    return (
      <div className="rounded-3xl border border-gold/30 bg-panel p-8 text-center" role="status">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-gold text-navy"><ICheck className="h-7 w-7" /></div>
        <div className="font-display text-lg font-bold text-ivory">{state === "done" ? "استلمنا طلبك" : "تم حفظ طلبك على جهازك"}</div>
        <p className="mt-2 text-sm leading-7 text-slate-400">{state === "done" ? "سيتصل بك فريقنا على الجوال لتأكيد الموعد." : "سيُرسل تلقائياً فور عودة الاتصال بالإنترنت."}</p>
      </div>
    );
  return (
    <form onSubmit={submit} className="rounded-3xl border border-white/10 bg-panel p-5 shadow-[0_24px_60px_-30px_rgba(10,21,48,.35)] sm:p-7">
      <h3 className="font-display text-xl font-bold text-ivory">{title ?? "اطلب معاينة أو استئجار"}</h3>
      {sub && <p className="mt-1 text-sm text-slate-400">{sub}</p>}
      <div className="mb-5 mt-5 grid grid-cols-2 rounded-full border border-white/15 p-1" role="group" aria-label="نوع الطلب">
        {([["viewing", "معاينة"], ["rent", "استئجار"]] as const).map(([k, l]) => (
          <button type="button" key={k} onClick={() => set({ ...f, kind: k })} aria-pressed={f.kind === k}
            className={`rounded-full py-2.5 text-[15px] font-semibold transition ${f.kind === k ? "bg-gold text-navy" : "text-slate-300 hover:text-ivory"}`}>{l}</button>
        ))}
      </div>
      <F label="الاسم الكامل"><input className="fld" value={f.full_name} onChange={up("full_name")} maxLength={80} autoComplete="name" /></F>
      <F label="رقم الجوال"><input className="fld" value={f.phone} onChange={up("phone")} inputMode="tel" placeholder="05XXXXXXXX" autoComplete="tel" dir="ltr" style={{ textAlign: "right" }} /></F>
      <F label="البريد الإلكتروني (اختياري)"><input className="fld" type="email" value={f.email} onChange={up("email")} dir="ltr" style={{ textAlign: "right" }} /></F>
      {f.kind === "viewing" && <F label="الموعد المفضّل للمعاينة"><input className="fld" type="date" min={today} value={f.preferred_date} onChange={up("preferred_date")} /></F>}
      <F label="ملاحظات (اختياري)"><textarea className="fld" rows={3} maxLength={500} value={f.message} onChange={up("message")} /></F>
      <input tabIndex={-1} autoComplete="off" value={f.website} onChange={up("website")} className="sr-only" aria-hidden />
      {err && <ErrorBox msg={err} />}
      <button className="pbtn mt-2 w-full" disabled={state === "busy"}>{state === "busy" ? "جارٍ الإرسال…" : f.kind === "viewing" ? "أرسل طلب المعاينة" : "أرسل طلب الاستئجار"}</button>
      <p className="mt-3 text-center text-xs text-slate-500">رقمك يُستخدم للتواصل بخصوص الطلب فقط.</p>
    </form>
  );
}
