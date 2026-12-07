/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { navy: "#070D1C", ink: "rgb(var(--ink) / <alpha-value>)", deep: "rgb(var(--deep) / <alpha-value>)", panel: "rgb(var(--panel) / <alpha-value>)", ivory: "rgb(var(--ivory) / <alpha-value>)", gold: { DEFAULT: "#D4AF37", soft: "#E8CF73" }, line: "rgba(255,255,255,.09)" },
      fontFamily: { sans: ["IBM Plex Sans Arabic", "system-ui", "sans-serif"], display: ["Noto Kufi Arabic", "IBM Plex Sans Arabic", "sans-serif"] },
    },
  },
  plugins: [],
};
