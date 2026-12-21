-- Community-published levels (publishing requires Google sign-in; browsing is public).
CREATE TABLE IF NOT EXISTS published_levels (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  theme       INTEGER NOT NULL DEFAULT 0,
  ufo_fire    INTEGER NOT NULL DEFAULT 1,
  speed       REAL    NOT NULL DEFAULT 1,
  width       INTEGER NOT NULL,
  rows        TEXT    NOT NULL,              -- JSON array of 12 tile strings
  code        TEXT    NOT NULL,              -- packed share code (#L=... format)
  plays       INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS published_levels_created ON published_levels(created_at DESC);
CREATE INDEX IF NOT EXISTS published_levels_user    ON published_levels(user_id);
CREATE INDEX IF NOT EXISTS published_levels_plays   ON published_levels(plays DESC);
