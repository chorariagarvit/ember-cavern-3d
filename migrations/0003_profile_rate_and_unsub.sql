-- Rate-limit profile updates and support one-click email unsubscribe links.
ALTER TABLE users ADD COLUMN profile_updated_at INTEGER;
ALTER TABLE users ADD COLUMN unsubscribe_token  TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_unsub_token ON users (unsubscribe_token) WHERE unsubscribe_token IS NOT NULL;
