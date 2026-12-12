"""Step 09: keep only explained links, so every connection in the game has a real reason.

A link stays if Wikidata records the relation (spouse, teacher, ...) or step 08 found a
Wikipedia sentence where one person's article names the other. Links that only exist
because two articles link to each other (navigation boxes, lists) are dropped. Then the
5-link minimum and largest-group rule are applied again, and photos fetched since step 05
are attached. Run step 06 afterwards to regenerate the puzzles.
"""
import json

from lib.graph import adjacency, components
from lib.wiki import OUT, load, save

MIN_LINKS = 5


def main():
    people = load("people.json")
    links = load("links.json")
    why = {}
    for f in sorted((OUT / "why").glob("w*.json")):
        why.update(json.loads(f.read_text()))
    key = lambda l: "|".join(sorted((l["a"], l["b"])))
    strong = [l for l in links if l["source"] == "wikidata" or key(l) in why]
    alive = {p["id"] for p in people}
    while True:
        strong = [l for l in strong if l["a"] in alive and l["b"] in alive]
        adj = adjacency(strong)
        drop = {pid for pid in alive if len(adj[pid]) < MIN_LINKS}
        if not drop:
            break
        alive -= drop
    main_group = set(max(components(adj, sorted(alive)), key=len))
    strong = [l for l in strong if l["a"] in main_group and l["b"] in main_group]
    images = load("images.json")
    kept = []
    for p in people:
        if p["id"] not in main_group:
            continue
        im = images.get(p["id"])
        if "image" not in p and im and (OUT / "images" / im["file"]).is_file():
            p["image"] = im
        kept.append(p)
    save("people.json", kept)
    save("links.json", strong)
    photos = sum(1 for p in kept if "image" in p)
    print(f"strong graph: {len(kept)} people ({photos} with photos), {len(strong)} links "
          f"(dropped {len(links) - len(strong)} unexplained)")


if __name__ == "__main__":
    main()
