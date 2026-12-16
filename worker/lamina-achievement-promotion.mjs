import {CONFIRMED_BATCH_IDS,confirmBatch} from './lamina-achievement-confirmation.mjs';
import {FINAL_EVENT_IDS,confirmFinalEvents} from './lamina-achievement-final-events.mjs';
import {RECOVERED_IDS,RECOVERED_NAMES,confirmRecovered} from './lamina-achievement-recovered.mjs';
import {LAST_RULE_IDS,confirmLastRules} from './lamina-achievement-last-rules.mjs';
import {HP_SEQUENCE_RULES} from './lamina-achievement-hp-sequence.mjs';
import {INTERACTION_SEQUENCE_RULES} from './lamina-achievement-interaction-sequence.mjs';
import {EVIDENCE_EXTRA_RULES} from './lamina-achievement-extra-evidence.mjs';
import {EXTENDED_EVENT_RULES} from './lamina-achievement-extended-events.mjs';
import {PROTOCOL_RULES,AWARD_PROTOCOL_IDS} from './lamina-achievement-protocol.mjs';
const provisional=[...HP_SEQUENCE_RULES,...INTERACTION_SEQUENCE_RULES,...EVIDENCE_EXTRA_RULES,...EXTENDED_EVENT_RULES,...PROTOCOL_RULES.filter(d=>!AWARD_PROTOCOL_IDS.includes(d.id)),{id:'S06',name:'Double Trouble',description:'Both coaches miss an attack in the same turn.',secret:true},{id:'S07',name:'Karma',description:'Miss an attack immediately after your opponent misses theirs in the same turn.',secret:true}];
const confirmed=new Set([...CONFIRMED_BATCH_IDS,...FINAL_EVENT_IDS,...RECOVERED_IDS,...LAST_RULE_IDS]);
export function confirmReviewedBatch(log,audit=null){
 const ordinary=confirmBatch(log),scoped=confirmLastRules(log,audit);
 // A scoped result must never unlock the ordinary rules in complex battles.
 const matches=[...(ordinary.eligible?[...ordinary.matches,...confirmFinalEvents(log),...confirmRecovered(log,audit)]:[]),...scoped.matches];
 return {eligible:ordinary.eligible||scoped.eligible,reason:ordinary.eligible||scoped.eligible?null:ordinary.reason,ordinaryEligible:ordinary.eligible,scopedEligible:scoped.eligible,matches};
}
export const PROMOTED_BATCH_RULES=Object.freeze(provisional.filter(r=>confirmed.has(r.id)).map(r=>r.id==='S03'?{...r,name:'Perfectly Calculated'}:r.id==='F05'?{...r,name:RECOVERED_NAMES[r.id],description:'Inflict a major status condition on all six distinct opposing Pokémon.'}:RECOVERED_NAMES[r.id]?{...r,name:RECOVERED_NAMES[r.id]}:r));
const reasons={
 // Mutual misses now have distinct recipient semantics.
 A06:'Displayed 1% HP is not exact 1 HP; original meaning unconfirmed',B01:'Displayed 1% HP is not exact 1 HP; original meaning unconfirmed',B02:'Displayed 1% HP is not exact 1 HP; original meaning unconfirmed',G03:'Displayed 1% HP is not exact 1 HP; original meaning unconfirmed',S27:'Displayed 1% HP is not exact 1 HP; original meaning unconfirmed',
 B03:'Healing boundaries and complete HP history',B04:'Complete cumulative opposing damage and surviving identity',B06:'Complete cumulative recovery',B10:'Complete recovery and opposing damage attribution',G12:'Complete surviving roster and HP evidence',S28:'Complete same-turn recovery and critical sequence',
 D02:'Voluntary switching versus forced switch',D03:'Absence of voluntary switches requires complete action accounting',D04:'Distinguish successful pivots from forced switches',D05:'Immunity must be tied to a real switch-in',D08:'Distinguish no move from no action',D10:'Complete damage-free field stints',S41:'Voluntary switching versus forced switch',
 E05:'Complete self-KO action and absence of damage',E17:'Wish source and HP threshold',F04:'Hazard removal attribution',F05:'Recipient and status-source scope unresolved',F08:'Complete effective move-category coverage',G09:'Hazard setting attribution and complete negative evidence',G10:'Complete indirect faint attribution',
 S01:'Final residual damage and miss attribution',S13:'Transform identity continuity',S14:'Hazard placement/removal lifetime and final credit',S16:'Wish provenance and later KO',S17:'Complete five-down faint attribution',S30:'Substitute break versus removal provenance',S32:'Same source item removal, status and KO',S33:'Substitute recoil attribution',S34:'Clear Smog target and next-turn KO',S36:'Copied boosts and target identity',S38:'Illusion identity continuity',S42:'Final active roster identity',S44:'Final attempted move versus final action',S45:'Conclusive success after failure streak',S46:'Reflection actor and immunity target provenance'
};
export const BATCH_RULE_REVIEW=Object.freeze(provisional.map(r=>({id:r.id,state:confirmed.has(r.id)?'award-enabled':'preview-only',reason:confirmed.has(r.id)?'Explicit independent confirmation; official replay and coach gates still required':reasons[r.id]||'Independent confirmation pending'})));
if(new Set(provisional.map(r=>r.id)).size!==85||PROMOTED_BATCH_RULES.length!==85||BATCH_RULE_REVIEW.some(r=>r.state!=='award-enabled'))throw Error('Incomplete achievement promotion registry');
export function derivePromotedBatchAwards({leagueId,replayId,log,coaches,auditParsed=null}){
 if(typeof leagueId!=='string'||typeof replayId!=='string'||!coaches?.p1||!coaches?.p2||coaches.p1===coaches.p2)return {status:'unresolved',reason:'ambiguous-coaches',awards:[]};
 const result=confirmReviewedBatch(log,auditParsed);
 if(!result.eligible)return {status:'unresolved',reason:result.reason,awards:[]};
 const awards=result.matches.filter(x=>confirmed.has(x.id)).map(x=>({leagueId,replayId,coachId:coaches[x.side],achievementId:x.id,key:JSON.stringify([leagueId,replayId,coaches[x.side],x.id]),evidence:{side:x.side,turn:x.turn,kind:'combat-evidence',value:x.value,source:x.source},ruleVersion:1}));
 return {status:'evaluated',awards};
}
