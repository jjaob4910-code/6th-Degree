import { useMemo, useState } from "react";
import { distancesFrom, visibleNeighbours, type Graph, type Person } from "../../../shared/game";
import { BackIcon } from "../icons";
import { dmy } from "../dates";
import { Dialog } from "./Dialog";
import { origins } from "./format";
import { lifespan, yearOf } from "./look";
import { Portrait } from "./Portrait";

// Pieces of the admin view: puzzle preview, the "why this pair works" notes, a person's
// profile, and the rankings calendar.

/** How many different shortest routes join a and b (BFS path count). */
export function routeCount(g: Graph, a: string, b: string) {
  const dist = new Map([[a, 0]]), ways = new Map([[a, 1]]);
  const q = [a];
  for (let i = 0; i < q.length; i++) {
    const u = q[i];
    if (u === b) break;
    for (const n of g.get(u) ?? []) {
      if (!dist.has(n.id)) { dist.set(n.id, dist.get(u)! + 1); ways.set(n.id, 0); q.push(n.id); }
      if (dist.get(n.id) === dist.get(u)! + 1) ways.set(n.id, ways.get(n.id)! + ways.get(u)!);
    }
  }
  return ways.get(b) ?? 0;
}

type Note = { tone: "good" | "ok" | "warn"; title: string; text: string };

/** Plain-language reasons this start and target make a good (or weak) puzzle. */
export function justify(g: Graph, people: Map<string, Person>, startId: string, targetId: string, moves: number, usedOn: (id: string) => string | null): Note[] {
  const s = people.get(startId)!, t = people.get(targetId)!;
  const deg = (id: string) => g.get(id)?.length ?? 0;
  const notes: Note[] = [];
  notes.push(moves >= 3 && moves <= 5
    ? { tone: "good", title: "Challenging", text: `The shortest route is ${moves} moves: enough to need a plan, with room to spare before ${6}.` }
    : moves === 2
      ? { tone: "warn", title: "Easy", text: "Only 2 moves. Most players will solve it straight away." }
      : { tone: "warn", title: "Very hard", text: `${moves} moves leaves almost no room for a wrong turn.` });
  const routes = routeCount(g, startId, targetId);
  notes.push(routes >= 3
    ? { tone: "good", title: "Fair", text: `There are ${routes} different shortest routes, so more than one line of thinking works.` }
    : { tone: "ok", title: "One way through", text: routes === 1 ? "There is a single shortest route, so it rewards a specific insight." : "There are 2 shortest routes." });
  const sb = yearOf(s.born), tb = yearOf(t.born), sd = yearOf(s.died) ?? 2026, td = yearOf(t.died) ?? 2026;
  if (sb != null && tb != null) {
    const gap = Math.abs(sb - tb);
    const overlap = Math.min(sd, td) - Math.max(sb, tb);
    notes.push(overlap < 0
      ? { tone: "good", title: "Fun", text: `They never shared a lifetime: born ${gap} years apart, so the link feels surprising.` }
      : gap >= 40
        ? { tone: "good", title: "Fun", text: `Born ${gap} years apart, from different generations.` }
        : { tone: "ok", title: "Close in time", text: `Born ${gap} years apart, so the link may feel familiar.` });
  }
  if (s.country && t.country) {
    notes.push(s.country !== t.country
      ? { tone: "good", title: "Far apart", text: `${s.country} to ${t.country}: the route has to cross borders.` }
      : { tone: "ok", title: "Same country", text: `Both are from ${s.country}.` });
  }
  const [ds, dt] = [deg(startId), deg(targetId)];
  notes.push(Math.min(ds, dt) >= 6
    ? { tone: "good", title: "Recognisable", text: `Both are well connected (${ds} and ${dt} links), so players have options and likely know the names.` }
    : { tone: "warn", title: "Obscure", text: `${ds < dt ? s.name : t.name} has only ${Math.min(ds, dt)} links, which can make the puzzle feel narrow.` });
  for (const [p, role] of [[s, "start"], [t, "target"]] as const) {
    const d = usedOn(p.id);
    if (d) notes.push({ tone: "warn", title: "Repeat", text: `${p.name} is already used as a start or target on ${dmy(d)} (chosen here as the ${role}).` });
  }
  return notes;
}

export function Justification({ notes }: { notes: Note[] }) {
  const score = notes.filter((n) => n.tone === "good").length;
  return (
    <div className="justify">
      <span className="cap">Why this pair works · {score} of {notes.length} strong</span>
      <ul>
        {notes.map((n) => <li key={n.title + n.text} className={`j-${n.tone}`}><strong>{n.title}.</strong> {n.text}</li>)}
      </ul>
    </div>
  );
}

