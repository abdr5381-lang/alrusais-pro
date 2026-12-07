import { useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import type { Listing } from "../../lib/types";
import { Empty, Spinner, useAsync } from "../../components/ui";
import { ListingCard } from "./Home";

export default function Listings() {
  const { data, loading, error } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").order("annual_rent", { ascending: true }).limit(500);
    if (r.error) throw r.error;
    return r.data as Listing[];
  }, []);
  const [district, setDistrict] = useState(""); const [rooms, setRooms] = useState(""); const [max, setMax] = useState("");
  const districts = useMemo(() => [...new Set((data ?? []).map((l) => l.district).filter(Boolean))] as string[], [data]);
  const list = (data ?? []).filter((l) => (!district || l.district === district) && (!rooms || (l.rooms ?? 0) >= +rooms) && (!max || (l.annual_rent ?? 0) <= +max));
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-4 text-2xl font-extrabold">الشقق المتاحة للإيجار في الرياض</h1>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <select value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">كل الأحياء</option>{districts.map((d) => <option key={d}>{d}</option>)}</select>
        <select value={rooms} onChange={(e) => setRooms(e.target.value)}><option value="">عدد الغرف</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+ غرف</option>)}</select>
        <input type="number" inputMode="numeric" placeholder="أقصى إيجار سنوي (ر.س)" value={max} onChange={(e) => setMax(e.target.value)} />
      </div>
      {loading ? <Spinner /> : error ? <Empty>تعذّر تحميل الشقق</Empty> : list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((l) => <ListingCard key={l.id} l={l} />)}</div>
      ) : <Empty>لا توجد شقق مطابقة حالياً</Empty>}
    </div>
  );
}
