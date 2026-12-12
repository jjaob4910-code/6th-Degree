import { dmy } from "../dates";
import { useEffect, useMemo, useState } from "react";
import { distancesFrom, playableRoute, MAX_STEPS, type Graph, type Person, type Puzzle } from "../../../shared/game";
import { local, localDateISO } from "../api";
import { adminLogout, isOwner, online, readAll, setOverride, type PuzzleOverride } from "../cloud";
import { Portrait } from "./Portrait";
import { AdminLogin } from "./AdminLogin";
import { Splash } from "./Splash";
import { Logo } from "../icons";
import { Justification, justify, Preview, ProfileDialog, RankCalendar, type DayStat } from "./AdminExtras";

// Owner-only admin view at #admin. Nothing links here, search engines are told not to index it,
// and every read and write is also refused by the database rules for anyone but the owner.

type Data = { people: Map<string, Person>; g: Graph; puzzles: Puzzle[] };
type Result = { solved: boolean; steps: number; archive?: boolean };
type Fb = { rating: number | null; suggestion: string; at?: string };
type Tab = "puzzles" | "rankings" | "requests";

export function Admin({ onBack }: { onBack: () => void }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [overrides, setOverrides] = useState<Record<string, PuzzleOverride>>({});
  const [results, setResults] = useState<Record<string, Record<string, Result>>>({});
  const [feedback, setFeedback] = useState<Record<string, Record<string, Fb>>>({});
  const [tab, setTab] = useState<Tab>("puzzles");
  const [editing, setEditing] = useState<{ date: string; target?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState(0);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex, nofollow, noarchive";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    isOwner().then(async (ok) => {
      setAllowed(ok);
      if (!ok) return;
      try {
        const [d, o, r, f] = await Promise.all([
          local.adminData(), readAll<unknown>("puzzles"), readAll<Result>("results"), readAll<Fb>("feedback"),
        ]);
        setData(d); setOverrides(o as unknown as Record<string, PuzzleOverride>); setResults(r); setFeedback(f);
      } catch (e) { setError((e as Error).message); }
    });
  }, [session]);

  if (allowed === null) return <Splash text="Checking access" />;
  if (!allowed && online()) return <AdminLogin onBack={onBack} onDone={() => { setAllowed(null); setSession((n) => n + 1); }} />;
  if (!allowed) {
    return (
      <main className="page admin">
        <h1>Page not found</h1>
        <button className="btn" onClick={onBack}>Back to the game</button>
      </main>
    );
  }
  if (error) return <main className="page admin"><p role="alert">Could not load admin data: {error}</p></main>;
  if (!data) return <Splash text="Loading puzzles, rankings and requests" />;

  // A day's puzzle as players see it now: the generated one, or your edit.
  const puzzleOf = (p: Puzzle) => {
    const o = overrides[p.date];
    return o ? { ...p, start: o.start, target: o.target, shortest: o.shortest, edited: true } : { ...p, edited: false };
  };

  const uses = new Map<string, string[]>();
  for (const p0 of data.puzzles) {
    const p = puzzleOf(p0);
    for (const id of [p.start, p.target]) uses.set(id, [...(uses.get(id) ?? []), p.date]);
  }

  return (
    <main className="page admin">
      <div className="admin-head">
        <h1 className="admin-brand"><Logo /><span>The Sixth Degree</span><span className="admin-badge">Admin</span></h1>
        <div className="admin-head-actions">
          <button className="btn" onClick={onBack}>Back to the game</button>
          {online() && <button className="btn" onClick={() => adminLogout().then(onBack)}>Sign out</button>}
        </div>
      </div>
      <nav className="admin-tabs" role="tablist">
        {(["puzzles", "rankings", "requests"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {t === "puzzles" ? "Puzzles" : t === "rankings" ? "Rankings" : "Target requests"}
          </button>
        ))}
      </nav>
      {tab === "puzzles" && <PuzzleList data={data} puzzleOf={puzzleOf} onEdit={(date) => setEditing({ date })} />}
      {tab === "rankings" && <Rankings data={data} puzzleOf={puzzleOf} results={results} feedback={feedback} />}
      {tab === "requests" && <Requests data={data} feedback={feedback} overrides={overrides}
        onSchedule={(target) => setEditing({ date: nextFreeDate(data.puzzles, overrides), target })} />}
      {editing && (
        <Editor data={data} uses={uses} date={editing.date} initialTarget={editing.target}
          current={puzzleOf(data.puzzles.find((p) => p.date === editing.date)!)}
          onClose={() => setEditing(null)}
          onSaved={(o) => {
            setOverrides((all) => {
              const next = { ...all };
              if (o) next[editing.date] = o; else delete next[editing.date];
              return next;
            });
            setEditing(null);
          }} />
      )}
    </main>
  );
}

