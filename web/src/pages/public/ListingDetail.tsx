import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { sar } from "../../lib/format";
import type { Listing } from "../../lib/types";
import { Empty, PublicImage, Spinner, useAsync } from "../../components/ui";
import RequestForm from "../../components/RequestForm";

export default function ListingDetail() {
  const { id } = useParams();
  const { data: l, loading } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").eq("id", id!).maybeSingle();
    return (r.data as Listing | null) ?? null;
  }, [id]);
  const [i, setI] = useState(0);
  if (loading) return <Spinner />;
  if (!l) return <Empty>هذه الشقة لم تعد متاحة. <Link to="/listings" className="text-gold">تصفّح الشقق الأخرى</Link></Empty>;
  const spec: [string, string | number | null][] = [["النوع", l.kind], ["الحي", l.district], ["الغرف", l.rooms], ["المساحة", l.area_m2 ? `${l.area_m2} م²` : null], ["الدور", l.floor]];
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <Link to="/listings" className="text-sm text-gold">← كل الشقق</Link>
        <div className="mt-3 overflow-hidden rounded-2xl border border-line">
          {l.photos?.[i] ? <PublicImage k={l.photos[i]} className="h-72 w-full sm:h-96" /> : <div className="grid h-72 place-items-center bg-panel text-6xl">🏢</div>}
        </div>
        {l.photos?.length > 1 && (
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {l.photos.map((p, n) => (
              <button key={p} onClick={() => setI(n)} className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border ${n === i ? "border-gold" : "border-line"}`}><PublicImage k={p} className="h-full w-full" /></button>
            ))}
          </div>
        )}
        <h1 className="mt-5 text-2xl font-extrabold">{l.title}</h1>
        <div className="mt-1 text-xl font-extrabold text-gold">{sar(l.annual_rent)} <span className="text-sm font-normal text-slate-400">/ سنوياً</span></div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {spec.filter(([, v]) => v != null && v !== "").map(([k, v]) => <div key={k} className="card py-3"><dt className="text-xs text-slate-500">{k}</dt><dd className="font-bold">{v}</dd></div>)}
        </dl>
        {l.description && <p className="mt-5 whitespace-pre-line leading-8 text-slate-300">{l.description}</p>}
      </div>
      <aside className="lg:sticky lg:top-24 lg:self-start"><RequestForm unitId={l.id} title="اطلب معاينة هذه الشقة" /></aside>
    </div>
  );
}
