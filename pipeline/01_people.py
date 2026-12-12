"""Step 01: pick the most widely covered people from Wikidata.

Output: out/people_raw.json (list of dicts keyed by QID fields).
"""
import os
import re

from lib.wiki import batches, get_json, save, sparql

POOL = int(os.environ.get("POOL", "2500"))
BANDS = [(150, 1000), (100, 150), (85, 100), (70, 85), (60, 70), (50, 60)]
# Extra pool of recent, mainstream people (born 1950+), ranked by coverage, on top of POOL.
MODERN = int(os.environ.get("MODERN", "0"))
MODERN_MIN_SL = int(os.environ.get("MODERN_MIN_SL", "35"))


def modern(skip):
    q = f"""SELECT ?p ?sl WHERE {{
      ?p wikibase:sitelinks ?sl . hint:Prior hint:rangeSafe true .
      FILTER(?sl >= {MODERN_MIN_SL})
      ?p wdt:P31 wd:Q5 ; wdt:P569 ?b ; wdt:P18 [] . FILTER(YEAR(?b) >= 1955)
      FILTER NOT EXISTS {{ ?p wdt:P570 [] }} }}"""
    found = {b["p"]["value"].rsplit("/", 1)[1]: int(b["sl"]["value"]) for b in sparql(q)["results"]["bindings"]}
    ranked = [kv for kv in sorted(found.items(), key=lambda kv: -kv[1]) if kv[0] not in skip][:MODERN]
    print(f"modern: {len(found)} found, adding {len(ranked)}")
    return dict(ranked)


# Not suitable as puzzle subjects in a light daily game.
BLOCK_OCC = re.compile(r"terroris|criminal|murder|drug lord|serial killer|mobster|gangster|pornographic|militant", re.I)
POLITICS = re.compile(r"politician|diplomat|monarch|ruler|military|head of state|statesperson", re.I)
POLITICS_SHARE = float(os.environ.get("POLITICS_SHARE", "0.2"))


def balance(people, modern_ids):
    """Among the living additions: drop unsuitable people, cap politics at about a fifth."""
    keep, mod = [], []
    for p in people:
        (mod if p["id"] in modern_ids else keep).append(p)
    mod = [p for p in mod if not BLOCK_OCC.search(p["occupation"] or "")
           and not BLOCK_OCC.search(p["description"] or "")]
    mod.sort(key=lambda p: -p["fame"])
    cap = int(len(mod) * POLITICS_SHARE)
    out, pol = [], 0
    for p in mod:
        if POLITICS.search((p["occupation"] or "") + " " + (p["description"] or "")):
            if pol >= cap:
                continue
            pol += 1
        out.append(p)
    print(f"living additions kept {len(out)} (politics {pol})")
    return keep + out


def candidates():
    found = {}
    for lo, hi in BANDS:
        q = f"""SELECT ?p ?sl WHERE {{
          ?p wikibase:sitelinks ?sl . hint:Prior hint:rangeSafe true .
          FILTER(?sl >= {lo} && ?sl < {hi})
          ?p wdt:P31 wd:Q5 . ?p wdt:P569 [] . }}"""
        for b in sparql(q)["results"]["bindings"]:
            found[b["p"]["value"].rsplit("/", 1)[1]] = int(b["sl"]["value"])
        print(f"band {lo}-{hi}: total {len(found)}")
        if len(found) >= POOL:
            break
    ranked = sorted(found.items(), key=lambda kv: -kv[1])[:POOL]
    return dict(ranked)


def entities(ids, props):
    out = {}
    for chunk in batches(ids, 50):
        r = get_json(
            "https://www.wikidata.org/w/api.php",
            params={"action": "wbgetentities", "ids": "|".join(chunk), "props": props,
                    "languages": "en", "sitefilter": "enwiki", "format": "json"},
        )
        out.update(r.get("entities", {}))
    return out


def claim_values(ent, prop):
    vals = []
    for c in ent.get("claims", {}).get(prop, []):
        if c.get("rank") == "deprecated":
            continue
        dv = c["mainsnak"].get("datavalue")
        if dv:
            vals.append(dv["value"])
    return vals


def fmt_time(v):
    """Wikidata time -> ISO date, year, or 'c. YEAR' depending on precision."""
    t, prec = v["time"], v["precision"]
    m = re.match(r"([+-])(\d+)-(\d\d)-(\d\d)", t)
    sign, y, mo, d = m.groups()
    year = int(y)
    bc = sign == "-"
    ystr = f"{year} BC" if bc else str(year)
    if prec >= 11 and not bc:
        return f"{year:04d}-{mo}-{d}"
    if prec == 10 and not bc:
        return f"{year:04d}-{mo}"
    if prec == 9:
        return ystr
    return f"c. {ystr}"


def main():
    fame = candidates()
    modern_ids = set()
    if MODERN:
        extra = modern(set(fame))
        modern_ids = set(extra)
        fame.update(extra)
    ents = entities(list(fame), "labels|descriptions|claims|sitelinks")
    people, place_ids = [], set()
    for qid, e in ents.items():
        title = e.get("sitelinks", {}).get("enwiki", {}).get("title")
        label = e.get("labels", {}).get("en", {}).get("value")
        dob = claim_values(e, "P569")
        if not (title and label and dob):
            continue
        dod = claim_values(e, "P570")
        bp = [v["id"] for v in claim_values(e, "P19")]
        ct = [v["id"] for v in claim_values(e, "P27")]
        occ = [v["id"] for v in claim_values(e, "P106")]
        img = claim_values(e, "P18")
        place_ids.update(bp[:1] + ct[:1] + occ[:1])
        people.append({
            "id": qid, "name": label, "title": title,
            "description": e.get("descriptions", {}).get("en", {}).get("value", ""),
            "born": fmt_time(dob[0]), "died": fmt_time(dod[0]) if dod else None,
            "birthplaceId": bp[0] if bp else None, "countryId": ct[0] if ct else None,
            "occupationId": occ[0] if occ else None,
            "imageFile": img[0] if img else None, "fame": fame[qid],
        })
    labels = {k: v.get("labels", {}).get("en", {}).get("value")
              for k, v in entities(sorted(place_ids), "labels").items()}
    for p in people:
        p["birthplace"] = labels.get(p.pop("birthplaceId"))
        p["country"] = labels.get(p.pop("countryId"))
        p["occupation"] = labels.get(p.pop("occupationId"))
    people = balance(people, modern_ids)
    people.sort(key=lambda p: -p["fame"])
    save("people_raw.json", people)
    print(f"saved {len(people)} people")


if __name__ == "__main__":
    main()
