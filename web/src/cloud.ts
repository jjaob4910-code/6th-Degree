// The artifact's database, when the game runs inside Claude. Everything here is optional:
// each call gives up quietly when the database is missing or slow, and the game carries on.
//
// Paths (rules are declared with the artifact):
//   puzzles/<date>   owner-written puzzle overrides, read by every player
//   results/<id>     one doc per player: { "<date>": { solved, steps, archive } }, owner reads all
//   feedback/<id>    one doc per player: { "<date>": { rating, suggestion, at } }, owner reads all
import { playerId } from "./storage";

type Snap = { exists: boolean; id: string; data(): Record<string, unknown> | undefined };
type DocRef = { get(): Promise<Snap>; set(v: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
type ColRef = { get(): Promise<{ docs: Snap[] }> };
export type Db = { doc(p: string): DocRef; collection(p: string): ColRef };
type User = { id(): Promise<string | null>; isOwner(): Promise<boolean> };
type Claude = { use(name: string): Promise<unknown> };

const claude = () => (window as unknown as { claude?: Claude }).claude;
const within = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]).catch(() => fallback);

let dbP: Promise<Db | null> | undefined;
let userP: Promise<User | null> | undefined;
export const getDb = () => (dbP ??= claude() ? within(claude()!.use("db") as Promise<Db | null>, 8000, null) : Promise.resolve(null));
export const getUser = () => (userP ??= claude() ? within(claude()!.use("user") as Promise<User | null>, 8000, null) : Promise.resolve(null));
export const inClaude = () => !!claude();
/** The public site on Vercel: same features, backed by /api and Supabase. */
export const online = () => import.meta.env.VITE_BACKEND === "vercel" && !inClaude();

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { credentials: "same-origin", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((v as { error?: string }).error ?? `Error ${r.status}`);
  return v as T;
}
const post = <T,>(path: string, b: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(b) });

export type AdminStatus = { configured: boolean; authed: boolean };
export const adminStatus = () => api<AdminStatus>("/api/admin?a=status");
export const adminLogin = (password: string, code: string) => post("/api/admin?a=login", { password, code });
export const adminSetup = (password: string, secret: string, code: string) => post("/api/admin?a=setup", { password, secret, code });
export const adminLogout = () => post("/api/admin?a=logout", {});
let adminDataP: Promise<Record<string, Record<string, Record<string, unknown>>>> | undefined;

export async function isOwner() {
  if (online()) return adminStatus().then((s) => s.authed, () => false);
  const u = await getUser();
  return !!u && (await within(u.isOwner(), 8000, false));
}

async function myId() {
  const u = await getUser();
  return u ? within(u.id(), 8000, null) : null;
}

/** Merge one day's entry into this player's doc under a collection. */
async function mergeMine(col: string, date: string, entry: Record<string, unknown>) {
  const [db, id] = await Promise.all([getDb(), myId()]);
  if (!db || !id) throw new Error("Sign in to Claude to save this");
  const ref = db.doc(`${col}/${id}`);
  const snap = await ref.get();
  await ref.set({ ...(snap.exists ? snap.data() : {}), [date]: entry });
}

export const saveFeedbackCloud = (date: string, entry: Record<string, unknown>) =>
  mergeMine("feedback", date, { ...entry, at: new Date().toISOString() });

/** Best effort: a player's result, so the admin view can rank days. */
export function recordResult(date: string, r: { solved: boolean; steps: number; archive: boolean }) {
  if (!inClaude() && !online()) return;
  const KEY = "sd.recorded";
  const done: string[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  if (done.includes(date)) return; // reopening a finished game must not write again
  (online() ? post("/api/result", { date, playerId: playerId(), ...r }) : mergeMine("results", date, r))
    .then(() => localStorage.setItem(KEY, JSON.stringify([...done, date])))
    .catch(() => { /* not signed in or no access: skip */ });
}

export type PuzzleOverride = { start: string; target: string; shortest: number; at?: string };

/** Puzzle overrides from the admin view, keyed by date. Empty after 3s or outside Claude. */
export async function loadOverrides(): Promise<Record<string, PuzzleOverride>> {
  if (online()) return within(api<Record<string, PuzzleOverride>>("/api/puzzles"), 3000, {});
  if (!inClaude()) return {};
  return within((async () => {
    const db = await getDb();
    if (!db) return {};
    const snap = await db.collection("puzzles").get();
    return Object.fromEntries(snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data() as PuzzleOverride]));
  })(), 3000, {});
}

/** Everything one collection holds: { playerId: { date: entry } }. Owner only. */
export async function readAll<T>(col: string): Promise<Record<string, Record<string, T>>> {
  if (online()) {
    adminDataP ??= api("/api/admin?a=data");
    return (await adminDataP)[col] as Record<string, Record<string, T>>;
  }
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const snap = await db.collection(col).get();
  return Object.fromEntries(snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data() as Record<string, T>]));
}

export async function setOverride(date: string, o: PuzzleOverride | null) {
  if (online()) { await post("/api/admin?a=override", { date, override: o }); return; }
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const ref = db.doc(`puzzles/${date}`);
  if (o) await ref.set({ ...o, at: new Date().toISOString() });
  else await ref.delete();
}
