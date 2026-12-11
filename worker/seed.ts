// Turns pipeline/out into SQL for D1 and a shell script that uploads photos to R2.
// Usage: node seed.ts   (Node 22.6+ runs TypeScript directly)
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";

const out = new URL("../pipeline/out/", import.meta.url);
const dir = new URL("./seed/", import.meta.url);
mkdirSync(dir, { recursive: true });
const read = (f: string) => JSON.parse(readFileSync(new URL(f, out), "utf8"));
const q = (s: string | number) => (typeof s === "number" ? String(s) : `'${s.replace(/'/g, "''")}'`);

const people = read("people.json");
const links = read("links.json");
const puzzles = read("puzzles.json");
const lines = ["DELETE FROM people;", "DELETE FROM links;", "DELETE FROM puzzles;"];
for (const p of people) lines.push(`INSERT INTO people VALUES (${q(p.id)}, ${q(JSON.stringify(p))});`);
for (const l of links)
  lines.push(`INSERT INTO links VALUES (${q(l.a)}, ${q(l.b)}, ${q(l.reasonAB)}, ${q(l.reasonBA)}, ${q(l.source)});`);
for (const z of puzzles)
  lines.push(`INSERT INTO puzzles VALUES (${q(z.date)}, ${z.number}, ${q(z.start)}, ${q(z.target)}, ${z.shortest}, ${z.routes}, ${z.difficulty});`);
writeFileSync(new URL("data.sql", dir), lines.join("\n") + "\n");

const imgDir = new URL("images/", out);
const files = existsSync(imgDir) ? readdirSync(imgDir) : [];
const sh = ["#!/bin/sh", "set -e", "cd \"$(dirname \"$0\")/../../pipeline/out/images\""];
for (const f of files) sh.push(`npx wrangler r2 object put sixth-degree-images/${f} --file=${f} --content-type=image/jpeg --remote`);
writeFileSync(new URL("upload-images.sh", dir), sh.join("\n") + "\n", { mode: 0o755 });
console.log(`seed/data.sql: ${people.length} people, ${links.length} links, ${puzzles.length} puzzles`);
console.log(`seed/upload-images.sh: ${files.length} images`);
