import { useState } from "react";
import { sendFeedback, sentFeedback } from "../feedback";

const STAR = "M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5-4.9-4.5 6.6-.8z";

/** "How did we do?": a 1-5 rating and a box to suggest a future target person. */
export function FeedbackBox({ date }: { date: string }) {
  const prev = sentFeedback(date);
  const [rating, setRating] = useState<number | null>(prev?.rating ?? null);
  const [suggestion, setSuggestion] = useState(prev?.suggestion ?? "");
  const [hover, setHover] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(prev ? "sent" : "idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating == null && !suggestion.trim()) return;
    setState("sending");
    try { await sendFeedback(date, { rating, suggestion }); setState("sent"); }
    catch (err) { setError((err as Error).message); setState("error"); }
  }

  if (state === "sent") {
    return (
      <section className="feedback done" aria-live="polite">
        <h3 className="cap">Thanks for the feedback</h3>
        <p className="muted">{rating ? `You gave this puzzle ${rating} of 5 stars.` : ""}{suggestion.trim() ? ` We'll consider ${suggestion.trim()} as a future target.` : ""}</p>
        <button className="link-btn" onClick={() => setState("idle")}>Change my answer</button>
      </section>
    );
  }
  return (
    <form className="feedback" onSubmit={submit}>
      <h3 className="cap">How did we do?</h3>
      <div className="stars" role="radiogroup" aria-label="Rate this puzzle" onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={`star${n <= (hover ?? rating ?? 0) ? " on" : ""}`} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)}>
            <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d={STAR} /></svg>
          </button>
        ))}
      </div>
      <label className="suggest">
        <span className="cap">Suggest a future target</span>
        <input type="text" value={suggestion} maxLength={120} placeholder="e.g. Barack Obama"
          onChange={(e) => setSuggestion(e.target.value)} />
      </label>
      <button className="btn primary" type="submit" disabled={state === "sending" || (rating == null && !suggestion.trim())}>
        {state === "sending" ? "Sending..." : "Send feedback"}
      </button>
      <p className="muted fb-note">Sent to the game's maker. <a href="#privacy">Privacy</a></p>
      {state === "error" && <p className="muted" role="alert">Couldn't send: {error}</p>}
    </form>
  );
}
