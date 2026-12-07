// طبقة حماية الشاشة — تُفعَّل لكل مستخدم غير المدير (role <> manager) داخل البوابة والوحدة الإدارية.
// تنبيه صريح: المتصفح لا يستطيع منع لقطة الشاشة من نظام التشغيل/كاميرا خارجية. هذه الطبقة رادعة:
// حجب المحتوى عند فقدان التركيز، منع الطباعة والنسخ والحفظ، علامة مائية باسم المستخدم، وتسجيل كل محاولة.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./auth";

type Ev = "screenshot_key" | "print_attempt" | "copy_attempt" | "devtools_key" | "context_menu" | "focus_lost" | "save_attempt" | "drag_attempt";

export async function logSecurity(event: Ev, detail?: Record<string, unknown>) {
  try {
    await supabase.from("security_audit_logs").insert({
      event, page: location.pathname.slice(0, 200), detail: detail ?? null, user_agent: navigator.userAgent.slice(0, 300),
    });
  } catch { /* لا نكسر الواجهة بسبب فشل التسجيل */ }
}

export function ProtectedArea({ children, label }: { children: ReactNode; label?: string }) {
  const { isManager, userId, profile } = useAuth();
  const active = !isManager;                      // المدير بصلاحيات كاملة
  const [hidden, setHidden] = useState(false);
  const last = useRef<Record<string, number>>({});
  const throttled = (ev: Ev, detail?: Record<string, unknown>) => {  // لا نغرق السجل: مرة كل 5 ثوانٍ لكل نوع
    const n = Date.now();
    if ((last.current[ev] ?? 0) + 5000 > n) return;
    last.current[ev] = n; void logSecurity(ev, detail);
  };

  useEffect(() => {
    if (!active) return;
    const block = (e: Event, ev: Ev) => { e.preventDefault(); throttled(ev); };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      if (k === "printscreen") { navigator.clipboard?.writeText("").catch(() => {}); setHidden(true); setTimeout(() => setHidden(false), 1500); return throttled("screenshot_key"); }
      if (ctrl && k === "p") return block(e, "print_attempt");
      if (ctrl && k === "s") return block(e, "save_attempt");
      if (ctrl && ["c", "x", "a"].includes(k)) return block(e, "copy_attempt");
      if ((e.metaKey && e.shiftKey && ["3", "4", "5"].includes(k)) || (e.metaKey && e.shiftKey && k === "s")) { setHidden(true); setTimeout(() => setHidden(false), 1500); return throttled("screenshot_key"); }
      if (k === "f12" || (ctrl && e.shiftKey && ["i", "j", "c"].includes(k)) || (ctrl && k === "u")) return block(e, "devtools_key");
    };
    const onVis = () => { if (document.visibilityState === "hidden") { setHidden(true); throttled("focus_lost"); } else setHidden(false); };
    const onBlur = () => setHidden(true);
    const onFocus = () => setHidden(false);
    const onPrint = () => throttled("print_attempt");
    const stop = (ev: Ev) => (e: Event) => block(e, ev);
    const ctx = stop("context_menu"), cp = stop("copy_attempt"), dr = stop("drag_attempt");
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", (e) => { if (e.key === "PrintScreen") onKey(e); }, true);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur); window.addEventListener("focus", onFocus);
    window.addEventListener("beforeprint", onPrint);
    document.addEventListener("contextmenu", ctx); document.addEventListener("copy", cp);
    document.addEventListener("cut", cp); document.addEventListener("dragstart", dr);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur); window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeprint", onPrint);
      document.removeEventListener("contextmenu", ctx); document.removeEventListener("copy", cp);
      document.removeEventListener("cut", cp); document.removeEventListener("dragstart", dr);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active) return <>{children}</>;
  const mark = `${profile?.full_name ?? label ?? "مستخدم"} • ${(userId ?? "").slice(0, 8)} • ${new Date().toLocaleDateString("ar-SA")}`;
  return (
    <div className="protected protected-root relative">
      <div className={hidden ? "pointer-events-none select-none blur-2xl" : ""}>{children}</div>
      {hidden && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-ink/95 p-6 text-center">
          <div><div className="mb-2 text-4xl">🔒</div><div className="font-bold text-gold">المحتوى محجوب</div><div className="text-sm text-slate-400">عُد إلى هذه النافذة لمتابعة العرض</div></div>
        </div>
      )}
      {/* علامة مائية متكررة تردع التصوير وتكشف مصدره */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden opacity-[0.07]">
        <div className="absolute -inset-1/2 grid rotate-[-24deg] grid-cols-3 gap-x-24 gap-y-16 text-lg font-bold text-white sm:grid-cols-5">
          {Array.from({ length: 60 }, (_, i) => <span key={i} className="whitespace-nowrap">{mark}</span>)}
        </div>
      </div>
    </div>
  );
}
