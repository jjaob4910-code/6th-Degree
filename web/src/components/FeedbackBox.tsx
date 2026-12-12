import { useState } from "react";
import { sendFeedback, sentFeedback } from "../feedback";

const FACES = ["Poor", "Meh", "Okay", "Good", "Great"];

/** "How did we do?": a 1-5 rating and a box to suggest a future target person. */
export function FeedbackBox({ date }: { date: string }) {
  const prev = sentFeedback(date);
  const [rating, setRating] = useState<number | null>(prev?.rating ?? null);
  const [suggestion, setSuggestion] = useState(prev?.suggestion ?? "");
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
        <h3>Thanks for the feedback</h3>
        <p className="muted">{rating ? `You rated this puzzle ${rating} of 5.` : ""}{suggestion.trim() ? ` We'll consider ${suggestion.trim()} as a future target.` : ""}</p>
        <button className="link-btn" onClick={() => setState("idle")}>Change my answer</button>
      </section>
    );
  }
  return (
    <form className="feedback" onSubmit={submit}>
      <h3>How did we do?</h3>
      <fieldset className="rate">
        <legend className="cap">Rate this puzzle</legend>
        {FACES.map((label, i) => (
          <button type="button" key={label} className={`rate-btn${rating === i + 1 ? " on" : ""}`}
            aria-pressed={rating === i + 1} aria-label={`${i + 1} of 5, ${label}`} onClick={() => setRating(i + 1)}>
            <strong>{i + 1}</strong><span>{label}</span>
          </button>
        ))}
      </fieldset>
      <label className="suggest">
        <span className="cap">Who should be a future target?</span>
        <input type="text" value={suggestion} maxLength={120} placeholder="e.g. Marie Curie"
          onChange={(e) => setSuggestion(e.target.value)} />
      </label>
      <button className="btn" type="submit" disabled={state === "sending" || (rating == null && !suggestion.trim())}>
        {state === "sending" ? "Sending..." : "Send feedback"}
      </button>
      <p className="muted fb-note">Your answer goes to the game's maker. <a href="#privacy">Privacy</a></p>
      {state === "error" && <p className="muted" role="alert">Couldn't send: {error}</p>}
    </form>
  );
}
