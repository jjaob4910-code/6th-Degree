// Phase 2 helper: copy pipeline output into public/ so the prototype can load it directly.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
const src = new URL("../../pipeline/out/", import.meta.url);
const dst = new URL("../public/data/", import.meta.url);
mkdirSync(dst, { recursive: true });
for (const f of ["people.json", "links.json", "puzzles.json"]) cpSync(new URL(f, src), new URL(f, dst));
rmSync(new URL("images", dst), { recursive: true, force: true });
const imgs = existsSync(new URL("web_images", src)) ? "web_images" : "images"; // 07_web_images.py output if present
if (existsSync(new URL(imgs, src))) cpSync(new URL(imgs, src), new URL("images", dst), { recursive: true });
console.log("copied pipeline/out -> web/public/data");
