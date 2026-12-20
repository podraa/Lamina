-- Admin-attested historical career evidence. Does not modify official league records.
CREATE TABLE IF NOT EXISTS lamina_career_history_imports (
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  season_ref TEXT NOT NULL,
  season_name TEXT NOT NULL,
  records TEXT NOT NULL CHECK(json_valid(records) AND json_type(records)='array'),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
  updated_by TEXT NOT NULL REFERENCES legacy_auth_users(id) ON DELETE RESTRICT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(league_id,season_ref)
);
