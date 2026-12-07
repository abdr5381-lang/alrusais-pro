import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { dt } from "../../lib/format";
import { Empty, Spinner, useAsync } from "../../components/ui";

interface L { id: number; at: string; user_id: string; role: string | null; event: string; page: string | null; user_agent: string | null }
const EV: Record<string, string> = { screenshot_key: "مفتاح لقطة الشاشة", print_attempt: "محاولة طباعة", copy_attempt: "محاولة نسخ", devtools_key: "أدوات المطوّر", context_menu: "قائمة النقر الأيمن", focus_lost: "فقدان التركيز", save_attempt: "محاولة حفظ", drag_attempt: "سحب صورة" };

export default function Security() {
  const [ev, setEv] = useState("");
  const { data, loading } = useAsync(async () => (await supabase.from("security_audit_logs").select("*").order("at", { ascending: false }).limit(300)).data as L[] ?? [], []);
  const rows = (data ?? []).filter((l) => !ev || l.event === ev);
  return (
    <div>
      <h1 className="mb-1 text-2xl font-extrabold">سجل الأمان</h1>
      <p className="mb-4 text-sm text-slate-400">محاولات التصوير والطباعة والنسخ من غير المدير. السجل للقراءة فقط ولا يمكن تعديله.</p>
      <select className="mb-3 max-w-xs" value={ev} onChange={(e) => setEv(e.target.value)}><option value="">كل الأحداث</option>{Object.entries(EV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      {loading ? <Spinner /> : rows.length ? <div className="overflow-x-auto rounded-2xl border border-line"><table className="w-full min-w-[600px] text-sm"><thead className="bg-panel text-slate-400"><tr>{["الوقت", "الحدث", "الدور", "الصفحة", "المستخدم"].map((h) => <th key={h} className="p-3 text-right">{h}</th>)}</tr></thead>
        <tbody>{rows.map((l) => <tr key={l.id} className="border-t border-line"><td className="p-3">{dt(l.at)}</td><td className="p-3 font-bold">{EV[l.event] ?? l.event}</td><td className="p-3">{l.role}</td><td className="p-3" dir="ltr">{l.page}</td><td className="p-3 text-xs text-slate-500" dir="ltr">{l.user_id.slice(0, 8)}</td></tr>)}</tbody></table></div> : <Empty>لا توجد محاولات مسجّلة</Empty>}
    </div>
  );
}
