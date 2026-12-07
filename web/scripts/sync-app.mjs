// نسخ تطبيق الجوال (APK) إلى الموقع ليعمل بنفس الشكل على الكمبيوتر
import { cpSync, rmSync, existsSync } from "node:fs";
const src = new URL("../../app/src/main/assets/www", import.meta.url).pathname;
const dst = new URL("../public/app", import.meta.url).pathname;
if (!existsSync(src)) { console.log("sync-app: مصدر التطبيق غير موجود، تخطي"); process.exit(0); }
rmSync(dst, { recursive: true, force: true });
cpSync(src, dst, { recursive: true });
console.log("sync-app: تم نسخ التطبيق إلى public/app");
