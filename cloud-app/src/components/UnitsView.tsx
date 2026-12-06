import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { AR, type Building, type Unit, type UnitStatus } from "../lib/types";
import { Badge, C, card, input, Pills } from "./ui";

const TONE: Record<UnitStatus, "green" | "gold" | "red" | "grey"> = { rented: "green", vacant: "gold", maintenance: "red", reserved: "grey" };

export default function UnitsView({ onPick }: { onPick: (u: Unit) => void }) {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [bId, setBId] = useState("");
  const [status, setStatus] = useState<UnitStatus | "all">("all");
  const [q, setQ] = useState("");
  const [units, setUnits] = useState<Unit[]>([]);

  useEffect(() => { api.buildings().then(setBuildings); }, []);
  useEffect(() => {
    const t = setTimeout(() => api.units({ buildingId: bId || undefined, status: status === "all" ? undefined : status, q }).then(setUnits), 250);
    return () => clearTimeout(t);
  }, [bId, status, q]);

  return (
    <div>
      <select style={input} value={bId} onChange={(e) => setBId(e.target.value)}>
        <option value="">كل العمائر ({buildings.length})</option>
        {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <input style={input} placeholder="بحث برقم الوحدة…" value={q} onChange={(e) => setQ(e.target.value)} />
      <Pills value={status} onChange={setStatus}
        options={[["all", "الكل"], ["rented", "مؤجرة"], ["vacant", "شاغرة"], ["maintenance", "صيانة"], ["reserved", "محجوزة"]]} />
      <div style={{ color: C.muted, fontSize: 13, marginBottom: 8 }}>{units.length} وحدة</div>
      {units.map((u) => (
        <div key={u.id} style={{ ...card, cursor: "pointer" }} onClick={() => onPick(u)}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{u.buildings?.name} — {u.unit_no}</b>
            <Badge tone={TONE[u.status]}>{AR.unitStatus[u.status]}</Badge>
          </div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 6 }}>
            {u.kind}{u.rooms ? ` • ${u.rooms} غرف` : ""}{u.area_m2 ? ` • ${u.area_m2} م²` : ""}
            {u.annual_rent ? ` • ${u.annual_rent.toLocaleString("ar-SA")} ر.س/سنة` : ""}
          </div>
        </div>
      ))}
    </div>
  );
}
