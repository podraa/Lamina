// Positive candidates recovered from achievement_corrected_events.py.
// Conservative attribution, not approved public awards.
export const EXTENDED_EVENT_RULES=Object.freeze([
 {
  "id": "C01",
  "name": "Three misses",
  "description": "One Pokémon misses three attempts without a confirmed damaging hit between them."
 },
 {
  "id": "D02",
  "name": "Five switch turns",
  "description": "Voluntarily switch on five consecutive turns."
 },
 {
  "id": "E08",
  "name": "Item lost on debut",
  "description": "Have a Pokémon's item explicitly removed or stolen by an opponent on its first entry turn."
 },
 {
  "id": "E10",
  "name": "Three immunities",
  "description": "Have at least three move attempts explicitly fail due to opposing immunity."
 },
 {
  "id": "F03",
  "name": "Full hazard stack",
  "description": "Establish Stealth Rock, three layers of Spikes and two layers of Toxic Spikes simultaneously on the opposing side."
 },
 {
  "id": "F04",
  "name": "Five hazard removal turns",
  "description": "Remove entry hazards on five distinct turns."
 },
 {
  "id": "F05",
  "name": "Six status victims",
  "description": "Have all six distinct Pokémon on one side receive a major status condition."
 },
 {
  "id": "S11",
  "name": "Maximum boost cleared",
  "description": "Have an explicit +6 stat stage cleared.",
  "secret": true
 },
 {
  "id": "S26",
  "name": "Miss then critical hit",
  "description": "Miss with a move and land a critical hit on the next attempt of that same move by the same Pokémon.",
  "secret": true
 },
 {
  "id": "S30",
  "name": "Three substitutes broken",
  "description": "Break three opposing substitutes with damaging moves.",
  "secret": true
 },
 {
  "id": "S31",
  "name": "Three type changes",
  "description": "One Pokémon has three explicit type-change or type-add events.",
  "secret": true
 },
 {
  "id": "S41",
  "name": "Mutual switch streak",
  "description": "Both sides voluntarily switch on three consecutive turns.",
  "secret": true
 }
]);
const sides=['p1','p2'],side=x=>String(x||'').slice(0,2),opp=s=>s==='p1'?'p2':'p1';
const valid=s=>sides.includes(s),slot=a=>/^p[12]a: .+/.test(a||'');
const hazardNames=new Set(['Stealth Rock','Spikes','Toxic Spikes','Sticky Web']);
const clean=x=>String(x||'').replace(/^move: /,'');
const status=new Set(['par','slp','frz','brn','psn','tox']);
const removal=new Set(['Defog','Rapid Spin','Mortal Spin','Tidy Up','Court Change']);
const noBreak=new Set(['Baton Pass','Roar','Whirlwind','Dragon Tail','Circle Throw','Defog','Tidy Up']);
export function previewExtendedEvents(log,parsed){
 if(typeof log!=='string'||!parsed)return [];
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 if(rows.some(r=>['replace','-transform','-revive','-sethp','detailschange','-formechange','-swapboost','-invertboost','-clearpositiveboost','-clearnegativeboost'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return [];
 const winners=sides.filter(s=>parsed.players?.[s]===parsed.winner);if(winners.length!==1)return [];
 const active=new Map(),mons=new Map(),identities=new Set(),out=new Map(),switched=new Map(),immunities=new Map(),removed=new Map(),statused=new Map(),hazards=new Map(),subBreaks=new Map();
 const counter=(map,k)=>{const n=(map.get(k)||0)+1;map.set(k,n);return n;};
 const setFor=(map,k)=>{if(!map.has(k))map.set(k,new Set());return map.get(k);};
 const layers=s=>{if(!hazards.has(s))hazards.set(s,new Map());return hazards.get(s);};
 let turn=0,action=null,actionStarted=false,hasAmbiguousHazard=false;
 const grant=(id,s,value=null,m=null,t=turn)=>{
  if(!valid(s))return;
  const key=id+':'+s;if(!out.has(key))out.set(key,{id,side:s,value,source:m?.species||null,turn:t});
 };
 const finish=()=>{
  if(!action)return;
  const a=action,m=mons.get(a.actor);
  if(m&&!a.called){
   if(a.missed){m.missStreak++;if(m.missStreak>=3)grant('C01',m.side,m.missStreak,m,a.turn);}
   else if(a.hit||a.critical)m.missStreak=0;
   if(a.critical&&a.hit&&m.previousMiss===a.name)grant('S26',m.side,1,m,a.turn);
   m.previousMiss=a.missed?a.name:null;
  }
  action=null;
 };
 for(const r of rows){
  const [op,a,b,c]=r,s=side(a);
  if(op==='turn'){finish();turn=Number(a);if(!Number.isSafeInteger(turn)||turn<1)return [];actionStarted=false;continue;}
  if(op==='switch'||op==='drag'){
   if(!slot(a)||!b)return [];
   const species=b.split(',')[0],key=s+':'+species.toLowerCase(),prev=mons.get(active.get(s));
   if(mons.has(a)&&mons.get(a).species!==species||!mons.has(a)&&identities.has(key))return [];
   if(turn>0&&op==='switch'&&!actionStarted&&prev&&!prev.dead&&prev.actor!==a)setFor(switched,turn).add(s);
   if(prev){prev.boost.clear();prev.sub=false;}
   finish();identities.add(key);
   if(!mons.has(a))mons.set(a,{actor:a,side:s,species,first:turn,dead:false,boost:new Map(),missStreak:0,previousMiss:null,typeEvents:0,sub:false});
   if(mons.get(a).dead)return [];
   active.set(s,a);continue;
  }
  const m=mons.get(a);
  if(op==='move'){
   finish();if(!m||m.dead||active.get(s)!==a)return [];
   actionStarted=true;action={actor:a,name:b,target:c,turn,called:r.slice(4).some(x=>x.startsWith('[from]')),missed:false,hit:false,critical:false,immune:false,subEnded:false,subDamage:false};continue;
  }
  if(op==='cant'){finish();actionStarted=true;continue;}
  const attacker=action&&mons.get(action.actor);
  if(op==='-miss'&&action?.actor===a)action.missed=true;
  if(op==='-crit'&&action?.target===a&&attacker?.side===opp(s))action.critical=true;
  if(op==='-damage'&&action?.target===a&&attacker?.side===opp(s)&&r.length===3)action.hit=true;
  if(op==='-immune'&&action?.target===a&&attacker?.side===opp(s)&&!action.called&&!action.immune){action.immune=true;const n=counter(immunities,attacker.side);if(n>=3)grant('E10',attacker.side,n,attacker);}
  if(op==='-enditem'&&m&&m.first===turn&&['Knock Off','Thief','Covet'].some(x=>r.includes('[from] move: '+x))&&r.some(x=>x.startsWith('[of] '+opp(s))))grant('E08',s,1,m);
  if(op==='-sidestart'&&valid(s)&&hazardNames.has(clean(b))){
   const name=clean(b),h=layers(s);h.set(name,(h.get(name)||0)+1);
   if(h.get('Stealth Rock')>=1&&h.get('Spikes')>=3&&h.get('Toxic Spikes')>=2&&!hasAmbiguousHazard&&attacker?.side===opp(s)&&!action.called)grant('F03',attacker.side,6,attacker);
  }
  if(op==='-sideend'&&valid(s)&&hazardNames.has(clean(b))){
   layers(s).delete(clean(b));
   if(attacker&&removal.has(action.name)&&action.name!=='Court Change'&&!action.called){
    const t=setFor(removed,attacker.side);t.add(turn);if(t.size>=5)grant('F04',attacker.side,t.size,attacker);
   }
  }
  if(op==='-swapsideconditions'){hasAmbiguousHazard=true;hazards.clear();out.delete('F03:p1');out.delete('F03:p2');}
  if(op==='-status'&&m&&status.has(b)){const set=setFor(statused,s);set.add(m.species);if(set.size===6)grant('F05',s,6);}
  if((op==='-boost'||op==='-unboost'||op==='-setboost')&&m){
   const n=Number(c);if(!Number.isInteger(n))return [];
   m.boost.set(b,Math.max(-6,Math.min(6,op==='-setboost'?n:(m.boost.get(b)||0)+(op==='-boost'?n:-n))));
  }
  if(op==='-copyboost'&&m&&mons.has(b))m.boost=new Map(mons.get(b).boost);
  if(op==='-clearboost'||op==='-clearallboost'){
   const cleared=op==='-clearboost'?[m]:[...active.values()].map(x=>mons.get(x));
   for(const x of cleared.filter(Boolean)){if([...x.boost.values()].includes(6))grant('S11',x.side,6,x);x.boost.clear();}
  }
  if(op==='-start'&&m&&['typechange','typeadd'].includes(b)){m.typeEvents++;if(m.typeEvents>=3)grant('S31',s,m.typeEvents,m);}
  if(op==='-start'&&m&&clean(b)==='Substitute')m.sub=true;
  if(op==='-activate'&&m&&clean(b)==='Substitute'&&r.includes('[damage]')&&action?.target===a&&attacker?.side===opp(s))action.subDamage=true;
  if(op==='-end'&&m&&clean(b)==='Substitute'){
   if(m.sub&&action?.target===a&&attacker?.side===opp(s)&&action.subDamage&&!action.subEnded&&!noBreak.has(action.name)&&!action.called){
    action.subEnded=true;const n=counter(subBreaks,attacker.side);if(n>=3)grant('S30',attacker.side,n,attacker);
   }
   m.sub=false;
  }
  if(op==='faint'&&m){m.dead=true;active.delete(s);m.sub=false;}
 }
 finish();
 for(const s of sides)for(const t of switched.keys())if(Array.from({length:5},(_,i)=>switched.get(t+i)?.has(s)).every(Boolean)){grant('D02',s,5,null,t+4);break;}
 for(const t of switched.keys())if(Array.from({length:3},(_,i)=>switched.get(t+i)?.size===2).every(Boolean)){for(const s of sides)grant('S41',s,3,null,t+2);break;}
 return [...out.values()];
}
