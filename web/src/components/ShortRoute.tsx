import { useEffect, useState } from "react";
import { linkFacts, routeCommon, routeStory, type FinishResult } from "../../../shared/game";
import { Portrait } from "./Portrait";
import { loadWhy, whyKey, type Why } from "../why";

const wikiUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

export function ShortRoute({ result }: { result: FinishResult }) {
  const route = result.shortestRoute, names = result.routeNames, people = result.routePeople ?? {};
  const [why, setWhy] = useState<Record<string, Why>>({});
  useEffect(() => { loadWhy(route).then(setWhy); }, [route.join(",")]);
  const common = routeCommon(route, people);
  return (
    <>
      <p className="route-story">{routeStory(route, names, result.routeReasons)}</p>
      {common.length > 0 && (
        <div className="route-common">
          <h3 className="cap route-common-h">What they have in common</h3>
          <ul>{common.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      <h3 className="cap route-how-h">How each connection is made</h3>
      <ol className="short-route">
        {route.map((id, i) => {
          const prev = route[i - 1];
          const w = prev ? why[whyKey(prev, id)] : undefined;
          const src = w ? people[w.in]?.wikiTitle ?? names[w.in] : undefined;
          return (
            <li key={id}>
              {i > 0 && (
                <div className="short-link">
                  <span className="short-reason">{result.routeReasons?.[i - 1] ?? "Connected"}</span>
                  {w ? (
                    <blockquote className="short-why">
                      <p>"{w.s}"</p>
                      <cite>From <a href={wikiUrl(src!)} target="_blank" rel="noreferrer">{names[w.in]} on Wikipedia</a>, CC BY-SA</cite>
                    </blockquote>
                  ) : (
                    <p className="short-why plain">{linkFacts(people[prev], people[id], names[prev], names[id])}</p>
                  )}
                </div>
              )}
              <span className="short-name"><Portrait id={id} name={names[id]} image={people[id]?.image} className="short-face" />{names[id]}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
