import { useState } from "react";
import { supabase } from "../lib/supabase";
import { enqueue, isNetworkError } from "../lib/offlineQueue";
import { isPhone, normPhone } from "../lib/format";
import { ErrorBox, Field } from "./ui";

export default function RequestForm({ unitId, title }: { unitId?: string; title?: string }) {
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
    setState("idle"); setErr(error.message.includes("تجاوز") ? error.message : "تعذّر إرسال الطلب، تأكد من البيانات وحاول مجدداً");
  }

  if (state === "done" || state === "queued")
    return (
      <div className="card text-center">
        <div className="mb-2 text-4xl">✅</div>
        <div className="font-bold text-gold">{state === "done" ? "استلمنا طلبك" : "تم حفظ طلبك على جهازك"}</div>
        <p className="mt-1 text-sm text-slate-400">{state === "done" ? "سيتواصل معك فريقنا قريباً على الجوال." : "سيُرسل تلقائياً فور عودة الاتصال."}</p>
      </div>
    );
  return (
    <form onSubmit={submit} className="card">
      <h3 className="mb-3 text-lg font-extrabold text-gold">{title ?? "اطلب معاينة أو استئجار"}</h3>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {([["viewing", "طلب معاينة"], ["rent", "طلب استئجار"]] as const).map(([k, l]) => (
          <button type="button" key={k} onClick={() => set({ ...f, kind: k })}
            className={`rounded-xl border py-2 font-bold ${f.kind === k ? "border-gold bg-gold text-ink" : "border-line"}`}>{l}</button>
        ))}
      </div>
      <Field label="الاسم الكامل"><input value={f.full_name} onChange={up("full_name")} maxLength={80} autoComplete="name" /></Field>
      <Field label="رقم الجوال"><input value={f.phone} onChange={up("phone")} inputMode="tel" placeholder="05XXXXXXXX" autoComplete="tel" dir="ltr" /></Field>
      <Field label="البريد (اختياري)"><input type="email" value={f.email} onChange={up("email")} dir="ltr" /></Field>
      {f.kind === "viewing" && <Field label="الموعد المفضّل للمعاينة"><input type="date" min={today} value={f.preferred_date} onChange={up("preferred_date")} /></Field>}
      <Field label="ملاحظات (اختياري)"><textarea rows={3} maxLength={500} value={f.message} onChange={up("message")} /></Field>
      <input tabIndex={-1} autoComplete="off" value={f.website} onChange={up("website")} className="sr-only" aria-hidden />
      {err && <ErrorBox msg={err} />}
      <button className="btn mt-3 w-full" disabled={state === "busy"}>{state === "busy" ? "جارٍ الإرسال…" : "إرسال الطلب"}</button>
    </form>
  );
}
