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


def year(text):
    m = re.search(r"(\d{1,4})", text or "")
    if not m:
        return None
    return -int(m.group(1)) if "BC" in text else int(m.group(1))


def overlap(a, b):
    """True when the two lifetimes overlap (unknown dates count as overlapping)."""
    ab, bb = year(a.get("born")), year(b.get("born"))
    if ab is None or bb is None:
        return True
    ad, bd = year(a.get("died")) or 9999, year(b.get("died")) or 9999
    return ab <= bd and bb <= ad


def owner_pattern(p):
    # The sentence must also be about the article's own subject: their full name, their
    # surname ("Nietzsche"), the name before " of " ("Louis XIV"), or a sentence that
    # starts with a pronoun, which on their own page means them.
    name = p["name"]
    forms = {name, name.split(" of ")[0]}
    last = re.sub(r"\s*\(.*?\)", "", name).split()[-1]
    if not re.fullmatch(r"[IVXL]+|Jr\.?|Sr\.?", last) and len(last) > 2:
        forms.add(last)
    alts = "|".join(re.escape(f) for f in sorted(forms, key=len, reverse=True))
    return re.compile(r"(?<![\w-])(?:" + alts + r")(?![\w-])|^(?:He|She|His|Her)\b")


def best(sents, pats, person=None, owner=None):
    """A sentence from owner's article that explains the link to person.

    It must name the other person, refer to the owner, and when their lives didn't overlap,
    say how one shaped the other (influenced, admired, criticised...).
    """
    own = owner_pattern(owner) if owner else None
    need_key = owner is not None and person is not None and not overlap(owner, person)
    hits = [s for s in sents if any(p.search(s) for p in pats) and (person is None or plausible(s, person))
            and (own is None or own.search(s)) and (not need_key or KEY.search(s))]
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
        sa, sb = best(sents[a], pats[b], people[b], people[a]), best(sents[b], pats[a], people[a], people[b])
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
