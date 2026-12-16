import {INTERACTION_SEQUENCE_RULES,previewInteractionSequences} from './lamina-achievement-interaction-sequence.mjs';
import {EVIDENCE_EXTRA_RULES,previewExtraEvidence} from './lamina-achievement-extra-evidence.mjs';
import {COMBAT_RULES,deriveCombatAwards} from './lamina-achievement-combat.mjs';
import {EXTENDED_EVENT_RULES,previewExtendedEvents} from './lamina-achievement-extended-events.mjs';
import {BATCH_RULE_REVIEW} from './lamina-achievement-promotion.mjs';
import {confirmBatch} from './lamina-achievement-confirmation.mjs';
import {previewAchievements} from './lamina-achievement-preview.mjs';
import {HP_SEQUENCE_RULES,previewHpSequence} from './lamina-achievement-hp-sequence.mjs';
import {PROTOCOL_RULES,deriveProtocolAwards} from './lamina-achievement-protocol.mjs';
import {previewExplicitMoveOutcomes} from './lamina-achievement-explicit-moves.mjs';

// Internal preview only. No persistence, award grants or identity inference.
export function calculateAchievementPreview(log,audit=null) {
  const results = [...previewAchievements(log), ...previewExplicitMoveOutcomes(log).map(rule => ({...rule, provisional: true}))];
  // Preview only: derive a synthetic side mapping, never a real account ID.
  const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
  const players=Object.fromEntries(rows.filter(r=>r[0]==='player'&&['p1','p2'].includes(r[1])).map(r=>[r[1],r[2]]));
  const wins=rows.filter(r=>r[0]==='win'),teamRoster={p1:[],p2:[]};
  for(const r of rows)if(r[0]==='poke'&&Object.hasOwn(teamRoster,r[1]))teamRoster[r[1]].push(r[2]?.split(',')[0]);
  const eligible=results.slice(0,3).every(r=>r.status!=='unresolved')&&wins.length===1&&['p1','p2'].every(s=>rows.some(r=>r[0]==='switch'&&r[1]?.startsWith(s+'a: ')))&&rows.some(r=>r[0]==='faint')&&!rows.some(r=>['message','-message','raw','html'].includes(r[0])&&/forfeit|inactivity|timed out|disconnected/i.test(r.slice(1).join(' ')));
  const candidates=eligible?deriveProtocolAwards({leagueId:'preview',replayId:'preview',coaches:{p1:'p1',p2:'p2'},log,parsed:{players,winner:wins[0][1],teamRoster}}):[];
  for(const def of PROTOCOL_RULES){
   const evidence=candidates.filter(a=>a.achievementId===def.id).map(a=>a.evidence);
   results.push({id:def.id,status:evidence.length?'matched':'unresolved',evidence,provisional:true,reason:evidence.length?'direct-protocol-candidate':'no-conclusive-protocol-evidence'});
  }
  const hpCandidates=eligible?previewHpSequence(log,{players,winner:wins[0][1],teamRoster}):[];
  for(const def of HP_SEQUENCE_RULES){
   const evidence=hpCandidates.filter(a=>a.id===def.id);
   results.push({id:def.id,status:evidence.length?'matched':'unresolved',evidence,provisional:true,reason:evidence.length?'public-hp-sequence-candidate':'no-conclusive-public-hp-sequence-evidence'});
  }
  const interactions=eligible?previewInteractionSequences(log,{players,winner:wins[0][1],teamRoster}):[];
  for(const def of INTERACTION_SEQUENCE_RULES){
   const evidence=interactions.filter(a=>a.id===def.id);
   results.push({id:def.id,status:evidence.length?'matched':'unresolved',evidence,provisional:true,reason:evidence.length?'interaction-sequence-candidate':'no-conclusive-interaction-evidence'});
  }
  const extra=eligible?previewExtraEvidence(log,{players,winner:wins[0][1],teamRoster},audit):[];
  for(const def of EVIDENCE_EXTRA_RULES){
   const evidence=extra.filter(a=>a.id===def.id);
   results.push({id:def.id,status:evidence.length?'matched':'unresolved',evidence,provisional:true,reason:evidence.length?'additional-evidence-candidate':'no-conclusive-additional-evidence'});
  }
  const combat=eligible&&audit?deriveCombatAwards({leagueId:'preview',replayId:'preview',coaches:{p1:'p1',p2:'p2'},log,parsed:audit}):null;
  for(const def of COMBAT_RULES){
   const evidence=(combat?.awards||[]).filter(a=>a.achievementId===def.id).map(a=>a.evidence);
   results.push({id:def.id,status:evidence.length?'matched':combat?.status==='evaluated'?'not-matched':'unresolved',evidence,provisional:true,reason:combat?.reason||'reviewed-parser-evidence'});
  }
  const extended=eligible?previewExtendedEvents(log,{players,winner:wins[0][1],teamRoster}):[];
  for(const def of EXTENDED_EVENT_RULES){
   const evidence=extended.filter(a=>a.id===def.id);
   results.push({id:def.id,status:evidence.length?'matched':'unresolved',evidence,provisional:true,reason:evidence.length?'extended-event-candidate':'no-conclusive-extended-event-evidence'});
  }
  const confirmation=eligible?confirmBatch(log):{eligible:false,reason:'incomplete-log',matches:[]};
  const review=new Map(BATCH_RULE_REVIEW.map(r=>[r.id,r]));
  for(const rule of results){
   const status=review.get(rule.id);
   if(!status)continue;
   rule.awardState=status.state;
   rule.reviewReason=status.reason;
   if(status.state==='award-enabled'){
    const evidence=confirmation.matches.filter(x=>x.id===rule.id);
    // Preserve the screening result so disagreements are visible, rather than
    // silently replacing one evaluator with the other in the testing hub.
    rule.confirmationStatus=evidence.length?'matched':'unresolved';
    rule.confirmationEvidence=evidence;
    rule.confirmationReason=evidence.length?'independent-confirmation':confirmation.reason||'no-confirmed-positive';
   }
  }
  const counts = {matched: 0, 'not-matched': 0, unresolved: 0};
  for (const rule of results) counts[rule.status]++;
  return {readOnly: true, results, counts};
}

export function calculateAchievementBatch(replays) {
  if (!Array.isArray(replays) || replays.length > 20) throw new Error('Invalid preview batch');
  const seen = new Set();
  let totalLength = 0;
  for (const replay of replays) {
    if (!replay || typeof replay.id !== 'string' || !replay.id.trim() || seen.has(replay.id) || typeof replay.log !== 'string' || replay.log.length > 524288) throw new Error('Invalid or duplicate replay');
    seen.add(replay.id);
    totalLength += replay.log.length;
    if (totalLength > 2097152) throw new Error('Preview batch too large');
  }
  const results = replays.map(({id, log}) => ({id, ...calculateAchievementPreview(log)}));
  const counts = {matched: 0, 'not-matched': 0, unresolved: 0};
  for (const result of results) for (const status of Object.keys(counts)) counts[status] += result.counts[status];
  return {readOnly: true, replayCount: results.length, counts, results};
}
