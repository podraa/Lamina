// Recovered from the interaction, sequence, match and corpus screening scripts.
// Positive candidates only. These rules are never called by the award writer.
export const INTERACTION_SEQUENCE_RULES=Object.freeze([
 {
  "id": "B09",
  "name": "Sash revenge",
  "description": "Survive via Focus Sash and later directly KO an opponent."
 },
 {
  "id": "C09",
  "name": "One-hit KO move",
  "description": "Land an explicitly recorded one-hit KO."
 },
 {
  "id": "C10",
  "name": "Never hits",
  "description": "Miss every attempt of the same move, with at least three attempts."
 },
 {
  "id": "C12",
  "name": "Miss before fainting",
  "description": "Miss a move and faint before the next attempted action."
 },
 {
  "id": "D03",
  "name": "No voluntary switches",
  "description": "Win without making a voluntary switch."
 },
 {
  "id": "D04",
  "name": "Pivot ten times",
  "description": "Complete at least ten pivot switches."
 },
 {
  "id": "D05",
  "name": "Immune switch-ins",
  "description": "One Pokémon switches into at least five explicitly immune attacks."
 },
 {
  "id": "D07",
  "name": "Hazard entry faint",
  "description": "A Pokémon faints to entry hazards before acting on its entry."
 },
 {
  "id": "D08",
  "name": "Leave without acting",
  "description": "Switch out a living Pokémon that has not acted during its stay."
 },
 {
  "id": "D10",
  "name": "Clean stints",
  "description": "One Pokémon completes at least five field stays without taking damage."
 },
 {
  "id": "E05",
  "name": "Empty explosion",
  "description": "Use Explosion or Self-Destruct without damaging the opponent or its substitute."
 },
 {
  "id": "E07",
  "name": "Haze maximum boosts",
  "description": "Use Haze to remove an opponent's +6 Attack or Special Attack."
 },
 {
  "id": "E09",
  "name": "Heal at full HP",
  "description": "Attempt an explicit recovery move at displayed full HP."
 },
 {
  "id": "E17",
  "name": "Low-health Wish pass",
  "description": "Receive another Pokémon's Wish while below displayed 10% HP."
 },
 {
  "id": "E19",
  "name": "Struggle finish",
  "description": "Win by directly KOing the last opponent with Struggle."
 },
 {
  "id": "E20",
  "name": "Five failures",
  "description": "One Pokémon has at least five explicit failures of the same move."
 },
 {
  "id": "F09",
  "name": "Long poison",
  "description": "Remain poisoned for at least fifteen turns without fainting or being cured."
 },
 {
  "id": "F10",
  "name": "Bounced hazards",
  "description": "Reflect an entry hazard move via Magic Bounce."
 },
 {
  "id": "F11",
  "name": "Three statuses",
  "description": "One Pokémon experiences three distinct major status conditions."
 },
 {
  "id": "S02",
  "name": "Sash retaliation",
  "description": "Survive an opponent's attack through Focus Sash and directly KO that opponent in the same turn.",
  "secret": true
 },
 {
  "id": "S08",
  "name": "Recoil trade",
  "description": "Directly KO an opponent and faint from recoil from the same move.",
  "secret": true
 },
 {
  "id": "S09",
  "name": "Boots then hazards",
  "description": "Lose Heavy-Duty Boots to Knock Off and later faint to entry hazards.",
  "secret": true
 },
 {
  "id": "S16",
  "name": "Wish comeback KO",
  "description": "Receive a low-health Wish pass and subsequently directly KO an opponent.",
  "secret": true
 },
 {
  "id": "S21",
  "name": "Matching action totals",
  "description": "Both sides finish with the same move and switch counts.",
  "secret": true
 },
 {
  "id": "S27",
  "name": "Return from 1%",
  "description": "Switch out at displayed 1% HP, return, and subsequently directly KO an opponent.",
  "secret": true
 },
 {
  "id": "S32",
  "name": "Remove, status, KO",
  "description": "The same Pokémon removes an opponent's item, inflicts status and directly KOs it.",
  "secret": true
 },
 {
  "id": "S33",
  "name": "Substitute recoil",
  "description": "Faint from recoil after damaging an opponent's substitute.",
  "secret": true
 },
 {
  "id": "S34",
  "name": "Clear Smog finish",
  "description": "Remove positive boosts with Clear Smog and directly KO that target next turn.",
  "secret": true
 },
 {
  "id": "S36",
  "name": "Copied boosts KO",
  "description": "Copy an opponent's positive boosts and subsequently directly KO it before switching.",
  "secret": true
 },
 {
  "id": "S45",
  "name": "Failure recovery",
  "description": "Succeed with a move after three consecutive explicit failures of that same move.",
  "secret": true
 },
 {
  "id": "S48",
  "name": "Weakness Policy faint",
  "description": "Faint after a Weakness Policy boost before attempting another move.",
  "secret": true
 }
]);
const sides=['p1','p2'],side=x=>String(x||'').slice(0,2),slot=x=>/^p[12]a: .+/.test(x||'');
const hp=x=>{const t=String(x||'').split(' ')[0];return t==='0'?0:/^\d+\/100$/.test(t)&&Number(t.split('/')[0])<=100?Number(t.split('/')[0]):null;};
const pivot=new Set(['U-turn','Volt Switch','Flip Turn','Parting Shot','Chilly Reception','Teleport','Baton Pass','Shed Tail']);
const recover=new Set(['Recover','Roost','Slack Off','Soft-Boiled','Milk Drink','Synthesis','Moonlight','Morning Sun','Shore Up','Heal Order']);
const hazards=new Set(['Stealth Rock','Spikes','Toxic Spikes','Sticky Web']);
const statusKey=x=>x==='tox'?'psn':x;
const statusSet=new Set(['par','psn','brn','slp','frz']);
const get=(m,k,make)=>{if(!m.has(k))m.set(k,make());return m.get(k);};
export function previewInteractionSequences(log,parsed){
 if(typeof log!=='string'||!parsed)return [];
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 if(rows.some(r=>['replace','-transform','-revive','-sethp','detailschange','-formechange','-swapboost','-invertboost','-clearpositiveboost','-clearnegativeboost'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return [];
 const winner=sides.find(s=>parsed.players?.[s]===parsed.winner);if(!winner)return [];
 const loser=winner==='p1'?'p2':'p1';
 const mons=new Map(),active=new Map(),species=new Set(),out=new Map(),moveCount={p1:0,p2:0},switchCount={p1:0,p2:0},voluntary={p1:0,p2:0},pivots={p1:0,p2:0};
 let turn=0,action=null,lastFaint=null;
 const grant=(id,s,value=null,actor=null,t=turn)=>{
  if(!sides.includes(s))return;
  const k=id+':'+s;if(!out.has(k))out.set(k,{id,side:s,value,source:actor?.species||null,turn:t});
 };
 const pair=(m,k)=>get(m,k,()=>({attempts:0,misses:0,failures:0,streak:0}));
 const finish=()=>{
  if(!action)return;
  const a=action,m=mons.get(a.actor);
  if(!m){action=null;return;}
  if(!a.called){
   const c=pair(m.moves,a.name);c.attempts++;
   if(a.missed)c.misses++;
   if(a.failed){c.failures++;c.streak++;if(c.failures>=5)grant('E20',m.side,c.failures,m,a.turn);}
   else if(a.positive){if(c.streak>=3)grant('S45',m.side,c.streak,m,a.turn);c.streak=0;}
   else c.streak=0;
  }
  if(['Explosion','Self-Destruct'].includes(a.name)&&a.selfFaint&&!a.damage&&!a.sub&&!a.called)grant('E05',m.side,1,m,a.turn);
  action=null;
 };
 const close=m=>{if(m&&!m.dead&&m.clean){m.cleanStints++;if(m.cleanStints>=5)grant('D10',m.side,m.cleanStints,m);} };
 for(const r of rows){
  const [op,k,v,target]=r,s=side(k);
  if(op==='turn'){
   finish();turn=Number(k);if(!Number.isSafeInteger(turn)||turn<1)return [];
   for(const m of mons.values())if(!m.dead&&m.poison!==null&&turn-m.poison>=15)grant('F09',m.side,turn-m.poison,m);
   continue;
  }
  if(op==='switch'||op==='drag'){
   if(!slot(k)||!v)return [];
   const name=v.split(',')[0],key=s+':'+name.toLowerCase(),prev=mons.get(active.get(s));
   if(mons.has(k)&&mons.get(k).species!==name||!mons.has(k)&&species.has(key))return [];
   const old=prev&&!prev.dead&&prev.actor!==k;
   if(old){
    close(prev);
    if(!prev.acted)grant('D08',s,1,prev);
    if(prev.hp===1)prev.escaped=true;
    if(op==='switch'&&turn&&action?.actor===prev.actor&&pivot.has(action.name)&&!action.called&&!action.failed)pivots[s]++;
    else if(op==='switch'&&turn&&!action)voluntary[s]++;
    prev.boost.clear();prev.copied=null;prev.lastMiss=false;
   }
   finish();
   species.add(key);
   const m=get(mons,k,()=>({actor:k,side:s,species:name,dead:false,boost:new Map(),moves:new Map(),statuses:new Set(),poison:null,cleanStints:0,immunes:0,escaped:false,returned:false,sash:null,bootsRemoved:false,removed:new Set(),inflicted:new Set(),cleared:new Map(),copied:null,wish:false,policy:false,lastMiss:false}));
   if(m.dead)return [];
   m.hp=hp(r[3]);m.clean=true;m.acted=false;m.entry=turn;if(m.escaped)m.returned=true;
   const st=statusKey(String(r[3]||'').split(' ')[1]);
   if(statusSet.has(st)){m.statuses.add(st);if(st==='psn'&&m.poison===null)m.poison=turn;}
   active.set(s,k);switchCount[s]++;continue;
  }
  const m=mons.get(k);
  if(op==='move'){
   finish();if(!m||active.get(s)!==k||m.dead)return [];
   m.acted=true;m.lastMiss=false;m.policy=false;moveCount[s]++;
   action={actor:k,name:v,target,turn,called:r.slice(4).some(x=>x.startsWith('[from]')),failed:false,missed:false,positive:false,damage:false,sub:false,ko:null,selfFaint:false};
   if(recover.has(v)&&m.hp===100&&!action.called)grant('E09',s,100,m);
   if(hazards.has(v)&&r.includes('[from] ability: Magic Bounce'))grant('F10',s,1,m);
   continue;
  }
  if(op==='cant'&&m){m.lastMiss=false;continue;}
  const a=action,actor=a&&mons.get(a.actor);
  if(['-fail','-miss','-immune'].includes(op)&&a&&(k===a.actor||k===a.target)){
   a.failed=true;if(op==='-miss'&&k===a.actor){a.missed=true;actor.lastMiss=true;}
   if(op==='-immune'&&m&&k===a.target&&m.side!==actor.side&&m.entry===turn&&turn>0){
    m.immunes++;if(m.immunes>=5)grant('D05',s,m.immunes,m);
   }
  }
  if(op==='-ohko'&&a&&actor&&m&&k===a.target&&m.side!==actor.side){a.ohko=true;}
  if(op==='-boost'||op==='-unboost'||op==='-setboost'){
   if(!m||!Number.isInteger(Number(r[3])))return [];
   const n=Number(r[3]);m.boost.set(v,Math.max(-6,Math.min(6,op==='-setboost'?n:(m.boost.get(v)||0)+(op==='-boost'?n:-n))));
   if(op==='-boost'&&r.includes('[from] item: Weakness Policy'))m.policy=true;
   if(a&&k===a.actor&&!r.slice(4).some(x=>x.startsWith('[from]')))a.positive=true;
  }
  if(op==='-clearallboost'){
   if(a?.name==='Haze'&&actor&&[...mons.values()].some(x=>x.side!==actor.side&&active.get(x.side)===x.actor&&(x.boost.get('atk')===6||x.boost.get('spa')===6)))grant('E07',actor.side,6,actor);
   for(const x of mons.values())x.boost.clear();
  }
  if(op==='-clearboost'&&m){
   if(a?.name==='Clear Smog'&&actor&&a.target===k&&m.side!==actor.side&&[...m.boost.values()].some(n=>n>0))actor.cleared.set(k,turn);
   m.boost.clear();
  }
  if(op==='-copyboost'&&m&&mons.has(v)){
   const from=mons.get(v);if([...from.boost.values()].some(n=>n>0)&&from.side!==s)m.copied=v;
   m.boost=new Map(from.boost);
  }
  if(op==='-enditem'&&m&&a&&actor&&m.side!==actor.side&&a.target===k){
   if(v==='Focus Sash'&&r.length===3)m.sash={attacker:a.actor,turn};
   if(r.includes('[from] move: Knock Off')&&a.name==='Knock Off'){actor.removed.add(k);if(v==='Heavy-Duty Boots')m.bootsRemoved=true;}
  }
  if(op==='-status'&&m){
   const st=statusKey(v);if(statusSet.has(st))m.statuses.add(st);
   if(st==='psn')m.poison=turn;
   if(a&&actor&&a.target===k&&m.side!==actor.side&&r.length===3){actor.inflicted.add(k);a.positive=true;}
   if(m.statuses.size>=3)grant('F11',s,m.statuses.size,m);
  }
  if(op==='-curestatus'&&m)m.poison=null;
  if(op==='-cureteam')for(const x of mons.values())if(x.side===s)x.poison=null;
  if(op==='-activate'&&a&&k===a.target&&v==='Substitute'&&r.includes('[damage]')){a.sub=true;a.positive=true;}
  if(op==='-singleturn'&&a&&k===a.actor&&['Protect','move: Protect'].includes(v))a.positive=true;
  if(op==='-heal'&&m){
   const old=m.hp,next=hp(v),wisher=r.find(x=>x.startsWith('[wisher] '));
   if(old!==null&&old>0&&old<10&&next!==null&&next>old&&r.includes('[from] move: Wish')&&wisher&&wisher.slice(9)!==k.slice(5)){
    m.wish=true;grant('E17',s,old,m);
   }
   m.hp=next;
  }
  if(op==='-damage'&&m){
   const before=m.hp;m.hp=hp(v);m.clean=false;
   const direct=a&&actor&&a.target===k&&m.side!==actor.side&&r.length===3;
   if(direct){a.damage=true;if(before!==null&&m.hp!==null&&before>m.hp)a.positive=true;if(m.hp===0)a.lethal=k;}
   if(m.hp===0){m.hazardLethal=r.slice(3).some(x=>['[from] Stealth Rock','[from] Spikes'].includes(x));m.recoilLethal=r.includes('[from] Recoil');}
   else {m.hazardLethal=false;m.recoilLethal=false;}
  }
  if(op==='faint'&&m){
   if(m.dead||active.get(s)!==k)return [];
   m.dead=true;m.clean=false;active.delete(s);lastFaint={side:s,turn,struggle:false,actor:null};
   if(m.lastMiss)grant('C12',s,1,m);
   if(m.policy)grant('S48',s,1,m);
   if(m.hazardLethal&&m.entry===turn&&!m.acted)grant('D07',s,1,m);
   if(m.hazardLethal&&m.bootsRemoved)grant('S09',s,1,m);
   if(a&&actor&&a.lethal===k&&actor.side!==s){
    a.ko=k;lastFaint={side:s,turn,struggle:a.name==='Struggle',actor};
    if(a.ohko)grant('C09',actor.side,1,actor);
    if(actor.sash){grant('B09',actor.side,1,actor);if(actor.sash.attacker===k&&actor.sash.turn===turn)grant('S02',actor.side,1,actor);}
    if(actor.returned)grant('S27',actor.side,1,actor);
    if(actor.wish)grant('S16',actor.side,1,actor);
    if(actor.removed.has(k)&&actor.inflicted.has(k))grant('S32',actor.side,1,actor);
    if(actor.cleared.get(k)===turn-1)grant('S34',actor.side,1,actor);
    if(actor.copied===k)grant('S36',actor.side,1,actor);
   }
   if(a&&a.actor===k){
    a.selfFaint=true;if(m.recoilLethal&&a.ko)grant('S08',s,1,m);
    if(m.recoilLethal&&a.sub)grant('S33',s,1,m);
   }
  }
 }
 finish();
 for(const m of mons.values()){
  if(m.statuses.size>=3)grant('F11',m.side,m.statuses.size,m);
  for(const c of m.moves.values())if(c.attempts>=3&&c.misses===c.attempts)grant('C10',m.side,c.attempts,m);
  if(active.get(m.side)===m.actor)close(m);
 }
 if(voluntary[winner]===0)grant('D03',winner,0);
 for(const s of sides)if(pivots[s]>=10)grant('D04',s,pivots[s]);
 if(lastFaint?.side===loser&&lastFaint.struggle&&lastFaint.actor?.side===winner)grant('E19',winner,1,lastFaint.actor,lastFaint.turn);
 if(moveCount.p1===moveCount.p2&&switchCount.p1===switchCount.p2&&moveCount.p1>0)for(const s of sides)grant('S21',s,moveCount[s]);
 return [...out.values()];
}
