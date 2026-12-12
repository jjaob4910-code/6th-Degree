import type { Card, Person } from "../../../shared/game";
import { ArrowIcon } from "../icons";
import { origins } from "./format";
import { clues, lifespan } from "./look";
import { Portrait } from "./Portrait";

export function FlipCard({ card, target, flipped, onFlip, onGo, disabled, index }: {
  card: Card; target: Person; flipped: boolean; onFlip: () => void; onGo: () => void; disabled: boolean; index: number;
}) {
  const hints = clues(card, target);
  return (
    <li className={`flip${flipped ? " is-flipped" : ""}`} style={{ "--i": index } as React.CSSProperties}>
      <div className="flip-inner">
        <button type="button" className="face front" onClick={onFlip} disabled={disabled} inert={flipped || undefined}
          aria-label={`${card.name}, ${card.reason}. Show details`}>
          <Portrait id={card.id} name={card.name} image={card.image} className="card-photo" />
          <span className="front-cap">
            <span className="front-reason">{card.reason}</span>
            <span className="front-name">{card.name}</span>
          </span>
        </button>
        <div className="face back" inert={!flipped || undefined}
          onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a")) onFlip(); }}>
          <button type="button" className="back-close" onClick={onFlip} aria-label="Turn card back over">
            <span className="cap">{card.reason}</span>
          </button>
          <h3 className="back-name">{card.name}</h3>
          <p className="back-known">{card.knownFor}</p>
          <p className="back-meta">{lifespan(card)}{origins(card) && ` · ${origins(card)}`}</p>
          <ul className="clues">
            {hints.map((h) => (
              <li key={h.label} className={h.strong ? "strong" : ""}><span className="cap">{h.label}</span>{h.text}</li>
            ))}
          </ul>
          <button type="button" className="go" onClick={onGo} disabled={disabled}>
            Go to {card.name.split(" ")[0]} <ArrowIcon size={18} />
          </button>
        </div>
      </div>
    </li>
  );
}
