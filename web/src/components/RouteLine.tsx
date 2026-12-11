import type { Image } from "../../../shared/game";
import { hueFor } from "./look";
import { Portrait } from "./Portrait";

export type Node = { id: string; name: string; image?: Image; reason?: string };

/** The route drawn as one looping line through small portraits, ending at the target. */
export function RouteLine({ nodes, target, reached }: { nodes: Node[]; target: Node; reached: boolean }) {
  const all: (Node | null)[] = reached ? nodes : [...nodes, null, target];
  const n = all.length;
  const W = 1000, H = 120, y = 56;
  const xs = all.map((_, i) => ((i + 0.5) / n) * W);
  const segs = xs.slice(1).map((x2, i) => {
    const x1 = xs[i];
    const loop = (x2 - x1) * 0.55;
    // Crossing control points draw a small loop between each pair of people.
    return { d: `M${x1},${y} C${x2 + loop * 0.35},${y - 70} ${x1 - loop * 0.35},${y + 70} ${x2},${y}`,
      hue: all[i + 1] ? hueFor(all[i + 1]!.id) : "var(--muted)", dashed: !reached && i >= nodes.length - 1 };
  });
  return (
    <section className="route" aria-label="Your route">
      <svg className="route-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {segs.map((s, i) => (
          <path key={`${i}-${n}`} d={s.d} stroke={s.hue} className={s.dashed ? "seg dashed" : "seg"} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <ol className="route-nodes" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {all.map((node, i) => (
          <li key={i} className={node === target ? "is-target" : node ? "" : "is-gap"}>
            {node ? <Portrait id={node.id} name={node.name} image={node.image} className="route-dot" />
              : <span className="route-dot route-q" aria-label="Unknown links">?</span>}
            <span className="route-name">{node ? node.name.split(" ").slice(-1)[0] : ""}</span>
            {node?.reason && <span className="route-reason">{node.reason}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
