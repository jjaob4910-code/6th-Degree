# The Sixth Degree: build plan

A free daily web game. Every player gets the same **start** and **target** person from history. They click through connected people on a search-engine-style results page to reach the target. The score is the number of connections it took. Reaching step 7 without the target is a fail.

This file is the brief for building it. Work through the phases in order and check each phase's "Done when" list before moving on.

---

## 1. Decisions (fixed)

| Area | Decision |
|---|---|
| Name | The Sixth Degree |
| Score | "Solved in N connections". No golf terms (no par, bogey etc.) |
| Best possible | Shown after finishing as "Shortest route: N connections" |
| Plays | One puzzle per day, the same for everyone. No unlimited or free-play mode for now |
| Fail | Step 7 without reaching the target |
| Back button | Allowed, and counts as a step |
| Target info | The target's name, photo, date of birth and origins are visible from the start as clues |
| People | 1,000+ people from every era and field (living people included) |
| Per person | Name, date of birth (and death), origins (birthplace and country), "known for", short bio, photo, **5+ connections** |
| Connections | Each one has a short reason label ("Wife", "Rival", "Student of", "Met in 1931") |
| Look | Our own search-engine brand. Familiar layout (search bar, info panel, result cards) but **no Google, Bing or Apple logos, colours or exact layouts** |
| Platform | Free, web only, mobile first |
| Emojis | None anywhere: not in the interface, share text, code comments or copy. Use SVG icons where an icon is needed |
| Money | Hobby project. Leave a spot for one ad slot later, but no ads now |
| Accounts | None. Streaks and history are saved in the browser |

---

## 2. Tech stack

- **Data pipeline:** Python 3.11+, `requests`, run locally. Outputs JSON and image files.
- **Frontend:** Vite + TypeScript + React, plain CSS (CSS variables, light/dark).
- **Backend:** Cloudflare Workers + D1 (SQLite) + R2 (images). The free tier is enough.
- **Hosting:** Cloudflare Pages for the frontend.

Keep it simple: no state library, no CSS framework, no ORM.

---

## 3. Repo layout

```
sixth-degree/
  PLAN.md
  pipeline/
    01_people.py         # pick people from Wikidata
    02_links.py          # build connections
    03_images.py         # Commons photos + licences
    04_bios.py           # Wikipedia summaries
    05_validate.py       # min-5 rule, connectivity, report
    06_puzzles.py        # generate daily puzzles
    lib/wiki.py          # shared HTTP client (User-Agent, retries, rate limit)
    out/                 # people.json, links.json, puzzles.json, images/
  worker/                # Cloudflare Worker API
    src/index.ts
    schema.sql
    seed.ts              # loads pipeline/out into D1 + R2
  web/                   # React app
    src/
```

---

## 4. Data model

```ts
type Person = {
  id: string;            // Wikidata QID, e.g. "Q517"
  name: string;
  knownFor: string;      // short, e.g. "French emperor"
  born: string;          // ISO date or "c. 1162"
  died?: string;
  birthplace?: string;
  country?: string;
  bio: string;           // 2–3 sentences
  bioSource: "wikipedia" | "own";
  image?: { file: string; author: string; licence: string; sourceUrl: string };
  fame: number;          // Wikipedia language count (sitelinks)
};

type Link = { a: string; b: string; reasonAB: string; reasonBA: string; source: "wikidata" | "wikipedia" };
// Undirected. reasonAB is how b looks from a's page ("Wife"); reasonBA the other way ("Husband").

type Puzzle = { date: string; start: string; target: string; shortest: number; routes: number; difficulty: number };
```

D1 tables: `people`, `links`, `puzzles`, `results` (date, anonymous player id, steps, solved, seconds).

---

## 5. Data pipeline

Every script must:
- send `User-Agent: SixthDegreeBot/0.1 (contact: <your email>)`
- batch requests (50 ids per call), sleep between calls, retry with backoff on 429/5xx
- cache raw responses in `pipeline/cache/` so runs can be resumed

### 01 People (Wikidata SPARQL, https://query.wikidata.org/sparql)
Pull humans (`P31 = Q5`) with a date of birth (`P569`), ranked by `wikibase:sitelinks`. Take the top ~2,000 (more than needed, since step 05 drops some). Collect: label, description, P569, P570, P19 birthplace, P27 country, P106 occupation, P18 image. Query in slices if one query times out (e.g. by birth century).

### 02 Links
1. **Wikidata relations** between people already in the pool: P26 spouse, P40 child, P22/P25 parent, P3373 sibling, P1066 student of, P802 student, P737 influenced by, P1038 relative. Map each property to reason labels in both directions.
2. **Wikipedia mutual links:** fetch each person's English article links (`action=query&prop=links`, namespace 0). A and B are connected if each article links to the other.
3. **Reason labels for Wikipedia links:** take the sentence in A's article that mentions B and turn it into a 1–3 word label using an LLM call with a strict prompt. Write all labels to `out/labels_review.csv` for spot checks.
4. Remove duplicates, keeping Wikidata reasons over Wikipedia ones.

