import {deriveBattleAwards} from './lamina-achievement-awards.mjs';

// Explicitly installed by a migration before enabling callers.
export const AWARD_SCHEMA = `CREATE TABLE IF NOT EXISTS achievement_awards (
 league_id TEXT NOT NULL, replay_id TEXT NOT NULL, coach_id TEXT NOT NULL,
 achievement_id TEXT NOT NULL, rule_version INTEGER NOT NULL, evidence_json TEXT NOT NULL,
 PRIMARY KEY (league_id,replay_id,coach_id,achievement_id)
);
CREATE INDEX IF NOT EXISTS achievement_awards_coach ON achievement_awards(league_id,coach_id,achievement_id);`;

export async function reconcileBattleAwards(db, fixture) {
 const result=deriveBattleAwards(fixture);
 if(result.status!=='evaluated') return result;
 const statements=[db.prepare('DELETE FROM achievement_awards WHERE league_id=? AND replay_id=?').bind(fixture.leagueId,fixture.replayId)];
 for(const award of result.awards) statements.push(db.prepare('INSERT INTO achievement_awards (league_id,replay_id,coach_id,achievement_id,rule_version,evidence_json) VALUES (?,?,?,?,?,?)').bind(award.leagueId,award.replayId,award.coachId,award.achievementId,award.ruleVersion,JSON.stringify(award.evidence)));
 await db.batch(statements);
 return result;
}

export async function readCoachAchievements(db,leagueId,coachId) {
 if(!leagueId||!coachId) throw new Error('Missing authorised scope');
 const {results}=await db.prepare('SELECT achievement_id AS achievementId, COUNT(*) AS count FROM achievement_awards WHERE league_id=? AND coach_id=? GROUP BY achievement_id ORDER BY achievement_id').bind(leagueId,coachId).all();
 return results;
}
