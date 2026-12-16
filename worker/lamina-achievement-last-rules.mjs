// Independent, narrowly scoped confirmation of the last seven screened rules.
// A complex battle never enables the ordinary confirmation engine.
export const LAST_RULE_IDS=Object.freeze(['F08','S13','S14','S17','S27','S38','S46']);
const sides=['p1','p2'], side=x=>String(x||'').slice(0,2), opp=s=>s==='p1'?'p2':'p1';
const slot=x=>/^p[12]a: .+/.test(x||'');
const species=x=>String(x||'').split(',')[0].trim().toLowerCase();
const hp=x=>{const t=String(x||'').split(' ')[0];return t==='0'?0:/^\d+\/100$/.test(t)&&Number(t.split('/')[0])<=100?Number(t.split('/')[0]):null;};
const hazard=new Set(['Stealth Rock','Spikes']), reflect=new Set(['[from] ability: Magic Bounce','[from] move: Magic Coat']);
export function confirmLastRules(log,audit=null){
 const fail=reason=>({eligible:false,reason,matches:[]});
 if(typeof log!=='string'||log.length>524288)return fail('invalid-log');
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 const types=rows.filter(r=>r[0]==='gametype'),wins=rows.filter(r=>r[0]==='win'),turns=rows.filter(r=>r[0]==='turn').map(r=>Number(r[1]));
 if(types.length!==1||types[0][1]!=='singles'||wins.length!==1||!turns.length||!turns.every((t,i)=>t===i+1)||rows.some(r=>['tie','-revive','-sethp'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'||['message','-message','raw','html'].includes(r[0])&&/forfeit|inactivity|timed out|disconnected/i.test(r.slice(1).join(' '))))return fail('incomplete-or-ambiguous');
 const players=new Map(),sizes=new Map(),roster=new Map(sides.map(s=>[s,new Set()]));
 for(const r of rows){if(r[0]==='player'&&sides.includes(r[1])&&r[2]){if(players.has(r[1])&&players.get(r[1])!==r[2])return fail('players');players.set(r[1],r[2]);}if(r[0]==='teamsize'&&sides.includes(r[1])){if(sizes.has(r[1]))return fail('team-size');sizes.set(r[1],Number(r[2]));}if(r[0]==='poke'&&sides.includes(r[1]))roster.get(r[1]).add(species(r[2]));}
 const winner=sides.find(s=>players.get(s)===wins[0][1]);if(players.size!==2||new Set(players.values()).size!==2||!winner)return fail('winner');const loser=opp(winner);
 if(!sides.every(s=>Number.isInteger(sizes.get(s))&&sizes.get(s)>=1&&sizes.get(s)<=6&&roster.get(s).size===sizes.get(s)))return fail('roster');
 const active=new Map(),known=new Map(),dead=new Map(sides.map(s=>[s,new Set()])),moves=new Map(sides.map(s=>[s,[]])),hazards=new Map(),faints=[],out=new Map();
 let turn=0,action=null,previous=null,complex=false,hazardUnknown=false,closed=false;
 const grant=(id,s,value=1,source=null,t=turn)=>{const key=id+':'+s;if(!out.has(key))out.set(key,{id,side:s,value,source,turn:t});};
 const lookup=a=>slot(a)&&active.get(side(a))?.actor===a?active.get(side(a)):null;
 const clear=()=>{action=null;previous=null;};
 const hkey=(s,name)=>s+':'+name;
 for(let i=0;i<rows.length;i++){const r=rows[i],[op,a,b,c]=r,s=side(a),m=lookup(a);
  if(closed&&['turn','move','faint','switch','drag','-damage','-heal','replace'].includes(op))return fail('events-after-win');
  if(op==='win'){closed=true;continue;}
  if(op==='turn'){turn=Number(a);clear();continue;}
  if(op==='switch'||op==='drag'){
   const name=species(b),v=hp(c),old=active.get(s);if(!slot(a)||!name||!roster.get(s)?.has(name)||dead.get(s).has(name))return fail('switch-identity');
   if(old){if(old.actor===a)return fail('duplicate-switch');if(old.hp===1)old.history.escaped=true;}
   const key=s+':'+a+':'+name,h=known.get(key)||{escaped:false};known.set(key,h);
   active.set(s,{actor:a,species:name,hp:v,history:h,returned:h.escaped,transformed:null,revealTurn:null,lethal:null});clear();continue;
  }
  if(op==='detailschange'||op==='-formechange'){if(!m)return fail('form-identity');complex=true;continue;}
  if(op==='replace'){
   const old=active.get(s),name=species(b),next=rows[i+1];
   if(!slot(a)||!old||!roster.get(s)?.has(name)||dead.get(s).has(name)||next?.[0]!=='-end'||next[1]!==a||next[2]!=='Illusion')return fail('illusion-identity');
   // A reveal changes the name of the same occupant, not its position or entry.
   complex=true;old.actor=a;old.species=name;old.revealTurn=turn;old.transformed=null;for(const x of active.values())if(x.transformed===old)x.transformed=null;old.lethal=null;old.returned=false;old.history={escaped:false};clear();continue;
  }
  if(op==='-transform'){const target=lookup(b);if(!m||!target||side(b)!==opp(s))return fail('transform-identity');complex=true;m.transformed=target;continue;}
  if(op==='move'){
   if(!m)return fail('move-identity');previous=action;const target=lookup(c);const reflected=r.slice(4).some(t=>reflect.has(t));
   action={actor:m,target,name:b,turn,called:r.slice(4).some(t=>t.startsWith('[from]')),reflected:false};
   // Require both the original action and its explicit reverse, not a nearby immunity.
   if(reflected&&previous&&target&&previous.actor===target&&previous.target===m&&previous.name===b&&previous.turn===turn)action.reflected=true;
   moves.get(s).push(b);continue;
  }
  if(op==='cant'||op==='upkeep'){clear();continue;}
  if(op==='-immune'&&m&&action?.target===m&&action.reflected&&side(action.actor.actor)===opp(s))grant('S46',opp(s),1,action.actor.species);
  if(op==='-sidestart'&&sides.includes(s)&&hazard.has(String(b).replace(/^move: /,''))){const name=String(b).replace(/^move: /,''),key=hkey(s,name);if(!action||side(action.actor.actor)!==opp(s)||action.called||!([name,...(name==='Spikes'?['Ceaseless Edge']:['Stone Axe'])].includes(action.name)))hazards.set(key,null);else if(!hazards.has(key))hazards.set(key,{turn,owner:opp(s)});}
  if(op==='-sideend'&&sides.includes(s))hazards.delete(hkey(s,String(b).replace(/^move: /,'')));
  if(op==='-swapsideconditions'){hazards.clear();hazardUnknown=true;}
  if(op==='-damage'){
   if(!m)return fail('damage-identity');const v=hp(b);m.hp=v;
   const direct=action?.target===m&&side(action.actor.actor)===opp(s)&&r.length===3;
   const hz=r.slice(3).find(t=>t.startsWith('[from] ')&&hazard.has(t.slice(7)))?.slice(7);
   m.lethal=v===0?{turn,actor:direct?action.actor:null,hazard:hz?hazards.get(hkey(s,hz)):null}:null;continue;
  }
  if(op==='-heal'){if(!m)return fail('heal-identity');m.hp=hp(b);m.lethal=null;continue;}
  if(op==='faint'){
   if(!m||dead.get(s).has(m.species))return fail('faint-identity');const d=m.lethal?.turn===turn?m.lethal:null;
   if(m.revealTurn===turn&&turn>0)grant('S38',s,1,m.species);
   if(d?.actor&&active.get(opp(s))===d.actor){if(d.actor.transformed===m)grant('S13',opp(s),1,d.actor.species);if(d.actor.returned)grant('S27',opp(s),1,d.actor.species);}
   dead.get(s).add(m.species);faints.push({side:s,species:m.species,turn,actor:d?.actor||null,hazard:d?.hazard||null});active.delete(s);clear();continue;
  }
 }
 const last=faints.at(-1);if(!closed||last?.side!==loser||last.turn!==turns.at(-1)||dead.get(loser).size!==sizes.get(loser))return fail('normal-completion');
 if(complex){for(const [key,x] of out)if(!['S13','S38','S46'].includes(x.id))out.delete(key);return {eligible:true,reason:null,matches:[...out.values()]};}
 if(!hazardUnknown&&last.hazard?.owner===winner&&last.hazard.turn<=5)grant('S14',winner,1,null,last.turn);
 const own=dead.get(winner),living=[...roster.get(winner)].filter(x=>!own.has(x));
 if(sizes.get(winner)===6&&own.size===5&&living.length===1&&faints.length>=8){const tail=faints.slice(-3),before=faints.slice(0,-3);if(before.filter(x=>x.side===winner).length===5&&tail.every(x=>x.side===loser&&x.actor&&side(x.actor.actor)===winner&&x.actor.species===living[0]))grant('S17',winner,3,living[0],last.turn);}
 const luck=audit?.luckOpportunities,used=moves.get(winner);
 if(luck?.enabled===true&&!luck.limited&&Array.isArray(luck.rows)&&used.length){const cats=new Map();for(const r of luck.rows){const c=r.context?.referenceCategory;if(r.move&&['Physical','Special','Status'].includes(c)){if(!cats.has(r.move))cats.set(r.move,new Set());cats.get(r.move).add(c);}}if(used.every(m=>cats.get(m)?.size===1&&cats.get(m).has('Status'))&&!faints.some(x=>x.side===loser&&x.actor&&side(x.actor.actor)===winner))grant('F08',winner,used.length);}
 return {eligible:true,reason:null,matches:[...out.values()]};
}
