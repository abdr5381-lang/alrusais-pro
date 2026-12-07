import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "./supabase";
import type { Kind, Profile } from "./types";

interface Ctx {
  loading: boolean; kind: Kind; profile: Profile | null; userId: string | null;
  isManager: boolean; refresh: () => Promise<void>; signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>({ loading: true, kind: "none", profile: null, userId: null, isManager: false, refresh: async () => {}, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, set] = useState<{ loading: boolean; kind: Kind; profile: Profile | null; userId: string | null }>({ loading: true, kind: "none", profile: null, userId: null });

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id ?? null;
    if (!uid) return set({ loading: false, kind: "none", profile: null, userId: null });
    const { data: k } = await supabase.rpc("whoami_kind");
    const kind = ((k as Kind) ?? "none");
    let profile: Profile | null = null;
    if (kind === "manager" || kind === "staff") {
      const r = await supabase.from("profiles").select("*").eq("id", uid).single();
      profile = (r.data as Profile) ?? null;
    }
    set({ loading: false, kind, profile, userId: uid });
  }, []);

  useEffect(() => {
    refresh().catch(() => set({ loading: false, kind: "none", profile: null, userId: null }));
    const { data } = supabase.auth.onAuthStateChange((ev) => { if (ev !== "TOKEN_REFRESHED") setTimeout(() => refresh().catch(() => {}), 0); });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  return (
    <AuthCtx.Provider value={{ ...state, isManager: state.kind === "manager", refresh, signOut: async () => { await supabase.auth.signOut(); } }}>
      {children}
    </AuthCtx.Provider>
  );
}
