-- Player profile: a nickname the player chooses, plus (Google sign-in) name and verified email.
-- The email is only used for game updates when updates_opt_in = 1 (an unticked box the player ticks).
ALTER TABLE users ADD COLUMN nickname       TEXT;              -- chosen by the player, unique (case-insensitive)
ALTER TABLE users ADD COLUMN provider_name  TEXT;              -- Google display name, or GitHub username
ALTER TABLE users ADD COLUMN email          TEXT;              -- Google only, verified emails only
ALTER TABLE users ADD COLUMN updates_opt_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN opt_in_at      INTEGER;           -- when the player last changed the choice
CREATE UNIQUE INDEX IF NOT EXISTS users_nickname ON users (lower(nickname)) WHERE nickname IS NOT NULL;
