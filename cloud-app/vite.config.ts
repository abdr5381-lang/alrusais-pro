import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// يُنشر على GitHub Pages تحت /alrusais-pro/cloud/
export default defineConfig({ plugins: [react()], base: process.env.VITE_BASE || "/" });
