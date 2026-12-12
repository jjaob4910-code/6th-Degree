-- The Sixth Degree: D1 schema
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL            -- JSON Person record
);
CREATE TABLE IF NOT EXISTS links (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  reason_ab TEXT NOT NULL,
  reason_ba TEXT NOT NULL,
  source TEXT NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE TABLE IF NOT EXISTS puzzles (
  date TEXT PRIMARY KEY,
  number INTEGER NOT NULL,
  start TEXT NOT NULL,
  target TEXT NOT NULL,
  shortest INTEGER NOT NULL,
  routes INTEGER NOT NULL,
  difficulty REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS results (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  steps INTEGER NOT NULL,
  solved INTEGER NOT NULL,
  seconds INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (date, player_id)
);
-- Basic analytics: page loads per day (plays and solve rate come from results).
CREATE TABLE IF NOT EXISTS visits (
  date TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);
-- Player feedback from the results screen: a 1-5 rating and an optional target suggestion.
CREATE TABLE IF NOT EXISTS feedback (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  rating INTEGER,
  suggestion TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (date, player_id)
);
