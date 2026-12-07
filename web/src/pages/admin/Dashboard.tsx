import { Link, Navigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { Spinner, useAsync } from "../../components/ui";

export default function Dashboard() {
  const { profile } = useAuth();
  const { data, loading } = useAsync(async () => {
    const [s, r] = await Promise.all([
      supabase.from("dashboard_stats").select("*").single(),
      supabase.from("viewing_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    ]);
    return { s: s.data as Record<string, number> | null, newReq: r.count ?? 0 };
  }, []);
  if (profile?.role === "technician") return <Navigate to="/admin/tickets" replace />;
  if (loading || !data?.s) return <Spinner />;
  const s = data.s; const occ = s.units_total ? Math.round((s.units_rented / s.units_total) * 100) : 0;
  const tiles: [string, number | string, string, string?][] = [
    ["إجمالي الوحدات", s.units_total, "text-slate-100", "/admin/units"],
    ["مؤجرة", s.units_rented, "text-emerald-300", "/admin/units"],
    ["شاغرة", s.units_vacant, "text-gold", "/admin/units"],
    ["نسبة الإشغال", occ + "%", "text-sky-300"],
    ["بلاغات مفتوحة", s.tickets_open, "text-amber-300", "/admin/tickets"],
    ["بلاغات عاجلة", s.tickets_urgent, "text-red-300", "/admin/tickets"],
    ["محاضر آخر 30 يوم", s.handovers_30d, "text-slate-100", "/admin/handovers"],
    ["طلبات استئجار جديدة", data.newReq, "text-gold", "/admin/requests"],
  ];
  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">نظرة عامة</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([l, v, c, to]) => {
          const inner = <><div className="text-xs text-slate-400">{l}</div><div className={`mt-1 text-3xl font-extrabold ${c}`}>{v}</div></>;
          return to ? <Link key={l} to={to} className="card transition hover:border-gold/60">{inner}</Link> : <div key={l} className="card">{inner}</div>;
        })}
      </div>
    </div>
  );
}
