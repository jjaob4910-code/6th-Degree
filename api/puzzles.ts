import { db, json } from "./_lib.js";

// Puzzle edits made in the admin view, read by every player when the game loads.
export async function GET() {
  try {
    const rows: { date: string; start_id: string; target_id: string; shortest: number; updated_at: string }[] =
      await db("puzzle_overrides?select=*");
    const out = Object.fromEntries(rows.map((r) => [r.date, { start: r.start_id, target: r.target_id, shortest: r.shortest, at: r.updated_at }]));
    return json(out, 200, { "cache-control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" });
  } catch {
    return json({}, 200);
  }
}
