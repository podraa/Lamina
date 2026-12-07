CREATE TABLE IF NOT EXISTS lamina_pickem (
 league_id TEXT NOT NULL, season_id TEXT NOT NULL, user_id TEXT NOT NULL,
 week INTEGER NOT NULL CHECK(week>0), home_team TEXT NOT NULL, away_team TEXT NOT NULL,
 winner TEXT NOT NULL CHECK(winner=home_team OR winner=away_team),
 locks_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(league_id,season_id,user_id,week,home_team,away_team),
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,
 FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE,
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
