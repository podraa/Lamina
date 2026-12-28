// Original quest reward designs and deterministic completion replay. The
// gallery is private preview only; no production account grants are performed.
import {ROUTES,validParty,createRun,transition} from './victors-sorrow-engine.js';
import {createSanctuaryRun,sanctuaryTransition} from './victors-sorrow-sanctuary.js';
import {createFractalRun,createFusionRun,convergenceTransition} from './victors-sorrow-convergence.js';
import '../js/services/lamina-victor-rewards.js?v=abstract-1';
const {PATHS,REWARDS,workspaceRewardPalette,paintRewardCrest,paintRewardBanner}=globalThis.LaminaVictorRewards;
export {PATHS,REWARDS,workspaceRewardPalette,paintRewardCrest,paintRewardBanner};
export const LEDGER_KEY='lamina.victors-sorrow.preview-clears.v1';
export function normalizeLedger(value){return Object.fromEntries(PATHS.map(r=>[r,Number.isSafeInteger(value?.[r])&&value[r]>0?Math.min(9999,value[r]):0]));}
export function recordPreviewClear(ledger,route){const counts=normalizeLedger(ledger);if(PATHS.includes(route))counts[route]=Math.min(9999,counts[route]+1);return counts;}
export const masteryEarned=ledger=>PATHS.every(r=>normalizeLedger(ledger)[r]>0);
export function newJourney(route){return {route,eligible:PATHS.includes(route),trials:[]};}
export function visitStage(journey,stage,current){if(journey&&(stage!==current||stage!==journey.trials.length+1))journey.eligible=false;return journey;}
export function appendTrial(journey,trace){if(!journey||!journey.eligible||trace?.stage!==journey.trials.length+1){if(journey)journey.eligible=false;return false;}journey.trials.push(trace);return true;}
const MOVEMENT=new Set(['move','face','use']),SIMPLE=new Set(['restart-room','anchor-cancel']);
function validAction(a){
 if(!a||typeof a!=='object')return false;
 if(MOVEMENT.has(a.type))return Number.isInteger(a.dx)&&Number.isInteger(a.dy)&&Math.abs(a.dx)+Math.abs(a.dy)===1;
 if(a.type==='select')return Number.isInteger(a.index)&&a.index>=0&&a.index<6;
 if(a.type==='swap')return [a.out,a.in].every(i=>Number.isInteger(i)&&i>=0&&i<6)&&a.out!==a.in;
 if(a.type==='anchor-confirm')return a.incoming===null||Number.isInteger(a.incoming)&&a.incoming>=0&&a.incoming<6;
 return SIMPLE.has(a.type);
}
// Server-compatible pure replay validation. Production must additionally
// bind this proof to an authenticated eligible account and an issued run;
// local preview counts are deliberately not accepted as account evidence.
export function verifyVictorClear(proof){
 if(!proof?.eligible||!PATHS.includes(proof.route)||!Array.isArray(proof.trials)||proof.trials.length!==4)return {ok:false,reason:'Four consecutive trials are required.'};
 const creators=[createRun,createSanctuaryRun,createFractalRun,createFusionRun],transitions=[transition,sanctuaryTransition,convergenceTransition,convergenceTransition];
 for(let i=0;i<4;i++){
  const trace=proof.trials[i];if(trace?.stage!==i+1||!validParty(proof.route,trace.party)||!Array.isArray(trace.actions)||trace.actions.length===0||trace.actions.length>8000)return {ok:false,reason:'Invalid trial record.'};
  let s=creators[i](proof.route,trace.party);for(const a of trace.actions){if(s.finished||s.failed||!validAction(a))return {ok:false,reason:'Invalid or excess action in trial '+(i+1)+'.'};s=transitions[i](s,a);if(s.failed)return {ok:false,reason:'A failed attempt cannot complete a trial.'};}
  if(!s.finished)return {ok:false,reason:'Trial '+(i+1)+' is not complete.'};
 }
 return {ok:true,route:proof.route};
}
