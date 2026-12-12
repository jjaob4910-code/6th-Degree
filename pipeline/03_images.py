"""Step 03: fetch freely licensed Commons photos (400px) with author and licence."""
import os
import re
from html import unescape

from lib.wiki import OUT, batches, commons_api, get_bytes, load, save

IMG_DIR = OUT / "images"
IMG_DIR.mkdir(exist_ok=True)
OVERRIDES = {k: v for k, v in load("../image_overrides.json").items() if not k.startswith("_")} if (OUT.parent / "image_overrides.json").exists() else {}


def allowed(lic):
    l = lic.lower().strip()
    return (l.startswith("public domain") or l in ("pd", "cc0", "cc-zero") or l.startswith("cc0")
            or l.startswith("pd-") or re.match(r"cc[ -]by(-sa)?[ -]\d", l) is not None
            or l in ("cc by", "cc by-sa")
            # Attribution-only and public-domain-style licences (credited the same way).
            or l in ("attribution", "godl-india", "no restrictions", "copyrighted free use")
            or l.startswith(("ogl", "kogl type 1", "pdm")))


def plain(html):
    return unescape(re.sub(r"<[^>]+>", "", html or "")).strip()[:120]


def main():
    people = load("people_raw.json")
    if os.environ.get("ONLY_FINAL") and (OUT / "people.json").exists():
        keep = {p["id"] for p in load("people.json")}
        people = [p for p in people if p["id"] in keep]
    for p in people:  # hand-checked replacements for portraits with a licence we can't use
        if p["id"] in OVERRIDES:
            p["imageFile"] = OVERRIDES[p["id"]]
    prev = load("images.json") if os.environ.get("ONLY_MISSING") and (OUT / "images.json").exists() else {}
    if prev:  # only fetch people who have no photo yet, and keep everyone else's
        people = [p for p in people if p["id"] not in prev]
    files = {p["imageFile"]: p["id"] for p in people if p.get("imageFile")}
    images = {}
    for chunk in batches(list(files), 50):
        r = commons_api({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata",
                         "iiurlwidth": "400", "titles": "|".join("File:" + f for f in chunk)})
        norm = {n["to"]: n["from"] for n in r.get("query", {}).get("normalized", [])}
        for page in r.get("query", {}).get("pages", []):
            info = (page.get("imageinfo") or [None])[0]
            if not info:
                continue
            meta = info.get("extmetadata", {})
            lic = meta.get("LicenseShortName", {}).get("value", "")
            if not allowed(lic):
                continue
            fname = norm.get(page["title"], page["title"])[5:]
            qid = files.get(fname) or files.get(fname.replace(" ", "_"))
            if not qid:
                continue
            images[qid] = {
                "thumb": info.get("thumburl"),
                "author": plain(meta.get("Artist", {}).get("value", "")) or "Unknown",
                "licence": lic,
                "sourceUrl": info.get("descriptionurl"),
            }
    got = 0
    for qid, im in images.items():
        dest = IMG_DIR / f"{qid}.jpg"
        if not dest.exists() and os.environ.get("NO_DOWNLOAD"):
            continue
        if not dest.exists():
            try:
                dest.write_bytes(get_bytes(im["thumb"]))
            except Exception as e:  # keep going; person gets the placeholder
                print("skip", qid, e)
                continue
        im["file"] = f"{qid}.jpg"
        got += 1
    images = {k: {kk: v[kk] for kk in ("file", "author", "licence", "sourceUrl")}
              for k, v in images.items() if "file" in v}
    images = {**prev, **images}
    save(os.environ.get("IMAGES_OUT", "images.json"), images)
    print(f"images: {got}/{len(people)} people")


if __name__ == "__main__":
    main()
