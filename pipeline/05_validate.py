"""Step 05: enforce the min-5 rule, keep the largest connected group, merge, report.

Output: out/people.json, out/links.json (final), printed report.
"""
import os
import statistics

from lib.graph import adjacency, components
from lib.wiki import OUT, load, save

MIN_LINKS = 5
_ov = OUT.parent / "image_overrides.json"
OVERRIDES = {k: v for k, v in __import__("json").loads(_ov.read_text()).items() if not k.startswith("_")} if _ov.exists() else {}
MIN_PEOPLE = int(os.environ.get("MIN_PEOPLE", "1000"))


def known_for(p):
    d = (p.get("description") or p.get("occupation") or "").strip()
    if len(d) > 70:
        d = d[:70].rsplit(" ", 1)[0]
    return d[:1].upper() + d[1:]


def main():
    raw = {p["id"]: p for p in load("people_raw.json")}
    links = [l for l in load("links_raw.json") if l["a"] in raw and l["b"] in raw]
    bios = load("bios.json") if (OUT / "bios.json").exists() else {}
    images = load("images.json") if (OUT / "images.json").exists() else {}

    # Photo check: the file must exist, be a real image, and come from the exact Commons
    # file Wikidata lists as this person's portrait (P18). Anything else is dropped.
    from urllib.parse import unquote
    bad_images = []
    for pid, im in list(images.items()):
        path = OUT / "images" / im.get("file", "")
        want = (OVERRIDES.get(pid) or raw.get(pid, {}).get("imageFile") or "").replace(" ", "_")
        got = unquote(im.get("sourceUrl", "").rsplit("File:", 1)[-1]).replace(" ", "_")
        head = path.read_bytes()[:12] if path.is_file() else b""
        is_image = head[:3] == b"\xff\xd8\xff" or head[:8] == b"\x89PNG\r\n\x1a\n" or head[:4] in (b"GIF8", b"RIFF")
        if not (is_image and want and want == got):
            bad_images.append(raw.get(pid, {}).get("name", pid))
            del images[pid]

    alive = {pid for pid in raw if pid in bios}
    while True:
        links = [l for l in links if l["a"] in alive and l["b"] in alive]
        adj = adjacency(links)
        drop = {pid for pid in alive if len(adj[pid]) < MIN_LINKS}
        if not drop:
            break
        alive -= drop
    comps = sorted(components(adj, sorted(alive)), key=len, reverse=True)
    keep = set(comps[0]) if comps else set()
    links = [l for l in links if l["a"] in keep]
    # Removing other components cannot lower anyone's degree inside the largest one.
    adj = adjacency(links)

    people = []
    for pid in sorted(keep, key=lambda i: -raw[i]["fame"]):
        p = raw[pid]
        rec = {"id": pid, "name": p["name"], "knownFor": known_for(p), "born": p["born"],
               "bio": bios[pid], "bioSource": "wikipedia", "wikiTitle": p["title"],
               "fame": p["fame"]}
        for k in ("died", "birthplace", "country"):
            if p.get(k):
                rec[k] = p[k]
        if pid in images:
            rec["image"] = images[pid]
        people.append(rec)
    save("people.json", people)
    save("links.json", links)

    degs = sorted(len(adj[p]) for p in keep)
    print("=== The Sixth Degree: data report ===")
    print(f"people:          {len(people)}  (from {len(raw)} candidates)")
    print(f"links:           {len(links)}  (wikidata {sum(l['source']=='wikidata' for l in links)}, "
          f"wikipedia {sum(l['source']=='wikipedia' for l in links)})")
    if degs:
        print(f"links/person:    min {degs[0]}  median {statistics.median(degs)}  max {degs[-1]}")
    print(f"components:      {len(comps)} before trimming, kept largest")
    cov = 100 * sum(1 for p in people if "image" in p) / max(1, len(people))
    print(f"image coverage:  {cov:.1f}%  (dropped {len(bad_images)} photos that failed the match check)")
    if bad_images:
        print("  dropped:", ", ".join(bad_images[:15]))
    print("top 20 hubs:")
    names = {p["id"]: p["name"] for p in people}
    for pid in sorted(keep, key=lambda i: -len(adj[i]))[:20]:
        print(f"  {len(adj[pid]):4d}  {names[pid]}")
    ok = len(people) >= MIN_PEOPLE and (not degs or degs[0] >= MIN_LINKS)
    print("RESULT:", "PASS" if ok else f"FAIL (need >= {MIN_PEOPLE} people; raise POOL in 01)")
    if not ok:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
