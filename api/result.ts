import { body, json, okDate, PLAYER, db } from "./_lib.js";

// One result per player per day. The first finish counts; replays don't overwrite it.
export async function POST(req: Request) {
  try {
    const b = await body(req);
    const steps = Number(b.steps);
    if (!okDate(b.date) || typeof b.playerId !== "string" || !PLAYER.test(b.playerId)
      || typeof b.solved !== "boolean" || !Number.isInteger(steps) || steps < 0 || steps > 7) {
      return json({ error: "Bad request" }, 400);
    }
    await db("results", {
      method: "POST",
      headers: { prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ date: b.date, player_id: b.playerId, solved: b.solved, steps, archive: b.archive === true }),
    });
    return json({ ok: true });
  } catch {
    return json({ error: "Could not save" }, 500);
  }
}
