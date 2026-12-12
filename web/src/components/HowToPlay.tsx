import type React from "react";
import { MAX_STEPS } from "../../../shared/game";
import { Dialog } from "./Dialog";
import { Portrait } from "./Portrait";
import type { Person } from "../../../shared/game";

// Well-known example pair for step 1 (photos credited below the steps).
const EX_START: Person = { id: "Q26876", name: "Taylor Swift", image: { file: "Q26876.jpg", author: "iHeartRadioCA", licence: "CC BY 3.0", sourceUrl: "https://commons.wikimedia.org/wiki/File:Taylor_Swift_at_the_2023_MTV_Video_Music_Awards_(3).png" } } as Person;
const EX_TARGET: Person = { id: "Q76", name: "Barack Obama", image: { file: "Q76.jpg", author: "Official White House Photo by Pete Souza", licence: "Public domain", sourceUrl: "https://commons.wikimedia.org/wiki/File:President_Barack_Obama.jpg" } } as Person;

const S = { fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;

function PathPic() {
  const start = EX_START, target = EX_TARGET;
  return (
    <span className="ht-path" title="Photos: Taylor Swift by iHeartRadioCA, CC BY 3.0; Barack Obama by Pete Souza, public domain (Wikimedia Commons)">
      <svg viewBox="0 0 120 56" aria-hidden="true"><path d="M30 28 C50 6 70 50 90 28" {...S} strokeDasharray="2 6" strokeLinecap="round" className="ht-red" /></svg>
      <Portrait id={start.id} name={start.name} image={start.image} className="ht-face" />
      <Portrait id={target.id} name={target.name} image={target.image} className="ht-face right" />
    </span>
  );
}
function CardsPic() {
  const c = (x: number, r: string, hue: string) => (
    <g key={r}>
      <rect x={x} y="6" width="34" height="44" rx="3" fill={hue} />
      <rect x={x + 3} y="36" width="28" height="11" rx="2" className="ht-card" />
      <text x={x + 17} y="44.5" className="ht-tiny">{r}</text>
    </g>
  );
  return <svg viewBox="0 0 120 56" aria-hidden="true">{c(2, "wife", "#b98a5a")}{c(43, "rival", "#6f8fb0")}{c(84, "pupil", "#8aa07a")}</svg>;
}
function GoPic() {
  return (
    <svg viewBox="0 0 120 56" aria-hidden="true">
      <rect x="8" y="4" width="40" height="48" rx="3" className="ht-card" stroke="currentColor" strokeWidth="1.5" />
      <text x="28" y="20" className="ht-tiny">b. 1920</text><text x="28" y="32" className="ht-tiny">Paris</text>
      <path d="M56 28 h14 m-5 -5 l5 5 l-5 5" {...S} strokeLinecap="round" />
      <rect x="78" y="16" width="34" height="24" rx="12" className="ht-ink" /><text x="95" y="32" className="ht-lbl inv">Go</text>
    </svg>
  );
}
function MovesPic() {
  return (
    <svg viewBox="0 0 120 56" aria-hidden="true">
      {Array.from({ length: MAX_STEPS }, (_, i) => <circle key={i} cx={10 + i * 15} cy="24" r="6" className="ht-ink" />)}
      <g className="ht-red" {...S} strokeLinecap="round"><path d="M100 18 l12 12 M112 18 l-12 12" /></g>
      <text x="48" y="48" className="ht-tiny muted-t">1 to {MAX_STEPS}</text><text x="106" y="48" className="ht-tiny muted-t">{MAX_STEPS + 1}</text>
    </svg>
  );
}
function BackPic() {
  return (
    <svg viewBox="0 0 120 56" aria-hidden="true">
      <path d="M78 34 H40 m8 -8 l-8 8 l8 8" {...S} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="92" cy="34" r="10" className="ht-ink" /><text x="92" y="38" className="ht-lbl inv">+1</text>
    </svg>
  );
}

const STEPS: [() => React.ReactElement, React.ReactNode][] = [
  [PathPic, <>Link the <strong>start</strong> person to the <strong>target</strong>, like Taylor Swift to Barack Obama.</>],
  [CardsPic, <>Each card is someone your current person is connected to.</>],
  [GoPic, <>Tap a card to see when and where they lived. Tap <strong>Go</strong> to move there.</>],
  [MovesPic, <>Reach the target in <strong>{MAX_STEPS} moves</strong> or fewer. More than {MAX_STEPS} is a fail.</>],
  [BackPic, <><strong>Back</strong> is allowed, but it costs a move.</>],
];

const LABELS: [string, string][] = [
  ["Contemporary", "Mentioned in each other's story, without a clearer link."],
  ["Spouse, Partner, Relative", "Married, together, or family."],
  ["Friend, Ally, Supporter", "On the same side."],
  ["Rival, Opponent, Critic", "Competed, fought or spoke against each other."],
  ["Influence, Influenced", "One inspired the other."],
  ["Teacher, Student, Mentor", "One taught the other."],
  ["Co-star, Director, Collaborator", "Worked together."],
  ["Successor, Predecessor, Appointee", "Held the same role, one after the other, or one appointed the other."],
  ["Met, Correspondent, Interviewed", "Met, wrote letters, or did an interview."],
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose}>
      <ol className="howto-v">
        {STEPS.map(([Pic, text], i) => (
          <li key={i}><span className="ht-pic"><Pic /></span><span className="ht-txt"><b className="ht-n">{i + 1}.</b><span>{text}</span></span></li>
        ))}
      </ol>
      <h3 className="ht-h">What the labels mean</h3>
      <dl className="ht-labels">
        {LABELS.map(([k, v]) => <div key={k}><dt>{k.split(", ").map((t) => <span key={t} className="ht-chip">{t}</span>)}</dt><dd>{v}</dd></div>)}
      </dl>
      <p className="muted">Use the target's photo, birth date and origins as clues. New puzzle resets at midnight.</p>
    </Dialog>
  );
}
