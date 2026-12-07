import { supabase, WORKER } from "./supabase";

export type UploadKind = "maintenance" | "handover" | "listing";
export interface UploadResult { key: string; size: number; contentType: string }

/** تصغير الصورة (أقصى ضلع 1600px، JPEG 0.82) */
export async function compress(file: Blob, max = 1600, q = 0.82): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("compress"))), "image/jpeg", q));
  } catch { return file; }
}

export async function uploadBlob(file: Blob, kind: UploadKind, ref: string): Promise<UploadResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("سجّل الدخول أولاً");
  const body = await compress(file);
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(`${WORKER}/upload?kind=${kind}&ref=${encodeURIComponent(ref)}`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": body.type || "image/jpeg" }, body,
      });
      if (!r.ok) throw new Error(r.status >= 400 && r.status < 500 ? `رفض الخادم (${r.status})` : "network");
      const j = await r.json();
      return { key: j.key, size: j.size, contentType: j.contentType };
    } catch (e) {
      if (attempt >= 3 || (e as Error).message.startsWith("رفض")) throw e;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

/** صور الإعلانات العامة — بدون تسجيل دخول */
export const publicImg = (key: string) => `${WORKER}/public/${key.split("/").map(encodeURIComponent).join("/")}`;

/** صور خاصة (بلاغات/محاضر): تُجلب بالتوكن وتُعرض كـ blob */
export async function privateImg(key: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(`${WORKER}/file/${key.split("/").map(encodeURIComponent).join("/")}`, { headers: { Authorization: `Bearer ${data.session?.access_token}` } });
  if (!r.ok) throw new Error("not found");
  return URL.createObjectURL(await r.blob());
}
