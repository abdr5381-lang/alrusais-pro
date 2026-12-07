import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import type { Listing } from "../../lib/types";
import { Spinner, useAsync } from "../../components/ui";
import RequestForm from "../../components/RequestForm";
import ListingCard from "../../components/ListingCard";
import { IDoc, IMail, IPhone, IShield, ISearch, IWrench } from "../../components/icons";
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
    <form onSubmit={go} className="grid gap-3 rounded-3xl border border-white/10 bg-panel/90 p-4 shadow-[0_30px_80px_-40px_rgba(10,21,48,.3)] backdrop-blur sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end sm:p-5">
      <div><label className="flab">الحي</label>
        <select className="fld" value={q.district} onChange={(e) => set({ ...q, district: e.target.value })}><option value="">كل الأحياء</option>{districts.map((d) => <option key={d}>{d}</option>)}</select></div>
      <div><label className="flab">عدد الغرف</label>
        <select className="fld" value={q.rooms} onChange={(e) => set({ ...q, rooms: e.target.value })}><option value="">أي عدد</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} غرف فأكثر</option>)}</select></div>
      <div><label className="flab">أقصى إيجار سنوي (ر.س)</label>
        <input className="fld" type="number" inputMode="numeric" placeholder="مثال: 40000" value={q.max} onChange={(e) => set({ ...q, max: e.target.value })} /></div>
      <button className="pbtn h-[50px] sm:px-8"><ISearch className="h-5 w-5" />ابحث</button>
    </form>
  );
}

const why = [
  { i: IWrench, t: "صيانة موثّقة بالصور", s: "تبلّغ عن العطل من جوالك بصورة، فيصل إلى الفني المختص وتتابع حالته حتى الإغلاق." },
  { i: IDoc, t: "محضر تسليم عند الدخول والخروج", s: "جرد مصوّر لحالة الشقة يوقَّع عليه الطرفان، فلا خلاف لاحقاً على التلفيات." },
  { i: IShield, t: "بياناتك لا يراها إلا المخوّلون", s: "بوابة المستأجر بحساب خاص، وصلاحيات الموظفين محدودة بقدر عملهم." },
];
const steps = [
  ["اطلب معاينة", "اختر شقة أو اترك طلبك العام، وسنتصل بك لتحديد الموعد."],
  ["عاين الشقة", "يرافقك أحد موظفينا ويجيب عن أسئلتك حول العقار والعقد."],
  ["وقّع واستلم", "تُوقَّع العقود ويُجرى محضر تسليم مصوّر قبل دخولك."],
];

