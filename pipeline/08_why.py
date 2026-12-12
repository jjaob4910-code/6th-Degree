"""Step 08: find the Wikipedia sentence that explains each link, for the route summary.

For every final link (a, b) we look in a's article for a sentence naming b, and in b's for
one naming a, preferring sentences that say how they were connected (married, taught, met...).
Output: out/why/w<0-15>.json, each mapping "qidA|qidB" (sorted) to
{"s": sentence, "in": qid whose article it is from}. Sharded so the game loads only what it needs.
"""
import json
import os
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
    # Full name only: a bare surname matches the wrong people too ("Adams House" is not
    # John Quincy Adams), and a false link is worse than no link.
    return [re.compile(r"(?<![\w-])" + re.escape(p["name"]) + r"(?![\w-])")]


def born_year(p):
    m = re.search(r"\d{1,4}", p.get("born") or "")
    return None if not m or "BC" in (p.get("born") or "") else int(m.group())


def plausible(sentence, person):
    # Same name, different person: "a letter in 1783 to Benjamin Harrison" can't mean the
    # president born in 1833. Reject when every year in the sentence predates their birth.
    born = born_year(person)
    years = [int(y) for y in re.findall(r"\b(1[0-9]{3}|20[0-9]{2})\b", sentence)]
    return not (born and years and max(years) < born)


def best(sents, pats, person=None):
    hits = [s for s in sents if any(p.search(s) for p in pats) and (person is None or plausible(s, person))]
    if not hits:
        return None
    pool = hits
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
        sa, sb = best(sents[a], pats[b], people[b]), best(sents[b], pats[a], people[a])
        # A sentence can give a vaguely labelled link a real reason ("Contemporary" -> "Spouse").
        # Off by default: the keyword rules misread too many sentences (RELABEL=1 to try).
        for field, sent in (("reasonAB", sa), ("reasonBA", sb)) if os.environ.get("RELABEL") else ():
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
