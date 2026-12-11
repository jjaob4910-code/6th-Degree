"""Turn a sentence from A's article that mentions B into a 1-3 word reason label.

Uses Claude when ANTHROPIC_API_KEY is set, otherwise a keyword rule pass.
"""
import json
import os
import re

import requests

from .wiki import CACHE

RULES = [
    (r"\b(married|wife|husband|spouse|wed)\b", "Spouse"),
    (r"\b(fianc[eé]e?|engaged to)\b", "Fiance"),
    (r"\b(lover|mistress|affair|romance|relationship with|dated)\b", "Partner"),
    (r"\b(rival|rivalry|feud)\b", "Rival"),
    (r"\b(defeated|beat|lost to|war against|fought)\b", "Opponent"),
    (r"\b(assassinat|murder|killed)\w*", "Killer or victim"),
    (r"\b(studied under|taught by|pupil of|apprentice)\b", "Teacher"),
    (r"\b(taught|tutor|mentor)\w*", "Mentor"),
    (r"\b(student|pupil)\b", "Student"),
    (r"\b(influenced|inspired|admired)\b", "Influence"),
    (r"\b(succeeded|successor)\b", "Successor"),
    (r"\b(preceded|predecessor)\b", "Predecessor"),
    (r"\b(appointed|minister|adviser|advisor)\b", "Appointee"),
    (r"\b(co-?star\w*|starred|played opposite)\b", "Co-star"),
    (r"\b(directed|director)\b", "Director"),
    (r"\b(portray\w*)\b", "Portrayed"),
    (r"\b(band|bandmate|duet|recorded with|toured)\b", "Bandmate"),
    (r"\b(collaborat\w*|worked with|partnership|co-wrote|co-founded|founded with)\b", "Collaborator"),
    (r"\b(friend|friendship)\w*", "Friend"),
    (r"\b(ally|alliance|allied)\b", "Ally"),
    (r"\b(teammate|team-mate)\b", "Teammate"),
    (r"\b(coach\w*|managed by|manager)\b", "Coach"),
    (r"\b(interview\w*)\b", "Interviewed"),
    (r"\b(letter|corresponded|correspondence)\w*", "Correspondent"),
    (r"\b(criticis\w*|criticiz\w*|opposed|critic)\b", "Critic"),
    (r"\b(praised|supported|endorsed)\b", "Supporter"),
    (r"\b(son|daughter|father|mother|brother|sister|cousin|uncle|aunt|nephew|niece|grandson|granddaughter)\b", "Relative"),
]
MET = re.compile(r"\bmet\b[^.]*?\b(1\d{3}|20\d\d)\b|\b(1\d{3}|20\d\d)\b[^.]*?\bmet\b")


def rule_label(sentence):
    s = sentence.lower()
    m = MET.search(s)
    if m:
        return f"Met in {m.group(1) or m.group(2)}"
    if re.search(r"\bmet\b", s):
        return "Met"
    for pat, lab in RULES:
        if re.search(pat, s):
            return lab
    return "Contemporary"


_llm_cache_file = CACHE / "llm_labels.json"
_llm_cache = json.loads(_llm_cache_file.read_text()) if _llm_cache_file.exists() else {}

PROMPT = """You label a link between two people for a trivia game.
Person A: {a}. Person B: {b}.
Sentence from A's Wikipedia article: "{s}"
Reply with ONLY a 1-3 word label saying what B is to A, in Title-less sentence case,
e.g. "Wife", "Rival", "Student of", "Met in 1931", "Co-star", "Successor", "Biographer".
No punctuation, no quotes, no emojis. If unclear reply "Contemporary"."""


def llm_label(a, b, sentence):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key or not sentence:
        return None
    ck = f"{a}|{b}|{sentence}"
    if ck in _llm_cache:
        return _llm_cache[ck]
    r = requests.post(
        "https://api.anthropic.com/v1/messages",
        headers={"x-api-key": key, "anthropic-version": "2023-06-01"},
        json={"model": os.environ.get("LABEL_MODEL", "claude-haiku-5-5"), "max_tokens": 12,
              "messages": [{"role": "user", "content": PROMPT.format(a=a, b=b, s=sentence[:600])}]},
        timeout=60,
    )
    if r.status_code != 200:
        return None
    text = r.json()["content"][0]["text"].strip().strip('."')
    words = text.split()
    if not 1 <= len(words) <= 3 or not re.fullmatch(r"[A-Za-z0-9' -]+", text):
        return None
    _llm_cache[ck] = text
    return text


def flush():
    if _llm_cache:
        _llm_cache_file.write_text(json.dumps(_llm_cache))


def label(a, b, sentence):
    return llm_label(a, b, sentence) or (rule_label(sentence) if sentence else "Contemporary")
