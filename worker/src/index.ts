// The Sixth Degree API. The full graph stays on the server; the browser only sees
// the current person and the cards it is allowed to show.
import {
  buildGraph, checkPath, toCard, distancesFrom, shortestRoute, routeReasons, routePerson, visibleNeighbours,
  type Graph, type Link, type Person, type Puzzle, type Stats,
} from "../../shared/game";

export interface Env { DB: D1Database; IMAGES: R2Bucket }

// Cached per isolate: the graph changes only when the data is reseeded.
let graphCache: { g: Graph; at: number } | null = null;
const distCache = new Map<string, Map<string, number>>();

async function graph(env: Env): Promise<Graph> {
  if (graphCache && Date.now() - graphCache.at < 3600_000) return graphCache.g;
  const { results } = await env.DB.prepare(
    "SELECT a, b, reason_ab AS reasonAB, reason_ba AS reasonBA, source FROM links",
  ).all<Link>();
  graphCache = { g: buildGraph(results), at: Date.now() };
  distCache.clear();
  return graphCache.g;
}
function distTo(g: Graph, target: string) {
  let d = distCache.get(target);
  if (!d) distCache.set(target, (d = distancesFrom(g, target)));
  return d;
}

const json = (body: unknown, status = 200, extra: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", ...extra },
  });
const bad = (error: string, status = 400) => json({ error }, status);

const DATE_RE = /^\d{4}-\d\d-\d\d$/;
const todayUTC = () => new Date().toISOString().slice(0, 10);
// Players use their local date, and can replay past days from the archive:
// accept any date up to a day ahead of UTC, never later (no peeking at future puzzles).
function validDate(d: string | null): d is string {
  if (!d || !DATE_RE.test(d)) return false;
  return (Date.parse(d) - Date.parse(todayUTC())) / 86400000 <= 1;
}

async function puzzleFor(env: Env, date: string): Promise<Puzzle | null> {
  return env.DB.prepare("SELECT * FROM puzzles WHERE date = ?").bind(date).first<Puzzle>();
}
async function people(env: Env, ids: string[]): Promise<Map<string, Person>> {
  if (!ids.length) return new Map();
  const { results } = await env.DB.prepare(
    `SELECT data FROM people WHERE id IN (${ids.map(() => "?").join(",")})`,
  ).bind(...ids).all<{ data: string }>();
  return new Map(results.map((r) => { const p = JSON.parse(r.data) as Person; return [p.id, p]; }));
}

async function stats(env: Env, date: string): Promise<Stats> {
  const r = await env.DB.prepare(
    "SELECT COUNT(*) AS n, SUM(solved) AS s, AVG(CASE WHEN solved = 1 THEN steps END) AS avg FROM results WHERE date = ?",
  ).bind(date).first<{ n: number; s: number | null; avg: number | null }>();
  const n = r?.n ?? 0;
  return { players: n, solvedPct: n ? (100 * (r?.s ?? 0)) / n : 0, avgSteps: r?.avg ?? null };
}

