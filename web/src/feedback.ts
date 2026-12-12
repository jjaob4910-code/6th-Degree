// Player feedback: a 1-5 rating and an optional target suggestion for one day's puzzle.
// Online server: POST /api/feedback. Claude artifact: the artifact's db (one doc per viewer,
// under feedback/<viewer id>/days/<date>, readable only by the owner and editors). Elsewhere it is kept in this browser only.
import { USE_API } from "./api";
import { playerId } from "./storage";

export type Feedback = { rating: number | null; suggestion: string };
const KEY = "sd.feedback";

type Db = { doc(path: string): { collection(p: string): { doc(id: string): { set(v: Record<string, unknown>): Promise<void> } } } };
type Claude = { use(name: string): Promise<unknown> };
const claude = () => (window as unknown as { claude?: Claude }).claude;

export function sentFeedback(date: string): Feedback | null {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Feedback>)[date] ?? null; } catch { return null; }
}

export async function sendFeedback(date: string, f: Feedback): Promise<void> {
  const entry = { rating: f.rating, suggestion: f.suggestion.trim().slice(0, 120) };
  if (USE_API) {
    const r = await fetch("/api/feedback", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ date, playerId: playerId(), ...entry }),
    });
    if (!r.ok) throw new Error("Could not send");
  } else if (claude()) {
    const [db, user] = (await Promise.all([claude()!.use("db"), claude()!.use("user")])) as [Db | null, { id(): Promise<string> } | null];
    if (!db || !user) throw new Error("Sign in to send feedback");
    const id = await user.id();
    if (!id) throw new Error("Sign in to send feedback");
    await db.doc(`feedback/${id}`).collection("days").doc(date).set({ ...entry, at: new Date().toISOString() });
  }
  const all = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  localStorage.setItem(KEY, JSON.stringify({ ...all, [date]: entry }));
}
