# The Sixth Degree

A free daily web game: link today's start person to today's target person through connected people, in 6 connections or fewer. See `PLAN.md` for the full brief.

## Layout

- `pipeline/` Python scripts that build the people graph from Wikidata, Wikipedia and Commons.
- `shared/game.ts` game rules used by both the browser and the API (card selection, path checking, share text).
- `web/` Vite + React + TypeScript front end.
- `worker/` Cloudflare Worker API with D1 and R2.

## 1. Build the data

```
cd pipeline
pip install -r requirements.txt
export SIXTH_DEGREE_CONTACT="you@example.com"   # sent in the User-Agent, as Wikimedia asks
export PYTHONUNBUFFERED=1   # so progress shows when logging to a file
python 01_people.py      # POOL=2500 by default
python 02_links.py       # set ANTHROPIC_API_KEY for LLM reason labels; otherwise keyword rules
python 03_images.py
python 04_bios.py
python 05_validate.py    # prints the report, fails if < 1,000 people
START_DATE=2027-01-01 python 06_puzzles.py
```

Raw responses are cached in `pipeline/cache/`, so any step can be re-run or resumed.
Spot-check connection labels in `pipeline/out/labels_review.csv`.

## 2. Play locally (Phase 2, no backend)

```
cd web && npm install && npm run data && npm run dev
```

## 3. Run with the API (Phase 3)

```
cd worker && npm install
node seed.ts                 # writes seed/data.sql and seed/upload-images.sh
npm run db:local && npm run dev
cd ../web && VITE_DATA=api npm run dev     # proxies /api and /img to the worker
```

## 4. Deploy (Phase 4)

1. `npx wrangler d1 create sixth-degree` and paste the id into `worker/wrangler.toml`.
2. `npx wrangler r2 bucket create sixth-degree-images`, then `sh worker/seed/upload-images.sh`.
3. `cd worker && npm run db:remote && npm run deploy`.
4. Build the site with `VITE_DATA=api npm run build` and deploy `web/dist` to Cloudflare Pages; add a Worker route for `/api/*` and `/img/*` on the Pages domain.
5. Daily plays and solve rate: `GET /api/analytics`.
