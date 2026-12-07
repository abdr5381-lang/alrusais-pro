// طابور محلي (Offline-First): أي عملية كتابة فشلت بسبب الشبكة تُحفظ في IndexedDB وتُعاد تلقائياً عند عودة الاتصال.
// الصور تُخزَّن كـ Blob داخل الطابور وتُرفع إلى R2 ثم تُسجَّل بياناتها.
import { supabase } from "./supabase";
import { uploadBlob } from "./r2";

export type Job =
  | { type: "ticket"; uid: string; unit_id: string; category: string; description: string; priority: string; photos: Blob[]; created: number }
  | { type: "viewing"; row: Record<string, unknown>; created: number };
type Stored = Job & { key?: number };

const DB = "alrusais-web", STORE = "queue";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "key", autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const q = fn(db.transaction(STORE, mode).objectStore(STORE));
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
export const queueCount = () => tx("readonly", (s) => s.count());
export const enqueue = (j: Job) => tx("readwrite", (s) => s.add(j));
const listAll = () => tx<Stored[]>("readonly", (s) => s.getAll());
const remove = (k: number) => tx("readwrite", (s) => s.delete(k));

export const isNetworkError = (e: unknown) =>
  !navigator.onLine || (e instanceof TypeError) || /network|fetch|Failed to fetch|timeout/i.test(String((e as Error)?.message ?? e));

/** تنفيذ مهمة واحدة — ترمي خطأ إن فشلت */
export async function runJob(j: Job): Promise<void> {
  if (j.type === "viewing") {
    const { error } = await supabase.from("viewing_requests").insert(j.row);
    if (error) throw new Error(error.message);
    return;
  }
  const { data: t, error } = await supabase.from("maintenance_tickets")
    .insert({ unit_id: j.unit_id, category: j.category, description: j.description, priority: j.priority }).select("id, ref_no").single();
  if (error) throw new Error(error.message);
  for (const b of j.photos) {
    const up = await uploadBlob(b, "maintenance", t.ref_no);
    await supabase.from("media_uploads").insert({ r2_key: up.key, kind: "maintenance", ref: t.ref_no, content_type: up.contentType, size: up.size });
    await supabase.from("attachments").insert({ r2_key: up.key, ticket_id: t.id });
  }
}

let flushing = false;
export async function flushQueue(onDone?: () => void): Promise<number> {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let done = 0;
  try {
    for (const j of await listAll()) {
      try { await runJob(j); await remove(j.key!); done++; }
      catch (e) {
        if (isNetworkError(e)) break;                 // نعيد المحاولة لاحقاً
        await remove(j.key!);                          // رفض من الخادم (سياسة/تحقق): لا فائدة من التكرار
      }
    }
  } finally { flushing = false; }
  if (done) onDone?.();
  return done;
}
export function startQueueWorker(onChange?: () => void) {
  const go = () => flushQueue(onChange);
  window.addEventListener("online", go);
  const t = window.setInterval(go, 30_000);
  go();
  return () => { window.removeEventListener("online", go); clearInterval(t); };
}
