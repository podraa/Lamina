// Narrow standard-Gen-9 probability kernel. Only closed mechanic cases.
// Source: https://github.com/smogon/pokemon-showdown/blob/master/sim/battle-actions.ts
// hitStepAccuracy (integer truncation), getDamage (crit stages).
// A numeric result here is CONDITIONAL until an independent log review establishes
// the simulator rules and eligibility. Never use unknown items/abilities as neutral.
const norm=x=>typeof x==='string'?x.toLowerCase().replace(/[^a-z0-9]/g,''):null;
const stage=x=>Number.isInteger(x)&&x>=-6&&x<=6;
const neutralAbilities=new Set(['pressure','overgrow','blaze','torrent','swarm','regenerator','intimidate','levitate','static','flamebody','roughskin','ironbarbs','naturalcure','synchronize','waterabsorb','flashfire','voltabsorb','sturdy','multiscale','sandstream','drizzle','drought','snowwarning','technician','adaptability','magicguard','guts','unaware','clearbody','whitesmoke','innerfocus','keeneye','owntempo','superluck','shellarmor','battlearmor','serenegrace','sheerforce','shielddust']);
const neutralItems=new Set(['none','leftovers','blacksludge','heavydutyboots','rockyhelmet','lifeorb','choicescarf','choiceband','choicespecs','assaultvest','focussash','airballoon','eviolite','scopelens','razorclaw','expertbelt','sitrusberry','lumberry']);
const moves={focusblast:[70,0],fireblast:[85,0],icebeam:[100,0],flamethrower:[100,0],thunderbolt:[100,0],shadowball:[100,0],psychic:[100,0],earthpower:[100,0],surf:[100,0],scald:[100,0],stoneedge:[80,1],rockslide:[90,0],airslash:[95,0],ironhead:[100,0],gunkshot:[80,0],powerwhip:[85,0],playrough:[90,0],hydropump:[80,0],dracometeor:[90,0],sludgebomb:[100,0],tackle:[100,0],crunch:[100,0],closecombat:[100,0],moonblast:[100,0],darkpulse:[100,0],bugbuzz:[100,0],energyball:[100,0],flowertrick:[null,3]};
const effects={icebeam:['status','frz',.1],flamethrower:['status','brn',.1],thunderbolt:['status','par',.1],scald:['status','brn',.3],sludgebomb:['status','psn',.3],gunkshot:['status','psn',.3],airslash:['flinch','flinch',.3],ironhead:['flinch','flinch',.3],rockslide:['flinch','flinch',.3],darkpulse:['flinch','flinch',.2]};
const result=(probability,reason)=>({probability,reason});
const fail=reason=>result(null,reason);
export function resolveStandardProbability(row){
 const m=norm(row?.move),d=moves[m],c=row?.context||{};
 if(!d)return fail('move not in reviewed ordinary-move subset');
 const a=norm(c.sourceAbility),b=norm(c.targetAbility),i=norm(c.sourceItem),j=norm(c.targetItem);
 if(!neutralAbilities.has(a)||!neutralAbilities.has(b)||!neutralItems.has(i)||!neutralItems.has(j))return fail('unknown or unsupported item/ability');
 // Unaware changes boost handling, Keen Eye ignores evasion, and these may
 // interact with move or format-specific hooks. Defer rather than guess.
 if(row.kind==='accuracy'){
  if(!['hit','miss'].includes(row.outcome))return fail('no observed accuracy outcome');
  if(!stage(c.accuracyStage)||!stage(c.evasionStage)||c.gravity!==false||c.magicRoom!==false||a==='unaware'||b==='unaware'||a==='keeneye')return fail('unsupported accuracy context');
  if(d[0]===null)return result(1,'always-hit move under reviewed standard rules');
  const boost=Math.max(-6,Math.min(6,c.accuracyStage-c.evasionStage));
  const percent=boost>0?Math.trunc(d[0]*(3+boost)/3):boost<0?Math.trunc(d[0]*3/(3-boost)):d[0];
  return result(Math.max(0,Math.min(100,percent))/100,'standard move accuracy with observed stages and integer truncation');
 }
 if(row.kind==='critical'){
  if(!['crit','no-crit-observed','deterministic-crit'].includes(row.outcome))return fail('no direct critical-hit outcome');
  if(![0,2].includes(c.focusEnergy)||typeof c.laserFocus!=='boolean'||c.magicRoom!==false)return fail('unsupported critical context');
  if(['shellarmor','battlearmor'].includes(b))return result(0,'critical-hit prevention');
  const stages=d[1]+c.focusEnergy+(['scopelens','razorclaw'].includes(i)?1:0)+(a==='superluck'?1:0);
  return result(c.laserFocus||stages>=3?1:[1/24,1/8,1/2][stages],'standard critical stage probability');
 }
 if(row.kind==='secondary'){
  const e=effects[m];
  if(!e||c.secondaryKind!==e[0]||c.secondaryValue!==e[1]||c.hitCount!==1||!['proc-observed','no-proc-observed'].includes(row.outcome))return fail('secondary effect outside reviewed subset');
  // Eligibility (including survival, status/type immunity and action order)
  // is not resolved by a chance calculation. Never auto-promote a non-proc.
  if(a==='sheerforce'||b==='shielddust'||b==='innerfocus'&&e[0]==='flinch')return fail('suppressed secondary effect');
  return result(Math.min(1,e[2]*(a==='serenegrace'?2:1)),'standard secondary chance conditional on eligible effect');
 }
 return fail('unsupported category');
}
