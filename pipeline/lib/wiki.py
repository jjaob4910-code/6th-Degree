"""Shared HTTP client for Wikimedia APIs: User-Agent, retries, rate limit, disk cache."""
import hashlib
import json
import os
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "cache"
OUT = ROOT / "out"
CACHE.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)

CONTACT = os.environ.get("SIXTH_DEGREE_CONTACT", "set SIXTH_DEGREE_CONTACT")
UA = f"SixthDegreeBot/0.1 (contact: {CONTACT})"

_session = requests.Session()
_session.headers["User-Agent"] = UA
_last = [0.0]
MIN_GAP = float(os.environ.get("SIXTH_DEGREE_GAP", "0.2"))


def _key(url, params, data):
    raw = json.dumps([url, params, data], sort_keys=True)
    return hashlib.sha1(raw.encode()).hexdigest()


def get_json(url, params=None, data=None, cache=True, tries=6):
    """GET (or POST when data given) JSON with caching and backoff on 429/5xx."""
    k = _key(url, params, data)
    path = CACHE / k[:2] / f"{k}.json"
    if cache and path.exists():
        return json.loads(path.read_text())
    delay = 2.0
    for attempt in range(tries):
        gap = time.time() - _last[0]
        if gap < MIN_GAP:
            time.sleep(MIN_GAP - gap)
        _last[0] = time.time()
        try:
            if data is not None:
                r = _session.post(url, params=params, data=data, timeout=90)
            else:
                r = _session.get(url, params=params, timeout=90)
        except requests.RequestException:
            time.sleep(delay)
            delay *= 2
            continue
        if r.status_code == 404:
            return None
        if r.status_code == 429 or r.status_code >= 500:
            wait = float(r.headers.get("Retry-After", delay))
            time.sleep(min(wait, 120 if tries > 2 else 5))
            delay *= 2
            continue
        r.raise_for_status()
        out = r.json()
        if cache:
            path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(out))
        return out
    raise RuntimeError(f"gave up on {url} {params}")


def get_bytes(url, tries=8):
    delay = 5.0
    for _ in range(tries):
        r = _session.get(url, timeout=90)
        if r.status_code == 429 or r.status_code >= 500:
            time.sleep(min(float(r.headers.get("Retry-After", delay)), 120))
            delay *= 2
            continue
        r.raise_for_status()
        return r.content
    raise RuntimeError(f"gave up on {url}")


def batches(items, n=50):
    items = list(items)
    for i in range(0, len(items), n):
        yield items[i : i + n]


def sparql(query):
    return get_json(
        "https://query.wikidata.org/sparql",
        params={"format": "json"},
        data={"query": query},
    )


def wp_api(params):
    p = {"format": "json", "formatversion": "2", **params}
    return get_json("https://en.wikipedia.org/w/api.php", params=p)


_commons_off = [0.0]


def commons_api(params):
    """Commons first; when it rate-limits us, English Wikipedia's API serves the same
    Commons file data (licence, author, thumbnail) for 10 minutes before trying again."""
    p = {"format": "json", "formatversion": "2", **params}
    if time.time() >= _commons_off[0]:
        try:
            return get_json("https://commons.wikimedia.org/w/api.php", params=p, tries=2)
        except RuntimeError:
            _commons_off[0] = time.time() + 600
    return get_json("https://en.wikipedia.org/w/api.php", params=p)


def load(name):
    return json.loads((OUT / name).read_text())


def save(name, obj):
    (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1))
