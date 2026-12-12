// Shared helpers for the Vercel functions. Files starting with "_" are not routes.
// Environment variables (set in Vercel, never in the repo):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   database (server only)
//   ADMIN_PASSWORD, ADMIN_TOTP_SECRET          admin login: password + authenticator code
//   SESSION_SECRET                             signs the admin session cookie (any long random string)
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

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

const eq = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y) && a.length === b.length;
};

function base32(s: string) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "", out: number[] = [];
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
export function codeOk(code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const secret = base32(env("ADMIN_TOTP_SECRET"));
  const now = Math.floor(Date.now() / 30000);
  return [-1, 0, 1].some((d) => eq(totp(secret, now + d), code));
}

export const passwordOk = (p: string) => !!env("ADMIN_PASSWORD") && eq(p, env("ADMIN_PASSWORD"));

export const adminConfigured = () =>
  ["ADMIN_PASSWORD", "ADMIN_TOTP_SECRET", "SESSION_SECRET"].every((k) => env(k).length >= 8);

const COOKIE = "__Host-sd_admin";
const HOURS = 12;
const sign = (v: string) => createHmac("sha256", env("SESSION_SECRET")).update(v).digest("base64url");

export function sessionCookie() {
  const exp = Date.now() + HOURS * 3600e3;
  const v = `${exp}.${sign(String(exp))}`;
  return `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${HOURS * 3600}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function isAdmin(req: Request) {
  if (!adminConfigured()) return false;
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`${COOKIE}=([0-9]+)\\.([A-Za-z0-9_-]+)`));
  if (!m) return false;
  return Number(m[1]) > Date.now() && eq(m[2], sign(m[1]));
}
