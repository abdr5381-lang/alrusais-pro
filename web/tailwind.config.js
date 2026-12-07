/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ink: "#070D1C", panel: "#0F1930", gold: { DEFAULT: "#D4AF37", soft: "#E8CF73" }, line: "rgba(255,255,255,.09)" },
      fontFamily: { sans: ["Tajawal", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
