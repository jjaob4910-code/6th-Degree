// Game rules and graph helpers shared by the web prototype and the Worker API.

export const MAX_STEPS = 6; // reaching step 7 without the target is a fail
export const MAX_CARDS = 8;
export const MIN_CARDS = 5;

export type Image = { file: string; author: string; licence: string; sourceUrl: string };

export type Person = {
  id: string;
  name: string;
  knownFor: string;
  born: string;
  died?: string;
  birthplace?: string;
  country?: string;
  bio: string;
  bioSource: "wikipedia" | "own";
  wikiTitle?: string;
  image?: Image;
  fame: number;
};

export type Link = {
  a: string;
  b: string;
  reasonAB: string;
  reasonBA: string;
  source: "wikidata" | "wikipedia";
};

export type Puzzle = {
  date: string;
  number: number;
  start: string;
  target: string;
  shortest: number;
  routes: number;
  difficulty: number;
};

export type Card = {
  id: string; name: string; knownFor: string; image?: Image; reason: string;
  born: string; died?: string; birthplace?: string; country?: string;
};

export const toCard = (p: Person, reason: string): Card => ({
  id: p.id, name: p.name, knownFor: p.knownFor, image: p.image, reason,
  born: p.born, died: p.died, birthplace: p.birthplace, country: p.country,
});

export type Stats = { players: number; solvedPct: number; avgSteps: number | null };

export type FinishResult = {
  solved: boolean;
  steps: number;
  shortest: number;
  shortestRoute: string[];
  routeNames: Record<string, string>;
  /** routeReasons[i] explains the link from shortestRoute[i] to shortestRoute[i + 1]. */
  routeReasons?: string[];
  stats: Stats;
};

export type Neighbour = { id: string; reason: string };
export type Graph = Map<string, Neighbour[]>;

export function buildGraph(links: Link[]): Graph {
  const g: Graph = new Map();
  const add = (x: string, n: Neighbour) => {
    let list = g.get(x);
    if (!list) g.set(x, (list = []));
    list.push(n);
  };
  for (const l of links) {
    add(l.a, { id: l.b, reason: l.reasonAB });
    add(l.b, { id: l.a, reason: l.reasonBA });
  }
  return g;
}

export function distancesFrom(g: Graph, source: string): Map<string, number> {
  const dist = new Map<string, number>([[source, 0]]);
  const q = [source];
  for (let i = 0; i < q.length; i++) {
    const u = q[i];
    for (const n of g.get(u) ?? []) {
      if (!dist.has(n.id)) {
        dist.set(n.id, dist.get(u)! + 1);
        q.push(n.id);
      }
    }
  }
  return dist;
}

export function shortestRoute(g: Graph, start: string, target: string): string[] {
  const prev = new Map<string, string | null>([[start, null]]);
  const q = [start];
  for (let i = 0; i < q.length && !prev.has(target); i++) {
    const u = q[i];
    const ns = [...(g.get(u) ?? [])].sort((x, y) => (x.id < y.id ? -1 : 1));
    for (const n of ns) if (!prev.has(n.id)) { prev.set(n.id, u); q.push(n.id); }
  }
  if (!prev.has(target)) return [];
  const path: string[] = [];
  for (let c: string | null = target; c; c = prev.get(c) ?? null) path.push(c);
  return path.reverse();
}

export const routeReasons = (g: Graph, route: string[]): string[] =>
  route.slice(1).map((id, i) => g.get(route[i])?.find((n) => n.id === id)?.reason ?? "Connected");

// Small deterministic PRNG so every player sees the same cards on the same day.
function seeded(seedText: string) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick the connections shown for a person: all of them when there are 8 or fewer,
 * otherwise 8 with at least one that moves toward the target, the rest seeded by date.
 */
export function visibleNeighbours(
  g: Graph,
  personId: string,
  date: string,
  distToTarget: Map<string, number>,
): Neighbour[] {
  const all = g.get(personId) ?? [];
  if (all.length <= MAX_CARDS) return all;
  const rand = seeded(`${date}:${personId}`);
  const shuffled = [...all].sort((x, y) => (x.id < y.id ? -1 : 1));
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const here = distToTarget.get(personId) ?? Infinity;
  const closer = shuffled.find((n) => (distToTarget.get(n.id) ?? Infinity) < here);
  const picked = closer ? [closer] : [];
  for (const n of shuffled) {
    if (picked.length >= MAX_CARDS) break;
    if (n !== closer) picked.push(n);
  }
  return picked;
}

export type Verdict = { ok: true; steps: number; solved: boolean } | { ok: false; error: string };

/** Check a submitted path against the visible cards. Back moves are allowed and count. */
export function checkPath(
  g: Graph,
  puzzle: Puzzle,
  path: string[],
  distToTarget: Map<string, number>,
): Verdict {
  if (!Array.isArray(path) || path.length < 1 || path[0] !== puzzle.start)
    return { ok: false, error: "Path must begin at the start person" };
  if (path.length - 1 > MAX_STEPS) return { ok: false, error: "Too many steps" };
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    if (from === puzzle.target) return { ok: false, error: "Moves after reaching the target" };
    const isBack = i >= 2 && path[i - 2] === to;
    const shown = visibleNeighbours(g, from, puzzle.date, distToTarget).some((n) => n.id === to);
    if (!shown && !isBack) return { ok: false, error: `Step ${i} is not a real connection` };
  }
  const solved = path[path.length - 1] === puzzle.target;
  return { ok: true, steps: path.length - 1, solved };
}

export function shareText(number: number, solved: boolean, steps: number, shortest: number) {
  return solved
    ? `The Sixth Degree #${number} - Solved in ${steps} connection${steps === 1 ? "" : "s"} (shortest ${shortest})`
    : `The Sixth Degree #${number} - Out of steps`;
}
