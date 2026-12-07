import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import type { Listing } from "../../lib/types";
import { Spinner, useAsync } from "../../components/ui";
import RequestForm from "../../components/RequestForm";
import ListingCard from "../../components/ListingCard";
import Emblem from "../../components/Emblem";
import { ICheck, IDoc, IMail, IPhone, IShield, ISearch, IWrench, IBuilding, IStore, IKey, IClock, IPin, IArrow } from "../../components/icons";
import OpenNow from "../../components/OpenNow";
import { useTitle } from "../../lib/useTitle";
import { COMPANY as C } from "../../lib/company";

export { default as ListingCard } from "../../components/ListingCard";

function SearchPanel({ districts }: { districts: string[] }) {
  const nav = useNavigate();
  const [q, set] = useState({ district: "", rooms: "", max: "" });
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams(); (Object.keys(q) as (keyof typeof q)[]).forEach((k) => q[k] && p.set(k, q[k]));
    nav(`/listings${p.toString() ? `?${p}` : ""}`);
  };
  return (
    <form onSubmit={go} className="lux-search grid gap-3 p-4 pt-6 sm:grid-cols-2 sm:p-5 sm:pt-7 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
      <div><label className="flab">الحي</label>
        <select className="fld" value={q.district} onChange={(e) => set({ ...q, district: e.target.value })}><option value="">كل الأحياء</option>{districts.map((d) => <option key={d}>{d}</option>)}</select></div>
      <div><label className="flab">عدد الغرف</label>
        <select className="fld" value={q.rooms} onChange={(e) => set({ ...q, rooms: e.target.value })}><option value="">أي عدد</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} غرف فأكثر</option>)}</select></div>
      <div><label className="flab">أقصى إيجار سنوي (ر.س)</label>
        <input className="fld" type="number" inputMode="numeric" placeholder="مثال: 40000" value={q.max} onChange={(e) => set({ ...q, max: e.target.value })} /></div>
      <button className="pbtn h-[50px] sm:col-span-2 lg:col-span-1 lg:px-9"><ISearch className="h-5 w-5" />ابحث</button>
    </form>
  );
}

const steps = [
  ["اطلب معاينة", "اختر شقة أو اترك طلبك العام، وسنتصل بك لتحديد الموعد."],
  ["عاين الشقة", "يرافقك أحد موظفينا ويجيب عن أسئلتك حول العقار والعقد."],
  ["وقّع واستلم", "تُوقَّع العقود ويُجرى محضر تسليم مصوّر قبل دخولك."],
];
const services = [
  { i: IBuilding, t: "شقق سكنية للإيجار", s: "شقق سكنية في الرياض بعقود موثقة ومحضر تسليم مصوّر عند الدخول." },
  { i: IStore, t: "معارض تجارية", s: "معارض تجارية للتأجير في الرياض، ضمن محفظتنا العقارية المُدارة." },
  { i: IKey, t: "إدارة الأملاك", s: "ندير المحفظة العقارية بعقود موثقة تحفظ حقوق الملاك والمستأجرين." },
  { i: IWrench, t: "الصيانة والتشغيل", s: "منظومة صيانة وتشغيل متكاملة، وبلاغات تُتابَع حتى تُغلق." },
];
const eservices: [string, string, string, boolean][] = [
  ["بلاغ صيانة بالصور", "أبلغ عن العطل من جوالك بصورة وتابع حالته حتى الإغلاق.", "/tenant", false],
  ["بيانات العقد", "اطّلع على بيانات عقدك من حسابك الخاص في أي وقت.", "/tenant", false],
  ["طلب معاينة أو استئجار", "اترك طلبك دون حساب، وسيتصل بك أحد موظفينا.", "#request", true],
];
const sample = ["الصالة", "المطبخ", "دورة المياه", "غرفة النوم"];

