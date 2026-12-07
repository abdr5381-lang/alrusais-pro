import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { sar } from "../../lib/format";
import type { Listing } from "../../lib/types";
import { PublicImage, Spinner, useAsync } from "../../components/ui";
import { useTitle } from "../../lib/useTitle";
import RequestForm from "../../components/RequestForm";
import { Placeholder } from "../../components/ListingCard";
import { IArea, IBed, IBuilding, IChev, IFloor, IPin, IShare } from "../../components/icons";

export default function ListingDetail() {
  const { id } = useParams();
  const { data: l, loading } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").eq("id", id!).maybeSingle();
    return (r.data as Listing | null) ?? null;
  }, [id]);
  const [i, setI] = useState(0);
  useTitle(l?.title);
  if (loading) return <Spinner />;
  if (!l) return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="font-display text-xl font-bold text-ivory">هذه الشقة لم تعد معروضة</p>
      <p className="mt-2 text-sm text-slate-400">ربما تم تأجيرها. تصفّح الشقق الأخرى المتاحة.</p>
      <Link to="/listings" className="pbtn mt-6">كل الشقق المتاحة</Link>
    </div>
  );
  const n = l.photos?.length ?? 0;
  const go = (d: number) => setI((i + d + n) % n);
  const spec: [React.ReactNode, string, string | number | null][] = [
    [<IBuilding className="h-5 w-5" />, "النوع", l.kind], [<IBed className="h-5 w-5" />, "الغرف", l.rooms],
    [<IArea className="h-5 w-5" />, "المساحة", l.area_m2 ? `${l.area_m2} م²` : null], [<IFloor className="h-5 w-5" />, "الدور", l.floor],
  ];
  const share = () => { const d = { title: l.title, url: location.href }; navigator.share ? navigator.share(d).catch(() => {}) : navigator.clipboard?.writeText(location.href); };
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <nav className="mb-5 text-sm text-slate-400" aria-label="مسار التنقل"><Link to="/listings" className="hover:text-gold">الشقق المتاحة</Link><span className="mx-2">/</span><span className="text-slate-300">{l.title}</span></nav>
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <div className="relative aspect-[16/10] overflow-hidden rounded-3xl border border-white/10">
            {n ? <PublicImage k={l.photos[i]} className="h-full w-full" /> : <Placeholder className="h-full w-full" />}
            {n > 1 && <>
              <button onClick={() => go(-1)} aria-label="الصورة السابقة" className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-navy/70 text-white backdrop-blur hover:bg-navy"><IChev dir="r" /></button>
              <button onClick={() => go(1)} aria-label="الصورة التالية" className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-navy/70 text-white backdrop-blur hover:bg-navy"><IChev dir="l" /></button>
              <span className="absolute bottom-3 left-3 rounded-full bg-navy/70 px-3 py-1 text-xs text-white backdrop-blur">{i + 1} / {n}</span>
            </>}
          </div>
          {n > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {l.photos.map((p, k) => (
                <button key={p} onClick={() => setI(k)} aria-label={`الصورة ${k + 1}`} className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition ${k === i ? "border-gold" : "border-transparent opacity-60 hover:opacity-100"}`}><PublicImage k={p} className="h-full w-full" /></button>
              ))}
            </div>
          )}
          <div className="mt-8 flex items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold leading-snug text-ivory sm:text-3xl">{l.title}</h1>
              <div className="mt-2 flex items-center gap-1.5 text-slate-400"><IPin className="h-4 w-4" />{l.district ? `حي ${l.district}، الرياض` : "الرياض"}</div>
            </div>
            <button onClick={share} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 text-slate-300 hover:border-gold hover:text-gold" aria-label="مشاركة الشقة"><IShare /></button>
          </div>
          <div className="mt-6 flex items-baseline gap-2"><span className="font-display text-3xl font-extrabold text-gold">{sar(l.annual_rent)}</span><span className="text-sm text-slate-400">في السنة</span></div>
          <dl className="mt-8 grid grid-cols-2 divide-white/10 border-y border-white/10 sm:grid-cols-4 sm:divide-x sm:divide-x-reverse">
            {spec.filter(([, , v]) => v != null && v !== "").map(([ic, k, v]) => (
              <div key={k} className="px-4 py-5 first:ps-0 sm:first:ps-4"><dt className="mb-1 flex items-center gap-2 text-xs text-slate-400"><span className="text-gold">{ic}</span>{k}</dt><dd className="font-display font-bold text-ivory">{v}</dd></div>
            ))}
          </dl>
          {l.description && <div className="mt-8"><h2 className="mb-3 font-display text-lg font-bold text-ivory">عن الشقة</h2><p className="max-w-2xl whitespace-pre-line leading-8 text-slate-300">{l.description}</p></div>}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start"><RequestForm unitId={l.id} title="اطلب معاينة هذه الشقة" sub="سنتصل بك لتأكيد الموعد." /></aside>
      </div>
    </div>
  );
}
