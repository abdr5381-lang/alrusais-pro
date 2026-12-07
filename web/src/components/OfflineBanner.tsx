import { useEffect, useState } from "react";
import { flushQueue, queueCount, startQueueWorker } from "../lib/offlineQueue";

export default function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  useEffect(() => {
    const upd = () => queueCount().then(setPending).catch(() => {});
    const on = () => { setOnline(true); void flushQueue(upd); }, off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    const stop = startQueueWorker(upd);
    const t = setInterval(upd, 5000); upd();
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); stop(); clearInterval(t); };
  }, []);
  if (online && !pending) return null;
  return (
    <div className="sticky top-0 z-[70] bg-amber-500/95 px-3 py-1.5 text-center text-sm font-bold text-ink">
      {!online ? "لا يوجد اتصال — ما تُدخله يُحفظ على جهازك ويُرسل تلقائياً عند عودة الشبكة" : `جارٍ إرسال ${pending} عملية محفوظة…`}
      {!online && pending > 0 && ` (محفوظ: ${pending})`}
    </div>
  );
}
