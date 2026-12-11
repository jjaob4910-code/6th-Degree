import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_STEPS, type Card, type FinishResult } from "../../shared/game";
import { source, type PersonView, type Today } from "./api";
import { Cards } from "./components/Cards";
import { Credits } from "./components/Credits";
import { EndScreen } from "./components/EndScreen";
import { HowToPlay } from "./components/HowToPlay";
import { PersonPanel } from "./components/PersonPanel";
import { StatsDialog } from "./components/StatsDialog";
import { TargetBar } from "./components/TargetBar";
import { Trail } from "./components/Trail";
import { BackIcon, ChartIcon, HelpIcon, Logo, SearchIcon } from "./icons";
import { addHistory, loadGame, markHelpSeen, playerId, saveGame, seenHelp, type SavedGame } from "./storage";

type Dialogs = "help" | "stats" | null;

export default function App() {
  const [route, setRoute] = useState(location.hash);
  const [today, setToday] = useState<Today | null>(null);
  const [game, setGame] = useState<SavedGame | null>(null);
  const [view, setView] = useState<PersonView | null>(null);
  const [result, setResult] = useState<FinishResult | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialogs>(seenHelp() ? null : "help");
  const names = useRef(new Map<string, string>());
  const views = useRef(new Map<string, PersonView>());

  useEffect(() => {
    const on = () => setRoute(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);

  const load = useCallback(() => {
    setError(null);
    source.today().then((t) => {
      setToday(t);
      names.current.set(t.start.id, t.start.name).set(t.target.id, t.target.name);
      const saved = loadGame(t.date);
      const g = saved ?? { date: t.date, path: [t.start.id], stack: [t.start.id], startedAt: Date.now() };
      setGame(g);
      if (saved?.finished) finish(t, g);
    }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  const current = game?.stack[game.stack.length - 1];
  const steps = game ? game.path.length - 1 : 0;
  const done = !!game && !!today && (current === today.target.id || steps >= MAX_STEPS);

  useEffect(() => {
    if (!today || !current || done) return;
    const cached = views.current.get(current);
    if (cached) { setView(cached); return; }
    setBusy(true);
    source.person(current, today.date).then((v) => {
      views.current.set(current, v);
      v.cards.forEach((c: Card) => names.current.set(c.id, c.name));
      setView(v);
    }).catch((e) => setError(e.message)).finally(() => setBusy(false));
  }, [today, current, done]);

  function finish(t: Today, g: SavedGame) {
    const fin = { ...g, finished: true };
    saveGame(fin);
    source.finish({ date: t.date, playerId: playerId(), path: g.path, seconds: Math.round((Date.now() - g.startedAt) / 1000) })
      .then((r) => {
        r.shortestRoute.forEach((id) => names.current.set(id, r.routeNames[id]));
        setResult(r);
        addHistory({ date: t.date, number: t.number, solved: r.solved, steps: r.steps, shortest: r.shortest });
      })
      .catch((e) => setError(e.message));
  }

  function move(next: SavedGame) {
    setGame(next);
    saveGame(next);
    window.scrollTo({ top: 0 });
    const last = next.stack[next.stack.length - 1];
    if (today && (last === today.target.id || next.path.length - 1 >= MAX_STEPS)) finish(today, next);
  }
  const pick = (id: string) => game && !done && move({ ...game, path: [...game.path, id], stack: [...game.stack, id] });
  const back = () => {
    if (!game || done || game.stack.length < 2) return;
    const stack = game.stack.slice(0, -1);
    move({ ...game, stack, path: [...game.path, stack[stack.length - 1]] });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialog || done || !view || e.target instanceof HTMLInputElement) return;
      const n = Number(e.key);
      if (n >= 1 && n <= view.cards.length) pick(view.cards[n - 1].id);
      if (e.key === "Backspace") back();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const closeHelp = useCallback(() => { markHelpSeen(); setDialog(null); }, []);
  const closeStats = useCallback(() => setDialog(null), []);

  if (route === "#credits") return <Credits onBack={() => { location.hash = ""; }} />;

  const trailNames = (game?.path ?? []).map((id) => names.current.get(id) ?? "...");
  const searchText = done ? (result?.solved ? today?.target.name : "Out of steps") : view?.person.name ?? "";

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#" aria-label="The Sixth Degree home"><Logo /><span>The Sixth Degree</span></a>
        <div className="search" role="search" aria-label="Current person">
          <SearchIcon size={18} />
          <input value={searchText} readOnly aria-readonly="true" tabIndex={-1} aria-label="Current person" />
        </div>
        <div className="top-actions">
          <button className="icon-btn" aria-label="How to play" onClick={() => setDialog("help")}><HelpIcon /></button>
          <button className="icon-btn" aria-label="Your record" onClick={() => setDialog("stats")}><ChartIcon /></button>
        </div>
      </header>

      {today && <TargetBar target={today.target} steps={steps} />}

      <main className="page">
        {error && (
          <div className="error" role="alert">
            <p>Something went wrong: {error}</p>
            <button className="btn" onClick={() => { views.current.clear(); load(); }}>Try again</button>
          </div>
        )}
        {!today && !error && <p className="loading">Loading today's puzzle...</p>}
        {today && game && (
          <>
            <Trail names={trailNames} />
            {done && !reviewing ? (
              result ? <EndScreen number={today.number} result={result} onReview={() => setReviewing(true)} /> : <p className="loading">Checking your route...</p>
            ) : done ? (
              <section className="end">
                <h2 className="section-h">Your route</h2>
                <ol className="trail-static">{trailNames.map((n, i) => <li key={i}>{n}</li>)}</ol>
                <button className="btn" onClick={() => setReviewing(false)}>Back to results</button>
              </section>
            ) : (
              <div className="layout">
                <div className="col-main">
                  <div className="row-actions">
                    <button className="btn" onClick={back} disabled={game.stack.length < 2 || busy}>
                      <BackIcon size={18} /> Back <span className="muted">(counts as a step)</span>
                    </button>
                  </div>
                  {view && view.person.id === current ? (
                    <Cards cards={view.cards} onPick={pick} disabled={busy} />
                  ) : <p className="loading">Loading...</p>}
                </div>
                <aside className="col-side">{view && view.person.id === current && <PersonPanel person={view.person} />}</aside>
              </div>
            )}
          </>
        )}
        {/* Reserved for a single ad slot later. Intentionally empty. */}
        <div className="ad-slot" aria-hidden="true" />
      </main>

      <footer className="foot">
        <a href="#credits">Credits and sources</a>
        <span>A new puzzle every day at midnight</span>
      </footer>

      {dialog === "help" && <HowToPlay onClose={closeHelp} />}
      {dialog === "stats" && <StatsDialog onClose={closeStats} />}
    </div>
  );
}
