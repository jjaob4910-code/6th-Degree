// Shared helpers for the Vercel functions. Files starting with "_" are not routes.
// Environment variables (set in Vercel, never in the repo):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   database (server only)
// Admin sign-in details are made by the /#admin setup page and kept in admin_config.
import { createHmac, createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const env = (k: string) => process.env[k] ?? "";

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex", ...headers },
  });

/** Call Supabase's REST API with the service key. Tables have RLS on and no public grants. */
export async function db(path: string, init: RequestInit = {}) {
  const url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Database not configured");
  const r = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  if (!r.ok) throw new Error(`Database error ${r.status}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

/** Insert or replace one row on its primary key. */
export const upsert = (table: string, row: Record<string, unknown>) =>
  db(table, { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const PLAYER = /^[A-Za-z0-9_-]{8,64}$/;

/** A real day no later than tomorrow (players ahead of UTC). */
export function okDate(d: unknown): d is string {
  if (typeof d !== "string" || !DATE.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z");
  return !Number.isNaN(t) && t <= Date.now() + 2 * 86400e3 && t >= Date.parse("2024-01-01");
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 2000) throw new Error("Too large");
  const v = JSON.parse(text || "{}");
  return v && typeof v === "object" ? v : {};
}

// ---- admin auth ----
// The admin's password hash, 2FA secret and cookie-signing key live in the admin_config row,
// written once by the /#admin setup page. If ADMIN_PASSWORD, ADMIN_TOTP_SECRET and
// SESSION_SECRET are all set in the environment, those are used instead.

export type Cfg = { password?: string; passwordHash?: string; totp: string; session: string };
let cfgCache: { v: Cfg | null; t: number } | undefined;

export const remember = (v: Cfg) => { cfgCache = { v, t: Date.now() }; };

export async function config(): Promise<Cfg | null> {
  if (["ADMIN_PASSWORD", "ADMIN_TOTP_SECRET", "SESSION_SECRET"].every((k) => env(k).length >= 8)) {
    return { password: env("ADMIN_PASSWORD"), totp: env("ADMIN_TOTP_SECRET"), session: env("SESSION_SECRET") };
  }
  if (cfgCache && (cfgCache.v || Date.now() - cfgCache.t < 5000)) return cfgCache.v;
  const rows = await db("admin_config?select=password_hash,totp_secret,session_secret&id=eq.1");
  const r = rows?.[0];
  const v: Cfg | null = r ? { passwordHash: r.password_hash, totp: r.totp_secret, session: r.session_secret } : null;
  cfgCache = { v, t: Date.now() };
  return v;
}

const eq = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y) && a.length === b.length;
};

function base32(s: string) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  const out: number[] = [];
  for (const c of s.replace(/=+$/, "").replace(/\s/g, "").toUpperCase()) {
    const i = A.indexOf(c);
    if (i < 0) throw new Error("bad secret");
    bits += i.toString(2).padStart(5, "0");
  }
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

function totp(secret: Buffer, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

/** A 6-digit authenticator code, allowing one 30s step of clock drift either way. */
export function codeOk(code: string, secretB32: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const secret = base32(secretB32);
  const now = Math.floor(Date.now() / 30000);
  return [-1, 0, 1].some((d) => eq(totp(secret, now + d), code));
}

export function hashPassword(p: string) {
  const salt = randomBytes(16).toString("base64url");
  return `scrypt$${salt}$${scryptSync(p, salt, 32).toString("base64url")}`;
}

export function passwordOk(p: string, c: Cfg) {
  if (c.password) return eq(p, c.password);
  const [, salt, hash] = (c.passwordHash ?? "").split("$");
  if (!salt || !hash) return false;
  return eq(scryptSync(p, salt, 32).toString("base64url"), hash);
}

export const newSessionSecret = () => randomBytes(32).toString("base64url");

const COOKIE = "__Host-sd_admin";
const HOURS = 12;
const sign = (v: string, key: string) => createHmac("sha256", key).update(v).digest("base64url");

export function sessionCookie(c: Cfg) {
  const exp = Date.now() + HOURS * 3600e3;
  return `${COOKIE}=${exp}.${sign(String(exp), c.session)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${HOURS * 3600}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export async function isAdmin(req: Request) {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`${COOKIE}=([0-9]+)\\.([A-Za-z0-9_-]+)`));
  if (!m || Number(m[1]) <= Date.now()) return false;
  const c = await config().catch(() => null);
  return !!c && eq(m[2], sign(m[1], c.session));
}
