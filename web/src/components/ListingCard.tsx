import { Link } from "react-router-dom";
import { sar } from "../lib/format";
import type { Listing } from "../lib/types";
import { PublicImage } from "./ui";
import { IArea, IBed, IBuilding, IFloor, IPin } from "./icons";

export function Placeholder({ className = "" }: { className?: string }) {
  return (
    <div className={`relative grid place-items-center bg-deep text-gold/50 ${className}`}>
      <div className="frieze absolute inset-x-0 bottom-0 opacity-70" />
      <IBuilding className="h-12 w-12" />
    </div>
  );
}

export const Spec = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) =>
  <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-300"><span className="text-gold">{icon}</span>{children}</span>;

export default function ListingCard({ l }: { l: Listing }) {
  return (
    <Link to={`/listings/${l.id}`} className="group block overflow-hidden rounded-3xl border border-white/10 bg-panel transition hover:border-gold/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
      <div className="relative aspect-[4/3] overflow-hidden">
        {l.photos?.[0]
          ? <PublicImage k={l.photos[0]} className="h-full w-full transition duration-500 group-hover:scale-[1.03]" />
          : <Placeholder className="h-full w-full" />}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/85 to-transparent px-4 pb-3 pt-10">
          <span className="font-display text-lg font-extrabold text-white">{sar(l.annual_rent)}</span>
          <span className="ms-1.5 text-xs text-white/80">في السنة</span>
        </div>
      </div>
      <div className="p-5">
        <h3 className="font-display text-base font-bold leading-snug text-ivory">{l.title}</h3>
        <div className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-400"><IPin className="h-4 w-4" />{l.district ? `حي ${l.district}، الرياض` : "الرياض"}</div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/10 pt-4">
          {l.rooms != null && <Spec icon={<IBed className="h-4 w-4" />}>{l.rooms} غرف</Spec>}
          {l.area_m2 != null && <Spec icon={<IArea className="h-4 w-4" />}>{l.area_m2} م²</Spec>}
          {l.floor != null && <Spec icon={<IFloor className="h-4 w-4" />}>الدور {l.floor}</Spec>}
        </div>
      </div>
    </Link>
  );
}