export default function Home() {
  useTitle();
  const { data, loading } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").order("updated_at", { ascending: false }).limit(60);
    return (r.data ?? []) as Listing[];
  }, []);
  const districts = [...new Set((data ?? []).map((l) => l.district).filter(Boolean))] as string[];
  return (
    <>
      <section className="lux-hero">
        <div className="lux-lattice" aria-hidden />
        <div className="lux-glow" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-4 pb-12 pt-8 sm:pb-16 sm:pt-14 md:grid-cols-[1.15fr_.85fr] md:gap-10">
          <div className="hero-in order-2 md:order-1">
            <h1 className="lux-h2 text-[38px] text-ivory sm:text-5xl sm:leading-[1.3] lg:text-6xl lg:leading-[1.25]">نُدير عقارات الرياض منذ أكثر من ثلاثين عاماً</h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">شقق سكنية ومعارض تجارية للإيجار، بعقود موثقة ومحاضر تسليم مصوّرة وصيانة تُتابَع حتى تُغلق.</p>
            <div className="mt-8"><SearchPanel districts={districts} /></div>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-400">
              <span>مستأجر لدينا؟</span><Link to="/tenant" className="font-semibold text-gold underline-offset-4 hover:underline">ادخل إلى بوابتك للصيانة وبيانات العقد</Link>
            </div>
          </div>
          <div className="order-1 mx-auto w-full max-w-[250px] sm:max-w-[330px] md:order-2 md:max-w-[360px] lg:max-w-[400px]">
            <div className="relative">
              <span className="lux-numeral" aria-hidden>30+</span>
              <Emblem className="relative z-10 mx-auto w-[78%]" />
            </div>
            <p className="mt-4 text-center font-display text-lg font-bold text-ivory">أكثر من 30 عاماً في إدارة الأملاك</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-14 sm:pt-20">
        <span className="lux-rule" />
        <h2 className="lux-h2 mb-3 max-w-xl text-3xl text-ivory sm:text-4xl">خدمات عقارية متكاملة في الرياض</h2>
        <p className="mb-10 max-w-2xl leading-8 text-slate-300">من تأجير الشقق السكنية والمعارض التجارية إلى إدارة الأملاك والصيانة والتشغيل، في مكان واحد وبخبرة تمتد لأكثر من 30 عاماً.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map(({ i: I, t, s }) => (
            <div key={t} className="chamfer" style={{ ["--c" as string]: "20px" }}>
              <div className="chamfer-in !p-6">
                <span className="hex-sm mb-4"><I className="h-6 w-6" /></span>
                <h3 className="font-display text-xl font-bold text-ivory">{t}</h3>
                <p className="mt-2 text-sm leading-7 text-slate-400">{s}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        <span className="lux-rule" />
        <h2 className="lux-h2 mb-10 max-w-xl text-3xl text-ivory sm:text-4xl">ثلاثة التزامات تحفظ حقك وحق مالك العقار</h2>
        <div className="grid gap-5 md:grid-cols-5">
          <div className="chamfer chamfer-tint md:col-span-3 md:row-span-2">
            <div className="chamfer-in flex h-full flex-col">
              <IDoc className="mb-4 h-8 w-8 text-gold" />
              <h3 className="font-display text-2xl font-bold text-ivory">محضر تسليم مصوّر عند الدخول والخروج</h3>
              <p className="mt-3 max-w-md text-sm leading-7 text-slate-400">جرد مصوّر لحالة الشقة يوقّع عليه الطرفان، فلا خلاف لاحقاً على التلفيات. هكذا يبدو الجرد:</p>
              <div className="mt-5 rounded-2xl border border-black/5 bg-white/70 px-5 py-1">
                {sample.map((r) => (
                  <div key={r} className="report-row"><span>{r}</span><span className="flex items-center gap-2 text-xs text-slate-400">صورة موثّقة<span className="report-tick"><ICheck className="h-3.5 w-3.5" /></span></span></div>
                ))}
              </div>
            </div>
          </div>
          <div className="chamfer md:col-span-2">
            <div className="chamfer-in">
              <IWrench className="mb-4 h-7 w-7 text-gold" />
              <h3 className="font-display text-xl font-bold text-ivory">صيانة موثّقة بالصور</h3>
              <p className="mt-2 text-sm leading-7 text-slate-400">تبلّغ عن العطل من جوالك بصورة، فيصل إلى الفني المختص وتتابع حالته حتى الإغلاق.</p>
            </div>
          </div>
          <div className="chamfer md:col-span-2">
            <div className="chamfer-in">
              <IShield className="mb-4 h-7 w-7 text-gold" />
              <h3 className="font-display text-xl font-bold text-ivory">بياناتك لا يراها إلا المخوّلون</h3>
              <p className="mt-2 text-sm leading-7 text-slate-400">بوابة المستأجر بحساب خاص، وصلاحيات الموظفين محدودة بقدر عملهم.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-4">
        <div className="eservices overflow-hidden rounded-[28px] p-6 sm:p-10">
          <span className="lux-rule" />
          <h2 className="lux-h2 text-3xl text-ivory sm:text-4xl">الخدمات الإلكترونية للمستأجر</h2>
          <p className="mt-3 max-w-2xl leading-8 text-slate-300">بوابة خاصة لكل مستأجر، دون مراجعة ولا اتصال، وبيانات لا يراها إلا أصحاب الصلاحية.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {eservices.map(([t, s, to, primary]) => {
              const inner = <><h3 className="font-display text-xl font-bold text-ivory">{t}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{s}</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-gold">{primary ? "اترك طلبك" : "ادخل إلى البوابة"}<IArrow className="h-4 w-4" /></span></>;
              return to.startsWith("#")
                ? <a key={t} href={to} className="es-tile">{inner}</a>
                : <Link key={t} to={to} className="es-tile">{inner}</Link>;
            })}
          </div>
        </div>
      </section>


      <section className="mx-auto max-w-6xl px-4">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div><span className="lux-rule" /><h2 className="lux-h2 text-3xl text-ivory sm:text-4xl">أحدث الشقق المتاحة</h2></div>
          <Link to="/listings" className="shrink-0 text-sm font-semibold text-gold hover:underline">عرض الكل</Link>
        </div>
        {loading ? <Spinner /> : data && data.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.slice(0, 6).map((l) => <ListingCard key={l.id} l={l} />)}</div>
        ) : (
          <div className="chamfer chamfer-tint">
            <div className="chamfer-in p-8 text-center sm:p-12">
              <p className="font-display text-2xl font-bold text-ivory">لا توجد شقق معروضة هذا الأسبوع</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-400">اترك طلبك بالمواصفات التي تريدها، وسنتواصل معك عند توفّر شقة مناسبة قبل عرضها للعموم.</p>
              <a href="#request" className="pbtn mt-6">اترك طلبك</a>
            </div>
          </div>
        )}
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-4 sm:mt-28">
        <span className="lux-rule" />
        <h2 className="lux-h2 mb-10 text-3xl text-ivory sm:text-4xl">كيف تستأجر معنا</h2>
        <ol className="lux-steps space-y-8">
          {steps.map(([t, s], n) => (
            <li key={t} className="flex items-start gap-5">
              <span className="hex relative z-10">{n + 1}</span>
              <div className="pt-1"><h3 className="font-display text-xl font-bold text-ivory">{t}</h3><p className="mt-1 max-w-lg text-sm leading-7 text-slate-400">{s}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section id="about" className="mx-auto mt-20 max-w-6xl scroll-mt-24 px-4 sm:mt-28">
        <div className="chamfer chamfer-tint" style={{ ["--c" as string]: "40px" }}>
          <div className="chamfer-in grid items-center gap-8 p-7 sm:p-12 md:grid-cols-[auto_1fr]">
            <Emblem className="mx-auto w-40 sm:w-52" />
            <div>
              <h2 className="lux-h2 text-3xl text-ivory sm:text-4xl">عن الشركة</h2>
              <p className="mt-4 max-w-2xl leading-8 text-slate-300"><strong className="font-bold text-ivory">{C.name}</strong> {C.about}</p>
            </div>
          </div>
        </div>
      </section>

      <section id="request" className="mx-auto mt-20 grid max-w-6xl scroll-mt-24 gap-10 px-4 sm:mt-28 md:grid-cols-[1fr_1.1fr] md:items-start">
        <div className="md:pt-6">
          <span className="lux-rule" />
          <h2 className="lux-h2 text-3xl text-ivory sm:text-4xl">أخبرنا ما تبحث عنه</h2>
          <p className="mt-4 max-w-md leading-8 text-slate-300">املأ النموذج وسيتصل بك أحد موظفينا لتأكيد موعد المعاينة أو شرح خطوات الاستئجار. لا حاجة لإنشاء حساب.</p>
          <div className="chamfer mt-8 max-w-md">
            <div className="chamfer-in divide-y divide-white/10 !p-0">
              {C.phones.map((p) => (
                <a key={p.tel} href={`tel:${p.tel}`} className="flex items-center justify-between px-5 py-4 transition hover:bg-white/5">
                  <span className="flex items-center gap-3 text-sm text-slate-400"><IPhone className="h-5 w-5 text-gold" />{p.label}</span>
                  <span dir="ltr" className="font-display text-xl font-bold text-ivory">{p.show}</span>
                </a>
              ))}
              <a href={`mailto:${C.email}`} className="flex items-center justify-between gap-3 px-5 py-4 transition hover:bg-white/5">
                <span className="flex items-center gap-3 text-sm text-slate-400"><IMail className="h-5 w-5 text-gold" />البريد</span>
                <span dir="ltr" className="break-all text-sm font-semibold text-ivory">{C.email}</span>
              </a>
            </div>
          </div>
          <div className="mt-6 max-w-md space-y-3 rounded-2xl border border-white/10 p-5">
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 font-display text-lg font-bold text-ivory"><IClock className="h-5 w-5 text-gold" />ساعات الدوام</span><OpenNow /></div>
            <p className="text-sm leading-7 text-slate-300">{C.hours.weekdays}<br />{C.hours.friday}</p>
            <div className="border-t border-white/10 pt-3 text-sm leading-7 text-slate-300"><span className="flex items-start gap-2"><IPin className="mt-1 h-4 w-4 shrink-0 text-gold" />{C.address}</span>
              <a href={C.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 font-semibold text-gold hover:underline">افتح الموقع على خرائط Google<IArrow className="h-4 w-4" /></a></div>
          </div>
        </div>
        <RequestForm title="طلب معاينة أو استئجار" />
      </section>
    </>
  );
}
