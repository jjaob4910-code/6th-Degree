"""Step 08: find the Wikipedia sentence that explains each link, for the route summary.

For every final link (a, b) we look in a's article for a sentence naming b, and in b's for
one naming a, preferring sentences that say how they were connected (married, taught, met...).
Output: out/why/w<0-15>.json, each mapping "qidA|qidB" (sorted) to
{"s": sentence, "in": qid whose article it is from}. Sharded so the game loads only what it needs.
"""
import json
import re
import zlib

from lib import labels
from lib.wiki import OUT, load, save
from importlib import import_module

extract = import_module("02_links").extract
SHARDS = 16
KEY = re.compile("|".join(p for p, _ in labels.RULES) + r"|\bmet\b", re.I)


def shard(key):
    return zlib.crc32(key.encode()) % SHARDS


def sentences(text):
    text = re.sub(r"\n+=+[^=\n]+=+\n+", "\n", text)  # drop section headings
    for para in text.split("\n"):
        for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'(])", para):
            s = s.strip()
            if 30 <= len(s) <= 320:
                yield s


def name_patterns(p):
    parts = p["name"].split()
    names = [p["name"]]
    if len(parts) > 1 and len(parts[-1]) > 3 and parts[-1][0].isupper():
        names.append(parts[-1])
    return [re.compile(r"\b" + re.escape(n) + r"\b") for n in names]


def best(sents, pats):
    hits = [s for s in sents if any(p.search(s) for p in pats)]
    if not hits:
        return None
    full = [s for s in hits if pats[0].search(s)]  # full name beats surname only
    pool = full or hits
    return next((s for s in pool if KEY.search(s)), pool[0])


def main():
    people = {p["id"]: p for p in load("people.json")}
    raw = {p["id"]: p for p in load("people_raw.json")}
    sents = {}
    for pid in people:
        title = raw.get(pid, {}).get("title") or people[pid].get("wikiTitle")
        sents[pid] = list(sentences(extract(title))) if title else []
    pats = {pid: name_patterns(p) for pid, p in people.items()}
    out = [dict() for _ in range(SHARDS)]
    found = relabelled = 0
    links = load("links.json")
    for l in links:
        a, b = l["a"], l["b"]
        sa, sb = best(sents[a], pats[b]), best(sents[b], pats[a])
        # A sentence can give a vaguely labelled link a real reason ("Contemporary" -> "Spouse").
        for field, sent in (("reasonAB", sa), ("reasonBA", sb)):
            if sent and l[field] == "Contemporary":
                new = labels.rule_label(sent)
                if new != "Contemporary":
                    l[field] = new
                    relabelled += 1
        pick = [(s, src) for s, src in ((sa, a), (sb, b)) if s]
        if not pick:
            continue
        pick.sort(key=lambda x: (not KEY.search(x[0]), len(x[0])))
        s, src = pick[0]
        key = "|".join(sorted((a, b)))
        out[shard(key)][key] = {"s": s, "in": src}
        found += 1
    save("links.json", links)
    print(f"relabelled {relabelled} vague link labels")
    d = OUT / "why"
    d.mkdir(exist_ok=True)
    for i, part in enumerate(out):
        (d / f"w{i}.json").write_text(json.dumps(part, ensure_ascii=False, separators=(",", ":")))
    size = sum(f.stat().st_size for f in d.iterdir()) / 1e6
    print(f"why: {found}/{len(links)} links explained, {size:.1f} MB")


if __name__ == "__main__":
    main()
