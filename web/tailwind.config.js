/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ink: "#070D1C", deep: "#0A1226", ivory: "#F4ECD8", panel: "#0F1930", gold: { DEFAULT: "#D4AF37", soft: "#E8CF73" }, line: "rgba(255,255,255,.09)" },
      fontFamily: { sans: ["IBM Plex Sans Arabic", "system-ui", "sans-serif"], display: ["Noto Kufi Arabic", "IBM Plex Sans Arabic", "sans-serif"] },
    },
  },
  plugins: [],
};
