-- Apply after 013_lamina_discovery_progression.sql.
-- One current progress record per account and trail, not a navigation log.
CREATE TABLE IF NOT EXISTS lamina_discovery_trails (
 user_id TEXT NOT NULL,
 trail_id TEXT NOT NULL,
 generation INTEGER NOT NULL DEFAULT 0 CHECK(generation>=0),
 stage INTEGER NOT NULL CHECK(stage BETWEEN 1 AND 3),
 PRIMARY KEY(user_id,trail_id),
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
INSERT OR IGNORE INTO lamina_discovery_events(event_id) VALUES ('visitor');
