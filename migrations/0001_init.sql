-- Ember Cavern 3D: optional sign-in and progress sync.
-- No email addresses or names are stored: only a salted hash of the provider's account number.
CREATE TABLE IF NOT EXISTS users (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  provider     TEXT    NOT NULL,              -- 'google' or 'github'
  subject_hash TEXT    NOT NULL,              -- sha256(provider + ':' + account number + ':' + ID_PEPPER)
  created_at   INTEGER NOT NULL,
  UNIQUE (provider, subject_hash)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT    PRIMARY KEY,             -- sha256 of the session cookie value
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user    ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS progress (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data       TEXT    NOT NULL,                -- {"best":n,"unlocked":n,"stars":[...]}
  updated_at INTEGER NOT NULL
);
