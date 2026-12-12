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

export type RoutePerson = { image?: Image; knownFor: string; born: string; died?: string; country?: string; wikiTitle?: string };
export const routePerson = (p: Person): RoutePerson => ({ image: p.image, knownFor: p.knownFor, born: p.born, died: p.died, country: p.country, wikiTitle: p.wikiTitle });

export type Stats = { players: number; solvedPct: number; avgSteps: number | null };

export type FinishResult = {
  solved: boolean;
  steps: number;
  shortest: number;
  shortestRoute: string[];
  routeNames: Record<string, string>;
  /** routeReasons[i] explains the link from shortestRoute[i] to shortestRoute[i + 1]. */
  routeReasons?: string[];
  /** Brief facts about each person on the shortest route, for the route summary. */
  routePeople?: Record<string, RoutePerson>;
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

/**
 * The shortest route a player can actually take on a given day: each step uses only the
 * cards shown for that person (visibleNeighbours always shows one that moves closer).
 */
export function playableRoute(g: Graph, start: string, target: string, date: string, dist?: Map<string, number>): string[] {
  const d = dist ?? distancesFrom(g, target);
  if (!d.has(start)) return [];
  const route = [start];
  while (route.at(-1) !== target && route.length <= 50) {
    const here = route.at(-1)!;
    const next = visibleNeighbours(g, here, date, d).find((n) => (d.get(n.id) ?? Infinity) < (d.get(here) ?? Infinity));
    if (!next) return shortestRoute(g, start, target);
    route.push(next.id);
  }
  return route;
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
  const rand = seeded(`${date}:${personId}`);
  if (all.length <= MAX_CARDS) {
    const few = [...all];
    for (let i = few.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [few[i], few[j]] = [few[j], few[i]];
    }
    return few;
  }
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
  // Mix the order so the card that moves closer is not always in the same place.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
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

// ---- Shortest-route summary: a plain-English chain plus what the people share ----

const LINK_PHRASE: [RegExp, string][] = [
  [/^(spouse|wife|husband)$/i, "was married to"],
  [/^(partner|fiance)$/i, "was romantically linked to"],
  [/^(relative|father|mother|son|daughter|brother|sister)$/i, "was related to"],
  [/^friend$/i, "was friends with"],
  [/^(rival|opponent)$/i, "was a rival of"],
  [/^critic$/i, "clashed with"],
  [/^(ally|supporter)$/i, "sided with"],
  [/^(influence|influenced)$/i, "is linked by influence to"],
  [/^teacher$/i, "studied under"],
  [/^(student|mentor)$/i, "taught or mentored"],
  [/^co-star$/i, "starred alongside"],
  [/^(director|portrayed)$/i, "shared the screen with"],
  [/^(collaborator|bandmate|teammate|coach)$/i, "worked with"],
  [/^successor$/i, "was followed by"],
  [/^predecessor$/i, "came after"],
  [/^appointee$/i, "served alongside"],
  [/^met/i, "met"],
  [/^correspondent$/i, "wrote to"],
  [/^interviewed$/i, "spoke with"],
  [/^killer or victim$/i, "was linked by a killing to"],
];
// "Contemporary" is the catch-all label, so vary its wording to keep the sentence readable.
const LOOSE = ["is mentioned alongside", "crossed paths with", "is part of the story of"];
const phraseFor = (reason: string, i: number) => LINK_PHRASE.find(([re]) => re.test(reason.trim()))?.[1] ?? LOOSE[i % LOOSE.length];

/** "A was married to B, who starred alongside C." */
export function routeStory(route: string[], names: Record<string, string>, reasons: string[] = []): string {
  if (route.length < 2) return "";
  const parts = route.slice(1).map((id, i) => `${phraseFor(reasons[i] ?? "", i)} ${names[id] ?? id}`);
  return `${names[route[0]] ?? route[0]} ${parts.join(", who ")}.`;
}

const yearOf = (d?: string) => {
  const m = d?.match(/(\d{1,4})/);
  if (!m) return null;
  return /BC/i.test(d!) ? -Number(m[1]) : Number(m[1]);
};
const ROLES: [RegExp, string, string][] = [
  [/\b(actor|actress)\b/i, "actor", "actors"], [/\bsinger|songwriter|rapper|musician\b/i, "musician", "musicians"],
  [/\bpresident\b/i, "president", "presidents"], [/\bprime minister\b/i, "prime minister", "prime ministers"],
  [/\b(king|queen|emperor|empress|monarch)\b/i, "monarch", "monarchs"], [/\bpope\b/i, "pope", "popes"],
  [/\bphysicist\b/i, "physicist", "physicists"], [/\bmathematician\b/i, "mathematician", "mathematicians"],
  [/\bchemist\b/i, "chemist", "chemists"], [/\b(writer|novelist|author)\b/i, "writer", "writers"],
  [/\bpoet\b/i, "poet", "poets"], [/\bpainter|artist\b/i, "artist", "artists"], [/\bcomposer\b/i, "composer", "composers"],
  [/\bphilosopher\b/i, "philosopher", "philosophers"], [/\b(footballer|athlete|player|boxer|tennis)\b/i, "sportsperson", "sportspeople"],
  [/\b(politician|statesman)\b/i, "politician", "politicians"], [/\b(general|military)\b/i, "military leader", "military leaders"],
  [/\b(film director|filmmaker)\b/i, "filmmaker", "filmmakers"], [/\b(scientist|biologist|astronomer)\b/i, "scientist", "scientists"],
];
const numWord = (n: number) => ["no", "one", "two", "three", "four", "five", "six", "seven"][n] ?? String(n);

/** Short facts the people on the route have in common. */
export function routeCommon(route: string[], people: Record<string, RoutePerson> = {}): string[] {
  const ps = route.map((id) => people[id]).filter(Boolean);
  const n = ps.length;
  if (n < 2) return [];
  const out: string[] = [];
  const countries = new Map<string, number>();
  for (const p of ps) if (p.country) countries.set(p.country, (countries.get(p.country) ?? 0) + 1);
  const [topC, cn] = [...countries].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  if (cn >= 2) out.push(cn === n ? `All ${numWord(n)} come from ${topC}.` : `${numWord(cn)[0].toUpperCase() + numWord(cn).slice(1)} of the ${numWord(n)} come from ${topC}.`);
  const roles = new Map<string, number>();
  for (const p of ps) for (const [re, one] of ROLES) if (re.test(p.knownFor)) roles.set(one, (roles.get(one) ?? 0) + 1);
  const [topR, rn] = [...roles].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  if (rn >= 2) {
    const plural = ROLES.find(([, one]) => one === topR)![2];
    out.push(rn === n ? `All ${numWord(n)} are ${plural}.` : `${numWord(rn)[0].toUpperCase() + numWord(rn).slice(1)} are ${plural}.`);
  }
  const years = ps.map((p) => yearOf(p.born)).filter((y): y is number => y != null);
  if (years.length >= 2) {
    const lo = Math.min(...years), hi = Math.max(...years), fmt = (y: number) => (y < 0 ? `${-y} BC` : String(y));
    out.push(hi - lo <= 40 ? `All born within ${hi - lo || 1} years of each other.` : `Their births span ${hi - lo} years, from ${fmt(lo)} to ${fmt(hi)}.`);
  }
  return out;
}

/** Plain facts about a link when no Wikipedia sentence explains it. */
export function linkFacts(a: RoutePerson | undefined, b: RoutePerson | undefined, nameA: string, nameB: string, now = new Date().getFullYear()): string {
  const out: string[] = [];
  if (a?.country && a.country === b?.country) out.push(`Both came from ${a.country}.`);
  const a0 = yearOf(a?.born), b0 = yearOf(b?.born);
  if (a0 != null && b0 != null) {
    const a1 = yearOf(a?.died) ?? now, b1 = yearOf(b?.died) ?? now;
    const from = Math.max(a0, b0), to = Math.min(a1, b1);
    const fmt = (y: number) => (y < 0 ? `${-y} BC` : String(y));
    if (to >= from) out.push(to === now && a1 === now && b1 === now ? `Both are alive today, and their careers overlap.` : `Their lives overlapped for ${to - from || 1} years, from ${fmt(from)} to ${fmt(to)}.`);
    else {
      const [first, firstEnd, second, secondStart] = a1 < b0 ? [nameA, a1, nameB, b0] : [nameB, b1, nameA, a0];
      out.push(`${first} died ${secondStart - firstEnd} years before ${second} was born, so they never met.`);
    }
  }
  out.push("Their Wikipedia articles link to each other.");
  return out.join(" ");
}
