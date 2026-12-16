// Thresholds recovered from the original checksum-matched evidence screening.
// Display labels are descriptive working names until the original names are recovered.
export const COMBAT_RULES=Object.freeze([
 {id:'A01',name:'Six-KO sweep',description:'One Pokémon is credited with at least six KOs in a battle.'},
 {id:'A02',name:'Three-turn KO streak',description:'One Pokémon is credited with KOs on three consecutive turns.'},
 {id:'A03',name:'400% damage',description:'One Pokémon deals at least 400% opposing maximum-HP damage in a battle.'},
 {id:'A09',name:'Turn-one KO',description:'Earn a credited KO on turn one.'},
 {id:'F01',name:'Hazard damage',description:'Deal at least 200% opposing maximum-HP damage through Stealth Rock and Spikes.'},
 {id:'F02',name:'Hazard KOs',description:'Earn at least three credited KOs through Stealth Rock or Spikes.'},
 {id:'F06',name:'Poison KOs',description:'Earn at least three credited KOs through poison or toxic damage.'},
 {id:'F07',name:'Burn KO',description:'Earn a credited KO through burn damage.'}
]);
const side=x=>x==='p1'||x==='p2';
const opposite=x=>x==='p1'?'p2':'p1';
const validName=x=>typeof x==='string'&&!!x.trim();
const hazard=x=>['Stealth Rock','Spikes'].includes(x);
const poison=x=>['psn','tox','Poison','Toxic','residual psn','residual tox'].includes(x);
const burn=x=>['brn','Burn','residual brn'].includes(x);
const identity=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
function rosterUnambiguous(parsed){
 return ['p1','p2'].every(s=>{
  const roster=parsed?.teamRoster?.[s];
  if(!Array.isArray(roster)||!roster.length||roster.length>6)return false;
  const names=roster.map(x=>identity(typeof x==='string'?x:x?.species||x?.name));
  return names.every(Boolean)&&new Set(names).size===names.length;
 });
}
export function deriveCombatAwards({leagueId,replayId,coaches,log,parsed}){
 const result=(status,reason,awards=[])=>({status,reason,awards});
 if(typeof log!=='string'||!parsed||!rosterUnambiguous(parsed)||/\|(?:replace|-transform|-sethp|-revive)\||\|move\|[^\n]*\|Revival Blessing\|/.test(log))return result('unresolved','ambiguous-combat-identity');
 const trace=parsed.auditEvidence?.faintTrace, count=parsed.auditEvidence?.faintTraceCount, flow=parsed.hpFlow;
 if(!Array.isArray(trace)||!Number.isSafeInteger(count)||count!==trace.length||!flow||flow.unit!=='max-hp-percent'||!Array.isArray(flow.rows)||flow.limited||flow.unknownEvents!==0)return result('unresolved','incomplete-parser-evidence');
 const turns=log.split(/\r?\n/).filter(l=>l.startsWith('|turn|')).map(l=>Number(l.split('|')[2]));
 const rawFaints=log.split(/\r?\n/).filter(l=>l.startsWith('|faint|')).length;
 if(!turns.length||rawFaints!==count||!turns.every((t,i)=>t===i+1))return result('unresolved','incomplete-faint-trace');
 const maxTurn=turns.at(-1),group=new Map(),totals=new Map(),awards=new Map();
 const sums=(s)=>{if(!totals.has(s))totals.set(s,{hazardDamage:0,hazardKOs:0,poisonKOs:0,burnKOs:0});return totals.get(s);};
 const mon=(s,n)=>{const k=JSON.stringify([s,identity(n)]);if(!group.has(k))group.set(k,{side:s,name:n,kos:0,damage:0,turns:new Set()});return group.get(k);};
 const grant=(id,s,value,source=null,turn=null)=>{
  const coachId=coaches?.[s];if(!validName(coachId))return;
  const k=JSON.stringify([leagueId,replayId,coachId,id]);
  if(!awards.has(k))awards.set(k,{leagueId,replayId,coachId,achievementId:id,key:k,evidence:{side:s,kind:'combat-evidence',value,source,turn},ruleVersion:1});
 };
 for(const z of trace){
  if(!z||!side(z.targetSide)||!Number.isSafeInteger(z.turn)||z.turn<1||z.turn>maxTurn)return result('unresolved','invalid-faint-evidence');
  if(!z.credited)continue;
  if(z.lastDamageLethal!==true||!validName(z.lastDamageSource)||z.lastDamageTurn!==z.turn||z.hpUnknown)return result('unresolved','ambiguous-lethal-credit');
  const s=opposite(z.targetSide),m=mon(s,z.lastDamageSource),t=sums(s);
  m.kos++;m.turns.add(z.turn);
  if(z.turn===1)grant('A09',s,1,m.name,1);
  if(hazard(z.lastDamageCause))t.hazardKOs++;
  if(poison(z.lastDamageCause))t.poisonKOs++;
  if(burn(z.lastDamageCause))t.burnKOs++;
 }
 for(const z of flow.rows){
  if(!z||!Number.isFinite(z.amount)||z.amount<0||!side(z.targetSide))return result('unresolved','invalid-hp-flow');
  if(z.direction!=='damage'||!side(z.sourceSide)||z.sourceSide===z.targetSide)continue;
  if(!validName(z.source))return result('unresolved','unknown-damage-source');
  mon(z.sourceSide,z.source).damage+=z.amount;
  if(hazard(z.effect))sums(z.sourceSide).hazardDamage+=z.amount;
 }
 for(const m of group.values()){
  if(m.kos>=6)grant('A01',m.side,m.kos,m.name);
  const t=[...m.turns].sort((a,b)=>a-b).find(t=>m.turns.has(t+1)&&m.turns.has(t+2));
  if(t!==undefined)grant('A02',m.side,3,m.name,t+2);
  if(m.damage>=400)grant('A03',m.side,m.damage,m.name);
 }
 for(const [s,t] of totals){
  if(t.hazardDamage>=200)grant('F01',s,t.hazardDamage);
  if(t.hazardKOs>=3)grant('F02',s,t.hazardKOs);
  if(t.poisonKOs>=3)grant('F06',s,t.poisonKOs);
  if(t.burnKOs>=1)grant('F07',s,t.burnKOs);
 }
 return result('evaluated',null,[...awards.values()]);
}
