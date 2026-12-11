// Phase 2 helper: copy pipeline output into public/ so the prototype can load it directly.
import { cpSync, existsSync, mkdirSync } from "node:fs";
const src = new URL("../../pipeline/out/", import.meta.url);
const dst = new URL("../public/data/", import.meta.url);
mkdirSync(dst, { recursive: true });
for (const f of ["people.json", "links.json", "puzzles.json"]) cpSync(new URL(f, src), new URL(f, dst));
if (existsSync(new URL("images", src))) cpSync(new URL("images", src), new URL("images", dst), { recursive: true });
console.log("copied pipeline/out -> web/public/data");
