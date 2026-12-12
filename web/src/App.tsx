import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_STEPS, type Card, type FinishResult, type Person } from "../../shared/game";
import { ShortRoute } from "./components/ShortRoute";
import { localDateISO, source, type PersonView, type Today } from "./api";
import { recordResult } from "./cloud";
import { play, setSoundOn, soundOn } from "./sound";
import { Splash } from "./components/Splash";
import { dmy } from "./dates";
import { Admin } from "./components/Admin";
import { ArchiveDialog } from "./components/ArchiveDialog";
import { FlipCard } from "./components/FlipCard";
import { HereStrip } from "./components/HereStrip";
import { RouteLine, type Node } from "./components/RouteLine";
import { TargetHero } from "./components/TargetHero";
import { Credits } from "./components/Credits";
import { INSTAGRAM, Privacy } from "./components/Privacy";
import { EndScreen } from "./components/EndScreen";
import { HowToPlay } from "./components/HowToPlay";
import { MoveFeedback, type Grade } from "./components/MoveFeedback";
import { StatsDialog } from "./components/StatsDialog";
import { BackIcon, CalendarIcon, SoundOffIcon, SoundOnIcon, ChartIcon, HelpIcon, Logo } from "./icons";
import { addArchiveResult, addHistory, loadArchiveGame, loadGame, saveArchiveGame, markHelpSeen, playerId, saveGame, seenHelp, type SavedGame } from "./storage";