### 03 Images (Commons API, https://commons.wikimedia.org/w/api.php)
For each P18 file: `action=query&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=400`.
- Keep a file only if `LicenseShortName` is Public domain (or a public-domain-style label: No restrictions, Copyrighted free use, PDM), CC0, CC BY, CC BY-SA, or an attribution-only licence (Commons "Attribution", UK OGL, GODL-India, KOGL Type 1). Copyleft licences such as GFDL and FAL are excluded. Otherwise use no image.
- Download the 400px thumbnail to `out/images/<QID>.jpg`. Store author, licence and the file page URL.
- Players see a generated illustrated placeholder (initials on a colour) when there's no image.

### 04 Bios
`https://en.wikipedia.org/api/rest_v1/page/summary/<title>` → first 2–3 sentences, trimmed to about 300 characters. Set `bioSource: "wikipedia"` (needs the credit "From Wikipedia, CC BY-SA").

### 05 Validate
- Repeatedly drop people with fewer than 5 links until nobody has fewer than 5.
- Keep only the largest connected group.
- Must end with **≥1,000 people**. If not, raise the pool size in 01 and re-run.
- Print a report: people count, link count, links per person (min/median/max), image coverage %, the top 20 most-connected "hubs".

### 06 Puzzles
For 365 days ahead:
1. Pick start and target from people with fame above a threshold (so players recognise them).
2. Breadth-first search for the shortest route and count the number of shortest routes.
3. Accept only if **shortest is 3–6 connections** and **routes ≥ 2**.
4. Difficulty score = shortest length + bonus for lower fame + bonus for fewer routes. Easier early in the week, harder at the weekend.
5. No person is used as start or target more than once in 60 days.

**Hub problem:** very connected people (e.g. Napoleon) make routes too easy. In the API, show a person's links capped at 8, always including at least one link that moves toward the target, with the rest chosen by a seed from the date. Every person still shows at least 5.

---

## 6. API (Cloudflare Worker)

The full graph is never sent to the browser, so the answer can't be read from the page source.

| Endpoint | Returns |
|---|---|
| `GET /api/today` | puzzle date, start person, target person (full panel data) |
| `GET /api/person/:id?date=` | person panel + up to 8 connected people with reasons (as in section 5) |
| `POST /api/finish` | body: `{date, playerId, path[], seconds}`. The server checks each step is a real link and works out steps and solved/failed. Returns the result, the shortest route length, and how the player compares with others today (% who solved, average steps) |

`playerId` is a random id kept in the browser's localStorage. One counted result per player per day.

---

## 7. Frontend

### Results page (main screen)
- **Header:** our logo ("The Sixth Degree") and a search bar showing the current person's name (display only).
- **Target bar** (sticky): target's photo, name, date of birth and origins; "Step 3 of 6 · fail at 7".
- **Person panel:** photo, name, "known for", born/died, birthplace and country, bio, image and bio credits.
- **Connected people:** 5–8 cards, each with photo, name and reason ("Rival").
- **Route trail:** chips of the path so far.
- **Back** button (counts as a step).

### End screen
- Solved: "Solved in 4 connections" (shortest possible: 3). Failed: "Out of steps", then reveal one shortest route.
- Today's stats from `/api/finish`.
- Share text with no names and no emojis: `The Sixth Degree #42 - Solved in 4 connections (shortest 3)`. Failed: `The Sixth Degree #42 - Out of steps`.
- Countdown to the next puzzle (local midnight).

### Other
- Streak and past results in localStorage.
- "How to play" dialog on the first visit.
- Credits page listing Wikimedia sources and licences.
- Accessible: keyboard play, 44px touch targets, alt text, works in dark mode.

---

## 8. Phases

### Phase 1: Data pipeline
Done when: `05_validate.py` reports ≥1,000 people, all with ≥5 links, one connected group, image coverage reported, `labels_review.csv` produced; `06_puzzles.py` writes 365 valid puzzles.

### Phase 2: Playable prototype (no backend)
Load `out/*.json` straight into the React app to play today's puzzle with the full rules and the end screen.
Done when: you can play from start to win and to fail on mobile and desktop.

### Phase 3: Backend
Worker + D1 + R2, seed script, the three endpoints, frontend switched to the API, graph no longer shipped to the browser.
Done when: a tampered path is rejected and stats show real players.

### Phase 4: Polish and launch
How-to-play, credits page, streaks, sharing, error states, a basic analytics count (plays, solve rate), deploy to Cloudflare Pages.
Done when: deployed on a public URL and played start to finish by 5 test players.

---

## 9. Out of scope for now
Accounts, unlimited or free play, puzzle archive, ads, native apps, languages other than English.

## 10. Licensing checklist
- Wikidata facts: CC0, no credit needed.
- Wikipedia bios: CC BY-SA, credit "From Wikipedia" with a link.
- Commons images: show author + licence per image (a small info button on the photo) and on the credits page.
- Do not use any search engine's logos, names, colours or exact page layout.
