-- Parsed historical evidence only. Not live replays, scores, or achievements.
CREATE TABLE IF NOT EXISTS lamina_historical_career_battles (
 league_id TEXT NOT NULL,
 season_label TEXT NOT NULL,
 replay_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('ready','failed')),
 p1_key TEXT,
 p2_key TEXT,
 facts TEXT CHECK(facts IS NULL OR json_valid(facts)),
 parser_version TEXT,
 error_code TEXT,
 processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (league_id,season_label,replay_id),
 FOREIGN KEY(league_id,season_label,replay_id)
 REFERENCES lamina_historical_test_replays(league_id,season_label,replay_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS lamina_history_battle_p1 ON lamina_historical_career_battles(league_id,p1_key);
CREATE INDEX IF NOT EXISTS lamina_history_battle_p2 ON lamina_historical_career_battles(league_id,p2_key);
