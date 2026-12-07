import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { IClock, IClose, IMail, IMenu, IPhone, IPin } from "./icons";
import OpenNow from "./OpenNow";
import { COMPANY as C } from "../lib/company";
import "../lux.css";

const COMPANY = "شركة منصور عبدالمحسن الرصيص العقارية";
const links: [string, string, boolean?][] = [["/", "الرئيسية", true], ["/listings", "الشقق المتاحة"], ["/app/", "بوابة المستأجر"]];

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    const root = document.documentElement; root.classList.add("theme-light");
    const m = document.querySelector('meta[name="theme-color"]'); m?.setAttribute("content", "#ffffff");
    return () => { root.classList.remove("theme-light"); m?.setAttribute("content", "#070D1C"); };
  }, []);
  useEffect(() => { setOpen(false); window.scrollTo(0, loc.hash ? window.scrollY : 0); }, [loc.pathname]);
  const nav = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 text-[15px] font-medium transition ${isActive ? "bg-white/10 text-gold" : "text-slate-300 hover:text-ivory"}`;
  return (
    <div className="min-h-screen">
      <header className="lux-head sticky top-0 z-40 bg-ink/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label={COMPANY}>
            <img src="/logo.png" alt="" width="44" height="44" className="h-11 w-auto shrink-0" />
            <span className="font-display text-[13px] font-bold leading-snug text-ivory sm:text-[15px]">{COMPANY}</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="التنقل الرئيسي">
            {links.map(([to, label, end]) => to.startsWith("/app") ? <a key={to} href={to} className={nav({ isActive: false })}>{label}</a> : <NavLink key={to} to={to} end={end} className={nav}>{label}</NavLink>)}
            <a href="/#request" className="pbtn ms-3 !px-5 !py-2.5">اطلب معاينة</a>
          </nav>
          <button className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 text-ivory md:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}>
            {open ? <IClose /> : <IMenu />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-white/10 bg-ink px-4 pb-4 pt-2 md:hidden" aria-label="التنقل الرئيسي">
            {links.map(([to, label, end]) => to.startsWith("/app") ? <a key={to} href={to} className="block border-b border-white/5 py-3.5 text-base font-medium text-slate-200">{label}</a> : <NavLink key={to} to={to} end={end} className={({ isActive }) => `block border-b border-white/5 py-3.5 text-base font-medium ${isActive ? "text-gold" : "text-slate-200"}`}>{label}</NavLink>)}
            <a href="/#request" className="pbtn mt-4 w-full" onClick={() => setOpen(false)}>اطلب معاينة</a>
            <a href={`tel:${C.phones[0].tel}`} className="pbtn-line mt-3 w-full"><IPhone className="h-5 w-5" />اتصل الآن <span dir="ltr">{C.phones[0].show}</span></a>
          </nav>
        )}
      </header>
      <main><Outlet /></main>
      <footer className="mt-24 border-t border-white/10 bg-deep">
        <div className="frieze" />
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_1fr_1.2fr]">
          <div>
            <div className="flex items-center gap-3">
              <img src="/logo.png" alt="" width="48" height="48" className="h-12 w-auto" />
              <div className="font-display text-[15px] font-bold leading-snug text-ivory">{COMPANY}</div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-7 text-slate-400">إدارة وتأجير عمائر وشقق سكنية في مدينة الرياض، بعقود واضحة وصيانة موثّقة ومحاضر تسليم تحفظ حق المالك والمستأجر.</p>
          </div>
          <div>
            <div className="mb-3 font-display text-sm font-bold text-ivory">الموقع</div>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link className="hover:text-gold" to="/listings">الشقق المتاحة</Link></li>
              <li><a className="hover:text-gold" href="/#request">اطلب معاينة أو استئجار</a></li>
              <li><a className="hover:text-gold" href="/app/">بوابة المستأجر</a></li>
              <li><a className="hover:text-gold" href="/app/">دخول الموظفين</a></li>
            </ul>
          </div>
          <div>
            <div className="mb-3 font-display text-sm font-bold text-ivory">تواصل معنا</div>
            <ul className="space-y-2 text-sm text-slate-400">
              {C.phones.map((p) => <li key={p.tel}><a className="inline-flex items-center gap-2 hover:text-gold" href={`tel:${p.tel}`}><IPhone className="h-4 w-4 text-gold" /><span dir="ltr">{p.show}</span></a></li>)}
              <li><a className="inline-flex items-center gap-2 break-all hover:text-gold" href={`mailto:${C.email}`}><IMail className="h-4 w-4 shrink-0 text-gold" /><span dir="ltr">{C.email}</span></a></li>
              <li className="flex items-start gap-2 pt-1"><IPin className="mt-1 h-4 w-4 shrink-0 text-gold" /><span>{C.address}</span></li>
              <li><a className="font-semibold text-gold hover:underline" href={C.mapUrl} target="_blank" rel="noopener noreferrer">افتح الموقع على الخرائط</a></li>
              <li className="flex items-start gap-2 pt-1"><IClock className="mt-1 h-4 w-4 shrink-0 text-gold" /><span>{C.hours.weekdays}<br />{C.hours.friday}</span></li>
              <li><OpenNow /></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/5 py-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} {COMPANY}. جميع الحقوق محفوظة.</div>
      </footer>
    </div>
  );
}