/** How the day looks to a player: target, start and the first choices. */
export function Preview({ g, people, start, target, route, date }: { g: Graph; people: Map<string, Person>; start: string; target: string; route: string[]; date: string }) {
  const [reveal, setReveal] = useState(false);
  const s = people.get(start)!, t = people.get(target)!;
  const first = visibleNeighbours(g, start, date, distancesFrom(g, target));
  return (
    <div className="preview">
      <span className="cap">Player preview</span>
      <div className="preview-pair">
        {[["Start", s], ["Target", t]].map(([label, p]) => {
          const q = p as Person;
          return (
            <div key={label as string} className="preview-person">
              <Portrait id={q.id} name={q.name} image={q.image} className="preview-face" />
              <span className="cap">{label as string}</span>
              <strong>{q.name}</strong>
              <span className="muted">{q.knownFor}</span>
              <span className="muted">{lifespan(q)}{origins(q) && ` · ${origins(q)}`}</span>
            </div>
          );
        })}
      </div>
      <span className="cap">First choices ({g.get(start)?.length ?? 0})</span>
      <ul className="preview-cards">
        {first.map((n) => {
          const p = people.get(n.id);
          return p ? <li key={n.id}><Portrait id={p.id} name={p.name} image={p.image} className="preview-card" /><span>{p.name}</span></li> : null;
        })}
      </ul>
      <button className="link-btn" onClick={() => setReveal((r) => !r)}>{reveal ? "Hide solution" : "Show the shortest route"}</button>
      {reveal && (
        <ol className="preview-route">
          {route.map((id) => { const p = people.get(id)!; return <li key={id}><Portrait id={p.id} name={p.name} image={p.image} className="preview-card" /><span>{p.name}</span></li>; })}
        </ol>
      )}
    </div>
  );
}

export function ProfileDialog({ person, links, onClose }: { person: Person; links: number; onClose: () => void }) {
  return (
    <Dialog title={person.name} onClose={onClose}>
      <div className="profile">
        <Portrait id={person.id} name={person.name} image={person.image} className="profile-face" />
        <p><strong>{person.knownFor}</strong></p>
        <dl className="hero-facts">
          <div><dt>Lived</dt><dd>{lifespan(person)}</dd></div>
          {origins(person) && <div><dt>From</dt><dd>{origins(person)}</dd></div>}
          <div><dt>Links</dt><dd>{links} people in the game</dd></div>
        </dl>
        {person.bio && <p className="muted">{person.bio}</p>}
      </div>
    </Dialog>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const pad = (n: number) => String(n).padStart(2, "0");

export type DayStat = { date: string; number: number; target?: Person; start?: Person; stars: number | null; ratings: number; players: number; solvedPct: number | null };

/** Rankings as a month calendar: each day shows the target's photo, stars and solve rate. */
export function RankCalendar({ days, today, onOpen }: { days: DayStat[]; today: string; onOpen: (d: DayStat) => void }) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const [month, setMonth] = useState(today.slice(0, 7));
  const first = days.reduce((m, d) => (d.date < m ? d.date : m), today).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const shift = (k: number) => { const d = new Date(y, m - 1 + k, 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  return (
    <div className="rank-cal">
      <div className="cal-head">
        <button className="icon-btn" aria-label="Previous month" disabled={month <= first} onClick={() => shift(-1)}><BackIcon size={20} /></button>
        <h3>{MONTHS[m - 1]} {y}</h3>
        <button className="icon-btn flip" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => shift(1)}><BackIcon size={20} /></button>
      </div>
      <ol className="cal">
        {WEEK.map((w, i) => <li key={`w${i}`} className="cal-wd" aria-hidden="true">{w}</li>)}
        {Array.from({ length: lead }, (_, i) => <li key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const date = `${month}-${pad(i + 1)}`, d = byDate.get(date);
          return (
            <li key={date}>
              {d ? (
                <button className={`cal-day${date === today ? " is-today" : ""}`} onClick={() => onOpen(d)}
                  aria-label={`No. ${d.number}, ${dmy(date)}, ${d.stars == null ? "no ratings" : `${d.stars.toFixed(1)} stars`}, ${d.players} players`}>
                  {d.target && <Portrait id={d.target.id} name={d.target.name} image={d.target.image} className="cal-face" />}
                  <span className="cal-num">{i + 1}</span>
                  <span className="cal-stat">{d.stars == null ? "-" : `${d.stars.toFixed(1)}★`}{d.solvedPct != null && ` ${d.solvedPct}%`}</span>
                </button>
              ) : <span className="cal-day is-off">{i + 1}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
