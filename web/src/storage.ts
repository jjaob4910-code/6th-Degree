// Browser-only persistence: player id, today's game in progress, streak and history.
const K = { player: "sd.player", game: "sd.game", history: "sd.history", seen: "sd.seenHelp" };

export type HistoryEntry = { date: string; number: number; solved: boolean; steps: number; shortest: number };
export type SavedGame = { date: string; path: string[]; stack: string[]; startedAt: number; finished?: boolean };

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export function playerId(): string {
  let id = read<string | null>(K.player, null);
  if (!id) { id = crypto.randomUUID(); write(K.player, id); }
  return id;
}
export const loadGame = (date: string) => { const g = read<SavedGame | null>(K.game, null); return g?.date === date ? g : null; };
export const saveGame = (g: SavedGame) => write(K.game, g);
export const history = () => read<HistoryEntry[]>(K.history, []);
export function addHistory(e: HistoryEntry) {
  const h = history().filter((x) => x.date !== e.date);
  h.push(e);
  h.sort((a, b) => (a.date < b.date ? -1 : 1));
  write(K.history, h);
}
export function streaks() {
  const h = history();
  let current = 0, best = 0, run = 0;
  let prev: string | null = null;
  for (const e of h) {
    const consecutive = prev && dayDiff(prev, e.date) === 1;
    run = e.solved ? (consecutive || !prev ? run + 1 : 1) : 0;
    if (!e.solved) run = 0;
    best = Math.max(best, run);
    prev = e.date;
  }
  current = run;
  return { current, best, played: h.length, solved: h.filter((e) => e.solved).length };
}
function dayDiff(a: string, b: string) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
export const seenHelp = () => read(K.seen, false);
export const markHelpSeen = () => write(K.seen, true);
