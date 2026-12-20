-- Account-scoped, permanent, noncompetitive discovery ownership.
CREATE TABLE IF NOT EXISTS lamina_discovery_claims (
 user_id TEXT NOT NULL,
 discovery_id TEXT NOT NULL,
 claimed_at INTEGER NOT NULL,
 PRIMARY KEY(user_id, discovery_id),
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS lamina_discovery_progress (
 user_id TEXT PRIMARY KEY,
 stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 2),
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
-- At most one bounded retry counter per account and challenge (no click history).
CREATE TABLE IF NOT EXISTS lamina_discovery_attempts (
 user_id TEXT NOT NULL,
 discovery_id TEXT NOT NULL,
 hour INTEGER NOT NULL,
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 5),
 PRIMARY KEY(user_id, discovery_id),
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS lamina_discovery_events (
 event_id TEXT PRIMARY KEY,
 generation INTEGER NOT NULL DEFAULT 0,
 starts_at INTEGER NOT NULL DEFAULT 0,
 ends_at INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO lamina_discovery_events(event_id) VALUES ('anomaly');
