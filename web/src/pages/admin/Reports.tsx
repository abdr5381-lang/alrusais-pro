import { useState } from "react";
import { supabase, callFn } from "../../lib/supabase";
import { dt } from "../../lib/format";
import { Badge, ErrorBox, Spinner, useAsync } from "../../components/ui";

interface Run { id: number; ran_at: string; mode: string | null; files_synced: number | null; error: string | null }
const DRIVE = import.meta.env.VITE_DRIVE_FOLDER_URL as string | undefined;

export default function Reports() {
  const { data, loading, reload } = useAsync(async () => (await supabase.from("report_runs").select("*").order("ran_at", { ascending: false }).limit(30)).data as Run[] ?? [], []);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  async function run(mode: "daily" | "media") {
    setBusy(mode); setErr(""); setMsg("");
    try {
      const r = await callFn<{ ok?: boolean; synced?: number; errors?: string[] }>("report-now", { mode });
      setMsg(r.ok ? `تم — نُسخ ${r.synced ?? 0} ملف إلى Google Drive` : `اكتمل مع أخطاء: ${(r.errors ?? []).join("، ")}`); reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  }
  return (
    <div>
      <h1 className="mb-1 text-2xl font-extrabold">التقارير والنسخ الاحتياطي</h1>
      <p className="mb-4 text-sm text-slate-400">يعمل تلقائياً: تقرير يومي 2:00 فجراً، أسبوعي كل جمعة مع نسخة كاملة، ونسخ الصور كل ساعة إلى مجلد «نسخ_احتياطي_تطبيق_الرصيص».</p>
      <div className="mb-4 flex flex-wrap gap-3">
        <button className="btn" disabled={!!busy} onClick={() => run("daily")}>{busy === "daily" ? "جارٍ التصدير…" : "تصدير تقرير الآن"}</button>
        <button className="btn-ghost" disabled={!!busy} onClick={() => run("media")}>{busy === "media" ? "…" : "نسخ الصور الآن"}</button>
        {DRIVE && <a className="btn-ghost" href={DRIVE} target="_blank" rel="noreferrer">فتح مجلد Drive</a>}
      </div>
      {msg && <div className="mb-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">{msg}</div>}
      {err && <ErrorBox msg={err} />}
      <h2 className="mb-2 mt-4 font-bold text-gold">آخر العمليات</h2>
      {loading ? <Spinner /> : <div className="overflow-x-auto rounded-2xl border border-line"><table className="w-full min-w-[520px] text-sm"><thead className="bg-panel text-slate-400"><tr>{["الوقت", "النوع", "ملفات", "النتيجة"].map((h) => <th key={h} className="p-3 text-right">{h}</th>)}</tr></thead>
        <tbody>{data?.map((r) => <tr key={r.id} className="border-t border-line"><td className="p-3">{dt(r.ran_at)}</td><td className="p-3">{r.mode}</td><td className="p-3">{r.files_synced ?? 0}</td><td className="p-3">{r.error ? <Badge t="red">خطأ</Badge> : <Badge t="green">نجح</Badge>}</td></tr>)}</tbody></table></div>}
    </div>
  );
}
