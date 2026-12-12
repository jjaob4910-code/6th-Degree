import { useEffect, useMemo, useState } from "react";
import { localDateISO, source, type ArchiveDay } from "../api";
import { BackIcon } from "../icons";
import { dayStatus } from "../storage";
import { Dialog } from "./Dialog";
import { dmy } from "../dates";
import { Portrait } from "./Portrait";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const ym = (d: string) => d.slice(0, 7);
const pad = (n: number) => String(n).padStart(2, "0");
const LABEL = { solved: "solved", failed: "not solved", started: "in progress" } as const;

/** Month calendar of past puzzles. Days with a puzzle can be tapped to play them. */
export function ArchiveDialog({ current, onPick, onClose }: { current: string; onPick: (date: string) => void; onClose: () => void }) {
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = localDateISO();
  const [month, setMonth] = useState(ym(current));
  const [focus, setFocus] = useState(current);
  useEffect(() => { source.archive().then(setDays).catch((e) => setError(e.message)); }, []);
  const status = useMemo(dayStatus, []);
  const byDate = useMemo(() => new Map((days ?? []).map((d) => [d.date, d])), [days]);
  const first = days?.[0]?.date ?? today;

  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
  const count = new Date(y, m, 0).getDate();
  const shift = (k: number) => { const d = new Date(y, m - 1 + k, 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  const solved = Object.entries(status).filter(([d, s]) => s === "solved" && ym(d) === month).length;
  const played = (days ?? []).filter((d) => ym(d.date) === month).length;

  return (
    <Dialog title="Archive" onClose={onClose} className="dialog-wide">
      <div className="cal-head">
        <button className="icon-btn" aria-label="Previous month" disabled={month <= ym(first)} onClick={() => shift(-1)}><BackIcon size={20} /></button>
        <h3>{MONTHS[m - 1]} {y}</h3>
        <button className="icon-btn flip" aria-label="Next month" disabled={month >= ym(today)} onClick={() => shift(1)}><BackIcon size={20} /></button>
      </div>
      {error ? <p className="muted">Could not load the archive: {error}</p> : (
        <ol className="cal" aria-label={`${MONTHS[m - 1]} ${y}`}>
          {WEEK.map((w, i) => <li key={`w${i}`} className="cal-wd" aria-hidden="true">{w}</li>)}
          {Array.from({ length: lead }, (_, i) => <li key={`b${i}`} />)}
          {Array.from({ length: count }, (_, i) => {
            const date = `${month}-${pad(i + 1)}`, day = byDate.get(date), st = status[date];
            const cls = ["cal-day", st && `is-${st}`, date === today && "is-today", date === current && "is-current"].filter(Boolean).join(" ");
            return (
              <li key={date}>
                {day ? (
                  <button className={cls} onClick={() => onPick(date)}
                    title={`${dmy(date)} · No. ${day.number}`}
                    onMouseEnter={() => setFocus(date)} onFocus={() => setFocus(date)}
                    aria-label={`No. ${day.number}, ${dmy(date)}${day.target ? `, target ${day.target.name}` : ""}${st ? `, ${LABEL[st]}` : ""}${date === today ? ", today" : ""}`}>
                    {day.target && <Portrait id={day.target.id} name={day.target.name} image={day.target.image} className="cal-face" />}
                    <span className="cal-num">{i + 1}</span>
                  </button>
                ) : <span className="cal-day is-off">{i + 1}</span>}
              </li>
            );
          })}
        </ol>
      )}
      {byDate.get(focus) && (
        <p className="cal-caption" aria-hidden="true">
          <strong>{dmy(focus)}</strong> · No. {byDate.get(focus)!.number}
          {byDate.get(focus)!.target && <> · Target: {byDate.get(focus)!.target!.name}</>}
          {status[focus] && <> · {LABEL[status[focus]]}</>}
        </p>
      )}
      <ul className="cal-key">
        <li><span className="dot is-solved" />Solved</li>
        <li><span className="dot is-failed" />Not solved</li>
        <li><span className="dot is-started" />In progress</li>
      </ul>
      <p className="muted cal-note">{played ? `${solved} of ${played} solved this month. ` : ""}Archive games don't count towards your streak.</p>
    </Dialog>
  );
}
