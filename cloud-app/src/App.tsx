import { useEffect, useState } from "react";
import HandoverForm from "./components/HandoverForm";
import MaintenanceView, { NewTicket } from "./components/MaintenanceView";
import { Btn, C, card, input, Pills } from "./components/ui";
import UnitsView from "./components/UnitsView";
import { api } from "./lib/api";
import { AR, type DashboardStats, type Handover, type Profile, type Unit } from "./lib/types";
import { supabase } from "./lib/uploadToR2";

type Tab = "home" | "units" | "handovers" | "maintenance";

function Login() {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState("");
  return (
    <form style={{ maxWidth: 380, margin: "15vh auto", padding: 16 }} onSubmit={async (e) => {
      e.preventDefault(); const { error } = await api.signIn(email, pw); if (error) setErr("بيانات الدخول غير صحيحة");
    }}>
      <h2 style={{ color: C.gold, textAlign: "center" }}>شركة منصور عبدالمحسن الرصيص العقارية</h2>
      <input style={input} type="email" placeholder="البريد الإلكتروني" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input style={input} type="password" placeholder="كلمة المرور" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <div style={{ color: "#fca5a5" }}>{err}</div>}
      <Btn type="submit">دخول</Btn>
    </form>
  );
}

export default function App() {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("home");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [action, setAction] = useState<"handover" | "ticket" | null>(null);
  const [handovers, setHandovers] = useState<Handover[]>([]);

  useEffect(() => {
    api.me().then(setMe).catch(() => setMe(null));
    const { data } = supabase.auth.onAuthStateChange(() => api.me().then(setMe).catch(() => setMe(null)));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!me) return;
    if (tab === "home") api.stats().then(setStats);
    if (tab === "handovers") api.handovers().then(setHandovers);
  }, [tab, me]);

  const shell = { minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "Tajawal, system-ui, sans-serif" } as const;
  if (me === undefined) return <div style={shell} />;
  if (!me) return <div dir="rtl" style={shell}><Login /></div>;

  const close = () => { setUnit(null); setAction(null); };

  return (
    <div dir="rtl" style={shell}>
      <header style={{ height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 14px",
        borderBottom: `1px solid ${C.line}`, position: "sticky", top: 0, background: C.bg, zIndex: 5 }}>
        <b style={{ color: C.gold }}>{unit ? (action ? "← رجوع" : unit.unit_no) : "الرصيص العقارية"}</b>
        {unit ? <button onClick={close} style={{ background: "none", border: 0, color: C.gold, fontSize: 22 }}>✕</button>
          : <span style={{ fontSize: 13, color: C.muted }}>{me.full_name}</span>}
      </header>

      <main style={{ padding: 14, paddingBottom: 90, maxWidth: 720, margin: "0 auto" }}>
        {unit && action === "handover" && <HandoverForm unit={unit} onDone={close} />}
        {unit && action === "ticket" && <NewTicket unit={unit} onDone={close} />}
        {unit && !action && (
          <div style={card}>
            <h3 style={{ marginTop: 0 }}>{unit.buildings?.name} — {unit.unit_no}</h3>
            <div style={{ color: C.muted }}>الحالة: {AR.unitStatus[unit.status]}</div>
            <Btn onClick={() => setAction("handover")}>📋 محضر تسليم / جرد</Btn>
            <Btn ghost onClick={() => setAction("ticket")}>🛠️ بلاغ صيانة</Btn>
          </div>
        )}

        {!unit && tab === "home" && stats && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {([["الوحدات", stats.units_total], ["مؤجرة", stats.units_rented], ["شاغرة", stats.units_vacant],
              ["بلاغات مفتوحة", stats.tickets_open], ["عاجلة", stats.tickets_urgent], ["محاضر 30 يوماً", stats.handovers_30d]] as const)
              .map(([l, v]) => (
                <div key={l} style={{ ...card, marginBottom: 0, textAlign: "center" }}>
                  <div style={{ fontSize: 28, fontWeight: 800, color: C.gold }}>{v.toLocaleString("ar-SA")}</div>
                  <div style={{ color: C.muted, fontSize: 13 }}>{l}</div>
                </div>
              ))}
          </div>
        )}
        {!unit && tab === "units" && <UnitsView onPick={setUnit} />}
        {!unit && tab === "maintenance" && <MaintenanceView />}
        {!unit && tab === "handovers" && handovers.map((h) => (
          <div key={h.id} style={card}>
            <b>{h.ref_no}</b> • {AR.handover[h.type]} {h.locked_at ? "🔒" : ""}
            <div style={{ color: C.muted, fontSize: 13 }}>{h.units?.buildings?.name} — {h.units?.unit_no} • {h.created_at.slice(0, 10)} {h.tenant_name ? `• ${h.tenant_name}` : ""}</div>
          </div>
        ))}
      </main>

      {!unit && (
        <nav style={{ position: "fixed", bottom: 0, insetInline: 0, background: C.card, borderTop: `1px solid ${C.line}`, padding: "6px 10px" }}>
          <Pills value={tab} onChange={setTab}
            options={[["home", "🏠 الرئيسية"], ["units", "🏢 الوحدات"], ["handovers", "📋 المحاضر"], ["maintenance", "🛠️ الصيانة"]]} />
        </nav>
      )}
    </div>
  );
}
