"""Step 04: short bios from Wikipedia article introductions (CC BY-SA)."""
import re

from lib.wiki import batches, load, save, wp_api


def trim(text, limit=300):
    text = re.sub(r"\s*\([^()]*\)", "", text)  # drop pronunciation/date parentheticals
    text = re.sub(r"\s+", " ", text).strip()
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", text)
    out = ""
    for s in sentences[:3]:
        if out and len(out) + len(s) + 1 > limit:
            break
        out = (out + " " + s).strip()
    if len(out) > limit + 60:
        out = out[:limit].rsplit(" ", 1)[0] + "..."
    return out


def main():
    people = load("people_raw.json")
    titles = [p["title"] for p in people]
    bios = {}
    for chunk in batches(titles, 20):
        r = wp_api({"action": "query", "prop": "extracts", "exintro": "1", "explaintext": "1",
                    "exsentences": "4", "exlimit": "20", "titles": "|".join(chunk)})
        norm = {n["to"]: n["from"] for n in r.get("query", {}).get("normalized", [])}
        for page in r.get("query", {}).get("pages", []):
            if page.get("extract"):
                bios[norm.get(page["title"], page["title"])] = trim(page["extract"])
    out = {p["id"]: bios[p["title"]] for p in people if p["title"] in bios}
    save("bios.json", out)
    print(f"bios: {len(out)}/{len(people)}")


if __name__ == "__main__":
    main()