type Dialogs = "help" | "stats" | "archive" | null;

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
  const info = useRef(new Map<string, Node>());
  const [flipped, setFlipped] = useState<string | null>(null);
  // Archive: a past day being replayed. Saved apart from the daily game; never counts to the streak.
  const [archive, setArchive] = useState<string | null>(null);
  const [sound, setSound] = useState(soundOn);
  const views = useRef(new Map<string, PersonView>());

  useEffect(() => {
    const on = () => setRoute(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);

  const load = useCallback(() => {
    setError(null);
    lastDist.current = undefined; graded.current = true; setFeedback(null); setResult(null); setView(null); setReviewing(false); setFlipped(null); views.current.clear();
    source.today(archive ?? undefined).then((t) => {
      setToday(t);
      names.current.set(t.start.id, t.start.name).set(t.target.id, t.target.name);
      info.current.set(t.start.id, t.start).set(t.target.id, t.target);
      const prev = archive != null ? loadArchiveGame(t.date) : loadGame(t.date);
      // A save from an older data build can name a different start: start fresh then.
      const saved = prev?.path[0] === t.start.id && prev.stack[0] === t.start.id ? prev : null;
      const g = saved ?? { date: t.date, path: [t.start.id], stack: [t.start.id], startedAt: Date.now() };
      setGame(g);
      // A restored game knows only ids: fetch names and photos for everyone on its route.
      const unknown = [...new Set(g.path)].filter((id) => !info.current.has(id));
      if (unknown.length) {
        source.lookup(unknown, t.date).then((ps) => {
          ps.forEach((p) => { names.current.set(p.id, p.name); info.current.set(p.id, p); });
          setGame((cur) => (cur ? { ...cur } : cur)); // re-render the route
        }).catch(() => { /* names stay as dots; the game still works */ });
      }
      if (saved?.finished) finish(t, g);
    }).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archive]);
  useEffect(load, [load]);

  const current = game?.stack[game.stack.length - 1];
  const steps = game ? game.path.length - 1 : 0;
  const done = !!game && !!today && (current === today.target.id || steps >= MAX_STEPS);

  useEffect(() => {
    if (!today || !current || done) return;
    const cached = views.current.get(current);
    if (cached) { setView(cached); grade(cached); return; }
    setBusy(true);
    source.person(current, today.date).then((v) => {
      views.current.set(current, v);
      v.cards.forEach((c: Card) => { names.current.set(c.id, c.name); if (!info.current.has(c.id)) info.current.set(c.id, c); });
      info.current.set(v.person.id, v.person);
      setView(v);
      grade(v);
    }).catch((e) => setError(e.message)).finally(() => setBusy(false));
  }, [today, current, done]);

  // Move feedback: compare how far the new person is from the target with the last one.
  const lastDist = useRef<number | undefined>(undefined);
  const graded = useRef(true);
  const [feedback, setFeedback] = useState<{ key: number; grade: Grade; person: Person } | null>(null);
  function grade(v: PersonView) {
    const before = lastDist.current;
    lastDist.current = v.dist;
    if (graded.current || before == null || v.dist == null) { graded.current = true; return; }
    graded.current = true;
    const g = v.dist < before ? "perfect" : v.dist === before ? "okay" : "bad";
    play(g);
    setFeedback({ key: Date.now(), grade: g, person: v.person });
  }

  function finish(t: Today, g: SavedGame) {
    const fin = { ...g, finished: true };
    save(fin);
    source.finish({ date: t.date, playerId: playerId(), path: g.path, seconds: Math.round((Date.now() - g.startedAt) / 1000) })
      .then((r) => {
        r.shortestRoute.forEach((id) => names.current.set(id, r.routeNames[id]));
        setResult(r);
        recordResult(t.date, { solved: r.solved, steps: r.steps, archive: archive != null });
        if (archive != null) addArchiveResult(t.date, { solved: r.solved, steps: r.steps });
        else addHistory({ date: t.date, number: t.number, solved: r.solved, steps: r.steps, shortest: r.shortest });
      })
      .catch((e) => setError(e.message));
  }

  const save = (g: SavedGame) => (archive != null ? saveArchiveGame(g) : saveGame(g));
  function openDay(date: string) {
    setDialog(null);
    setArchive(date === localDateISO() ? null : date);
    window.scrollTo({ top: 0 });
  }

  // Logo and title: always back to today's puzzle, fresh from storage.
  function goToday(e: React.MouseEvent) {
    e.preventDefault();
    setDialog(null);
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    setRoute("");
    if (archive != null) setArchive(null);
    else { views.current.clear(); load(); }
    window.scrollTo({ top: 0 });
  }

  function move(next: SavedGame) {
    graded.current = false;
    setGame(next);
    save(next);
    setFlipped(null);
    const last = next.stack[next.stack.length - 1];
    const ending = !!today && (last === today.target.id || next.path.length - 1 >= MAX_STEPS);
    // On phones, keep the route and the next choices in view instead of jumping back to the target.
    const route = document.querySelector(".here") ?? document.querySelector(".route");
    if (!ending && route && window.matchMedia("(max-width: 759px)").matches) route.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
    if (ending && today) {
      play(last === today.target.id ? "solved" : "failed");
      finish(today, next);
    }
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
      if (n >= 1 && n <= view.cards.length) setFlipped(view.cards[n - 1].id);
      if (e.key === "Escape") setFlipped(null);
      if (e.key === "Backspace") back();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const closeHelp = useCallback(() => { markHelpSeen(); setDialog(null); }, []);
  const closeStats = useCallback(() => setDialog(null), []);

  if (route === "#admin") return <Admin onBack={() => { location.hash = ""; }} />;
  if (route === "#privacy") return <Privacy onBack={() => { location.hash = ""; }} />;
  if (route === "#credits") return <Credits onBack={() => { location.hash = ""; }} />;

  const routeNodes: Node[] = (game?.stack ?? []).map((id, i, st) => {
    const base = info.current.get(id) ?? { id, name: names.current.get(id) ?? "..." };
    const reason = i === 0 ? "Start" : views.current.get(st[i - 1])?.cards.find((c) => c.id === id)?.reason;
    return { id, name: base.name, image: base.image, reason };
  });

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#" aria-label="The Sixth Degree, go to today's puzzle" onClick={goToday}><Logo /><span>The Sixth Degree</span></a>
        {today && <span className="cap issue">{archive != null && <span className="tag" title={dmy(today.date)}>Archive</span>}No. {today.number}</span>}
        <div className="top-actions">
          <button className="icon-btn" aria-label={sound ? "Sound on. Turn sound off" : "Sound off. Turn sound on"} aria-pressed={sound}
            onClick={() => { const on = !sound; setSoundOn(on); setSound(on); if (on) play("perfect", true); }}>
            {sound ? <SoundOnIcon /> : <SoundOffIcon />}
          </button>
          <button className="icon-btn" aria-label="How to play" onClick={() => setDialog("help")}><HelpIcon /></button>
          <button className="icon-btn" aria-label="Archive" onClick={() => setDialog("archive")}><CalendarIcon /></button>
          <button className="icon-btn" aria-label="Your record" onClick={() => setDialog("stats")}><ChartIcon /></button>
        </div>
      </header>

      <main className="page">
        {error && (
          <div className="error" role="alert">
            <p>Something went wrong: {error}</p>
            <button className="btn" onClick={() => { views.current.clear(); load(); }}>Try again</button>
          </div>
        )}
        {!today && !error && <Splash text={archive != null ? "Opening the archive puzzle" : "Finding today's connections"} />}
        {today && game && (
          <>
            <TargetHero target={today.target} steps={steps} done={done} />
            <RouteLine nodes={routeNodes} target={{ id: today.target.id, name: today.target.name, image: today.target.image }}
              reached={current === today.target.id} />
            {done && !reviewing ? (
              result ? <EndScreen date={today.date} number={today.number} result={result} start={today.start} target={today.target} path={game.path} onReview={() => setReviewing(true)}
                onArchive={() => setDialog("archive")} onToday={archive != null ? () => openDay(localDateISO()) : undefined} archive={archive != null} /> : <p className="loading">Checking your route...</p>
            ) : done ? (
              <section className="end">
                <h2 className="cap">The shortest route</h2>
                {result && <ShortRoute result={result} />}
                <button className="btn" onClick={() => setReviewing(false)}>Back to results</button>
              </section>
            ) : view && view.person.id === current ? (
              <>
                <HereStrip person={view.person} isStart={game.stack.length === 1} />
                <div className="pick-head">
                  <h2>Who next?</h2>
                  <p className="muted">Tap a card to see clues.</p>
                  <button className="btn" onClick={back} disabled={game.stack.length < 2 || busy}>
                    <BackIcon size={18} /> Back <span className="muted">(uses a move)</span>
                  </button>
                </div>
                <ol className="grid">
                  {view.cards.map((c, i) => (
                    <FlipCard key={`${current}-${c.id}`} card={c} target={today.target} index={i}
                      flipped={flipped === c.id} disabled={busy}
                      onFlip={() => setFlipped((f) => (f === c.id ? null : c.id))} onGo={() => pick(c.id)} />
                  ))}
                </ol>
              </>
            ) : <p className="loading">Loading...</p>}
          </>
        )}
        {/* Reserved for a single ad slot later. Intentionally empty. */}
        <div className="ad-slot" aria-hidden="true" />
      </main>

      <footer className="foot">
        <nav className="foot-links">
          <a href="#credits">Credits and sources</a>
          <a href="#privacy">Privacy</a>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer">Contact: @thesixthdegree.io</a>
        </nav>
        <span>A new puzzle every day at midnight</span>
      </footer>

      {feedback && <MoveFeedback key={feedback.key} grade={feedback.grade} person={feedback.person} onDone={() => setFeedback(null)} />}
      {dialog === "help" && <HowToPlay onClose={closeHelp} />}
      {dialog === "stats" && <StatsDialog onClose={closeStats} />}
      {dialog === "archive" && <ArchiveDialog current={today?.date ?? localDateISO()} onPick={openDay} onClose={closeStats} />}
    </div>
  );
}
