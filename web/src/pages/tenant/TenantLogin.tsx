import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { ErrorBox, Field } from "../../components/ui";

export default function TenantLogin() {
  const { kind, refresh } = useAuth(); const nav = useNavigate();
  const [id, setId] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (kind === "tenant") return <Navigate to="/tenant" replace />;
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const { data: email } = await supabase.rpc("tenant_login_email", { identifier: id });
      const { error } = await supabase.auth.signInWithPassword({ email: email as string, password: pw });
      if (error) throw error;
      await refresh(); nav("/tenant");
    } catch { setErr("بيانات الدخول غير صحيحة"); } finally { setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <form onSubmit={go} className="card">
        <h1 className="mb-1 text-xl font-extrabold text-gold">بوابة المستأجر</h1>
        <p className="mb-4 text-sm text-slate-400">ادخل برقم العقد أو الجوال أو الهوية وكلمة المرور التي زوّدتك بها الإدارة.</p>
        <Field label="رقم العقد / الجوال / الهوية"><input value={id} onChange={(e) => setId(e.target.value)} inputMode="numeric" autoComplete="username" dir="ltr" /></Field>
        <Field label="كلمة المرور"><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" dir="ltr" /></Field>
        {err && <ErrorBox msg={err} />}
        <button className="btn mt-3 w-full" disabled={busy || !id || !pw}>{busy ? "…" : "دخول"}</button>
      </form>
    </div>
  );
}
