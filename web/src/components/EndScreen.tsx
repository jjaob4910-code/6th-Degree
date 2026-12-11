import { useEffect, useState } from "react";
import { shareText, type FinishResult } from "../../../shared/game";
import { ShareIcon } from "../icons";
import { streaks } from "../storage";

function useCountdown() {
  const calc = () => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const s = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  };
  const [t, setT] = useState(calc);
  useEffect(() => { const i = setInterval(() => setT(calc()), 1000); return () => clearInterval(i); }, []);
  return t;
}

export function EndScreen({ number, result, onReview, onAnother, practice }: {
  number: number; result: FinishResult; onReview?: () => void; onAnother?: () => void; practice?: boolean;
}) {
  const countdown = useCountdown();
  const [copied, setCopied] = useState(false);
  const text = shareText(number, result.solved, result.steps, result.shortest);
  const s = streaks();
  async function share() {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* user cancelled */ }
  }
  return (
    <section className="end" aria-live="polite">
      <h1>{result.solved ? `Solved in ${result.steps} connection${result.steps === 1 ? "" : "s"}` : "Out of steps"}</h1>
      <p className="end-sub">Shortest route: {result.shortest} connections</p>
      {!result.solved && result.shortestRoute.length > 0 && (
        <div className="reveal">
          <h2 className="section-h">One shortest route</h2>
          <ol className="trail-static">{result.shortestRoute.map((id) => <li key={id}>{result.routeNames[id]}</li>)}</ol>
        </div>
      )}
      <div className="stat-row">
        <div><strong>{result.stats.players}</strong><span>Players today</span></div>
        <div><strong>{Math.round(result.stats.solvedPct)}%</strong><span>Solved</span></div>
        <div><strong>{result.stats.avgSteps == null ? "-" : result.stats.avgSteps.toFixed(1)}</strong><span>Avg steps</span></div>
        <div><strong>{s.current}</strong><span>Your streak</span></div>
      </div>
      <pre className="share-preview">{text}</pre>
      <div className="end-actions">
        <button className="btn primary" onClick={share}><ShareIcon size={18} /> {copied ? "Copied" : "Share result"}</button>
        {onReview && <button className="btn" onClick={onReview}>See my route</button>}
        {onAnother && <button className="btn" onClick={onAnother}>Play another puzzle</button>}
      </div>
      {practice
        ? <p className="countdown">Test mode: this game is not counted in your streak.</p>
        : <p className="countdown">Next puzzle in <time>{countdown}</time></p>}
    </section>
  );
}
