import { useEffect, useState } from "react";
import { COMPANY as C } from "../lib/company";

const fmt = (h: number) => (h === 12 ? "12 ظهراً" : h < 12 ? `${h} ص` : `${h - 12} م`);

/** حالة الدوام الحيّة بتوقيت الرياض */
export function openStatus(now = new Date()) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Riyadh", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.find((x) => x.type === "weekday")!.value);
  const t = Number(p.find((x) => x.type === "hour")!.value) + Number(p.find((x) => x.type === "minute")!.value) / 60;
  const today = C.hours.sched[wd] ?? [];
  const cur = today.find(([a, b]) => t >= a && t < b);
  if (cur) return { open: true, text: `مفتوح الآن · يغلق ${fmt(cur[1])}` };
  const next = today.find(([a]) => t < a);
  if (next) return { open: false, text: `مغلق الآن · يفتح ${fmt(next[0])}` };
  const tomorrow = C.hours.sched[(wd + 1) % 7]?.[0];
  return { open: false, text: `مغلق الآن · يفتح غداً ${tomorrow ? fmt(tomorrow[0]) : ""}` };
}

export default function OpenNow({ className = "" }: { className?: string }) {
  const [s, set] = useState(() => openStatus());
  useEffect(() => { const i = setInterval(() => set(openStatus()), 60000); return () => clearInterval(i); }, []);
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-semibold ${className}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${s.open ? "bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,.18)]" : "bg-slate-400"}`} />
      <span className={s.open ? "text-emerald-700" : "text-slate-500"}>{s.text}</span>
    </span>
  );
}
