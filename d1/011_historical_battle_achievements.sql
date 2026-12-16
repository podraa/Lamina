-- Historical awards have their own archive provenance, not an invented current season.
CREATE TABLE IF NOT EXISTS historical_battle_achievement_evaluations (
 league_id TEXT NOT NULL,
 replay_id TEXT NOT NULL,
 legacy_season_id TEXT NOT NULL,
 source_id TEXT NOT NULL,
 p1_name TEXT NOT NULL,
 p2_name TEXT NOT NULL,
 p1_user_id TEXT NOT NULL,
 p2_user_id TEXT NOT NULL,
 awards TEXT NOT NULL CHECK(json_valid(awards) AND json_type(awards)='array'),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(league_id,replay_id),
 CHECK(p1_user_id<>p2_user_id),
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE
);
