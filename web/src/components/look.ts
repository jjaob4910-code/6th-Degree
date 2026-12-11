// Visual helpers: per-person colour, year parsing and "how close might this be" clues.
import type { Card, Person } from "../../../shared/game";

export const HUES = ["#e8743b", "#3c9a50", "#b8982c", "#9488e0", "#a3785a", "#4a7be0", "#d65f7a", "#2f8f8a"];
export function hueFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

export function yearOf(d?: string): number | null {
  if (!d) return null;
  const m = d.match(/(\d{1,4})/);
  if (!m) return null;
  const y = Number(m[1]);
  return /BC/.test(d) ? -y : y;
}
export const fmtYear = (y: number) => (y < 0 ? `${-y} BC` : String(y));

export function lifespan(p: { born: string; died?: string }) {
  const b = yearOf(p.born), d = yearOf(p.died);
  if (b == null) return "";
  return d != null ? `${fmtYear(b)} to ${fmtYear(d)}` : `born ${fmtYear(b)}`;
}

const firstName = (n: string) => n.split(" ")[0];

/** Fair clues: era and place only. They never reveal the graph distance. */
export function clues(c: Card, target: Person): { label: string; text: string; strong: boolean }[] {
  const out: { label: string; text: string; strong: boolean }[] = [];
  const now = new Date().getFullYear();
  const cb = yearOf(c.born), tb = yearOf(target.born);
  const cd = yearOf(c.died) ?? now, td = yearOf(target.died) ?? now;
  const t = firstName(target.name);
  if (cb != null && tb != null) {
    const gap = Math.abs(cb - tb);
    const overlap = Math.min(cd, td) - Math.max(cb, tb);
    if (overlap > 0) out.push({ label: "Era", text: `Alive at the same time as ${t}`, strong: true });
    else if (gap < 15) out.push({ label: "Era", text: `Born within ${gap} years of ${t}`, strong: true });
    else out.push({ label: "Era", text: `Born ${gap.toLocaleString()} years ${cb < tb ? "before" : "after"} ${t}`, strong: gap < 120 });
  }
  if (c.country && target.country) {
    const same = c.country === target.country;
    out.push({ label: "Place", text: same ? `Also from ${c.country}` : `From ${c.country}`, strong: same });
  } else if (c.country) out.push({ label: "Place", text: `From ${c.country}`, strong: false });
  return out;
}
