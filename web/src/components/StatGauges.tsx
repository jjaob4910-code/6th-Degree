import { history } from "../storage";
import type { Stats } from "../../../shared/game";

function Gauge({ frac, value, label, color }: { frac: number; value: string; label: string; color: string }) {
  const p = Math.max(0, Math.min(1, frac));
  const x = 18 - 15 * Math.cos(Math.PI * p), y = 18 - 15 * Math.sin(Math.PI * p);
  return (
    <div className="gauge-cell">
      <svg viewBox="0 0 36 22" className="gauge" aria-hidden="true">
        <path d="M3 18 A15 15 0 0 1 33 18" className="gauge-bg" />
        {p > 0 && <path d={`M3 18 A15 15 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`} style={{ stroke: color }} className="gauge-fg" />}
        <text x="18" y="18" textAnchor="middle">{value}</text>
      </svg>
      <span>{label}</span>
    </div>
  );
}

/** Seven arcs for the last seven days, ending today: solved, failed or not played. */
function WeekRing({ streak }: { streak: number }) {
  const all = history();
  const h = new Map(all.map((e) => [e.date, e]));
  const today = all.at(-1)?.date ?? new Date().toISOString().slice(0, 10);
  const t = Date.parse(today + "T00:00:00Z");
  const seg = 2 * Math.PI / 7, gap = 0.14;
  const arcs = Array.from({ length: 7 }, (_, k) => {
    const d = new Date(t - (6 - k) * 86400000).toISOString().slice(0, 10);
    const e = h.get(d);
    const a0 = k * seg + gap / 2, a1 = (k + 1) * seg - gap / 2;
    const pt = (a: number) => `${(18 + 15 * Math.sin(a)).toFixed(2)} ${(18 - 15 * Math.cos(a)).toFixed(2)}`;
    const cls = e ? (e.solved ? "day-solved" : "day-failed") : "day-none";
    return <path key={d} d={`M${pt(a0)} A15 15 0 0 1 ${pt(a1)}`} className={cls} />;
  });
  return (
    <div className="gauge-cell">
      <svg viewBox="0 0 36 36" className="week-ring" aria-hidden="true">{arcs}<text x="18" y="18" textAnchor="middle" dominantBaseline="central">{streak}</text></svg>
      <span>Day streak</span>
    </div>
  );
}

export function StatGauges({ stats, streak }: { stats: Stats; streak: number }) {
  const avg = stats.avgSteps;
  return (
    <div className="stat-row gauges" role="group"
      aria-label={`${Math.round(stats.solvedPct)}% solved, average ${avg == null ? "not yet known" : avg.toFixed(1) + " steps"}, streak ${streak} days`}>
      <Gauge frac={stats.solvedPct / 100} value={`${Math.round(stats.solvedPct)}%`} label="Solved" color="var(--ink)" />
      <Gauge frac={avg == null ? 0 : avg / 6} value={avg == null ? "-" : avg.toFixed(1)} label="Avg steps" color="var(--red)" />
      <WeekRing streak={streak} />
    </div>
  );
}
