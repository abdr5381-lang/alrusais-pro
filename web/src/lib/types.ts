export type Kind = "manager" | "staff" | "tenant" | "none";
export type Role = "gm" | "property_director" | "supervisor" | "technician" | "collector" | "viewer";
export type UnitStatus = "vacant" | "rented" | "maintenance" | "reserved";
export type TicketStatus = "new" | "assigned" | "in_progress" | "waiting_parts" | "done" | "cancelled";
export type TicketPriority = "low" | "normal" | "urgent";

export interface Profile { id: string; full_name: string; phone?: string; role: Role; active: boolean }
export interface Listing {
  id: string; title: string; district: string | null; kind: string; floor: number | null; rooms: number | null;
  area_m2: number | null; annual_rent: number | null; description: string | null; photos: string[]; updated_at: string;
}
export interface Unit {
  id: string; building_id: string; unit_no: string; kind: string; floor: number | null; rooms: number | null;
  area_m2: number | null; status: UnitStatus; annual_rent: number | null; listed: boolean;
  listing_title: string | null; listing_description: string | null; listing_photos: string[];
  buildings?: { name: string; district: string | null };
}
export interface Ticket {
  id: string; ref_no: string; unit_id: string; category: string; description: string; priority: TicketPriority;
  status: TicketStatus; assigned_to: string | null; cost: number | null; charge_tenant: boolean; created_at: string;
  closed_at: string | null; units?: { unit_no: string; buildings?: { name: string } };
}
export interface TicketEvent { id: number; ticket_id: string; status: TicketStatus | null; note: string | null; at: string; visible_to_tenant: boolean }
export interface Attachment { id: number; r2_key: string; ticket_id: string | null; handover_id: string | null; caption: string | null }
export interface ViewingRequest {
  id: string; ref_no: string; unit_id: string | null; kind: "rent" | "viewing"; full_name: string; phone: string; email: string | null;
  preferred_date: string | null; message: string | null; status: "new" | "contacted" | "scheduled" | "done" | "rejected";
  assigned_to: string | null; staff_notes: string | null; created_at: string;
}
export interface HandoverRow {
  id: string; ref_no: string; unit_id: string; type: "move_in" | "move_out" | "inventory"; tenant_name: string | null;
  electricity_reading: number | null; water_reading: number | null; keys_count: number | null; notes: string | null;
  signed_by_tenant: boolean; created_at: string; locked_at: string | null;
  units?: { unit_no: string; buildings?: { name: string } };
  handover_items?: { id: number; room: string; item: string; qty: number; condition: "good" | "fair" | "damaged" | "missing"; note: string | null }[];
}
export interface TenantOverview { tenant_id: string; full_name: string; unit_id: string; unit_no: string; kind: string; floor: number | null; rooms: number | null; building: string; district: string | null }

export const AR = {
  unit: { vacant: "شاغرة", rented: "مؤجرة", maintenance: "تحت الصيانة", reserved: "محجوزة" } as Record<UnitStatus, string>,
  ticket: { new: "جديد", assigned: "مُسند", in_progress: "قيد التنفيذ", waiting_parts: "بانتظار قطع", done: "مكتمل", cancelled: "ملغي" } as Record<TicketStatus, string>,
  priority: { low: "منخفضة", normal: "عادية", urgent: "عاجلة" } as Record<TicketPriority, string>,
  handover: { move_in: "تسليم (دخول)", move_out: "استلام (خروج)", inventory: "جرد" } as Record<string, string>,
  cond: { good: "سليم", fair: "مقبول", damaged: "تالف", missing: "مفقود" } as Record<string, string>,
  req: { new: "جديد", contacted: "تم التواصل", scheduled: "موعد معاينة", done: "منتهي", rejected: "مرفوض" } as Record<string, string>,
  role: { gm: "المدير العام", property_director: "مدير الأملاك", supervisor: "مشرف", technician: "فني", collector: "محصّل", viewer: "مطّلع" } as Record<Role, string>,
};
export const CATEGORIES = ["كهرباء", "سباكة", "تكييف", "أبواب ونوافذ", "دهان", "نظافة", "أخرى"];
