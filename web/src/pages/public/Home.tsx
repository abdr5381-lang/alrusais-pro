import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { sar } from "../../lib/format";
import type { Listing } from "../../lib/types";
import { PublicImage, Spinner, useAsync } from "../../components/ui";
import RequestForm from "../../components/RequestForm";

export function ListingCard({ l }: { l: Listing }) {
  return (
    <Link to={`/listings/${l.id}`} className="card block overflow-hidden p-0 transition hover:border-gold/60">
      {l.photos?.[0] ? <PublicImage k={l.photos[0]} className="h-44 w-full" /> : <div className="grid h-44 place-items-center bg-[#0B1326] text-4xl">🏢</div>}
      <div className="p-4">
        <div className="font-extrabold text-slate-100">{l.title}</div>
        <div className="mt-1 text-sm text-slate-400">{l.district ? `حي ${l.district} — الرياض` : "الرياض"}</div>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {l.rooms != null && <span className="chip">{l.rooms} غرف</span>}
          {l.area_m2 != null && <span className="chip">{l.area_m2} م²</span>}
          {l.floor != null && <span className="chip">الدور {l.floor}</span>}
        </div>
        <div className="mt-3 font-extrabold text-gold">{sar(l.annual_rent)} <span className="text-xs font-normal text-slate-400">/ سنوياً</span></div>
      </div>
    </Link>
  );
}

export default function Home() {
  const { data, loading } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").order("updated_at", { ascending: false }).limit(6);
    return (r.data ?? []) as Listing[];
  }, []);
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,.18),transparent_60%)]" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 text-center sm:py-24">
          <p className="mb-3 text-sm font-bold text-gold">شركة منصور عبدالمحسن الرصيص العقارية</p>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">سكنك القادم في الرياض،<br />بإدارة تثق بها</h1>
          <p className="mx-auto mt-4 max-w-xl text-slate-400">عمائر وشقق مُدارة باحترافية: عقود واضحة، صيانة سريعة، ومتابعة كاملة للمستأجر.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/listings" className="btn">تصفّح الشقق المتاحة</Link>
            <Link to="/tenant" className="btn-ghost">بوابة المستأجرين</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-4 sm:grid-cols-3">
          {[["🛠️", "صيانة خلال أيام", "بلاغ مصوّر من هاتفك وتتابع حالته لحظة بلحظة."],
            ["📑", "محاضر تسليم موثّقة", "جرد وتصوير عند الدخول والخروج لحفظ حقوق الطرفين."],
            ["🔒", "خصوصية وأمان", "بياناتك محمية، ولا يطّلع عليها إلا المخوّلون."]].map(([i, t, s]) => (
            <div key={t} className="card"><div className="mb-2 text-3xl">{i}</div><div className="font-extrabold text-gold">{t}</div><p className="mt-1 text-sm text-slate-400">{s}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-2xl font-extrabold">أحدث الشقق المتاحة</h2>
          <Link to="/listings" className="text-sm font-bold text-gold">عرض الكل ←</Link>
        </div>
        {loading ? <Spinner /> : data && data.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.map((l) => <ListingCard key={l.id} l={l} />)}</div>
        ) : <div className="card text-center text-slate-400">لا توجد شقق معروضة حالياً — اترك طلبك أدناه وسنتواصل معك عند توفّر ما يناسبك.</div>}
      </section>

      <section className="mx-auto mt-12 max-w-xl px-4"><RequestForm title="لم تجد ما يناسبك؟ اترك طلبك" /></section>
    </>
  );
}
