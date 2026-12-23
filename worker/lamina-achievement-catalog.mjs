// Shared lightweight public catalogue. Imports rule definitions, not the
// replay ingestion/parser registry. The same IDs feed evaluation and display.
import {VERIFIED_INTERACTION_RULES} from './lamina-achievement-awards.mjs';
import {COMBAT_RULES} from './lamina-achievement-combat.mjs';
import {PROMOTED_BATCH_RULES} from './lamina-achievement-promotion.mjs';
import {AWARD_PROTOCOL_RULES} from './lamina-achievement-protocol.mjs';
import {sourceGate} from './lamina-achievement-source-gate.mjs';
const missingTable=e=>/no such table: battle_achievement_evaluations/i.test(String(e?.message));
export const BATTLE_ACHIEVEMENTS=Object.freeze([
 {id:'G04',name:'Speedrun Any%',description:'Win a battle in fewer than 10 turns.'},
 {id:'G05',name:'Overtime',description:'Win a battle after more than 50 turns.'},
 {id:'G06',name:'This Meeting Could Have Been an Email',description:'Win a battle after more than 100 turns.'},
 ...VERIFIED_INTERACTION_RULES,
 ...COMBAT_RULES,
 ...AWARD_PROTOCOL_RULES,
 ...PROMOTED_BATCH_RULES
]);

// League directory: one grouped read, with the same live-earned replay gate
// as personal collections. No replay evidence, usernames or private data leave
// this internal projection. Active league members are joined by account ID.
export async function readLeagueShowcaseAwards(db,leagueId,userId=null){
 const byUser=new Map();
 try{
  const result=await db.prepare(`SELECT m.user_id AS userId,json_extract(a.value,'$.achievementId') AS achievementId,COUNT(*) AS awardCount
   FROM battle_achievement_evaluations e JOIN league_seasons s ON s.id=e.season_id AND s.league_id=e.league_id
   JOIN json_each(e.awards) a JOIN league_members m ON m.league_id=e.league_id AND m.status='active' AND json_extract(a.value,'$.coachId')='account:'||m.user_id
   WHERE e.league_id=? AND (? IS NULL OR m.user_id=?) AND ${sourceGate} GROUP BY m.user_id,achievementId LIMIT 40001`).bind(leagueId,userId,userId).all();
  const known=new Set(BATTLE_ACHIEVEMENTS.map(d=>d.id));
  for(const row of result.results||[]){if(!known.has(row.achievementId))continue;const awards=byUser.get(row.userId)||[];awards.push({achievementId:row.achievementId,count:Number(row.awardCount)||1});byUser.set(row.userId,awards);}
  return {ready:true,byUser};
 }catch(e){if(missingTable(e))return {ready:false,byUser};throw e;}
}

