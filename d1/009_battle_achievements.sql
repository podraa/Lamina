-- Replay-scoped, coach-attributed awards. No raw logs or private replay
-- credentials are exposed in the player projection.
CREATE TABLE IF NOT EXISTS battle_achievement_evaluations (
 league_id TEXT NOT NULL,
 replay_id TEXT NOT NULL,
 season_id TEXT NOT NULL,
 source_id TEXT NOT NULL,
 source_data TEXT NOT NULL,
 fixture_week TEXT NOT NULL,
 fixture_home TEXT NOT NULL,
 fixture_away TEXT NOT NULL,
 awards TEXT NOT NULL CHECK(json_valid(awards) AND json_type(awards)='array'),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(league_id,replay_id),
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,
 FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS battle_achievement_season ON battle_achievement_evaluations(league_id,season_id);
