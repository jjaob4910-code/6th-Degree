import type { Person } from "../../../shared/game";
import { MAX_STEPS } from "../../../shared/game";
import { TargetIcon } from "../icons";
import { Avatar } from "./Avatar";
import { fmtDate, origins } from "./format";

export function TargetBar({ target, steps }: { target: Person; steps: number }) {
  const left = MAX_STEPS - steps;
  return (
    <section className="target-bar" aria-label="Target">
      <Avatar name={target.name} image={target.image} size={44} />
      <div className="target-text">
        <div className="eyebrow"><TargetIcon size={13} /> Find</div>
        <div className="target-name">{target.name}</div>
        <div className="target-meta">b. {fmtDate(target.born)}{origins(target) && ` · ${origins(target)}`}</div>
      </div>
      <div className={`step-count${left <= 1 ? " warn" : ""}`} aria-live="polite">
        <strong>Step {steps} of {MAX_STEPS}</strong>
        <span>fail at {MAX_STEPS + 1}</span>
      </div>
    </section>
  );
}
