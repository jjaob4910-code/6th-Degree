import type { Card } from "../../../shared/game";
import { ArrowIcon } from "../icons";
import { Avatar } from "./Avatar";

export function Cards({ cards, onPick, disabled }: { cards: Card[]; onPick: (id: string) => void; disabled: boolean }) {
  return (
    <section aria-labelledby="links-h">
      <h2 id="links-h" className="section-h">Connected people <span>{cards.length} results</span></h2>
      <ol className="cards">
        {cards.map((c) => (
          <li key={c.id}>
            <button className="card" onClick={() => onPick(c.id)} disabled={disabled}>
              <Avatar name={c.name} image={c.image} size={52} />
              <span className="card-text">
                <span className="reason">{c.reason}</span>
                <span className="card-name">{c.name}</span>
                <span className="card-known">{c.knownFor}</span>
              </span>
              <ArrowIcon size={18} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
