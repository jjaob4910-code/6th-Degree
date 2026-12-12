import {
  body, clearCookie, codeOk, config, db, hashPassword, isAdmin, remember, json, newSessionSecret, okDate, passwordOk, sessionCookie, upsert,
} from "./_lib.js";

// Owner-only. Sign-in needs the password AND a current authenticator code. The first visit to
// /#admin sets both up (once). The session is an HttpOnly, Secure, SameSite=Strict cookie that lasts 12 hours.

export async function GET(req: Request) {
  const a = new URL(req.url).searchParams.get("a");
  if (a === "status") {
    const c = await config().catch(() => undefined);
    if (c === undefined) return json({ error: "Database not available" }, 503);
    return json({ configured: !!c, authed: await isAdmin(req) });
  }
  if (!(await isAdmin(req))) return json({ error: "Not found" }, 404);
  if (a !== "data") return json({ error: "Not found" }, 404);
  try {
    const [res, fb, po] = await Promise.all([
      db("results?select=date,player_id,solved,steps,archive&limit=100000"),
      db("feedback?select=date,player_id,rating,suggestion,created_at&limit=100000"),
      db("puzzle_overrides?select=*"),
    ]);
    // Same shape the artifact database uses: { playerId: { date: entry } }.
    const byPlayer = <T,>(rows: (Record<string, unknown> & { date: string; player_id: string })[], f: (r: any) => T) => {
      const out: Record<string, Record<string, T>> = {};
      for (const r of rows) (out[r.player_id] ??= {})[r.date] = f(r);
      return out;
    };
    return json({
      results: byPlayer(res, (r) => ({ solved: r.solved, steps: r.steps, archive: r.archive })),
      feedback: byPlayer(fb, (r) => ({ rating: r.rating, suggestion: r.suggestion ?? "", at: r.created_at })),
      puzzles: Object.fromEntries(po.map((r: any) => [r.date, { start: r.start_id, target: r.target_id, shortest: r.shortest, at: r.updated_at }])),
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
}

const tries = new Map<string, { n: number; t: number }>();

export async function POST(req: Request) {
  const a = new URL(req.url).searchParams.get("a");
  // Requests from other sites are refused (the cookie is SameSite=Strict too).
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "Forbidden" }, 403);

  if (a === "setup") {
    // One time only: the first completed setup claims the admin account.
    if (await config()) return json({ error: "Admin is already set up" }, 409);
    const b = await body(req).catch(() => ({} as Record<string, unknown>));
    const password = String(b.password ?? ""), secret = String(b.secret ?? ""), code = String(b.code ?? "");
    if (password.length < 10) return json({ error: "Use a password of at least 10 characters" }, 400);
    if (!/^[A-Z2-7]{32}$/.test(secret)) return json({ error: "Reload the page and try again" }, 400);
    if (!codeOk(code, secret)) return json({ error: "That code doesn't match. Try the newest code in your app." }, 400);
    const cfg = { passwordHash: hashPassword(password), totp: secret, session: newSessionSecret() };
    try {
      await db("admin_config", {
        method: "POST", headers: { prefer: "return=minimal" },
        body: JSON.stringify({ id: 1, password_hash: cfg.passwordHash, totp_secret: cfg.totp, session_secret: cfg.session }),
      });
    } catch {
      return json({ error: "Admin is already set up" }, 409);
    }
    remember(cfg);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(cfg) });
  }

  if (a === "login") {
    const cfg = await config().catch(() => null);
    if (!cfg) return json({ error: "Admin login is not set up" }, 503);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?";
    const rec = tries.get(ip);
    if (rec && rec.n >= 5 && Date.now() - rec.t < 15 * 60e3) return json({ error: "Too many tries. Wait 15 minutes." }, 429);
    const b = await body(req).catch(() => ({} as Record<string, unknown>));
    const ok = passwordOk(String(b.password ?? ""), cfg) && codeOk(String(b.code ?? ""), cfg.totp);
    await new Promise((r) => setTimeout(r, 400));
    if (!ok) {
      tries.set(ip, { n: (rec && Date.now() - rec.t < 15 * 60e3 ? rec.n : 0) + 1, t: Date.now() });
      return json({ error: "Wrong password or code" }, 401);
    }
    tries.delete(ip);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(cfg) });
  }
  if (a === "logout") return json({ ok: true }, 200, { "set-cookie": clearCookie });

  if (!(await isAdmin(req))) return json({ error: "Not found" }, 404);
  if (a === "override") {
    try {
      const b = await body(req);
      if (!okDate(b.date)) return json({ error: "Bad date" }, 400);
      if (b.override == null) {
        await db(`puzzle_overrides?date=eq.${b.date}`, { method: "DELETE" });
      } else {
        const o = b.override as Record<string, unknown>;
        const shortest = Number(o.shortest);
        if (typeof o.start !== "string" || typeof o.target !== "string" || !Number.isInteger(shortest)) return json({ error: "Bad puzzle" }, 400);
        await upsert("puzzle_overrides", { date: b.date, start_id: o.start, target_id: o.target, shortest, updated_at: new Date().toISOString() });
      }
      return json({ ok: true });
    } catch (e) {
      return json({ error: (e as Error).message }, 500);
    }
  }
  return json({ error: "Not found" }, 404);
}
