// Shared verification predicate for live-earned, still-valid replay awards.
export const sourceGate=`(EXISTS(SELECT 1 FROM league_replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data=e.source_data)
 OR EXISTS(SELECT 1 FROM replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data=e.source_data))
 AND NOT EXISTS(SELECT 1 FROM league_replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data<>e.source_data)
 AND NOT EXISTS(SELECT 1 FROM replays r WHERE r.league_id=e.league_id AND r.season_id=e.season_id AND r.replay_id=e.source_id AND r.replay_data<>e.source_data)
 AND (SELECT COUNT(*) FROM json_each(s.data,'$.settings.fixture.rounds') round
 JOIN json_each(round.value,'$.matches') match
 WHERE trim(CAST(json_extract(round.value,'$.week') AS TEXT))=e.fixture_week
 AND ((trim(json_extract(match.value,'$.home'))=e.fixture_home AND trim(json_extract(match.value,'$.away'))=e.fixture_away)
 OR (trim(json_extract(match.value,'$.home'))=e.fixture_away AND trim(json_extract(match.value,'$.away'))=e.fixture_home)))=1`;
