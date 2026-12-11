// Packs data/images/*.jpg into a few JSON files of data URLs, for hosts that limit file counts.
import fs from "node:fs"; import path from "node:path";
const dir = path.resolve(process.argv[2] ?? "dist/data");
const N = Number(process.env.PACKS ?? 16);
const imgs = path.join(dir, "images"), out = path.join(dir, "packs");
fs.mkdirSync(out, { recursive: true });
const packs = Array.from({ length: N }, () => ({}));
const h = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % N;
for (const f of fs.readdirSync(imgs)) packs[h(f)][f] = "data:image/jpeg;base64," + fs.readFileSync(path.join(imgs, f)).toString("base64");
packs.forEach((p, i) => fs.writeFileSync(path.join(out, `p${i}.json`), JSON.stringify(p)));
fs.rmSync(imgs, { recursive: true });
console.log(`packed into ${N} files`);
