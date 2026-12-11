import { MAX_STEPS } from "../../../shared/game";
import { Dialog } from "./Dialog";

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose}>
      <ol className="howto">
        <li>Everyone gets the same <strong>start</strong> person and <strong>target</strong> person each day.</li>
        <li>Below the target you see who you are at now, and cards for the people they are connected to, with the reason (wife, rival, student of...).</li>
        <li>Tap a card to flip it: it shows when and where that person lived, compared with the target. Tap Go to move there. Each move is one connection.</li>
        <li>Reach the target in {MAX_STEPS} connections or fewer. Step {MAX_STEPS + 1} is a fail.</li>
        <li>Back is allowed, but it counts as a step too.</li>
      </ol>
      <p className="muted">The target's photo, birth date and origins are shown at the top as clues. A new puzzle arrives at midnight.</p>
    </Dialog>
  );
}
