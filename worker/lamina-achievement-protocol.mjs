// Conservative direct-protocol port of the historical screening rules.
 // Names are working labels; each award belongs to the explicitly observed side.
export const PROTOCOL_RULES=Object.freeze([
 {id:'C05',name:'Full paralysis streak',description:'One Pokémon is unable to act due to paralysis on three consecutive turns.'},
 {id:'C06',name:'Confusion streak',description:'One Pokémon hurts itself in confusion on three consecutive turns.'},
 {id:'C07',name:'Frozen solid',description:'One Pokémon is unable to act due to freezing on five consecutive turns.'},
 {id:'C08',name:'Flinch streak',description:'One Pokémon flinches on three consecutive turns.'},
 {id:'D01',name:'Ten entries',description:'One Pokémon enters the field at least ten times.'},
 {id:'E02',name:'Recoil faint',description:'One of your Pokémon faints from recoil.'},
 {id:'E03',name:'Life Orb faint',description:'One of your Pokémon faints from Life Orb damage.'},
 {id:'E04',name:'Confusion faint',description:'One of your Pokémon faints from confusion damage.'},
 {id:'E11',name:'Out of PP',description:'One of your Pokémon cannot act because it has no PP.'},
 {id:'E16',name:'Splash',description:'Use Splash in an official battle.'},
 {id:'E18',name:'Double faint',description:'Both sides have a Pokémon faint in the same turn.'},
 {id:'G01',name:'Perfect victory',description:'Win a six-Pokémon battle without losing a Pokémon.'},
 {id:'G07',name:'No critical hits received',description:'Win without receiving a critical hit.'},
 {id:'G09',name:'No hazards on opponent',description:'Win without entry hazards being placed on the opposing side.'},
 {id:'S18',name:'69 turns',description:'Complete a battle lasting exactly 69 turns.',secret:true},
 {id:'S19',name:'66 turns',description:'Complete a battle lasting exactly 66 turns.',secret:true},
 {id:'S20',name:'42 turns',description:'Complete a battle lasting exactly 42 turns.',secret:true},
 {id:'S43',name:'Triple faint',description:'At least three Pokémon faint in the same turn.',secret:true}
]);
const side=x=>String(x||'').slice(0,2);
const validSide=x=>x==='p1'||x==='p2';
const other=s=>s==='p1'?'p2':'p1';
const clean=x=>String(x||'').trim().toLowerCase();
const slot=x=>/^p[12]a: .+/.test(x||'');
const hazards=new Set(['Stealth Rock','Spikes','Toxic Spikes','Sticky Web','G-Max Steelsurge']);
const blocked=new Set(['replace','-transform','-revive','-sethp','-swapsideconditions']);
export function deriveProtocolAwards({leagueId,replayId,coaches,log,parsed}){
 if(typeof log!=='string'||!parsed)return [];
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 if(rows.some(r=>blocked.has(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return [];
 const turns=rows.filter(r=>r[0]==='turn').map(r=>Number(r[1]));
 if(!turns.length||!turns.every((n,i)=>n===i+1))return [];
 const winners=['p1','p2'].filter(s=>clean(parsed.players?.[s])===clean(parsed.winner));
 if(winners.length!==1)return [];
 const winner=winners[0],loser=other(winner),maxTurn=turns.at(-1);
 const awards=new Map(),active=new Map(),entries=new Map(),lastDamage=new Map(),streak=new Map(),faints=new Map(),dead=new Map(),crit=new Set(),hazardSides=new Set(),seenSpecies=new Map(),nicknameSpecies=new Map();
 let turn=0;
 const grant=(id,s,value=null,source=null,at=null)=>{
  if(!validSide(s)||!coaches?.[s])return;
  const coachId=coaches[s],key=JSON.stringify([leagueId,replayId,coachId,id]);
  if(!awards.has(key))awards.set(key,{leagueId,replayId,coachId,achievementId:id,key,evidence:{side:s,kind:'combat-evidence',value,source,turn:at},ruleVersion:1});
 };
 const incr=(map,k)=>{const n=(map.get(k)||0)+1;map.set(k,n);return n;};
 const serial=(actor,id,n)=>{
  const key=JSON.stringify([actor,id]),prev=streak.get(key);
  if(prev?.turn===turn)return;
  const count=prev?.turn===turn-1?prev.count+1:1;
  streak.set(key,{turn,count});
  if(count>=n)grant(id,side(actor),count,actor.slice(5),turn);
 };
 for(const r of rows){
  const [op,actor,arg,hp,...tags]=r,s=side(actor);
  if(op==='turn'){turn=Number(actor);continue;}
  if(op==='switch'||op==='drag'){
   if(!slot(actor)||!arg)return [];
   const species=clean(arg.split(',')[0]),identity=JSON.stringify([s,species]);
   const prior=nicknameSpecies.get(actor);
   if(prior&&prior!==species)return [];
   nicknameSpecies.set(actor,species);
   active.set(s,actor);lastDamage.delete(actor);
   for(const key of streak.keys())if(JSON.parse(key)[0]===actor)streak.delete(key);
   const n=incr(entries,identity);if(n>=10)grant('D01',s,n,arg.split(',')[0],turn);
   continue;
  }
  if(op==='-crit'&&slot(actor))crit.add(s);
  if(op==='-sidestart'&&validSide(s)&&hazards.has(String(arg||'').replace(/^move: /,'')))hazardSides.add(s);
  if(op==='move'&&slot(actor)&&active.get(s)===actor&&arg==='Splash'&&!r.slice(4).some(x=>x.startsWith('[from]')))grant('E16',s,1,actor.slice(5),turn);
  if(op==='cant'&&slot(actor)&&active.get(s)===actor){
   if(arg==='par')serial(actor,'C05',3);
   if(arg==='frz')serial(actor,'C07',5);
   if(arg==='flinch')serial(actor,'C08',3);
   if(r.slice(2).some(x=>/nopp|no pp/i.test(x)))grant('E11',s,1,actor.slice(5),turn);
  }
  if(op==='-damage'&&slot(actor)&&active.get(s)===actor){
   const tokens=r.slice(3),zero=/^0(?:\/\d+)?(?:\s|$)/.test(arg||'');
   lastDamage.set(actor,{turn,zero,tokens});
   if(tokens.includes('[from] confusion'))serial(actor,'C06',3);
  }
  if(op==='-heal'&&slot(actor))lastDamage.delete(actor);
  if(op==='faint'&&slot(actor)){
   if(active.get(s)!==actor||turn<1)return [];
   const d=lastDamage.get(actor);
   if(d?.turn===turn&&d.zero){
    for(const [tag,id] of [['[from] Recoil','E02'],['[from] item: Life Orb','E03'],['[from] confusion','E04']])if(d.tokens.includes(tag))grant(id,s,1,actor.slice(5),turn);
   }
   lastDamage.delete(actor);active.delete(s);incr(dead,s);
   if(!faints.has(turn))faints.set(turn,[]);
   faints.get(turn).push(s);
  }
 }
 for(const [t,ss] of faints){
  if(new Set(ss).size===2)for(const s of ['p1','p2'])grant('E18',s,ss.length,null,t);
  if(ss.length>=3)for(const s of ['p1','p2'])grant('S43',s,ss.length,null,t);
 }
 if((dead.get(winner)||0)===0&&dead.get(loser)===6&&parsed.teamRoster?.[winner]?.length===6&&parsed.teamRoster?.[loser]?.length===6)grant('G01',winner,6);
 if(!crit.has(winner))grant('G07',winner,0);
 if(!hazardSides.has(loser))grant('G09',winner,0);
 for(const [n,id] of [[69,'S18'],[66,'S19'],[42,'S20']])if(maxTurn===n)for(const s of ['p1','p2'])grant(id,s,n,null,n);
 return [...awards.values()];
}

export const AWARD_PROTOCOL_IDS=Object.freeze(["C05","C06","C07","C08","E02","E03","E04","E11","E16","E18","G01","G07","S18","S19","S20","S43"]);
export const AWARD_PROTOCOL_RULES=Object.freeze(PROTOCOL_RULES.filter(r=>AWARD_PROTOCOL_IDS.includes(r.id)));
