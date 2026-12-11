import { useEffect, useState } from "react";
import { shareText, type FinishResult, type Person } from "../../../shared/game";
import { drawCard } from "../share/card";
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

export function EndScreen({ number, result, onReview, onAnother, practice, start, target, path }: {
  number: number; result: FinishResult; onReview?: () => void; onAnother?: () => void; practice?: boolean;
  start: Person; target: Person; path: string[];
}) {
  const countdown = useCountdown();
  const [copied, setCopied] = useState(false);
  const text = shareText(number, result.solved, result.steps, result.shortest);
  const s = streaks();
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [cardErr, setCardErr] = useState(false);
  useEffect(() => {
    let url = "";
    drawCard({ number, start, target, result, path, practice })
      .then((blob) => { url = URL.createObjectURL(blob); setCard({ blob, url }); })
      .catch(() => setCardErr(true));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [number, start, target, result, path, practice]);
  const fileName = `sixth-degree-${number}.png`;
  const file = card ? new File([card.blob], fileName, { type: "image/png" }) : null;
  const canShareFile = !!file && !!navigator.canShare?.({ files: [file] });
  async function shareCard() {
    try {
      if (file && canShareFile) await navigator.share({ files: [file], text });
      else if (navigator.share) await navigator.share({ text });
      else await copy();
    } catch { /* user cancelled */ }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* blocked */ }
  }
  const enc = encodeURIComponent(text);
  const links = [
    { label: "X", href: `https://x.com/intent/post?text=${enc}` },
    { label: "WhatsApp", href: `https://wa.me/?text=${enc}` },
    { label: "Threads", href: `https://www.threads.net/intent/post?text=${enc}` },
    { label: "Bluesky", href: `https://bsky.app/intent/compose?text=${enc}` },
  ];
  return (
    <section className="end" aria-live="polite">
      <h1>{result.solved ? `Solved in ${result.steps} connection${result.steps === 1 ? "" : "s"}` : "Out of steps"}</h1>
      <p className="end-sub">Shortest route: {result.shortest} connections</p>
      <div className="stat-row">
        <div><strong>{result.stats.players}</strong><span>Players today</span></div>
        <div><strong>{Math.round(result.stats.solvedPct)}%</strong><span>Solved</span></div>
        <div><strong>{result.stats.avgSteps == null ? "-" : result.stats.avgSteps.toFixed(1)}</strong><span>Avg steps</span></div>
        <div><strong>{s.current}</strong><span>Your streak</span></div>
      </div>
      <figure className="share-card">
        {card ? <img src={card.url} alt={`Result card: ${text}`} width={1080} height={1350} />
          : <div className="share-card-wait">{cardErr ? "Could not make the card" : "Making your card..."}</div>}
      </figure>
      <div className="end-actions">
        <button className="btn primary" onClick={shareCard} disabled={!card && !cardErr}><ShareIcon size={18} /> Share card</button>
        {card && <a className="btn" href={card.url} download={fileName}>Save image</a>}
        <button className="btn" onClick={copy}>{copied ? "Copied" : "Copy text"}</button>
      </div>
      <p className="share-to">
        <span className="cap">Post to</span>
        {links.map((l) => <a key={l.label} className="btn small" href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}
      </p>
      <p className="share-hint muted">For Instagram or TikTok, save the image and add it to your post or story.</p>
      <div className="end-actions">
        {onReview && <button className="btn" onClick={onReview}>See the shortest route</button>}
        {onAnother && <button className="btn" onClick={onAnother}>Play another puzzle</button>}
      </div>
      {practice
        ? <p className="countdown">Test mode: this game is not counted in your streak.</p>
        : <p className="countdown">Next puzzle in <time>{countdown}</time></p>}
    </section>
  );
}
