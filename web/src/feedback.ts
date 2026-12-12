// Player feedback: a 1-5 rating and an optional target suggestion for one day's puzzle.
// Online server: POST /api/feedback. Claude artifact: the artifact's db (one doc per viewer,
// one doc per viewer at feedback/<id>, readable only by the owner). Elsewhere it is kept in this browser only.
import { USE_API } from "./api";
import { playerId } from "./storage";
import { inClaude, online, saveFeedbackCloud } from "./cloud";

export type Feedback = { rating: number | null; suggestion: string };
const KEY = "sd.feedback";


export function sentFeedback(date: string): Feedback | null {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Feedback>)[date] ?? null; } catch { return null; }
}

export async function sendFeedback(date: string, f: Feedback): Promise<void> {
  const entry = { rating: f.rating, suggestion: f.suggestion.trim().slice(0, 120) };
  if (USE_API || online()) {
    const r = await fetch("/api/feedback", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ date, playerId: playerId(), ...entry }),
    });
    if (!r.ok) throw new Error("Could not send");
  } else if (inClaude()) {
    await saveFeedbackCloud(date, entry);
  }
  const all = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  localStorage.setItem(KEY, JSON.stringify({ ...all, [date]: entry }));
}
