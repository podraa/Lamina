import {previewAchievements} from './lamina-achievement-preview.mjs';
import {previewExplicitMoveOutcomes} from './lamina-achievement-explicit-moves.mjs';

export const VERIFIED_INTERACTION_RULES=Object.freeze([
 {id:'S22',name:'The Standoff',description:'Both coaches use the same damaging move and directly hit each other in the same turn.',secret:true},
 {id:'S39',name:'Awkward Silence',description:'Both coaches successfully use Protect in the same turn.',secret:true},
 {id:'S40',name:'Nothing Personal',description:'Both coaches have an explicitly failed move in the same turn.',secret:true}
]);

// Shared same-turn events belong to both coaches, once per official replay.
// The two unresolved mutual-miss definitions deliberately remain excluded.
export function interactionAwards({leagueId,replayId,log,coaches}){
 const eligible=new Set(VERIFIED_INTERACTION_RULES.map(r=>r.id));
 const awards=[];
 for(const rule of previewExplicitMoveOutcomes(log)){
  if(!eligible.has(rule.id)||rule.status!=='matched')continue;
  const event=rule.evidence.find(e=>Number.isSafeInteger(e.turn)&&e.turn>0&&e.actors?.length===2&&new Set(e.actors.map(a=>a.slice(0,2))).size===2&&e.actors.every(a=>/^p[12][a-z]?: /.test(a)));
  if(!event)continue;
  for(const side of ['p1','p2']){
   const coachId=coaches[side];
   awards.push({leagueId,replayId,coachId,achievementId:rule.id,key:JSON.stringify([leagueId,replayId,coachId,rule.id]),evidence:{side,turn:event.turn,kind:'same-turn-interaction',moves:event.moves},ruleVersion:1});
  }
 }
 return awards;
}


// Caller must supply authoritative historical fixture coach IDs, mapped to replay sides.
// Pure derivation: replace the replay's award set atomically when persistence is integrated.
export function deriveBattleAwards({leagueId,replayId,log,coaches}) {
  const validId = value => typeof value === 'string' && value.trim().length > 0;
  if (![leagueId,replayId,coaches?.p1,coaches?.p2].every(validId) || coaches.p1 === coaches.p2)
    throw new Error('Missing or ambiguous authoritative coach mapping');
  const results = previewAchievements(log);
  if (results.some(rule => rule.status === 'unresolved')) return {status:'unresolved',awards:[]};
  const duration=results.filter(rule => rule.status === 'matched').map(rule => ({
    leagueId,replayId,coachId:coaches[rule.side],achievementId:rule.id,
    key:JSON.stringify([leagueId,replayId,coaches[rule.side],rule.id]),
    evidence:{side:rule.side,turn:rule.turn},ruleVersion:1
  }));
  return {status:'evaluated',awards:[...duration,...interactionAwards({leagueId,replayId,log,coaches})]};
}
