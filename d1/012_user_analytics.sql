-- Optional, disclosed usage analytics. Daily aggregates, not raw click logs.
CREATE TABLE IF NOT EXISTS lamina_usage_daily (
 league_id TEXT NOT NULL,user_id TEXT NOT NULL,day TEXT NOT NULL,section TEXT NOT NULL,
 samples INTEGER NOT NULL DEFAULT 0,entries INTEGER NOT NULL DEFAULT 0,seconds INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(league_id,user_id,day,section),
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE,
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS lamina_usage_day ON lamina_usage_daily(league_id,day);
CREATE INDEX IF NOT EXISTS lamina_usage_retention ON lamina_usage_daily(day);
-- One short-lived deduplication cursor per account, never a session history.
CREATE TABLE IF NOT EXISTS lamina_usage_cursor (
 user_id TEXT PRIMARY KEY,league_id TEXT NOT NULL,section TEXT NOT NULL,day TEXT NOT NULL,seen_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE,
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE
);
