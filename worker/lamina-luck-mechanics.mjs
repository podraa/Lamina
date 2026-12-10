// Narrow standard-Gen-9 probability kernel. Only closed mechanic cases.
// Source: https://github.com/smogon/pokemon-showdown/blob/master/sim/battle-actions.ts
// hitStepAccuracy (integer truncation), getDamage (crit stages).
// A numeric result here is CONDITIONAL until an independent log review establishes
// the simulator rules and eligibility. Never use unknown items/abilities as neutral.
const norm=x=>typeof x==='string'?x.toLowerCase().replace(/[^a-z0-9]/g,''):null;
const stage=x=>Number.isInteger(x)&&x>=-6&&x<=6;
const neutralAbilities=new Set(['pressure','overgrow','blaze','torrent','swarm','regenerator','intimidate','levitate','static','flamebody','roughskin','ironbarbs','naturalcure','synchronize','waterabsorb','flashfire','voltabsorb','sturdy','multiscale','sandstream','drizzle','drought','snowwarning','technician','adaptability','magicguard','guts','unaware','clearbody','whitesmoke','innerfocus','keeneye','owntempo','superluck','shellarmor','battlearmor','serenegrace','sheerforce','shielddust','compoundeyes','victorystar','sandveil','snowcloak','noguard','hustle','merciless']);
const neutralItems=new Set(['none','leftovers','blacksludge','heavydutyboots','rockyhelmet','lifeorb','choicescarf','choiceband','choicespecs','assaultvest','focussash','airballoon','eviolite','scopelens','razorclaw','expertbelt','sitrusberry','lumberry','widelens','brightpowder','laxincense','covertcloak','zoomlens','leek','luckypunch']);
const moves={focusblast:[70,0],fireblast:[85,0],icebeam:[100,0],flamethrower:[100,0],thunderbolt:[100,0],shadowball:[100,0],psychic:[100,0],earthpower:[100,0],surf:[100,0],scald:[100,0],stoneedge:[80,1],rockslide:[90,0],airslash:[95,0],ironhead:[100,0],gunkshot:[80,0],powerwhip:[85,0],playrough:[90,0],hydropump:[80,0],dracometeor:[90,0],sludgebomb:[100,0],tackle:[100,0],crunch:[100,0],closecombat:[100,0],moonblast:[100,0],darkpulse:[100,0],bugbuzz:[100,0],energyball:[100,0],thunder:[70,0],hurricane:[70,0],blizzard:[70,0],flowertrick:[null,3]};
const effects={icebeam:['status','frz',.1],flamethrower:['status','brn',.1],thunderbolt:['status','par',.1],scald:['status','brn',.3],sludgebomb:['status','psn',.3],gunkshot:['status','psn',.3],airslash:['flinch','flinch',.3],ironhead:['flinch','flinch',.3],rockslide:['flinch','flinch',.3],darkpulse:['flinch','flinch',.2],thunder:['status','par',.3],hurricane:['volatileStatus','confusion',.3],blizzard:['status','frz',.1]};
const result=(probability,reason)=>({probability,reason});
// Upstream Showdown uses 4096-unit fixed-point modifier chaining, followed by
// integer rounding and accuracy/evasion truncation. Equal priority effects
// can have speed/order ties. Only return a value invariant under their order.
const physical=new Set(['stoneedge','rockslide','ironhead','gunkshot','powerwhip','playrough','tackle','crunch','closecombat','flowertrick']);
const weatherIds=new Set(['none','raindance','primordialsea','sunnyday','desolateland','sandstorm','hail','snowscape','snow','deltastream']);
function permutations(a){return a.length<2?[a]:a.flatMap((x,i)=>permutations(a.filter((_,j)=>i!==j)).map(rest=>[x,...rest]));}
function modifiedAccuracy(base,boost,groups){
 const orders=groups.reduce((prev,g)=>prev.flatMap(a=>permutations(g).map(b=>[...a,...b])),[[]]);
 const values=new Set(orders.map(order=>{
  const mod=order.reduce((n,x)=>Math.floor((n*x+2048)/4096),4096);
  const value=Math.floor((base*mod+2047)/4096);
  return Math.max(0,Math.min(100,boost>0?Math.trunc(value*(3+boost)/3):boost<0?Math.trunc(value*3/(3-boost)):value))/100;
 }));
 return values.size===1?[...values][0]:null;
}
const fail=reason=>result(null,reason);
export function resolveStandardProbability(row,{conditionalReference=false}={}){
 const m=norm(row?.move),c=row?.context||{};
 const ref=conditionalReference&&c.referenceRevision==='75b873fd929db7ebf13288ba446ed5acde2c80d4'&&['Physical','Special','Status'].includes(c.referenceCategory);
 const ratio=Number.isInteger(c.referenceCritRatio)&&c.referenceCritRatio>=1&&c.referenceCritRatio<=4?c.referenceCritRatio-1:null;
 const base=c.referenceAccuracy===true?null:Number.isInteger(c.referenceAccuracy)&&c.referenceAccuracy>=1&&c.referenceAccuracy<=100?c.referenceAccuracy:undefined;
 const special=new Set(['toxic','fissure','guillotine','horndrill','sheercold','thunderclap','populationbomb','tripleaxel','triplekick','blazingtorque','bleakwindstorm','wildboltstorm','sandsearstorm','springtidestorm','neverendingnightmare']);
 const d=moves[m]||(ref&&!special.has(m)&&base!==undefined&&ratio!==null?[base,c.referenceWillCrit===true?3:ratio]:null);
 if(!d)return fail('move not in reviewed ordinary-move subset');
 if(c.neutralizingGasObserved||c.sourceAbilityState==='suppression-possible'||c.targetAbilityState==='suppression-possible')return fail('suppression context unresolved');
 if(conditionalReference&&c.referenceMultiHit===true)return fail('multi-hit roll structure unresolved');
 const a=norm(c.sourceAbility),b=norm(c.targetAbility),i=norm(c.sourceItem),j=norm(c.targetItem);
 if(!neutralAbilities.has(a)||!neutralAbilities.has(b)||!neutralItems.has(i)||!neutralItems.has(j))return fail('unknown or unsupported item/ability');
 // Unaware changes boost handling, Keen Eye ignores evasion, and these may
 // interact with move or format-specific hooks. Defer rather than guess.
 if(row.kind==='accuracy'){
  if(!['hit','miss'].includes(row.outcome))return fail('no observed accuracy outcome');
  if(!stage(c.accuracyStage)||!stage(c.evasionStage)||typeof c.gravity!=='boolean'||c.magicRoom!==false)return fail('unsupported accuracy context');
  if(d[0]===null||a==='noguard'||b==='noguard')return result(1,'always-hit move or No Guard under reviewed standard rules');
  let base=d[0];const weather=norm(c.weather);
  const weatherDependent=['thunder','hurricane','blizzard'].includes(m)||b==='sandveil'||b==='snowcloak';
  if(weatherDependent&&!weatherIds.has(weather))return fail('weather not established');
  if(['thunder','hurricane'].includes(m)){
   if(['raindance','primordialsea'].includes(weather))return result(1,'rain accuracy guarantee under reviewed standard rules');
   if(['sunnyday','desolateland'].includes(weather))base=50;
  }
  if(m==='blizzard'&&['hail','snowscape','snow'].includes(weather))return result(1,'snow accuracy guarantee under reviewed standard rules');
  const field=c.gravity?[6840]:[],abilities=[],items=[];
  if(a==='compoundeyes')abilities.push(5325);
  if(a==='victorystar')abilities.push(4506);
  if(a==='hustle'&&(physical.has(m)||ref&&c.referenceCategory==='Physical'))abilities.push(3277);
  if(b==='sandveil'&&weather==='sandstorm'||b==='snowcloak'&&['hail','snowscape','snow'].includes(weather))abilities.push(3277);
  if(i==='widelens')items.push(4505);
  if(['brightpowder','laxincense'].includes(j))items.push(3686);
  if(i==='zoomlens'){if(typeof c.targetWillMove!=='boolean')return fail('Zoom Lens requires independently established action queue');if(!c.targetWillMove)items.push(4915);}
  const acc=b==='unaware'?0:c.accuracyStage,ev=a==='unaware'||a==='keeneye'?0:c.evasionStage;
  const boost=Math.max(-6,Math.min(6,acc-ev));
  const probability=modifiedAccuracy(base,boost,[field,abilities,items]);
  return probability===null?fail('modifier order changes rounded result'):result(probability,'standard fixed-point accuracy with observed weather, abilities, items and stages');
 }
 if(row.kind==='critical'){
  if(!['crit','no-crit-observed','deterministic-crit'].includes(row.outcome))return fail('no direct critical-hit outcome');
  if(c.referenceFixedDamage===true||c.referenceCategory==='Status')return fail('not an ordinary damage roll');
  if(![0,2].includes(c.focusEnergy)||typeof c.laserFocus!=='boolean'||c.magicRoom!==false)return fail('unsupported critical context');
  if(['shellarmor','battlearmor'].includes(b))return result(0,'critical-hit prevention');
  if(a==='merciless'&&typeof c.targetStatus!=='string')return fail('Merciless requires target status');
  if(a==='merciless'&&['psn','tox'].includes(c.targetStatus))return result(1,'Merciless against poisoned target');
  if(['leek','luckypunch'].includes(i)&&(!c.sourceSpecies||c.sourceAbilityState==='transformed'))return fail('species-specific critical item requires base species');
  const extra=(i==='leek'&&['farfetchd','farfetchdgalar','sirfetchd'].includes(c.sourceSpecies)||i==='luckypunch'&&c.sourceSpecies==='chansey')?2:0;
  const stages=d[1]+c.focusEnergy+(['scopelens','razorclaw'].includes(i)?1:0)+(a==='superluck'?1:0)+extra;
  return result(c.laserFocus||stages>=3?1:[1/24,1/8,1/2][stages],'standard critical stage probability');
 }
 if(row.kind==='secondary'){
  const e=effects[m]||(ref&&c.referenceComplexSecondary===false&&typeof row.probability==='number'&&row.probability>0&&row.probability<1?[c.secondaryKind,c.secondaryValue,row.probability]:null);
  if(!e||c.secondaryKind!==e[0]||c.secondaryValue!==e[1]||c.hitCount!==1||!['proc-observed','no-proc-observed'].includes(row.outcome))return fail('secondary effect outside reviewed subset');
  // Eligibility (including survival, status/type immunity and action order)
  // is not resolved by a chance calculation. Never auto-promote a non-proc.
  if(c.magicRoom!==false)return fail('secondary item suppression unresolved');
  if(a==='sheerforce'||b==='shielddust'||j==='covertcloak'||b==='innerfocus'&&e[0]==='flinch')return fail('suppressed secondary effect');
  return result(Math.min(1,e[2]*(a==='serenegrace'?2:1)),'standard secondary chance conditional on eligible effect');
 }
 return fail('unsupported category');
}
