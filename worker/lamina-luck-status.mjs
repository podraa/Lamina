// Pinned standard simulator mechanics, conditional on an eligible RNG check.
// Source: smogon/pokemon-showdown data/conditions.ts @
// 75b873fd929db7ebf13288ba446ed5acde2c80d4 (confusion, frz, stall).
// Natural thaws and protection failures cannot be established by a cure/fail
// message alone. The reviewer must establish the actual check, not the outcome.
const none=reason=>({probability:null,success:null,reason});
const result=(probability,success,check,reason)=>({probability,success,check,reason});
const protect=new Set(['protect','detect','banefulbunker','kingsshield','spikyshield','silktrap','obstruct','burningbulwark','maxguard','endure']);
const key=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function resolveStatusRoll(row){
 const c=row?.context||{};
 if(row?.target!==null)return none('status check must have an actor-only counterpart');
 if(row.kind==='confusion'){
  if(c.activationObserved!==true||!['self-hit-observed','acted-observed'].includes(row.outcome))return none('explicit confusion activation and outcome required');
  return result(.67,row.outcome==='acted-observed','confusion-before-move','67% chance to avoid a confusion self-hit at an eligible check');
 }
 if(row.kind==='freeze'){
  if(row.outcome==='blocked-action-observed')return result(.2,false,'freeze-before-move','20% thaw chance at an eligible natural check');
  if(row.outcome==='cure-observed'&&c.tagged===false)return result(.2,true,'freeze-before-move','20% chance conditional on independently confirmed natural thaw; untagged cures can be external');
  return none('external or ambiguous thaw; no natural check established');
 }
 if(row.kind==='protect'){
  const n=c.previousConsecutiveSuccesses;
  if(!protect.has(key(row.move))||!Number.isSafeInteger(n)||n<0||!['success-observed','failure-observed'].includes(row.outcome))return none('protection attempt or stall counter unresolved');
  const probability=1/3**Math.min(n,6),success=row.outcome==='success-observed';
  if(probability===1&&!success)return none('first-use failure does not establish a random stall failure');
  return result(probability,success,'protect-stall-check','standard stall-counter chance conditional on the independently reviewed actual counter and eligible check');
 }
 if(row.kind==='sleep')return none('sleep duration is a single latent draw; action outcomes depend on prior checks and external cures');
 if(row.kind==='multihit')return none('observed hit count may be censored or fixed; categorical roll model required');
 return none('unsupported actor-only check');
}
