// طبقة البيانات — كل استعلامات Supabase في مكان واحد
import { supabase } from "./uploadToR2";
import type { Attachment, Building, DashboardStats, Handover, HandoverItem, Profile, Ticket, TicketStatus, Unit, UnitStatus } from "./types";

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export const api = {
  // الحساب
  async me(): Promise<Profile | null> {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    return ok(await supabase.from("profiles").select("*").eq("id", u.user.id).single());
  },
  signIn: (email: string, password: string) => supabase.auth.signInWithPassword({ email, password }),
  signOut: () => supabase.auth.signOut(),

  stats: async (): Promise<DashboardStats> => ok(await supabase.from("dashboard_stats").select("*").single()),

  // العمائر والشقق
  buildings: async (): Promise<Building[]> =>
    ok(await supabase.from("buildings").select("*").is("deleted_at", null).order("name")),
  async units(opts: { buildingId?: string; status?: UnitStatus; q?: string } = {}): Promise<Unit[]> {
    let q = supabase.from("units").select("*, buildings(name)").is("deleted_at", null).order("unit_no");
    if (opts.buildingId) q = q.eq("building_id", opts.buildingId);
    if (opts.status) q = q.eq("status", opts.status);
    if (opts.q) q = q.ilike("unit_no", `%${opts.q}%`);
    return ok(await q.limit(1000));
  },
  saveUnit: async (u: Partial<Unit>) =>
    ok(await supabase.from("units").upsert({ ...u, buildings: undefined, updated_at: new Date().toISOString() }).select().single()),

  // محاضر التسليم والجرد
  handovers: async (unitId?: string): Promise<Handover[]> => {
    let q = supabase.from("handovers").select("*, units(unit_no, buildings(name))").order("created_at", { ascending: false }).limit(200);
    if (unitId) q = q.eq("unit_id", unitId);
    return ok(await q);
  },
  handover: async (id: string): Promise<Handover> =>
    ok(await supabase.from("handovers").select("*, handover_items(*), units(unit_no, buildings(name))").eq("id", id).single()),
  async createHandover(h: Omit<Handover, "id" | "ref_no" | "created_at" | "locked_at">, items: HandoverItem[]): Promise<Handover> {
    const { handover_items: _i, units: _u, ...row } = h;
    const created: Handover = ok(await supabase.from("handovers").insert(row).select().single());
    if (items.length)
      ok(await supabase.from("handover_items").insert(items.map(({ id: _id, ...it }) => ({ ...it, handover_id: created.id }))));
    return created;
  },
  lockHandover: async (id: string) =>
    ok(await supabase.from("handovers").update({ locked_at: new Date().toISOString() }).eq("id", id).select().single()),

  // الصيانة
  async tickets(status?: TicketStatus): Promise<Ticket[]> {
    let q = supabase.from("maintenance_tickets").select("*, units(unit_no, buildings(name))").order("created_at", { ascending: false }).limit(300);
    if (status) q = q.eq("status", status);
    return ok(await q);
  },
  createTicket: async (t: Pick<Ticket, "unit_id" | "category" | "description" | "priority" | "charge_tenant">): Promise<Ticket> =>
    ok(await supabase.from("maintenance_tickets").insert(t).select().single()),
  async setTicketStatus(id: string, status: TicketStatus, note?: string, cost?: number) {
    const patch: Partial<Ticket> = { status };
    if (status === "done" || status === "cancelled") patch.closed_at = new Date().toISOString();
    if (cost != null) patch.cost = cost;
    ok(await supabase.from("maintenance_tickets").update(patch).eq("id", id));
    ok(await supabase.from("ticket_events").insert({ ticket_id: id, status, note }));
  },

  // المرفقات (الملف في R2 — المرجع هنا)
  attach: async (r2_key: string, link: { handover_id?: string; ticket_id?: string; unit_id?: string }, caption?: string) =>
    ok(await supabase.from("attachments").insert({ r2_key, caption, ...link })),
  attachments: async (link: { handover_id?: string; ticket_id?: string }): Promise<Attachment[]> => {
    const [k, v] = Object.entries(link)[0];
    return ok(await supabase.from("attachments").select("*").eq(k, v).order("created_at"));
  },
};
