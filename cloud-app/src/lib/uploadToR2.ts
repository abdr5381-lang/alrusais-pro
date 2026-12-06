// رفع الصور إلى R2 أولاً عبر الـ Worker (بدون أي مفاتيح R2 في التطبيق).
// النسخ إلى Google Drive يتم لاحقاً في الخلفية بواسطة r2-drive-sync.
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
const WORKER = import.meta.env.VITE_R2_WORKER_URL as string; // https://alrusais-r2-upload.<sub>.workers.dev

export type UploadKind = "handover" | "maintenance" | "report";
export interface UploadResult { ok: true; key: string; size: number }

/** تصغير الصورة قبل الرفع (أقصى ضلع 1600px، JPEG 0.82) لتوفير السعة والوقت */
export async function compressImage(file: File, max = 1600, q = 0.82): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: "image/jpeg", quality: q });
}

/** رفع ملف واحد مع إعادة المحاولة 3 مرات */
export async function uploadToR2(file: File, kind: UploadKind, ref: string,
  onProgress?: (pct: number) => void): Promise<UploadResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("سجّل الدخول أولاً");
  const body = await compressImage(file);
  const url = `${WORKER}/upload?kind=${kind}&ref=${encodeURIComponent(ref)}`;

  for (let attempt = 1; ; attempt++) {
    try {
      return await new Promise<UploadResult>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", url);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.setRequestHeader("Content-Type", body.type || file.type);
        xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
        xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
        xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(xhr.responseText)));
        xhr.onerror = () => reject(new Error("network"));
        xhr.send(body);
      }).then(async (r) => {
        // تسجيل الملف ليلتقطه مزامِن Google Drive ليلاً
        const res = r as UploadResult & { kind: string; contentType: string; ref: string };
        await supabase.from("media_uploads").insert({
          r2_key: res.key, kind: res.kind, ref: res.ref, content_type: res.contentType, size: res.size,
        });
        return res;
      });
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

/** رابط عرض صورة محفوظة (يمر عبر الـ Worker بنفس التوكن) */
export async function r2ObjectUrl(key: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(`${WORKER}/file/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${data.session?.access_token}` },
  });
  if (!r.ok) throw new Error("not found");
  return URL.createObjectURL(await r.blob());
}
