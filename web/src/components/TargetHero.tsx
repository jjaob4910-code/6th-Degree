import { useState } from "react";
import { MAX_STEPS, type Person } from "../../../shared/game";
import { origins } from "./format";
import { lifespan } from "./look";
import { Portrait } from "./Portrait";

export function TargetHero({ target, steps, done }: { target: Person; steps: number; done: boolean }) {
  const [bioOpen, setBioOpen] = useState(false);
  return (
    <section className="hero" aria-label="Today's target">
      <Portrait id={target.id} name={target.name} image={target.image} className="hero-photo" />
      <div className="hero-text">
        <p className="cap">Target</p>
        <h1 className="hero-name">{target.name}</h1>
        <p className="hero-known">{target.knownFor}</p>
        {target.bio && (
          <button type="button" className="link-btn bio-toggle" aria-expanded={bioOpen} onClick={() => setBioOpen((o) => !o)}>
            {bioOpen ? "Less about them" : "More about them"}
          </button>
        )}
        {target.bio && (
          <p className={`hero-bio${bioOpen ? " open" : ""}`}>
            {target.bio}
            {target.bioSource === "wikipedia" && (
              <span className="hero-bio-src"> From <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent((target.wikiTitle ?? target.name).replace(/ /g, "_"))}`} target="_blank" rel="noreferrer">Wikipedia</a>, CC BY-SA</span>
            )}
          </p>
        )}
      </div>
      <div className="hero-foot">
        <dl className="hero-facts">
          <div><dt>Lived</dt><dd>{lifespan(target)}</dd></div>
          {origins(target) && <div><dt>From</dt><dd>{origins(target)}</dd></div>}
        </dl>
        <div className="moves" aria-label={`Step ${steps} of ${MAX_STEPS}`}>
          <span className="cap">{done ? "Moves used" : "Moves"}</span>
          <ol>
            {Array.from({ length: MAX_STEPS }, (_, i) => (
              <li key={i} className={i < steps ? "used" : ""} aria-hidden="true" />
            ))}
          </ol>
          <span className="moves-left">{done ? `${steps} of ${MAX_STEPS}` : `${MAX_STEPS - steps} left`}</span>
        </div>
      </div>
    </section>
  );
}
