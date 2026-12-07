import type { ReactNode } from "react";
const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const mk = (d: ReactNode) => ({ className = "" }: { className?: string }) => <svg {...base} className={className}>{d}</svg>;
export const IBed = mk(<><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.6" /></>);
export const IArea = mk(<><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>);
export const IFloor = mk(<><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /></>);
export const IPin = mk(<><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21Z" /><circle cx="12" cy="9.500" r="2.500" /></>);
export const IBuilding = mk(<><path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3" /></>);
export const IWrench = mk(<path d="M14.500 6.500a4 4 0 0 0 4.800 5.300L21 13.500 13.500 21 3 10.500 10.500 3l1.700 1.700a4 4 0 0 0 2.300 1.800Z" />);
export const IDoc = mk(<><path d="M7 3h8l4 4v14H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></>);
export const IShield = mk(<><path d="M12 3 5 6v6c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>);
export const ICheck = mk(<path d="m5 12.500 4.500 4.500L19 7.500" />);
export const IArrow = mk(<path d="M19 12H5m6-6-6 6 6 6" />);
export const IChev = ({ dir = "l", className = "" }: { dir?: "l" | "r"; className?: string }) =>
  <svg {...base} className={className}><path d={dir === "l" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} /></svg>;
export const IMenu = mk(<path d="M4 7h16M4 12h16M4 17h16" />);
export const IClose = mk(<path d="M6 6l12 12M18 6 6 18" />);
export const IShare = mk(<><circle cx="6" cy="12" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="18" cy="18" r="2.500" /><path d="m8.200 10.800 7.600-3.600M8.200 13.200l7.600 3.600" /></>);
export const ISearch = mk(<><circle cx="11" cy="11" r="6.500" /><path d="m20 20-4-4" /></>);
