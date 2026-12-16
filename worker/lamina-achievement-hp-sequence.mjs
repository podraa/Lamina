// Public-log HP and sequence candidates: exact thresholds recovered from the
// offline screening scripts. Displayed percentages are not exact underlying HP.
// No claims based on hidden HP, called actions, or ambiguous identities.
export const HP_SEQUENCE_RULES=Object.freeze([
 {
  "id": "B01",
  "name": "Survive at 1%",
  "description": "Survive a direct hit at a displayed 1% HP."
 },
 {
  "id": "B02",
  "name": "Win after surviving at 1%",
  "description": "Win after one of your Pokémon survives a direct hit at a displayed 1% HP."
 },
 {
  "id": "B03",
  "name": "Full recovery",
  "description": "Recover from below 10% to displayed full HP."
 },
 {
  "id": "B04",
  "name": "Enduring defender",
  "description": "One surviving Pokémon takes at least 300% cumulative displayed HP damage."
 },
 {
  "id": "B05",
  "name": "Thirty-turn stay",
  "description": "Keep one Pokémon on the field for at least 30 turns."
 },
 {
  "id": "B06",
  "name": "200% recovered",
  "description": "Recover at least 200% cumulative displayed HP with one Pokémon."
 },
 {
  "id": "B07",
  "name": "Triple Protect",
  "description": "Successfully use Protect three times consecutively."
 },
 {
  "id": "B08",
  "name": "Survive a super-effective critical",
  "description": "Survive a direct hit that is both critical and super effective."
 },
 {
  "id": "A04",
  "name": "Full-health knockout",
  "description": "Directly KO an opposing Pokémon from displayed full HP."
 },
 {
  "id": "A05",
  "name": "Struggle knockout",
  "description": "Directly KO an opponent with Struggle."
 },
 {
  "id": "A06",
  "name": "Low-health knockout",
  "description": "Directly KO an opponent while at displayed 1% HP."
 },
 {
  "id": "A07",
  "name": "Resisted knockout",
  "description": "Directly KO an opponent with a resisted hit."
 },
 {
  "id": "A10",
  "name": "Metronome knockout",
  "description": "Directly KO an opponent with a move called by Metronome."
 },
 {
  "id": "D06",
  "name": "Unused Pokémon",
  "description": "Leave at least one team-preview Pokémon unused."
 },
 {
  "id": "D09",
  "name": "Three-Pokémon victory",
  "description": "Win while revealing at most three Pokémon."
 },
 {
  "id": "E01",
  "name": "Faint without moving",
  "description": "Have a Pokémon faint without having used a move."
 },
 {
  "id": "G02",
  "name": "Five-down comeback",
  "description": "Win after losing five Pokémon before any opponent faints."
 },
 {
  "id": "G03",
  "name": "Last survivor",
  "description": "Win with five Pokémon fainted and the final survivor at displayed 1% HP."
 },
 {
  "id": "G11",
  "name": "Turn-one loss comeback",
  "description": "Win after losing a Pokémon on turn one."
 },
 {
  "id": "G12",
  "name": "Low-health victory",
  "description": "Win with all surviving Pokémon below displayed 10% HP."
 },
 {
  "id": "S04",
  "name": "Critical on entry",
  "description": "Directly KO an opposing Pokémon with a critical hit on its entry turn.",
  "secret": true
 },
 {
  "id": "S28",
  "name": "Critical recovery",
  "description": "Recover to full HP on the same turn after surviving a critical hit.",
  "secret": true
 },
 {
  "id": "S42",
  "name": "Original leads",
  "description": "Finish the battle with the original two leads active.",
  "secret": true
 },
 {
  "id": "S44",
  "name": "Miss and win",
  "description": "Win when your last attempted move missed.",
  "secret": true
 }
]);
const side=a=>String(a||'').slice(0,2);
const sides=['p1','p2'];
const slot=a=>/^p[12]a: .+/.test(a||'');
const hpToken=x=>{const t=String(x||'').split(' ')[0];if(t==='0')return 0;const m=/^(\d+)\/100$/.exec(t);return m&&Number(m[1])<=100?Number(m[1]):null;};
const species=x=>String(x||'').split(',')[0].trim().toLowerCase();
export function previewHpSequence(log,parsed){
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 if(rows.some(r=>['replace','-transform','-sethp','-revive','detailschange','-formechange'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return [];
 const winner=sides.find(s=>parsed.players?.[s]===parsed.winner);if(!winner)return [];
 const loser=winner==='p1'?'p2':'p1';
 const sizes=Object.fromEntries(rows.filter(r=>r[0]==='teamsize').map(r=>[r[1],Number(r[2])]));
 const six=sizes.p1===6&&sizes.p2===6;
 const active=new Map(),mon=new Map(),seen=new Map(sides.map(s=>[s,new Set()])),first=new Map(),dead=new Map(sides.map(s=>[s,new Set()])),nick=new Map(),awards=new Map(),lastMiss=new Map();
 let turn=0,move=null,crit=new Set(),superEff=new Set(),resist=new Set(),comeback=false;
 const grant=(id,s,value=null,source=null,t=turn)=>{const key=id+':'+s;if(!awards.has(key))awards.set(key,{id,side:s,value,source,turn:t});};
 const resetMove=()=>{move=null;crit.clear();superEff.clear();resist.clear();};
 for(const r of rows){
  const [op,a,b,c]=r,s=side(a);
  if(op==='turn'){
   turn=Number(a);resetMove();
   for(const actor of active.values()){const m=mon.get(actor);if(m&&!m.dead&&turn-m.entry>=30)grant('B05',m.side,turn-m.entry,m.species);}
   continue;
  }
  if(op==='switch'||op==='drag'){
   if(!slot(a)||!b)return [];
   const sp=species(b),v=hpToken(c);
   if(!sp||v===null)return [];
   if(nick.has(a)&&nick.get(a)!==sp)return [];
   if([...mon.values()].some(m=>m.side===s&&m.species===sp&&m.actor!==a))return [];
   const previous=active.get(s);if(previous&&mon.has(previous))mon.get(previous).protect=0;
   nick.set(a,sp);seen.get(s).add(sp);
   const m=mon.get(a)||{actor:a,side:s,species:sp,damage:0,heal:0,used:false,dead:false,protect:0,low:false,criticalTurn:null};
   if(m.dead)return [];
   m.hp=v;m.entry=turn;m.protect=0;mon.set(a,m);active.set(s,a);if(!first.has(s))first.set(s,a);
   resetMove();continue;
  }
  if(op==='move'){
   resetMove();if(!slot(a)||active.get(s)!==a||!mon.has(a))return [];
   const m=mon.get(a);m.used=true;lastMiss.set(s,false);
   if(b!=='Protect')m.protect=0;
   move={actor:a,side:s,name:b,target:c,actorHp:m.hp,called:r.slice(4).filter(v=>v.startsWith('[from]')),directLethal:null};
   continue;
  }
  if(op==='cant'&&mon.has(a)){mon.get(a).protect=0;continue;}
  if(op==='-miss'&&move?.actor===a)lastMiss.set(s,true);
  if(op==='-fail'&&move?.actor===a&&move.name==='Protect')mon.get(a).protect=0;
  if(op==='-singleturn'&&move?.actor===a&&move.name==='Protect'&&['Protect','move: Protect'].includes(b)&&!move.called.length){
   const m=mon.get(a);m.protect++;if(m.protect>=3)grant('B07',s,m.protect,m.species);
  }
  if(op==='-crit')crit.add(a);if(op==='-supereffective')superEff.add(a);if(op==='-resisted')resist.add(a);
  if(op==='-damage'||op==='-heal'){
   const m=mon.get(a),v=hpToken(b);
   if(!m||active.get(s)!==a||v===null)return [];
   const old=m.hp;m.hp=v;
   if(op==='-damage'){
    m.damage+=Math.max(0,old-v);
    const direct=move&&move.target===a&&move.side!==s&&r.length===3;
    if(direct&&v===1&&old>1){grant('B01',s,1,m.species);if(s===winner)grant('B02',s,1,m.species);}
    if(direct&&v>0&&crit.has(a)){m.criticalTurn=turn;if(superEff.has(a))grant('B08',s,v,m.species);}
    if(direct&&v===0)move.directLethal={actor:a,old,critical:crit.has(a),resisted:resist.has(a),entry:m.entry};
   }else{
    m.heal+=Math.max(0,v-old);if(old>0&&old<10)m.low=true;
    if(v===100&&m.low){grant('B03',s,100,m.species);m.low=false;}
    if(v===100&&m.criticalTurn===turn)grant('S28',s,100,m.species);
   }
   continue;
  }
  if(op==='faint'){
   const m=mon.get(a);if(!m||active.get(s)!==a||m.dead)return [];
   m.dead=true;dead.get(s).add(a);active.delete(s);
   if(!m.used)grant('E01',s,1,m.species);
   if(s===winner&&turn===1)grant('G11',winner,1,m.species);
   if(six&&dead.get(winner).size===5&&dead.get(loser).size===0)comeback=true;
   if(move?.directLethal?.actor===a){
    const d=move.directLethal,owner=move.side,source=mon.get(move.actor)?.species;
    if(d.old===100)grant('A04',owner,100,source);
    if(move.name==='Struggle')grant('A05',owner,1,source);
    if(move.actorHp===1)grant('A06',owner,1,source);
    if(d.resisted)grant('A07',owner,1,source);
    if(move.called.includes('[from] move: Metronome'))grant('A10',owner,1,source);
    if(d.critical&&d.entry===turn)grant('S04',owner,1,source);
    move.directLethal=null;
   }
  }
 }
 for(const m of mon.values()){
  if(!m.dead&&m.damage>=300)grant('B04',m.side,m.damage,m.species);
  if(m.heal>=200)grant('B06',m.side,m.heal,m.species);
 }
 for(const s of sides){
  const roster=(parsed.teamRoster?.[s]||[]).map(species);
  if(six&&roster.length===6&&new Set(roster).size===6&&[...seen.get(s)].every(x=>roster.includes(x))&&roster.some(x=>!seen.get(s).has(x)))grant('D06',s,6-seen.get(s).size);
 }
 if(six&&seen.get(winner).size<=3)grant('D09',winner,seen.get(winner).size);
 if(comeback)grant('G02',winner,5);
 const living=[...mon.values()].filter(m=>m.side===winner&&!m.dead);
 if(six&&dead.get(winner).size===5&&living.length===1&&living[0].hp===1)grant('G03',winner,1,living[0].species);
 if(six&&living.length+dead.get(winner).size===6&&living.length&&living.every(m=>m.hp>0&&m.hp<10))grant('G12',winner,living.length);
 // Original leads means the last observed active identities, including the final faint.
 const lastActive=new Map(active);const final=rows.filter(r=>r[0]==='faint').at(-1);if(final&&!lastActive.has(side(final[1])))lastActive.set(side(final[1]),final[1]);
 if(sides.every(s=>first.has(s)&&first.get(s)===lastActive.get(s)))for(const s of sides)grant('S42',s,1);
 if(lastMiss.get(winner))grant('S44',winner,1);
 return [...awards.values()];
}
