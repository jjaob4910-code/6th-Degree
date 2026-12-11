const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(d?: string) {
  if (!d) return "";
  const m = d.match(/^(\d{4})-(\d\d)(?:-(\d\d))?$/);
  if (!m) return d;
  const year = String(Number(m[1]));
  if (!m[3]) return `${MONTHS[Number(m[2]) - 1]} ${year}`;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${year}`;
}
export function origins(p: { birthplace?: string; country?: string }) {
  if (p.birthplace && p.country && p.birthplace !== p.country) return `${p.birthplace}, ${p.country}`;
  return p.birthplace ?? p.country ?? "";
}
