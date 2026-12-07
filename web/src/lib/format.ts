export const sar = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 0 }).format(n) + " ر.س");
export const dt = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("ar-SA", { dateStyle: "medium", timeStyle: "short" }) : "—");
export const d = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("ar-SA", { dateStyle: "medium" }) : "—");
/** يحوّل الأرقام العربية ويصلح صيغة الجوال السعودي إلى 05XXXXXXXX */
export function normPhone(v: string): string {
  let n = v.replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[^\d+]/g, "");
  if (n.startsWith("+966")) n = "0" + n.slice(4);
  else if (n.startsWith("00966")) n = "0" + n.slice(5);
  else if (n.startsWith("966")) n = "0" + n.slice(3);
  else if (/^5\d{8}$/.test(n)) n = "0" + n;
  return n;
}
export const isPhone = (v: string) => /^05\d{8}$/.test(v);
