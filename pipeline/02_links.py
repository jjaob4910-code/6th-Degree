"""Step 02: build connections between people in the pool.

1. Wikidata family/teacher/influence relations.
2. Wikipedia mutual article links, labelled from the sentence mentioning the other person.
Output: out/links_raw.json, out/labels_review.csv
"""
import csv
import os
import importlib
import re

from lib import labels
from lib.wiki import OUT, batches, load, save, wp_api

people_mod = importlib.import_module("01_people")
FEMALE, MALE = "Q6581072", "Q6581097"

# prop: (label for b on a's page by b's gender, label for a on b's page by a's gender)
# gender tuple order: (female, male, other)
REL = {
    "P26": (("Wife", "Husband", "Spouse"), ("Wife", "Husband", "Spouse")),
    "P40": (("Daughter", "Son", "Child"), ("Mother", "Father", "Parent")),
    "P22": (("Mother", "Father", "Parent"), ("Daughter", "Son", "Child")),
    "P25": (("Mother", "Father", "Parent"), ("Daughter", "Son", "Child")),
    "P3373": (("Sister", "Brother", "Sibling"), ("Sister", "Brother", "Sibling")),
    "P1066": (("Teacher",) * 3, ("Student",) * 3),
    "P802": (("Student",) * 3, ("Teacher",) * 3),
    "P737": (("Influence",) * 3, ("Influenced",) * 3),
    "P1038": (("Relative",) * 3, ("Relative",) * 3),
}


def g(gender, triple):
    return triple[0] if gender == FEMALE else triple[1] if gender == MALE else triple[2]


def wikidata_links(people):
    ids = {p["id"] for p in people}
    ents = people_mod.entities([p["id"] for p in people], "labels|descriptions|claims|sitelinks")
    gender = {}
    for qid, e in ents.items():
        v = people_mod.claim_values(e, "P21")
        gender[qid] = v[0]["id"] if v else None
    links = {}
    for a, e in ents.items():
        if a not in ids:
            continue
        for prop, (ab, ba) in REL.items():
            for v in people_mod.claim_values(e, prop):
                b = v["id"]
                if b not in ids or b == a:
                    continue
                key = tuple(sorted((a, b)))
                if key in links:
                    continue
                rab, rba = g(gender.get(b), ab), g(gender.get(a), ba)
                if key[0] != a:
                    rab, rba = rba, rab
                links[key] = {"a": key[0], "b": key[1], "reasonAB": rab, "reasonBA": rba,
                              "source": "wikidata"}
    return links, gender


def outlinks(people):
    """title -> set of pool titles it links to (checked in 50x50 blocks)."""
    titles = [p["title"] for p in people]
    out = {t: set() for t in titles}
    blocks = list(batches(titles, 50))
    total = len(blocks) ** 2
    n = 0
    for src in blocks:
        for dst in blocks:
            n += 1
            if n % 200 == 0:
                print(f"  link blocks {n}/{total}")
            cont = {}
            while True:
                r = wp_api({"action": "query", "prop": "links", "titles": "|".join(src),
                            "pltitles": "|".join(dst), "plnamespace": "0", "pllimit": "max",
                            **cont})
                for page in r.get("query", {}).get("pages", []):
                    for l in page.get("links", []):
                        out.setdefault(page["title"], set()).add(l["title"])
                if "continue" not in r:
                    break
                cont = r["continue"]
    return out


def extract(title):
    r = wp_api({"action": "query", "prop": "extracts", "explaintext": "1", "titles": title,
                "redirects": "1"})
    pages = r.get("query", {}).get("pages", [])
    return pages[0].get("extract", "") if pages else ""


def sentence_about(text, person):
    names = [person["name"]]
    parts = person["name"].split()
    if len(parts) > 1 and len(parts[-1]) > 3:
        names.append(parts[-1])
    sentences = re.split(r"(?<=[.!?])\s+", text)
    for n in names:
        pat = re.compile(r"\b" + re.escape(n) + r"\b")
        for s in sentences:
            if pat.search(s) and len(s) < 600:
                return s.strip()
    return ""


def main():
    people = load("people_raw.json")
    by_title = {p["title"]: p for p in people}
    links, _ = wikidata_links(people)
    print(f"wikidata links: {len(links)}")

    out = outlinks(people)
    mutual = set()
    for t, targets in out.items():
        for u in targets:
            if u != t and t in out.get(u, ()) and t in by_title and u in by_title:
                mutual.add(tuple(sorted((by_title[t]["id"], by_title[u]["id"]))))
    print(f"wikipedia mutual pairs: {len(mutual)}")
    new = [k for k in mutual if k not in links]
    by_id = {p["id"]: p for p in people}
    texts = {}
    intros = load("bios.json") if os.environ.get("LABEL_FROM_INTRO") else None
    review = []
    for i, (a, b) in enumerate(sorted(new)):
        if i % 500 == 0:
            print(f"  labelling {i}/{len(new)}")
        pa, pb = by_id[a], by_id[b]
        for t, pid in ((pa["title"], a), (pb["title"], b)):
            if t not in texts:
                # LABEL_FROM_INTRO=1 uses the bios from step 04 (far fewer API calls)
                texts[t] = intros.get(pid, "") if intros is not None else extract(t)
        sab = sentence_about(texts[pa["title"]], pb)
        sba = sentence_about(texts[pb["title"]], pa)
        rab, rba = labels.label(pa["name"], pb["name"], sab), labels.label(pb["name"], pa["name"], sba)
        links[(a, b)] = {"a": a, "b": b, "reasonAB": rab, "reasonBA": rba, "source": "wikipedia"}
        review.append([pa["name"], pb["name"], rab, sab, rba, sba])
    labels.flush()
    save("links_raw.json", list(links.values()))
    with open(OUT / "labels_review.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["a", "b", "reasonAB", "sentence_in_a", "reasonBA", "sentence_in_b"])
        w.writerows(review)
    print(f"saved {len(links)} links")


if __name__ == "__main__":
    main()
