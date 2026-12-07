import { useEffect } from "react";
const BASE = "شركة منصور عبدالمحسن الرصيص العقارية";
export function useTitle(t?: string) {
  useEffect(() => { document.title = t ? `${t} | ${BASE}` : `شقق ومعارض للإيجار في الرياض | ${BASE}`; }, [t]);
}
