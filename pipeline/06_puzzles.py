"""Step 06: generate a year of daily puzzles.

Rules: shortest route 3-6, at least 2 shortest routes, no start/target reuse within 60 days,
easier early in the week and harder at the weekend.
"""
import datetime as dt
import os
import random

from lib.graph import adjacency, bfs
from lib.wiki import load, save

DAYS = int(os.environ.get("DAYS", "365"))
START = dt.date.fromisoformat(os.environ.get("START_DATE", dt.date.today().isoformat()))
FAMOUS = int(os.environ.get("FAMOUS", "700"))
GAP_DAYS = int(os.environ.get("GAP_DAYS", "60"))
MIN_LEN = int(os.environ.get("MIN_LEN", "3"))
# Monday .. Sunday target difficulty
TARGET = [3.6, 4.0, 4.4, 4.8, 5.2, 5.8, 6.2]


def main():
    people = load("people.json")
    links = load("links.json")
    adj = adjacency(links)
    fame = {p["id"]: p["fame"] for p in people}
    pool = [p["id"] for p in sorted(people, key=lambda p: -p["fame"])[:FAMOUS]]
    fmax, fmin = max(fame[i] for i in pool), min(fame[i] for i in pool)

    cands = []
    for s in pool:
        dist, count = bfs(adj, s)
        for t in pool:
            if t <= s:
                continue
            d = dist.get(t)
            if d is None or not MIN_LEN <= d <= 6 or count[t] < 2:
                continue
            obscurity = 1 - ((fame[s] + fame[t]) / 2 - fmin) / max(1, fmax - fmin)
            diff = d + 1.5 * obscurity + 1.0 / count[t] * 2
            cands.append((s, t, d, count[t], round(diff, 3)))
    print(f"valid pairs: {len(cands)}")
    rng = random.Random(42)
    last_used = {}
    puzzles = []
    for i in range(DAYS):
        day = START + dt.timedelta(days=i)
        goal = TARGET[day.weekday()]
        sample = rng.sample(cands, min(4000, len(cands)))
        sample = [c for c in sample
                  if all(i - last_used.get(x, -999) >= GAP_DAYS for x in c[:2])]
        if not sample:
            raise SystemExit(f"ran out of fresh pairs on {day}")
        s, t, d, n, diff = min(sample, key=lambda c: abs(c[4] - goal))
        if rng.random() < 0.5:
            s, t = t, s
        last_used[s] = last_used[t] = i
        puzzles.append({"date": day.isoformat(), "number": i + 1, "start": s, "target": t,
                        "shortest": d, "routes": n, "difficulty": diff})
    save("puzzles.json", puzzles)
    from collections import Counter
    print(f"saved {len(puzzles)} puzzles from {START}")
    print("shortest lengths:", dict(sorted(Counter(p["shortest"] for p in puzzles).items())))


if __name__ == "__main__":
    main()
