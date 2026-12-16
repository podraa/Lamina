import {previewAchievements} from './lamina-achievement-preview.mjs';

// Caller must supply authoritative historical fixture coach IDs, mapped to replay sides.
// Pure derivation: replace the replay's award set atomically when persistence is integrated.
export function deriveBattleAwards({leagueId,replayId,log,coaches}) {
  const validId = value => typeof value === 'string' && value.trim().length > 0;
  if (![leagueId,replayId,coaches?.p1,coaches?.p2].every(validId) || coaches.p1 === coaches.p2)
    throw new Error('Missing or ambiguous authoritative coach mapping');
  const results = previewAchievements(log);
  if (results.some(rule => rule.status === 'unresolved')) return {status:'unresolved',awards:[]};
  return {status:'evaluated',awards:results.filter(rule => rule.status === 'matched').map(rule => ({
    leagueId,replayId,coachId:coaches[rule.side],achievementId:rule.id,
    key:JSON.stringify([leagueId,replayId,coaches[rule.side],rule.id]),
    evidence:{side:rule.side,turn:rule.turn},ruleVersion:1
  }))};
}