async function handle(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (req.method === "OPTIONS")
    return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST", "access-control-allow-headers": "content-type" } });

  if (path.startsWith("/img/") && req.method === "GET") {
    const key = path.slice(5);
    if (!/^Q\d+\.jpg$/.test(key)) return bad("Not found", 404);
    const obj = await env.IMAGES.get(key);
    if (!obj) return bad("Not found", 404);
    return new Response(obj.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=2592000, immutable" } });
  }

  if (path === "/api/archive" && req.method === "GET") {
    const upTo = validDate(url.searchParams.get("date")) ? url.searchParams.get("date")! : todayUTC();
    const { results } = await env.DB.prepare("SELECT date, number, target FROM puzzles WHERE date <= ? ORDER BY date").bind(upTo).all<{ date: string; number: number; target: string }>();
    const ppl = await people(env, [...new Set(results.map((r) => r.target))]);
    return json(results.map((r) => {
      const t = ppl.get(r.target);
      return { date: r.date, number: r.number, target: t && { id: t.id, name: t.name, image: t.image } };
    }), 200, { "cache-control": "no-store" });
  }

  if (path === "/api/today" && req.method === "GET") {
    const date = validDate(url.searchParams.get("date")) ? url.searchParams.get("date")! : todayUTC();
    const pz = await puzzleFor(env, date);
    if (!pz) return bad("No puzzle today", 404);
    const ppl = await people(env, [pz.start, pz.target]);
    ctx.waitUntil(env.DB.prepare(
      "INSERT INTO visits (date, count) VALUES (?, 1) ON CONFLICT(date) DO UPDATE SET count = count + 1",
    ).bind(date).run());
    return json({ date, number: pz.number, start: ppl.get(pz.start), target: ppl.get(pz.target) }, 200, { "cache-control": "no-store" });
  }

  const m = path.match(/^\/api\/person\/(Q\d+)$/);
  if (m && req.method === "GET") {
    const date = url.searchParams.get("date");
    if (!validDate(date)) return bad("Bad date");
    const pz = await puzzleFor(env, date);
    if (!pz) return bad("No puzzle for that date", 404);
    const g = await graph(env);
    if (!g.has(m[1])) return bad("Unknown person", 404);
    const dist = distTo(g, pz.target);
    const shown = visibleNeighbours(g, m[1], date, dist);
    const ppl = await people(env, [m[1], ...shown.map((n) => n.id)]);
    const cards = shown.map((n) => {
      const p = ppl.get(n.id)!;
      return toCard(p, n.reason);
    });
    return json({ person: ppl.get(m[1]), cards, dist: dist.get(m[1]) }, 200, { "cache-control": "public, max-age=300" });
  }

  if (path === "/api/feedback" && req.method === "POST") {
    let body: { date?: string; playerId?: string; rating?: unknown; suggestion?: unknown };
    try { body = await req.json(); } catch { return bad("Invalid JSON"); }
    if (!validDate(body.date ?? null)) return bad("Bad date");
    if (typeof body.playerId !== "string" || !/^[\w-]{8,64}$/.test(body.playerId)) return bad("Bad player id");
    const rating = Number(body.rating);
    const r = Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
    const sug = typeof body.suggestion === "string" ? body.suggestion.trim().slice(0, 120) || null : null;
    if (r == null && sug == null) return bad("Nothing to save");
    await env.DB.prepare(
      "INSERT INTO feedback (date, player_id, rating, suggestion) VALUES (?, ?, ?, ?) ON CONFLICT(date, player_id) DO UPDATE SET rating = excluded.rating, suggestion = excluded.suggestion",
    ).bind(body.date, body.playerId, r, sug).run();
    return json({ ok: true });
  }

  if (path === "/api/finish" && req.method === "POST") {
    let body: { date?: string; playerId?: string; path?: unknown; seconds?: unknown };
    try { body = await req.json(); } catch { return bad("Invalid JSON"); }
    const { date, playerId } = body;
    if (!validDate(date ?? null)) return bad("Bad date");
    if (typeof playerId !== "string" || !/^[\w-]{8,64}$/.test(playerId)) return bad("Bad player id");
    if (!Array.isArray(body.path) || body.path.some((x) => typeof x !== "string")) return bad("Bad path");
    const pz = await puzzleFor(env, date!);
    if (!pz) return bad("No puzzle for that date", 404);
    const g = await graph(env);
    const verdict = checkPath(g, pz, body.path as string[], distTo(g, pz.target));
    if (!verdict.ok) return bad(verdict.error, 422);
    const seconds = Math.max(0, Math.min(86400, Math.round(Number(body.seconds) || 0)));
    // One counted result per player per day: the first submission wins.
    await env.DB.prepare(
      "INSERT OR IGNORE INTO results (date, player_id, steps, solved, seconds) VALUES (?, ?, ?, ?, ?)",
    ).bind(date, playerId, verdict.steps, verdict.solved ? 1 : 0, seconds).run();
    const route = shortestRoute(g, pz.start, pz.target);
    const names = await people(env, route);
    return json({
      solved: verdict.solved,
      steps: verdict.steps,
      shortest: pz.shortest,
      shortestRoute: route, routeReasons: routeReasons(g, route),
      routePeople: Object.fromEntries(route.flatMap((id) => { const p = names.get(id); return p ? [[id, routePerson(p)]] : []; })),
      routeNames: Object.fromEntries(route.map((id) => [id, names.get(id)?.name ?? id])),
      stats: await stats(env, date!),
    });
  }

  if (path === "/api/analytics" && req.method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT r.date, COUNT(*) AS plays, ROUND(100.0 * SUM(solved) / COUNT(*), 1) AS solve_rate, v.count AS visits
       FROM results r LEFT JOIN visits v ON v.date = r.date GROUP BY r.date ORDER BY r.date DESC LIMIT 30`,
    ).all();
    return json(results);
  }

  return bad("Not found", 404);
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    try { return await handle(req, env, ctx); }
    catch (e) { console.error(e); return bad("Server error", 500); }
  },
} satisfies ExportedHandler<Env>;
