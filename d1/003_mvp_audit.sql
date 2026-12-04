-- Lamina CP4.201: atomic, privacy-preserving MVP event trail.
-- Apply to staging D1 after 001_staging_schema.sql and before enabling write pilot.
-- Votes already exist in 001; this migration adds append-only metadata audit.
CREATE TABLE IF NOT EXISTS sbl_mvp_event_log (
 id TEXT PRIMARY KEY NOT NULL,
 league_id TEXT NOT NULL,
 season_id TEXT NOT NULL,
 week TEXT NOT NULL,
 home_team TEXT NOT NULL,
 away_team TEXT NOT NULL,
 actor_id TEXT,
 event_type TEXT NOT NULL CHECK(event_type IN ('ballot_added','ballot_updated','window_added','window_updated')),
 event_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(league_id) REFERENCES leagues(id),
 FOREIGN KEY(season_id) REFERENCES league_seasons(id)
);
CREATE INDEX IF NOT EXISTS sbl_mvp_event_scope_idx ON sbl_mvp_event_log(league_id,season_id,event_at DESC);
CREATE TRIGGER IF NOT EXISTS mvp_vote_insert_audit AFTER INSERT ON sbl_mvp_ballots BEGIN
 INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)
 VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.voter_id,'ballot_added');
END;
CREATE TRIGGER IF NOT EXISTS mvp_vote_update_audit AFTER UPDATE ON sbl_mvp_ballots BEGIN
 INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)
 VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.voter_id,'ballot_updated');
END;
CREATE TRIGGER IF NOT EXISTS mvp_window_insert_audit AFTER INSERT ON sbl_mvp_matches BEGIN
 INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)
 VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.updated_by,'window_added');
END;
CREATE TRIGGER IF NOT EXISTS mvp_window_update_audit AFTER UPDATE ON sbl_mvp_matches BEGIN
 INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)
 VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.updated_by,'window_updated');
END;
