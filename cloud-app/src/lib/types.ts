export type Role = "gm" | "property_director" | "supervisor" | "technician" | "collector" | "viewer";
export type UnitStatus = "vacant" | "rented" | "maintenance" | "reserved";
export type HandoverType = "move_in" | "move_out" | "inventory";
export type ItemCondition = "good" | "fair" | "damaged" | "missing";
export type TicketStatus = "new" | "assigned" | "in_progress" | "waiting_parts" | "done" | "cancelled";
export type TicketPriority = "low" | "normal" | "urgent";

export interface Profile { id: string; full_name: string; phone?: string; role: Role; active: boolean }
export interface Building { id: string; name: string; district?: string; lat?: number; lng?: number; notes?: string }
export interface Unit {
  id: string; building_id: string; unit_no: string; kind: string; floor?: number; rooms?: number;
  area_m2?: number; electricity_meter?: string; water_meter?: string; status: UnitStatus; annual_rent?: number;
  buildings?: Pick<Building, "name">;
}
export interface HandoverItem { id?: number; room: string; item: string; qty: number; condition: ItemCondition; note?: string }
export interface Handover {
  id: string; ref_no: string; unit_id: string; type: HandoverType; tenant_name?: string; tenant_phone?: string;
  electricity_reading?: number; water_reading?: number; keys_count: number; notes?: string;
  signed_by_tenant: boolean; created_at: string; locked_at?: string | null;
  handover_items?: HandoverItem[]; units?: Pick<Unit, "unit_no"> & { buildings?: Pick<Building, "name"> };
}
export interface Ticket {
  id: string; ref_no: string; unit_id: string; category: string; description: string;
  priority: TicketPriority; status: TicketStatus; assigned_to?: string | null; cost?: number | null;
  charge_tenant: boolean; created_at: string; closed_at?: string | null;
  units?: Pick<Unit, "unit_no"> & { buildings?: Pick<Building, "name"> };
}
export interface Attachment { id: number; r2_key: string; caption?: string; created_at: string }
export interface DashboardStats {
  units_total: number; units_rented: number; units_vacant: number;
  tickets_open: number; tickets_urgent: number; handovers_30d: number;
}

export const AR = {
  unitStatus: { vacant: "شاغرة", rented: "مؤجرة", maintenance: "صيانة", reserved: "محجوزة" } as Record<UnitStatus, string>,
  handover: { move_in: "تسليم للمستأجر", move_out: "استلام من المستأجر", inventory: "جرد دوري" } as Record<HandoverType, string>,
  condition: { good: "سليم", fair: "مقبول", damaged: "تالف", missing: "مفقود" } as Record<ItemCondition, string>,
  ticket: { new: "جديد", assigned: "مُسند", in_progress: "قيد التنفيذ", waiting_parts: "بانتظار قطع", done: "مكتمل", cancelled: "ملغي" } as Record<TicketStatus, string>,
  priority: { low: "منخفضة", normal: "عادية", urgent: "عاجلة" } as Record<TicketPriority, string>,
};
export const CATEGORIES = ["سباكة", "كهرباء", "تكييف", "نجارة", "دهان", "أجهزة", "أخرى"];
export const DEFAULT_ITEMS: HandoverItem[] = [
  ["صالة", "مكيف"], ["صالة", "إنارة"], ["صالة", "باب"], ["مطبخ", "خزائن"], ["مطبخ", "مغسلة وخلاط"],
  ["دورة مياه", "سخان"], ["دورة مياه", "أطقم صحية"], ["غرفة 1", "مكيف"], ["غرفة 1", "باب ومقبض"], ["عام", "عداد كهرباء"],
].map(([room, item]) => ({ room, item, qty: 1, condition: "good" as ItemCondition }));
