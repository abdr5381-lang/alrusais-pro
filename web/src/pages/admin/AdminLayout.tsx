import { useState } from "react";
import { NavLink, Navigate, Outlet, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { ProtectedArea } from "../../lib/protect";
import { AR, type Role } from "../../lib/types";
import { ErrorBox, Field, Spinner } from "../../components/ui";

export function AdminLogin() {
  const { kind, refresh } = useAuth(); const nav = useNavigate();
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (kind === "manager" || kind === "staff") return <Navigate to="/admin" replace />;
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) { setErr("بيانات الدخول غير صحيحة"); setBusy(false); return; }
    await refresh(); setBusy(false); nav("/admin");
  }
  return (
    <div className="mx-auto max-w-sm px-4 py-20">
      <form onSubmit={go} className="card">
        <h1 className="mb-4 text-xl font-extrabold text-gold">دخول الإدارة والموظفين</h1>
        <Field label="البريد الإلكتروني"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="username" /></Field>
        <Field label="كلمة المرور"><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} dir="ltr" autoComplete="current-password" /></Field>
        {err && <ErrorBox msg={err} />}
        <button className="btn mt-3 w-full" disabled={busy || !email || !pw}>{busy ? "…" : "دخول"}</button>
      </form>
    </div>
  );
}

interface Item { to: string; label: string; roles: Role[] }
const ALL: Role[] = ["gm", "property_director", "supervisor", "technician", "collector", "viewer"];
const ITEMS: Item[] = [
  { to: "/admin", label: "الرئيسية", roles: ["gm", "property_director", "supervisor", "collector", "viewer"] },
  { to: "/admin/units", label: "الشقق", roles: ["gm", "property_director", "supervisor", "collector", "viewer"] },
  { to: "/admin/requests", label: "طلبات الاستئجار", roles: ["gm", "property_director", "supervisor"] },
  { to: "/admin/handovers", label: "محاضر التسليم", roles: ["gm", "property_director", "supervisor", "collector", "viewer"] },
  { to: "/admin/tickets", label: "الصيانة", roles: ALL },
  { to: "/admin/tenants", label: "المستأجرون", roles: ["gm", "property_director", "supervisor"] },
  { to: "/admin/reports", label: "التقارير", roles: ["gm", "property_director"] },
  { to: "/admin/security", label: "سجل الأمان", roles: ["gm", "property_director"] },
];
export const canSee = (role: Role | undefined, path: string) => !!role && !!ITEMS.find((i) => i.to === path)?.roles.includes(role);

export default function AdminLayout() {
  const { loading, kind, profile, signOut } = useAuth();
  if (loading) return <Spinner />;
  if ((kind !== "manager" && kind !== "staff") || !profile) return <Navigate to="/admin/login" replace />;
  const items = ITEMS.filter((i) => i.roles.includes(profile.role));
  return (
    <ProtectedArea>
      <div className="min-h-screen">
        <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
            <b className="text-gold">لوحة الرصيص</b>
            <div className="flex items-center gap-3 text-sm"><span className="text-slate-400">{profile.full_name} • {AR.role[profile.role]}</span>
              <button className="text-gold" onClick={() => signOut()}>خروج</button></div>
          </div>
          <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2">
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === "/admin"} className={({ isActive }) =>
                `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-bold ${isActive ? "bg-gold text-ink" : "text-slate-300 hover:text-gold"}`}>{i.label}</NavLink>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6"><Outlet /></main>
      </div>
    </ProtectedArea>
  );
}
