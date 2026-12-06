import type { CSSProperties, ReactNode } from "react";

export const C = { bg: "#070D1C", card: "#0F1930", gold: "#D4AF37", text: "#E2E8F0", muted: "#94A3B8", line: "rgba(255,255,255,.08)" };

export const card: CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 14, marginBottom: 12 };
export const input: CSSProperties = { width: "100%", height: 44, borderRadius: 12, border: `1px solid ${C.line}`, background: "#0B1326",
  color: C.text, padding: "0 12px", fontSize: 15, boxSizing: "border-box", marginBottom: 10, fontFamily: "inherit" };

export function Btn({ children, onClick, ghost, disabled, type = "button" }:
  { children: ReactNode; onClick?: () => void; ghost?: boolean; disabled?: boolean; type?: "button" | "submit" }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{
      height: 44, borderRadius: 12, padding: "0 16px", fontWeight: 700, fontSize: 15, fontFamily: "inherit",
      border: ghost ? `1px solid ${C.gold}` : "none", background: ghost ? "transparent" : C.gold,
      color: ghost ? C.gold : C.bg, opacity: disabled ? 0.5 : 1, cursor: disabled ? "wait" : "pointer", width: "100%", marginTop: 6,
    }}>{children}</button>
  );
}

export function Pills<T extends string>({ value, options, onChange }:
  { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "4px 0 10px" }}>
      {options.map(([k, label]) => (
        <button key={k} onClick={() => onChange(k)} style={{
          height: 38, padding: "0 14px", borderRadius: 19, whiteSpace: "nowrap", fontFamily: "inherit", fontWeight: 600,
          border: `1px solid ${k === value ? C.gold : C.line}`, background: k === value ? C.gold : "transparent",
          color: k === value ? C.bg : C.text,
        }}>{label}</button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label style={{ display: "block", fontSize: 13, color: C.muted }}>{label}{children}</label>;
}

export function Badge({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "red" | "green" | "grey" }) {
  const bg = { gold: "#3a3110", red: "#4a1515", green: "#123d24", grey: "#1e293b" }[tone];
  const fg = { gold: C.gold, red: "#fca5a5", green: "#86efac", grey: C.muted }[tone];
  return <span style={{ background: bg, color: fg, borderRadius: 8, padding: "2px 8px", fontSize: 12, fontWeight: 600 }}>{children}</span>;
}