export default function Home() {
  useTitle();
  const { data, loading } = useAsync(async () => {
    const r = await supabase.from("public_listings").select("*").order("updated_at", { ascending: false }).limit(60);
    return (r.data ?? []) as Listing[];
  }, []);
  const districts = [...new Set((data ?? []).map((l) => l.district).filter(Boolean))] as string[];
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_85%_0%,rgba(212,175,55,.16),transparent_70%)]" />
        <svg className="pointer-events-none absolute -left-10 top-10 hidden h-[420px] w-[420px] text-gold md:block" viewBox="0 0 400 400" fill="none" stroke="currentColor" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((n) => <path key={n} d={`M${20 + n * 28} 380 200 ${40 + n * 40} ${380 - n * 28} 380`} strokeOpacity={0.5 - n * 0.07} strokeWidth="1.2" />)}
          <path d="M200 40V380" strokeOpacity=".15" />
        </svg>
        <div className="hero-in relative mx-auto max-w-6xl px-4 pb-14 pt-14 sm:pb-20 sm:pt-24">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold/30 px-4 py-1.5 text-[13px] font-medium text-gold"><span className="h-1.5 w-1.5 rounded-full bg-gold" />شقق ومعارض للإيجار في الرياض</p>
          <h1 className="max-w-3xl font-display text-[34px] font-extrabold leading-[1.35] text-ivory sm:text-6xl sm:leading-[1.3]">سكنك القادم في الرياض، بإدارة تثق بها</h1>
          <p className="mt-5 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">شقق مُدارة باحترافية: عقد واضح، وصيانة تُتابَع حتى تُغلق، ومحضر تسليم مصوّر يحفظ حقك.</p>
          <div className="mt-9"><SearchPanel districts={districts} /></div>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-400">
            <span>مستأجر لدينا؟</span><Link to="/tenant" className="font-semibold text-gold underline-offset-4 hover:underline">ادخل إلى بوابتك للصيانة وبيانات العقد</Link>
          </div>
        </div>
        <div className="frieze" />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
        <h2 className="mb-10 max-w-lg font-display text-2xl font-bold leading-snug text-ivory sm:text-3xl">ما الذي يميّز السكن لدينا</h2>
        <div className="grid divide-white/10 md:grid-cols-3 md:divide-x md:divide-x-reverse">
          {why.map(({ i: I, t, s }) => (
            <div key={t} className="border-t border-white/10 py-6 md:border-t-0 md:px-8 md:first:ps-0 md:last:pe-0 md:py-2">
              <I className="mb-4 h-7 w-7 text-gold" />
              <h3 className="font-display text-base font-bold text-ivory">{t}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-400">{s}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-bold text-ivory sm:text-3xl">أحدث الشقق المتاحة</h2>
          <Link to="/listings" className="shrink-0 text-sm font-semibold text-gold hover:underline">عرض الكل</Link>
        </div>
        {loading ? <Spinner /> : data && data.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.slice(0, 6).map((l) => <ListingCard key={l.id} l={l} />)}</div>
        ) : (
          <div className="rounded-3xl border border-dashed border-white/15 p-8 text-center sm:p-12">
            <p className="font-display text-lg font-bold text-ivory">لا توجد شقق معروضة هذا الأسبوع</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-400">اترك طلبك بالمواصفات التي تريدها، وسنتواصل معك عند توفّر شقة مناسبة قبل عرضها للعموم.</p>
            <a href="#request" className="pbtn mt-6">اترك طلبك</a>
          </div>
        )}
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-4">
        <h2 className="mb-10 font-display text-2xl font-bold text-ivory sm:text-3xl">كيف تستأجر معنا</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map(([t, s], n) => (
            <li key={t} className="rounded-3xl border border-white/10 p-6">
              <span className="font-display text-3xl font-extrabold text-gold/70">{n + 1}</span>
              <h3 className="mt-3 font-display text-base font-bold text-ivory">{t}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-400">{s}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="about" className="mx-auto mt-20 max-w-6xl scroll-mt-24 px-4">
        <div className="grid items-center gap-8 rounded-3xl border border-white/10 p-6 sm:p-10 md:grid-cols-[auto_1fr]">
          <img src="/logo.png" alt="شعار شركة منصور عبدالمحسن الرصيص العقارية" width="160" height="160" loading="lazy" className="mx-auto h-36 w-auto sm:h-44" />
          <div>
            <h2 className="font-display text-2xl font-bold leading-snug text-ivory sm:text-3xl">عن الشركة</h2>
            <p className="mt-4 max-w-2xl leading-8 text-slate-300"><strong className="font-bold text-ivory">{C.name}</strong> {C.about}</p>
          </div>
        </div>
      </section>

      <section id="request" className="mx-auto mt-20 grid max-w-6xl scroll-mt-24 gap-10 px-4 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="lg:pt-6">
          <h2 className="font-display text-2xl font-bold leading-snug text-ivory sm:text-3xl">أخبرنا ما تبحث عنه</h2>
          <p className="mt-4 max-w-md leading-8 text-slate-300">املأ النموذج وسيتصل بك أحد موظفينا لتأكيد موعد المعاينة أو شرح خطوات الاستئجار. لا حاجة لإنشاء حساب.</p>
          <div className="mt-8 max-w-md divide-y divide-white/10 rounded-3xl border border-white/10">
            {C.phones.map((p) => (
              <a key={p.tel} href={`tel:${p.tel}`} className="flex items-center justify-between px-5 py-4 transition hover:bg-white/5">
                <span className="flex items-center gap-3 text-sm text-slate-400"><IPhone className="h-5 w-5 text-gold" />{p.label}</span>
                <span dir="ltr" className="font-display text-lg font-bold text-ivory">{p.show}</span>
              </a>
            ))}
            <a href={`mailto:${C.email}`} className="flex items-center justify-between gap-3 px-5 py-4 transition hover:bg-white/5">
              <span className="flex items-center gap-3 text-sm text-slate-400"><IMail className="h-5 w-5 text-gold" />البريد</span>
              <span dir="ltr" className="break-all text-sm font-semibold text-ivory">{C.email}</span>
            </a>
          </div>
        </div>
        <RequestForm title="طلب معاينة أو استئجار" />
      </section>
    </>
  );
}
