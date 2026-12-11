import type { Person } from "../../../shared/game";
import { Avatar } from "./Avatar";
import { fmtDate, origins } from "./format";

export function PersonPanel({ person }: { person: Person }) {
  const wiki = person.wikiTitle ? `https://en.wikipedia.org/wiki/${encodeURIComponent(person.wikiTitle.replace(/ /g, "_"))}` : undefined;
  return (
    <article className="panel" aria-labelledby="person-name">
      <div className="panel-head">
        <Avatar name={person.name} image={person.image} size={96} credit />
        <div>
          <h1 id="person-name">{person.name}</h1>
          <p className="known-for">{person.knownFor}</p>
        </div>
      </div>
      <dl className="facts">
        <div><dt>Born</dt><dd>{fmtDate(person.born)}</dd></div>
        {person.died && <div><dt>Died</dt><dd>{fmtDate(person.died)}</dd></div>}
        {origins(person) && <div><dt>Origins</dt><dd>{origins(person)}</dd></div>}
      </dl>
      <p className="bio">{person.bio}</p>
      {person.bioSource === "wikipedia" && (
        <p className="source">From <a href={wiki} target="_blank" rel="noreferrer">Wikipedia</a>, CC BY-SA</p>
      )}
    </article>
  );
}
