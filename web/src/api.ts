// Data source. Phase 2 reads the pipeline JSON in the browser; Phase 3 calls the Worker API.
import { loadOverrides } from "./cloud";
import {
  buildGraph, checkPath, toCard, distancesFrom, shortestRoute, playableRoute, routeReasons, routePerson, visibleNeighbours,
  type Card, type FinishResult, type Graph, type Link, type Person, type Puzzle,
} from "../../shared/game";

/** target: the person to find that day, shown as the calendar tile. */
export type ArchiveDay = { date: string; number: number; target?: Pick<Person, "id" | "name" | "image"> };
export type Today = { date: string; number: number; start: Person; target: Person };
/** dist: moves from this person to the target, used for the move feedback. */
export type PersonView = { person: Person; cards: Card[]; dist?: number };

export interface DataSource {
  /** date: a past day to replay from the archive; today's puzzle when left out. */
  today(date?: string): Promise<Today>;
  /** Every puzzle up to and including today, oldest first. */
  archive(): Promise<ArchiveDay[]>;
  person(id: string, date: string): Promise<PersonView>;
  /** Names and photos for a saved route, so a restored game shows who was visited. */
  lookup(ids: string[], date: string): Promise<Person[]>;
  finish(body: { date: string; playerId: string; path: string[]; seconds: number }): Promise<FinishResult>;
}

export function localDateISO(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const PACKS = Number(import.meta.env.VITE_IMAGE_PACKS ?? 0);
const packCache = new Map<number, Promise<Record<string, string>>>();
/** Resolves an image file to a URL; with VITE_IMAGE_PACKS the photos live in bundled JSON packs. */
export function packedImage(file: string): Promise<string | undefined> | null {
  if (!PACKS) return null;
  const i = [...file].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PACKS;
  if (!packCache.has(i)) packCache.set(i, fetch(`${import.meta.env.BASE_URL}data/packs/p${i}.json`).then((r) => r.json()));
  return packCache.get(i)!.then((m) => m[file]);
}
export const imageUrl = (file: string) =>
  `${import.meta.env.VITE_IMAGE_BASE ?? (USE_API ? "/img/" : `${import.meta.env.BASE_URL}data/images/`)}${file}`;

export const USE_API = import.meta.env.VITE_DATA === "api";

class LocalSource implements DataSource {
  private loaded?: Promise<{ people: Map<string, Person>; g: Graph; puzzles: Puzzle[]; base: Puzzle[] }>;
  private dist = new Map<string, Map<string, number>>();

  private load() {
    this.loaded ??= (async () => {
      const [[people, links, puzzles], overrides] = await Promise.all([Promise.all(
        ["people", "links", "puzzles"].map((n) => fetch(`${import.meta.env.BASE_URL}data/${n}.json`).then((r) => {
          if (!r.ok) throw new Error(`Could not load ${n}`);
          return r.json();
        })),
      ), loadOverrides()]);
      const byId = new Map((people as Person[]).map((p) => [p.id, p]));
      // Admin edits replace a day's start and target; ignore any naming people no longer in the data.
      const merged = (puzzles as Puzzle[]).map((p) => {
        const o = overrides[p.date];
        return o && byId.has(o.start) && byId.has(o.target) ? { ...p, start: o.start, target: o.target, shortest: o.shortest } : p;
      });
      return { people: byId, g: buildGraph(links as Link[]), puzzles: merged, base: puzzles as Puzzle[] };
    })();
    return this.loaded;
  }

  /** For the admin view: the whole data set, with overrides applied. */
  async adminData() { const d = await this.load(); return { people: d.people, g: d.g, puzzles: d.base }; }

  private puzzleFor(puzzles: Puzzle[], date: string) {
    const p = puzzles.find((x) => x.date === date) ?? puzzles.findLast((x) => x.date <= date) ?? puzzles[0];
    if (!p) throw new Error("No puzzle available");
    return { ...p, date };
  }

  private distFor(g: Graph, target: string) {
    let d = this.dist.get(target);
    if (!d) this.dist.set(target, (d = distancesFrom(g, target)));
    return d;
  }

  async today(day?: string) {
    const { people, puzzles } = await this.load();
    const p = this.puzzleFor(puzzles, day && day <= localDateISO() ? day : localDateISO());
    const date = p.date;
    return { date, number: p.number, start: people.get(p.start)!, target: people.get(p.target)! };
  }

  async lookup(ids: string[]) {
    const { people } = await this.load();
    return ids.map((id) => people.get(id)).filter((p): p is Person => !!p);
  }

  async archive() {
    const { puzzles, people } = await this.load();
    const today = localDateISO();
    return puzzles.filter((p) => p.date <= today).map((p) => {
      const t = people.get(p.target);
      return { date: p.date, number: p.number, target: t && { id: t.id, name: t.name, image: t.image } };
    });
  }

  async person(id: string, date: string) {
    const { people, g, puzzles } = await this.load();
    const pz = this.puzzleFor(puzzles, date);
    const person = people.get(id);
    if (!person) throw new Error("Unknown person");
    const dist = this.distFor(g, pz.target);
    const cards = visibleNeighbours(g, id, date, dist).map((n) => {
      const p = people.get(n.id)!;
      return toCard(p, n.reason);
    });
    return { person, cards, dist: dist.get(id) };
  }

  async finish(body: { date: string; path: string[] }) {
    const { people, g, puzzles } = await this.load();
    const pz = this.puzzleFor(puzzles, body.date);
    const v = checkPath(g, pz, body.path, this.distFor(g, pz.target));
    if (!v.ok) throw new Error(v.error);
    const route = playableRoute(g, pz.start, pz.target, body.date, this.distFor(g, pz.target));
    return {
      solved: v.solved, steps: v.steps, shortest: pz.shortest, shortestRoute: route, routeReasons: routeReasons(g, route),
      routePeople: Object.fromEntries(route.map((id) => [id, routePerson(people.get(id)!)])),
      routeNames: Object.fromEntries(route.map((id) => [id, people.get(id)!.name])),
      stats: { players: 1, solvedPct: v.solved ? 100 : 0, avgSteps: v.solved ? v.steps : null },
    };
  }
}

class ApiSource implements DataSource {
  private async call<T>(url: string, init?: RequestInit): Promise<T> {
    const r = await fetch(url, init);
    if (!r.ok) {
      const msg = await r.json().then((j) => j.error).catch(() => null);
      throw new Error(msg ?? `Request failed (${r.status})`);
    }
    return r.json();
  }
  today(date?: string) { return this.call<Today>(`/api/today?date=${date ?? localDateISO()}`); }
  async lookup(ids: string[], date: string) {
    return Promise.all(ids.map((id) => this.person(id, date).then((v) => v.person)));
  }
  archive() { return this.call<ArchiveDay[]>(`/api/archive?date=${localDateISO()}`); }
  person(id: string, date: string) {
    return this.call<PersonView>(`/api/person/${encodeURIComponent(id)}?date=${date}`);
  }
  finish(body: object) {
    return this.call<FinishResult>("/api/finish", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
  }
}

export const local = new LocalSource();
export const source: DataSource = USE_API ? new ApiSource() : local;
