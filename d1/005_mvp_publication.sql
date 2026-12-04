-- Closed games are not published automatically.
CREATE TABLE IF NOT EXISTS lamina_mvp_assignments(
 league_id TEXT NOT NULL,season_id TEXT NOT NULL,week TEXT NOT NULL,home_team TEXT NOT NULL,away_team TEXT NOT NULL,
 admin_id TEXT NOT NULL,assigned_by TEXT NOT NULL,assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(league_id,season_id,week,home_team,away_team),
 FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,
 FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS lamina_mvp_publications(
 league_id TEXT NOT NULL,season_id TEXT NOT NULL,week TEXT NOT NULL,home_team TEXT NOT NULL,away_team TEXT NOT NULL,
 released_by TEXT NOT NULL,released_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(league_id,season_id,week,home_team,away_team),
 FOREIGN KEY(league_id,season_id,week,home_team,away_team) REFERENCES sbl_mvp_matches(league_id,season_id,week,home_team,away_team) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS lamina_mvp_lock_reopen BEFORE UPDATE OF voting_open ON sbl_mvp_matches
 WHEN NEW.voting_open=1 AND EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=OLD.league_id AND p.season_id=OLD.season_id AND p.week=OLD.week AND p.home_team=OLD.home_team AND p.away_team=OLD.away_team)
 BEGIN SELECT RAISE(ABORT,'Released MVP result cannot reopen'); END;
CREATE TRIGGER IF NOT EXISTS lamina_mvp_lock_insert BEFORE INSERT ON sbl_mvp_ballots
 WHEN EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=NEW.league_id AND p.season_id=NEW.season_id AND p.week=NEW.week AND p.home_team=NEW.home_team AND p.away_team=NEW.away_team)
 BEGIN SELECT RAISE(ABORT,'Released MVP result is immutable'); END;
CREATE TRIGGER IF NOT EXISTS lamina_mvp_lock_update BEFORE UPDATE ON sbl_mvp_ballots
 WHEN EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=OLD.league_id AND p.season_id=OLD.season_id AND p.week=OLD.week AND p.home_team=OLD.home_team AND p.away_team=OLD.away_team)
 BEGIN SELECT RAISE(ABORT,'Released MVP result is immutable'); END;
