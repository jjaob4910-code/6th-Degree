import { useState } from "react";
import type { Person } from "../../../shared/game";
import { origins } from "./format";
import { lifespan } from "./look";
import { Portrait } from "./Portrait";

export function HereStrip({ person, isStart }: { person: Person; isStart: boolean }) {
  const [open, setOpen] = useState(false);
  const wiki = person.wikiTitle ? `https://en.wikipedia.org/wiki/${encodeURIComponent(person.wikiTitle.replace(/ /g, "_"))}` : undefined;
  return (
    <section className="here" aria-labelledby="here-name">
      <Portrait id={person.id} name={person.name} image={person.image} className="here-photo" credit />
      <div className="here-text">
        <p className="cap">{isStart ? "You start at" : "You are at"}</p>
        <h2 id="here-name">{person.name}</h2>
        <p className="here-known">{person.knownFor} · {lifespan(person)}{origins(person) && ` · ${origins(person)}`}</p>
        <button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Hide bio" : "Read bio"}
        </button>
        {open && (
          <p className="here-bio">{person.bio} <span className="source">From <a href={wiki} target="_blank" rel="noreferrer">Wikipedia</a>, CC BY-SA</span></p>
        )}
      </div>
    </section>
  );
}
