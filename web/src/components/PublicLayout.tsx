import { Link, NavLink, Outlet } from "react-router-dom";

export default function PublicLayout() {
  const nav = "whitespace-nowrap px-2 py-1.5 text-xs font-bold text-slate-300 hover:text-gold sm:px-3 sm:text-sm";
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold font-extrabold text-ink">ر</span>
            <span className="text-sm font-extrabold leading-tight text-gold sm:text-base">الرصيص العقارية</span>
          </Link>
          <nav className="flex items-center">
            <NavLink to="/" end className={nav}>الرئيسية</NavLink>
            <NavLink to="/listings" className={nav}>الشقق المتاحة</NavLink>
            <NavLink to="/tenant" className={nav}>بوابة المستأجر</NavLink>
          </nav>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="mt-16 border-t border-line py-8 text-center text-sm text-slate-500">
        <div className="mb-1 font-bold text-slate-300">شركة منصور عبدالمحسن الرصيص العقارية</div>
        <div>الرياض — المملكة العربية السعودية</div>
        <Link to="/admin" className="mt-3 inline-block text-xs text-slate-600 hover:text-gold">دخول الموظفين</Link>
      </footer>
    </div>
  );
}
