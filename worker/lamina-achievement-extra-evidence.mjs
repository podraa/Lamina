// Positive candidates only. Recovered offline thresholds; never grants awards.
export const EVIDENCE_EXTRA_RULES=Object.freeze([
 {
  "id": "A08",
  "name": "Three KOs with one move",
  "description": "One Pokémon scores at least three credited KOs with the same directly damaging move."
 },
 {
  "id": "A12",
  "name": "Team knockout",
  "description": "Six distinct Pokémon on one side each score a direct KO."
 },
 {
  "id": "B10",
  "name": "Outheal opposing damage",
  "description": "One Pokémon recovers more HP than the positive opposing damage it received."
 },
 {
  "id": "E12",
  "name": "Own weather faint",
  "description": "One of your Pokémon faints to weather explicitly established by your side."
 },
 {
  "id": "F08",
  "name": "Status-only victory",
  "description": "Win using exclusively moves verified as Status category."
 },
 {
  "id": "G10",
  "name": "Indirect victory",
  "description": "Win with every opposing faint credited to an indirect source."
 },
 {
  "id": "S01",
  "name": "Miss before residual finish",
  "description": "Miss in the final turn and win when the opponent's last Pokémon faints to residual damage.",
  "secret": true
 },
 {
  "id": "S03",
  "name": "One-percent retaliation",
  "description": "Survive a direct hit at displayed 1% HP and directly KO that attacker in the same turn.",
  "secret": true
 },
 {
  "id": "S05",
  "name": "Miss then critical KO",
  "description": "Miss and then faint to a critical hit during the same turn.",
  "secret": true
 },
 {
  "id": "S13",
  "name": "Transform retaliation",
  "description": "Transform into an opponent and subsequently directly KO it before leaving the field.",
  "secret": true
 },
 {
  "id": "S14",
  "name": "Early hazard finish",
  "description": "Score the final KO with a hazard established within the first five turns.",
  "secret": true
 },
 {
  "id": "S17",
  "name": "Last survivor three-KO finish",
  "description": "After losing five Pokémon, win with the final three opposing faints credited to the same surviving Pokémon.",
  "secret": true
 },
 {
  "id": "S38",
  "name": "Illusion revealed then faint",
  "description": "Have Illusion revealed and faint in the same turn.",
  "secret": true
 },
 {
  "id": "S46",
  "name": "Reflected immunity",
  "description": "An explicitly reflected move is met with immunity.",
  "secret": true
 }
]);
const side=x=>String(x||'').slice(0,2),sides=['p1','p2'],other=s=>s==='p1'?'p2':'p1';
const hp=x=>{const t=String(x||'').split(' ')[0];return t==='0'?0:/^\d+\/100$/.test(t)&&Number(t.split('/')[0])<=100?Number(t.split('/')[0]):null;};
const k=(...x)=>JSON.stringify(x);
const validSide=s=>sides.includes(s);
const hazards=new Set(['Stealth Rock','Spikes']);
const residual=new Set(['psn','brn','Sandstorm','Hail','Stealth Rock','Spikes','Leech Seed']);
export function previewExtraEvidence(log,parsed,audit=null){
 if(typeof log!=='string'||!parsed)return [];
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 const winner=sides.find(s=>parsed.players?.[s]===parsed.winner);if(!winner)return [];
 const loser=other(winner),out=new Map();
 const grant=(id,s,value=null,source=null,turn=null)=>{if(validSide(s)&&!out.has(k(id,s)))out.set(k(id,s),{id,side:s,value,source,turn});};
 const complex=rows.some(r=>['replace','-transform','-revive','-sethp','detailschange','-formechange'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing');
 const revival=rows.some(r=>r[0]==='-revive'||r[0]==='move'&&r[2]==='Revival Blessing');
 const active=new Map(),health=new Map(),fainted=new Set(),transformed=new Map(),crit=new Set(),miss=new Set(),revealed=new Set(),survived=new Set(),koActors=new Map(sides.map(s=>[s,new Set()])),moves=new Map(sides.map(s=>[s,[]])),hazardStarts=new Map();
 let turn=0,action=null,weather=null,owner=null,lastFaint=null,lethal=new Map();
 if(!revival)for(const r of rows){
  const [op,a,b,c]=r,s=side(a);
  if(op==='turn'){turn=Number(a);action=null;crit.clear();miss.clear();revealed.clear();survived.clear();lethal.clear();continue;}
  if(op==='switch'||op==='drag'){
   const old=active.get(s);if(old){transformed.delete(old);lethal.delete(old);}
   active.set(s,a);health.set(a,hp(c));action=null;continue;
  }
  if(op==='move'){
   action={actor:a,name:b,target:c,called:r.slice(4).filter(t=>t.startsWith('[from]'))};crit.clear();
   if(validSide(s))moves.get(s).push(b);continue;
  }
  if(op==='replace'){revealed.add(a.slice(0,3));action=null;}
  if(op==='-transform'&&validSide(s)&&side(b)===other(s)&&active.get(s)===a&&active.get(other(s))===b)transformed.set(a,b);
  if(op==='-miss'&&action?.actor===a)miss.add(a);
  if(op==='-crit')crit.add(a);
  if(op==='-immune'&&action?.target===a&&side(action.actor)===other(s)&&action.called.some(t=>t==='[from] ability: Magic Bounce'||t==='[from] move: Magic Coat'))grant('S46',side(action.actor),1,null,turn);
  if(op==='-weather'&&!r.includes('[upkeep]')){
   weather=b===undefined?a:a;owner=r.find(t=>t.startsWith('[of] p'))?.slice(5,7)||null;
   if(weather==='none'){weather=null;owner=null;}
  }
  if(op==='-sidestart'&&hazards.has(String(b||'').replace(/^move: /,''))){const key=k(s,b.replace(/^move: /,''));if(!hazardStarts.has(key))hazardStarts.set(key,turn);}
  if(op==='-sideend')hazardStarts.delete(k(s,String(b||'').replace(/^move: /,'')));
  if(op==='-swapsideconditions')hazardStarts.clear();
  if(op==='-damage'){
   const old=health.get(a),v=hp(b);health.set(a,v);
   const direct=action&&action.target===a&&side(action.actor)===other(s)&&r.length===3;
   if(direct&&old!==null&&old!==undefined&&old>1&&v===1)survived.add(k(a,action.actor));
   if(v===0){
    const hz=r.slice(3).find(t=>hazards.has(t.replace(/^\[from\] /,'')))?.replace(/^\[from\] /,'');
    lethal.set(a,{turn,direct,actor:direct?action.actor:null,critical:crit.has(a),hz,residual:r.slice(3).some(t=>t.startsWith('[from] ')&&residual.has(t.slice(7))),weather:!!weather&&owner===s&&r.includes('[from] '+weather)});
   }else lethal.delete(a);
  }
  if(op==='-heal'){health.set(a,hp(b));lethal.delete(a);}
  if(op==='faint'){
   if(!validSide(s))continue;
   const d=lethal.get(a);
   lastFaint={actor:a,side:s,turn,d:d?.turn===turn?d:null};
   if(revealed.has(a.slice(0,3)))grant('S38',s,1,null,turn);
   if(d?.turn===turn){
    if(d.weather)grant('E12',s,1,null,turn);
    if(d.direct&&d.actor&&active.get(side(d.actor))===d.actor){
     const src=side(d.actor);koActors.get(src).add(d.actor);
     if(!complex&&survived.has(k(d.actor,a))&&health.get(d.actor)===1)grant('S03',src,1,null,turn);
     if(!complex&&d.critical&&miss.has(a))grant('S05',s,1,null,turn);
     if(transformed.get(d.actor)===a)grant('S13',src,1,null,turn);
    }
   }
   fainted.add(a);active.delete(s);lethal.delete(a);
  }
 }
 if(!complex){
  for(const s of sides)if(koActors.get(s).size===6)grant('A12',s,6);
  if(lastFaint?.side===loser&&lastFaint.d?.residual&&[...miss].some(a=>side(a)===winner))grant('S01',winner,1,null,lastFaint.turn);
 }
 // Parser-derived evidence must be complete, and belong to this exact raw log
 // (the caller parses the acquired log itself, not user-supplied evidence).
 if(!audit||complex)return [...out.values()];
 const trace=audit.auditEvidence?.faintTrace,flow=audit.hpFlow,rawFaints=rows.filter(r=>r[0]==='faint').length;
 const complete=Array.isArray(trace)&&audit.auditEvidence.faintTraceCount===trace.length&&trace.length===rawFaints&&flow?.unit==='max-hp-percent'&&flow.unknownEvents===0&&!flow.limited&&Array.isArray(flow.rows);
 if(!complete)return [...out.values()];
 const goodFaint=z=>validSide(z?.targetSide)&&z.credited===true&&z.lastDamageLethal===true&&typeof z.lastDamageSource==='string'&&!!z.lastDamageSource&&z.lastDamageTurn===z.turn&&!z.hpUnknown;
 const direct=z=>goodFaint(z)&&flow.rows.some(q=>q.direction==='damage'&&q.category==='Direct attack'&&q.sourceSide===other(z.targetSide)&&q.source===z.lastDamageSource&&q.targetSide===z.targetSide&&q.target===z.target&&q.effect===z.lastDamageCause&&q.amount>0);
 const counts=new Map(),damage=new Map(),heal=new Map();
 for(const z of trace)if(direct(z)){
  const key=k(other(z.targetSide),z.lastDamageSource,z.lastDamageCause),n=(counts.get(key)||0)+1;counts.set(key,n);
  if(n>=3)grant('A08',other(z.targetSide),n,z.lastDamageSource,z.turn);
 }
 for(const q of flow.rows){
  if(!validSide(q.targetSide)||!q.target||!Number.isFinite(q.amount)||q.amount<0)continue;
  const key=k(q.targetSide,q.target);
  if(q.direction==='damage'&&validSide(q.sourceSide)&&q.sourceSide!==q.targetSide)damage.set(key,(damage.get(key)||0)+q.amount);
  if(q.direction==='recovery')heal.set(key,(heal.get(key)||0)+q.amount);
 }
 if(audit.attribution?.unattributedDamage===0)for(const [key,n] of heal){
  if((damage.get(key)||0)>0&&n>damage.get(key)){const [s,name]=JSON.parse(key);grant('B10',s,n,name);}
 }
 const enemy=trace.filter(z=>z.targetSide===loser);
 // Use a positive whitelist of known indirect causes, not merely absence of direct evidence.
 const indirect=new Set(['Stealth Rock','Spikes','psn','tox','brn','Poison','Toxic','Burn','Sandstorm','Hail','Leech Seed']);
 if(enemy.length&&enemy.every(z=>goodFaint(z)&&indirect.has(z.lastDamageCause)&&!direct(z)))grant('G10',winner,enemy.length);
 const final=trace.at(-1);
 if(final?.targetSide===loser&&goodFaint(final)&&hazards.has(final.lastDamageCause)&&(hazardStarts.get(k(loser,final.lastDamageCause))??Infinity)<=5)grant('S14',winner,1,final.lastDamageSource,final.turn);
 if(trace.length>=8){
  const tail=trace.slice(-3),before=trace.slice(0,-3),own=before.filter(z=>z.targetSide===winner);
  if(own.length===5&&new Set(own.map(z=>z.target)).size===5&&tail.every(z=>z.targetSide===loser&&goodFaint(z))&&new Set(tail.map(z=>z.lastDamageSource)).size===1&&!own.some(z=>z.target===tail[0].lastDamageSource))grant('S17',winner,3,tail[0].lastDamageSource,tail.at(-1).turn);
 }
 const luck=audit.luckOpportunities;
 if(luck&&!luck.limited&&Array.isArray(luck.rows)&&moves.get(winner).length){
  const cats=new Map();
  for(const q of luck.rows){const c=q.context?.referenceCategory;if(q.move&&['Physical','Special','Status'].includes(c)){if(!cats.has(q.move))cats.set(q.move,new Set());cats.get(q.move).add(c);}}
  if(moves.get(winner).every(m=>cats.get(m)?.size===1&&cats.get(m).has('Status')))grant('F08',winner,moves.get(winner).length);
 }
 return [...out.values()];
}
