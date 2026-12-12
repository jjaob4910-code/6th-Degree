import { useEffect, useRef } from "react";
import type { Person } from "../../../shared/game";
import { Portrait } from "./Portrait";

export type Grade = "perfect" | "okay" | "bad";

const TEXT: Record<Grade, [string, string]> = {
  perfect: ["Perfect", "One step closer"],
  okay: ["Okay", "No closer"],
  bad: ["Not good", "Further away"],
};

/** A short toast after each move: how the move changed the distance to the target. */
export function MoveFeedback({ grade, person, onDone }: { grade: Grade; person: Person; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), 1900);
    return () => clearTimeout(t);
  }, []);
  const [word, sub] = TEXT[grade];
  return (
    <div className={`move-fb fb-${grade}`} role="status" aria-live="polite">
      <span className="fb-face">
        <Portrait id={person.id} name={person.name} image={person.image} className="fb-photo" />
        <span className="fb-mark" aria-hidden="true">{grade === "perfect" ? "✓" : grade === "okay" ? "–" : "✕"}</span>
      </span>
      <span className="fb-text">
        <strong>{word}</strong>
        <span>{sub}</span>
      </span>
    </div>
  );
}
