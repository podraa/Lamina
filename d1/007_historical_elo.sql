CREATE TABLE IF NOT EXISTS historical_elo_matches (
 league_id TEXT NOT NULL,
 replay_id TEXT NOT NULL,
 played_at INTEGER NOT NULL,
 p1_franchise_id TEXT NOT NULL,
 p2_franchise_id TEXT NOT NULL,
 winner_side TEXT NOT NULL CHECK(winner_side IN ('p1','p2')),
 p1_name TEXT NOT NULL,
 p2_name TEXT NOT NULL,
 imported_by TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(league_id,replay_id),
 CHECK(p1_franchise_id <> p2_franchise_id),
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,
 FOREIGN KEY(p1_franchise_id,league_id) REFERENCES franchises(id,league_id) ON DELETE CASCADE,
 FOREIGN KEY(p2_franchise_id,league_id) REFERENCES franchises(id,league_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS historical_elo_order ON historical_elo_matches(league_id,played_at,replay_id);
