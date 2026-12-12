import { dmy } from "../dates";
import { history, streaks } from "../storage";
import { Dialog } from "./Dialog";

export function StatsDialog({ onClose }: { onClose: () => void }) {
  const s = streaks();
  const recent = history().slice(-10).reverse();
  return (
    <Dialog title="Your record" onClose={onClose}>
      <div className="stat-row">
        <div><strong>{s.played}</strong><span>Played</span></div>
        <div><strong>{s.played ? Math.round((100 * s.solved) / s.played) : 0}%</strong><span>Solved</span></div>
        <div><strong>{s.current}</strong><span>Streak</span></div>
        <div><strong>{s.best}</strong><span>Best streak</span></div>
      </div>
      {recent.length > 0 ? (
        <ul className="history">
          {recent.map((h) => (
            <li key={h.date}><span>#{h.number} · {dmy(h.date)}</span><span>{h.solved ? `${h.steps} connections` : "Out of steps"}</span></li>
          ))}
        </ul>
      ) : <p className="muted">No games yet. Your results are kept in this browser only.</p>}
    </Dialog>
  );
}
