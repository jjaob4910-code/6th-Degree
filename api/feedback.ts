import { body, json, okDate, PLAYER, upsert } from "./_lib.js";

export async function POST(req: Request) {
  try {
    const b = await body(req);
    const rating = b.rating == null ? null : Number(b.rating);
    const suggestion = typeof b.suggestion === "string" ? b.suggestion.trim().slice(0, 120) : "";
    if (!okDate(b.date) || typeof b.playerId !== "string" || !PLAYER.test(b.playerId)) return json({ error: "Bad request" }, 400);
    if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return json({ error: "Bad rating" }, 400);
    if (rating === null && !suggestion) return json({ error: "Empty" }, 400);
    await upsert("feedback", { date: b.date, player_id: b.playerId, rating, suggestion: suggestion || null, created_at: new Date().toISOString() });
    return json({ ok: true });
  } catch {
    return json({ error: "Could not save" }, 500);
  }
}
