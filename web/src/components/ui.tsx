import { useEffect, useState, type ReactNode } from "react";
import { compress, privateImg, publicImg } from "../lib/r2";

export const Spinner = () => <div className="py-10 text-center text-slate-400">جارٍ التحميل…</div>;
export const ErrorBox = ({ msg }: { msg: string }) => <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{msg}</div>;
export const Empty = ({ children }: { children: ReactNode }) => <div className="py-10 text-center text-slate-500">{children}</div>;

const tone: Record<string, string> = {
  green: "border-emerald-500/40 text-emerald-300", gold: "border-gold/50 text-gold", red: "border-red-500/40 text-red-300",
  blue: "border-sky-500/40 text-sky-300", gray: "border-line text-slate-400",
};
export const Badge = ({ t = "gray", children }: { t?: keyof typeof tone; children: ReactNode }) =>
  <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${tone[t]}`}>{children}</span>;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="mb-3"><label>{label}</label>{children}</div>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-line bg-ink p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-extrabold text-gold">{title}</h3>
          <button onClick={onClose} className="text-2xl text-slate-400" aria-label="إغلاق">✕</button></div>
        {children}
      </div>
    </div>
  );
}

/** صورة عامة (إعلان) */
export const PublicImage = ({ k, className = "" }: { k: string; className?: string }) =>
  <img src={publicImg(k)} loading="lazy" alt="" className={`object-cover ${className}`} />;

/** صورة خاصة تُجلب بالتوكن */
export function PrivateImage({ k, className = "" }: { k: string; className?: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => { let u: string | undefined; privateImg(k).then((x) => { u = x; setSrc(x); }).catch(() => setSrc("")); return () => { if (u) URL.revokeObjectURL(u); }; }, [k]);
  if (src === undefined) return <div className={`animate-pulse bg-panel ${className}`} />;
  if (!src) return <div className={`grid place-items-center bg-panel text-xs text-slate-500 ${className}`}>تعذّر العرض</div>;
  return <img src={src} alt="" className={`object-cover ${className}`} />;
}

/** اختيار صور (كاميرا/معرض) مع معاينة — يُرجع Blob مضغوطة */
export function PhotoPicker({ value, onChange, max = 6 }: { value: Blob[]; onChange: (b: Blob[]) => void; max?: number }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => { const u = value.map((b) => URL.createObjectURL(b)); setUrls(u); return () => u.forEach(URL.revokeObjectURL); }, [value]);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {urls.map((u, i) => (
          <div key={u} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line">
            <img src={u} className="h-full w-full object-cover" alt="" />
            <button type="button" className="absolute left-0 top-0 bg-black/70 px-1.5 text-sm" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        {value.length < max && (
          <label className="m-0 grid h-20 w-20 cursor-pointer place-items-center rounded-xl border border-dashed border-gold/60 text-center text-xs text-gold">
            + صورة
            <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
              const files = [...(e.target.files ?? [])].slice(0, max - value.length);
              const out = await Promise.all(files.map((f) => compress(f)));
              onChange([...value, ...out]); e.target.value = "";
            }} />
          </label>
        )}
      </div>
    </div>
  );
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true; set((s) => ({ ...s, loading: true }));
    fn().then((data) => live && set({ data, loading: false })).catch((e) => live && set({ error: String(e.message ?? e), loading: false }));
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
