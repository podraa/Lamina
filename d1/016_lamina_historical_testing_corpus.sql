-- Site-admin-only external replay references for parser testing.
-- No live matches, achievements, seasons, or replay statistics are inserted.
CREATE TABLE IF NOT EXISTS lamina_historical_test_replays (
 league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
 season_label TEXT NOT NULL CHECK(length(season_label) BETWEEN 1 AND 100),
 replay_id TEXT NOT NULL CHECK(length(replay_id) BETWEEN 5 AND 180),
 replay_url TEXT NOT NULL CHECK(length(replay_url) <= 300),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (league_id, season_label, replay_id)
);
CREATE INDEX IF NOT EXISTS lamina_historical_test_replays_by_id
 ON lamina_historical_test_replays(replay_id);
