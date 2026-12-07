import { useEffect, useRef } from "react";

/** شعار الشركة المجسَّم: يميل مع حركة الإصبع أو المؤشر أو إمالة الجوال، ويلمع المعدن عند الحركة. */
export default function Emblem({ className = "" }: { className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const w = wrap.current, el = inner.current;
    if (!w || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const set = (nx: number, ny: number) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--ry", `${(nx - 0.5) * 26}deg`);
        el.style.setProperty("--rx", `${(0.5 - ny) * 20}deg`);
        el.style.setProperty("--mx", `${nx * 100}%`);
        el.style.setProperty("--my", `${ny * 100}%`);
      });
    };
    const move = (e: PointerEvent) => {
      const r = w.getBoundingClientRect();
      set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    };
    const reset = () => set(0.62, 0.3);
    const tilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      set(Math.min(1, Math.max(0, 0.5 + e.gamma / 60)), Math.min(1, Math.max(0, 0.5 + (e.beta - 50) / 60)));
    };
    window.addEventListener("pointermove", move, { passive: true });
    w.addEventListener("pointerleave", reset);
    window.addEventListener("deviceorientation", tilt, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      w.removeEventListener("pointerleave", reset);
      window.removeEventListener("deviceorientation", tilt);
    };
  }, []);

  return (
    <div ref={wrap} className={`emblem relative ${className}`}>
      <div ref={inner} className="emblem-in">
        <img src="/logo.png" alt="شعار شركة منصور عبدالمحسن الرصيص العقارية" width="418" height="512" fetchPriority="high" />
        <span className="emblem-shine" aria-hidden />
        <span className="emblem-sweep" aria-hidden />
      </div>
      <span className="emblem-floor" aria-hidden />
    </div>
  );
}
