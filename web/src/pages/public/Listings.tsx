import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import type { Listing } from "../../lib/types";
import { Spinner, useAsync } from "../../components/ui";
import { useTitle } from "../../lib/useTitle";
import ListingCard from "../../components/ListingCard";

export default function Listings() {
  useTitle("الشقق المتاحة للإيجار في الرياض");
  const { data, loading, error } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").limit(500);
    if (r.error) throw r.error;
    return r.data as Listing[];
  }, []);
  const [sp, setSp] = useSearchParams();
  const district = sp.get("district") ?? "", rooms = sp.get("rooms") ?? "", max = sp.get("max") ?? "", sort = sp.get("sort") ?? "new";
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const districts = useMemo(() => [...new Set((data ?? []).map((l) => l.district).filter(Boolean))] as string[], [data]);
  const list = (data ?? [])
    .filter((l) => (!district || l.district === district) && (!rooms || (l.rooms ?? 0) >= +rooms) && (!max || (l.annual_rent ?? 0) <= +max))
    .sort((a, b) => sort === "low" ? (a.annual_rent ?? 0) - (b.annual_rent ?? 0) : sort === "high" ? (b.annual_rent ?? 0) - (a.annual_rent ?? 0) : b.updated_at.localeCompare(a.updated_at));
  const filtered = !!(district || rooms || max);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <h1 className="font-display text-2xl font-bold text-ivory sm:text-4xl">الشقق المتاحة للإيجار في الرياض</h1>
      <div className="sticky top-[67px] z-30 -mx-4 mt-8 border-y border-white/10 bg-ink/90 px-4 py-4 backdrop-blur sm:top-[69px]">
        <div className="grid gap-3 sm:grid-cols-4">
          <select className="fld" aria-label="الحي" value={district} onChange={(e) => set("district", e.target.value)}><option value="">كل الأحياء</option>{districts.map((d) => <option key={d}>{d}</option>)}</select>
          <select className="fld" aria-label="عدد الغرف" value={rooms} onChange={(e) => set("rooms", e.target.value)}><option value="">عدد الغرف</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} غرف فأكثر</option>)}</select>
          <input className="fld" type="number" inputMode="numeric" aria-label="أقصى إيجار سنوي" placeholder="أقصى إيجار سنوي (ر.س)" value={max} onChange={(e) => set("max", e.target.value)} />
          <select className="fld" aria-label="الترتيب" value={sort} onChange={(e) => set("sort", e.target.value === "new" ? "" : e.target.value)}><option value="new">الأحدث</option><option value="low">الأقل سعراً</option><option value="high">الأعلى سعراً</option></select>
        </div>
      </div>
      {loading ? <Spinner /> : error ? <p className="py-16 text-center text-slate-400">تعذّر تحميل الشقق. تحقق من الاتصال وأعد المحاولة.</p> : (
        <>
          <p className="mb-6 mt-6 text-sm text-slate-400">{list.length ? `${list.length} شقة` : ""}</p>
          {list.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((l) => <ListingCard key={l.id} l={l} />)}</div> : (
            <div className="rounded-3xl border border-dashed border-white/15 p-10 text-center">
              <p className="font-display text-lg font-bold text-ivory">{filtered ? "لا توجد شقق بهذه المواصفات" : "لا توجد شقق معروضة حالياً"}</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-400">{filtered ? "جرّب رفع الحد الأقصى للإيجار أو تقليل عدد الغرف، أو اترك طلبك لنخبرك عند توفّر ما يناسبك." : "اترك طلبك وسنتواصل معك عند توفّر شقة مناسبة."}</p>
              <a href="/#request" className="pbtn mt-6">اترك طلبك</a>
            </div>
          )}
        </>
      )}
    </div>
  );
}