function nextFreeDate(puzzles: Puzzle[], overrides: Record<string, PuzzleOverride>) {
  const today = localDateISO();
  return puzzles.find((p) => p.date > today && !overrides[p.date])?.date ?? puzzles[puzzles.length - 1].date;
}

const Face = ({ p }: { p?: Person }) => p
  ? <Portrait id={p.id} name={p.name} image={p.image} className="admin-face" />
  : <span className="admin-face" />;

function PuzzleList({ data, puzzleOf, onEdit }: { data: Data; puzzleOf: (p: Puzzle) => Puzzle & { edited: boolean }; onEdit: (d: string) => void }) {
  const today = localDateISO();
  const months = useMemo(() => [...new Set(data.puzzles.map((p) => p.date.slice(0, 7)))], [data]);
  const [month, setMonth] = useState(today.slice(0, 7));
  const rows = data.puzzles.filter((p) => p.date.startsWith(month)).map(puzzleOf);
  return (
    <section>
      <label className="admin-month">
        <span className="cap">Month</span>
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m} value={m}>{new Date(m + "-01T12:00").toLocaleDateString(undefined, { month: "long", year: "numeric" })}</option>)}
        </select>
      </label>
      <ol className="admin-list">
        {rows.map((p) => {
          const s = data.people.get(p.start), t = data.people.get(p.target);
          return (
            <li key={p.date} className={p.date === today ? "is-today" : ""}>
              <span className="admin-date"><strong>No. {p.number}</strong>{dmy(p.date)}{p.date === today && <em>Today</em>}</span>
              <span className="admin-pair"><Face p={s} />{s?.name}<span className="muted">to</span><Face p={t} />{t?.name}</span>
              <span className="admin-meta">{p.shortest} moves{p.edited && <em className="tag-edit">Edited</em>}</span>
              <button className="btn" onClick={() => onEdit(p.date)}>Edit</button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Name search over everyone in the game, most connected first. */
function PersonPicker({ data, label, value, onPick, exclude }: {
  data: Data; label: string; value: string | null; onPick: (id: string) => void; exclude?: string | null;
}) {
  const [q, setQ] = useState("");
  const chosen = value ? data.people.get(value) : undefined;
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return [...data.people.values()]
      .filter((p) => p.id !== exclude && p.name.toLowerCase().includes(s))
      .sort((a, b) => (data.g.get(b.id)?.length ?? 0) - (data.g.get(a.id)?.length ?? 0))
      .slice(0, 8);
  }, [q, data, exclude]);
  return (
    <div className="picker">
      <span className="cap">{label}</span>
      {chosen && <div className="picker-chosen"><Face p={chosen} /><div><strong>{chosen.name}</strong><span className="muted">{chosen.knownFor}</span></div></div>}
      <input type="search" value={q} placeholder={chosen ? "Search to change" : "Type a name, e.g. Barack Obama"}
        onChange={(e) => setQ(e.target.value)} aria-label={`${label}: search by name`} />
      {matches.length > 0 && (
        <ul className="picker-list">
          {matches.map((p) => (
            <li key={p.id}><button onClick={() => { onPick(p.id); setQ(""); }}>
              <Face p={p} /><span><strong>{p.name}</strong><span className="muted">{p.knownFor}</span></span>
            </button></li>
          ))}
        </ul>
      )}
      {q.trim().length >= 2 && matches.length === 0 && <p className="muted">No one by that name is in the game.</p>}
    </div>
  );
}

function Editor({ data, uses, date, current, initialTarget, onClose, onSaved }: {
  data: Data; uses: Map<string, string[]>; date: string; current: Puzzle & { edited: boolean }; initialTarget?: string;
  onClose: () => void; onSaved: (o: PuzzleOverride | null) => void;
}) {
  const [start, setStart] = useState<string | null>(initialTarget ? null : current.start);
  const [target, setTarget] = useState<string | null>(initialTarget ?? current.target);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const degree = (id: string) => data.g.get(id)?.length ?? 0;
  const today = localDateISO();

  // Good partners sit 3 to 5 moves away: hard enough to think about, still solvable.
  const suggest = (from: string | null, other: string | null) => {
    if (!from) return [];
    const d = distancesFrom(data.g, from);
    return [...d].filter(([id, n]) => n >= 3 && n <= 5 && id !== other)
      .sort((a, b) => degree(b[0]) - degree(a[0])).slice(0, 10)
      .map(([id, n]) => ({ p: data.people.get(id)!, n }));
  };
  const targetIdeas = useMemo(() => suggest(start, target), [start, target]);
  const startIdeas = useMemo(() => (start ? [] : suggest(target, start)), [start, target]);

  const route = useMemo(() => (start && target && start !== target ? playableRoute(data.g, start, target, date) : []), [start, target, data, date]);
  const moves = route.length - 1;
  const valid = start && target && start !== target && moves >= 2 && moves <= MAX_STEPS;

  // Another day that already uses this person, if any.
  const usedOn = (id: string) => (uses.get(id) ?? []).find((d) => d !== date) ?? null;
  const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  const pool = useMemo(() => [...data.people.keys()].filter((id) => degree(id) >= 8 && !usedOn(id)), [data, uses]);
  const partner = (from: string, not: string | null) => {
    const d = distancesFrom(data.g, from);
    return pool.filter((id) => { const n = d.get(id); return id !== not && n !== undefined && n >= 3 && n <= 5; });
  };
  const [note, setNote] = useState<string | null>(null);
  function fillBoth() {
    for (let i = 0; i < 200; i++) {
      const a = pick(pool), far = partner(a, null);
      if (far.length) { setStart(a); setTarget(pick(far)); setNote(null); return; }
    }
  }
  // Fill one side, keeping the other: a fresh person 3 to 5 moves from it.
  function fillOne(side: "start" | "target") {
    const other = side === "start" ? target : start;
    if (!other) { fillBoth(); return; }
    const far = partner(other, side === "start" ? start : target);
    if (!far.length) { setNote(`No unused ${side} is 3 to 5 moves from ${data.people.get(other)?.name}.`); return; }
    (side === "start" ? setStart : setTarget)(pick(far)); setNote(null);
  }

  async function save(reset = false) {
    setBusy(true); setErr(null);
    try {
      const o = reset ? null : { start: start!, target: target!, shortest: moves };
      await setOverride(date, o);
      onSaved(o);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className="admin-editor" role="dialog" aria-label={`Edit puzzle for ${dmy(date)}`}>
      <div className="admin-editor-inner">
        <div className="admin-head">
          <h2>No. {current.number} · {dmy(date)}</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        {date <= today && <p className="warn">This day has already started. Players who began it keep their saved game; others get the new puzzle.</p>}
        <div className="editor-grid">
          <div>
            <PersonPicker data={data} label="Start" value={start} onPick={setStart} exclude={target} />
            {startIdeas.length > 0 && <Ideas title="Suggested starts" ideas={startIdeas} onPick={setStart} />}
          </div>
          <div>
            <PersonPicker data={data} label="Target" value={target} onPick={setTarget} exclude={start} />
            {targetIdeas.length > 0 && <Ideas title="Suggested targets" ideas={targetIdeas} onPick={setTarget} />}
          </div>
        </div>
        <div className="fill-row">
          <span className="cap">Fill automatically</span>
          <button className="btn" onClick={fillBoth}>Both</button>
          <button className="btn" onClick={() => fillOne("start")}>Start only</button>
          <button className="btn" onClick={() => fillOne("target")}>Target only</button>
        </div>
        <p className="muted fill-note">{note ?? "Picks well-known people 3 to 5 moves apart who aren't used on another day."}</p>
        {start && target && (
          <div className="editor-route">
            <span className="cap">Shortest route</span>
            {route.length ? <p>{route.map((id) => data.people.get(id)?.name).join(" → ")} <strong>({moves} moves)</strong></p>
              : <p>These two aren't connected.</p>}
            {route.length > 0 && !valid && <p className="warn">A puzzle needs a shortest route of 2 to {MAX_STEPS} moves.</p>}
          </div>
        )}
        {start && target && route.length > 0 && <>
          <Justification notes={justify(data.g, data.people, start, target, moves, usedOn)} />
          <Preview g={data.g} people={data.people} start={start} target={target} route={route} date={date} />
        </>}
        <div className="editor-actions">
          <button className="btn primary" disabled={!valid || busy} onClick={() => save()}>{busy ? "Saving..." : "Save puzzle"}</button>
          {current.edited && <button className="btn" disabled={busy} onClick={() => save(true)}>Restore original</button>}
        </div>
        {err && <p className="warn" role="alert">Couldn't save: {err}</p>}
      </div>
    </div>
  );
}

function Ideas({ title, ideas, onPick }: { title: string; ideas: { p: Person; n: number }[]; onPick: (id: string) => void }) {
  return (
    <div className="ideas">
      <span className="cap">{title}</span>
      <ul>
        {ideas.map(({ p, n }) => (
          <li key={p.id}><button onClick={() => onPick(p.id)}><Face p={p} />{p.name}<span className="muted">{n} moves</span></button></li>
        ))}
      </ul>
    </div>
  );
}

function Rankings({ data, puzzleOf, results, feedback }: {
  data: Data; puzzleOf: (p: Puzzle) => Puzzle & { edited: boolean };
  results: Record<string, Record<string, Result>>; feedback: Record<string, Record<string, Fb>>;
}) {
  const [sort, setSort] = useState<"date" | "stars" | "solved" | "players">("date");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [profile, setProfile] = useState<Person | null>(null);
  const [day, setDay] = useState<DayStat | null>(null);
  const today = localDateISO();
  const rows = data.puzzles.filter((p) => p.date <= today).map((p0) => {
    const p = puzzleOf(p0);
    const rs = Object.values(results).map((r) => r[p.date]).filter(Boolean);
    const solved = rs.filter((r) => r.solved);
    const stars = Object.values(feedback).map((f) => f[p.date]?.rating).filter((x): x is number => typeof x === "number");
    return {
      p, players: rs.length,
      solvedPct: rs.length ? Math.round((100 * solved.length) / rs.length) : null,
      avgSteps: solved.length ? solved.reduce((s, r) => s + r.steps, 0) / solved.length : null,
      stars: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : null, ratings: stars.length,
    };
  });
  const key = (r: (typeof rows)[number]) => (sort === "stars" ? r.stars : sort === "solved" ? r.solvedPct : r.players) ?? -1;
  // Date: newest first. Others: highest first, newest first on ties.
  rows.sort((a, b) => (sort === "date" ? 0 : key(b) - key(a)) || b.p.date.localeCompare(a.p.date));
  const fmt = (n: number | null, d = 0) => (n == null ? "-" : n.toFixed(d));
  const who = (id: string) => data.people.get(id);
  const PersonBtn = ({ id }: { id: string }) => {
    const p = who(id);
    return p ? <button className="person-btn" onClick={() => setProfile(p)}><Face p={p} />{p.name}</button> : null;
  };
  const stats: DayStat[] = rows.map((r) => ({ date: r.p.date, number: r.p.number, start: who(r.p.start), target: who(r.p.target), stars: r.stars, ratings: r.ratings, players: r.players, solvedPct: r.solvedPct }));
  return (
    <section>
      <div className="admin-sort">
        <span className="cap">View</span>
        <button className={view === "list" ? "on" : ""} onClick={() => setView("list")}>List</button>
        <button className={view === "calendar" ? "on" : ""} onClick={() => setView("calendar")}>Calendar</button>
      </div>
      {view === "calendar" && <RankCalendar days={stats} today={today} onOpen={setDay} />}
      {view === "list" && <>
      <div className="admin-sort">
        <span className="cap">Sort by</span>
        {(["date", "stars", "solved", "players"] as const).map((s) => (
          <button key={s} className={sort === s ? "on" : ""} onClick={() => setSort(s)}>{s === "date" ? "Date" : s === "stars" ? "Stars" : s === "solved" ? "Solve rate" : "Players"}</button>
        ))}
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>{sort === "date" ? "#" : "Rank"}</th><th>Puzzle</th><th>Stars</th><th>Players</th><th>Solved</th><th>Avg moves</th><th>Shortest</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.p.date}>
                <td>{i + 1}</td>
                <td><strong>No. {r.p.number}</strong> {dmy(r.p.date)}<span className="rank-pair"><PersonBtn id={r.p.start} /><span className="muted">to</span><PersonBtn id={r.p.target} /></span></td>
                <td>{r.stars == null ? "-" : <>{fmt(r.stars, 1)} <span className="muted">({r.ratings})</span></>}</td>
                <td>{r.players}</td>
                <td>{r.solvedPct == null ? "-" : `${r.solvedPct}%`}</td>
                <td>{fmt(r.avgSteps, 1)}</td>
                <td>{r.p.shortest}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>}
      {day && (
        <div className="admin-editor" role="dialog" aria-label={`No. ${day.number}`} onClick={(e) => e.target === e.currentTarget && setDay(null)}>
          <div className="admin-editor-inner day-card">
            <div className="admin-head"><h2>No. {day.number} · {dmy(day.date)}</h2><button className="btn" onClick={() => setDay(null)}>Close</button></div>
            <span className="rank-pair">{day.start && <PersonBtn id={day.start.id} />}<span className="muted">to</span>{day.target && <PersonBtn id={day.target.id} />}</span>
            <dl className="hero-facts">
              <div><dt>Stars</dt><dd>{day.stars == null ? "No ratings yet" : `${day.stars.toFixed(1)} from ${day.ratings}`}</dd></div>
              <div><dt>Players</dt><dd>{day.players}</dd></div>
              <div><dt>Solved</dt><dd>{day.solvedPct == null ? "-" : `${day.solvedPct}%`}</dd></div>
            </dl>
          </div>
        </div>
      )}
      {profile && <ProfileDialog person={profile} links={data.g.get(profile.id)?.length ?? 0} onClose={() => setProfile(null)} />}
    </section>
  );
}

function Requests({ data, feedback, overrides, onSchedule }: {
  data: Data; feedback: Record<string, Record<string, Fb>>; overrides: Record<string, PuzzleOverride>; onSchedule: (id: string) => void;
}) {
  const byName = useMemo(() => new Map([...data.people.values()].map((p) => [p.name.toLowerCase(), p])), [data]);
  const scheduled = new Set([...data.puzzles.map((p) => p.target), ...Object.values(overrides).map((o) => o.target)]);
  const tally = new Map<string, { text: string; count: number; last: string }>();
  for (const days of Object.values(feedback)) {
    for (const [date, f] of Object.entries(days)) {
      const text = f.suggestion?.trim();
      if (!text) continue;
      const k = text.toLowerCase();
      const t = tally.get(k) ?? { text, count: 0, last: date };
      t.count++; if (date > t.last) t.last = date;
      tally.set(k, t);
    }
  }
  const rows = [...tally.entries()].sort((a, b) => b[1].count - a[1].count);
  if (!rows.length) return <p className="muted">No target requests yet. They appear here when players fill in "Suggest a future target".</p>;
  return (
    <ol className="admin-list requests">
      {rows.map(([k, t]) => {
        const p = byName.get(k);
        return (
          <li key={k}>
            <span className="admin-pair">{p ? <Face p={p} /> : <span className="admin-face" />}<strong>{t.text}</strong></span>
            <span className="admin-meta">{t.count} {t.count === 1 ? "request" : "requests"} · last {dmy(t.last)}</span>
            {p ? (scheduled.has(p.id)
              ? <span className="muted">Already a target</span>
              : <button className="btn" onClick={() => onSchedule(p.id)}>Use as target</button>)
              : <span className="muted">Not in the game yet</span>}
          </li>
        );
      })}
    </ol>
  );
}
