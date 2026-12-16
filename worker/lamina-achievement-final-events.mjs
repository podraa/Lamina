import {achievementPlayers} from './lamina-achievement-players.mjs';
// Conservative confirmation of the remaining explicit-event conditions.
// Caller must first establish complete normal termination and distinct identities.
export const FINAL_EVENT_IDS=Object.freeze(['B04','D03','D04','D05','D10','E05','E17','G09','G12','S16','S30','S33','S42']);
const sides=['p1','p2'],side=x=>String(x||'').slice(0,2),opp=s=>s==='p1'?'p2':'p1';
const sp=x=>String(x||'').split(',')[0].trim().toLowerCase();
const hp=x=>{const t=String(x||'').split(' ')[0];return t==='0'?0:/^\d+\/100$/.test(t)&&Number(t.split('/')[0])<=100?Number(t.split('/')[0]):null;};
const pivots=new Set(['U-turn','Volt Switch','Flip Turn','Parting Shot','Chilly Reception','Teleport','Baton Pass','Shed Tail']);
const hazards=new Set(['Spikes','Toxic Spikes','Stealth Rock','Sticky Web','G-Max Steelsurge']);
const get=(m,k,f)=>{if(!m.has(k))m.set(k,f());return m.get(k);};
export function confirmFinalEvents(log){
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 if(rows.some(r=>['replace','-transform','-revive','-sethp','detailschange','-formechange'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return [];
 const players=achievementPlayers(rows);if(!players)return [];
 const winner=sides.find(s=>players[s]===rows.find(r=>r[0]==='win')?.[1]);if(!winner)return [];
 const loser=opp(winner),sizes=Object.fromEntries(rows.filter(r=>r[0]==='teamsize').map(r=>[r[1],Number(r[2])]));
 const roster=Object.fromEntries(sides.map(s=>[s,new Set(rows.filter(r=>r[0]==='poke'&&r[1]===s).map(r=>sp(r[2])))]));
 const active=new Map(),first=new Map(),last=new Map(),mons=new Map(),identities=new Set(),out=new Map(),pivotCount={p1:0,p2:0},manual={p1:false,p2:false};
 let action=null,turn=0,started=false,uncertain=false,enemyHazard=false,hazardUnknown=false;
 const grant=(id,s,value=1,m=null,t=turn)=>{const k=id+':'+s;if(sides.includes(s)&&!out.has(k))out.set(k,{id,side:s,value,source:m?.species||null,turn:t});};
 const finish=()=>{if(action&&['Explosion','Self-Destruct'].includes(action.name)&&action.selfFaint&&!action.called&&!action.damage&&!action.subDamage&&action.explicitNoHit)grant('E05',side(action.actor),1,mons.get(action.actor),action.turn);action=null;};
 const close=m=>{if(m&&!m.dead&&m.clean&&m.stintKnown&&m.entryHp!==null&&m.hp!==null){m.cleanStints++;if(m.cleanStints>=5)grant('D10',m.side,m.cleanStints,m);}};
 for(const r of rows){const [op,a,b,c]=r,s=side(a),m=mons.get(a);
  if(op==='turn'){finish();turn=Number(a);started=false;uncertain=false;continue;}
  if(op==='switch'||op==='drag'){
   const prev=mons.get(active.get(s)),name=sp(b),v=hp(c),key=s+':'+name;
   if(!/^p[12]a: .+/.test(a)||!name||m?.dead||m&&m.species!==name||!m&&identities.has(key))return [];
   if(prev&&prev.actor!==a&&!prev.dead){close(prev);prev.sub=false;
    const tagged=op==='switch'&&action?.actor===prev.actor&&!action.called&&!action.failed&&pivots.has(action.name)&&r.includes('[from] '+action.name);
    if(tagged){pivotCount[s]++;if(pivotCount[s]>=10)grant('D04',s,pivotCount[s],prev);}
    else if(op==='switch')manual[s]=true;
   }
   const ordinary=!!prev&&!prev.dead&&prev.actor!==a&&op==='switch'&&turn>0&&!started&&!uncertain&&r.length===4;
   finish();identities.add(key);
   const x=m||{actor:a,side:s,species:name,dead:false,damage:0,damageKnown:true,cleanStints:0,immunes:0,sub:false,wish:false};
   if(v===null||m&&m.hp!==null&&v!==m.hp)x.damageKnown=false;
   x.hp=v;x.entryHp=v;x.entry=turn;x.clean=true;x.stintKnown=v!==null;x.ordinary=ordinary;x.immuneTurn=null;x.lethal=null;mons.set(a,x);active.set(s,a);last.set(s,a);if(!first.has(s))first.set(s,a);continue;
  }
  if(op==='move'){finish();if(!m||active.get(s)!==a||m.dead)return [];started=true;action={actor:a,name:b,target:c,turn,called:r.slice(4).some(x=>x.startsWith('[from]')),damage:false,subDamage:false,failed:false,explicitNoHit:false};continue;}
  if(op==='cant'){finish();started=true;continue;}
  const q=action,att=q&&mons.get(q.actor),target=q&&q.target===a&&att?.side===opp(s);
  if(['-activate','-enditem','-ability','-start','-damage','-heal','-weather','-sidestart','-sideend','-status'].includes(op)&&!started&&turn>0)uncertain=true;
  if(op==='-miss'&&q?.actor===a||['-fail','-immune'].includes(op)&&q&&(q.actor===a||target)){q.failed=true;q.explicitNoHit=true;}
  if(op==='-immune'&&target&&m?.ordinary&&m.entry===turn&&!q.called&&m.immuneTurn!==turn){m.immuneTurn=turn;m.immunes++;if(m.immunes>=5)grant('D05',s,m.immunes,m);}
  if(op==='-sidestart'&&s===loser&&hazards.has(String(b||'').replace(/^move: /,'')))enemyHazard=true;
  if(op==='-swapsideconditions')hazardUnknown=true;
  if(op==='-start'&&m&&String(b).replace(/^move: /,'')==='Substitute')m.sub=true;
  if(op==='-activate'&&target&&m?.sub&&String(b).replace(/^move: /,'')==='Substitute'&&r.includes('[damage]'))q.subDamage=true;
  if(op==='-end'&&m&&String(b).replace(/^move: /,'')==='Substitute'){
   if(m.sub&&target&&q.subDamage&&!q.broke&&!q.called&&!['Defog','Tidy Up','Baton Pass','Roar','Whirlwind'].includes(q.name)){q.broke=true;att.breaks=(att.breaks||0)+1;const n=[...mons.values()].filter(x=>x.side===att.side).reduce((n,x)=>n+(x.breaks||0),0);if(n>=3)grant('S30',att.side,n,att);}
   m.sub=false;
  }
  if(op==='-damage'&&m){m.clean=false;const old=m.hp,v=hp(b);if(old===null||v===null||v>old){m.damageKnown=false;m.stintKnown=false;}else if(v<old){m.damage+=old-v;m.clean=false;}m.hp=v;
   const direct=target&&r.length===3;if(direct)q.damage=true;
   m.lethal=v===0?{turn,action:direct?q:null,recoil:r.includes('[from] Recoil')}:null;
  }
  if(op==='-heal'&&m){const old=m.hp,v=hp(b),w=r.find(x=>x.startsWith('[wisher] '));if(old===null||v===null||v<old){m.damageKnown=false;m.stintKnown=false;}m.hp=v;m.lethal=null;
   if(old!==null&&old>0&&old<10&&v!==null&&v>old&&r.includes('[from] move: Wish')&&w){const who=[...mons.values()].filter(x=>x.side===s&&x.actor.slice(5)===w.slice(9));if(who.length===1&&who[0].actor!==a){m.wish=true;grant('E17',s,old,m);}}
  }
  if(op==='faint'){if(!m||m.dead||active.get(s)!==a)return [];m.dead=true;active.delete(s);m.clean=false;
   if(m.lethal?.turn===turn&&m.lethal.action===q&&att&&target&&att.wish)grant('S16',att.side,1,att);
   if(q?.actor===a){q.selfFaint=true;if(m.lethal?.turn===turn&&m.lethal.recoil&&q.subDamage)grant('S33',s,1,m);}
  }
 }
 finish();
 for(const m of mons.values()){if(!m.dead&&m.damageKnown&&m.damage>=300)grant('B04',m.side,m.damage,m);if(!m.dead&&active.get(m.side)===m.actor)close(m);}
 const full=sides.every(s=>sizes[s]===6&&roster[s].size===6);
 if(full&&!manual[winner])grant('D03',winner,0);
 if(full){const own=[...mons.values()].filter(m=>m.side===winner);if(own.length===6&&own.every(m=>roster[winner].has(m.species))){const living=own.filter(m=>!m.dead);if(living.length&&living.every(m=>m.hp!==null&&m.hp>0&&m.hp<10))grant('G12',winner,living.length);}}
 if(!enemyHazard&&!hazardUnknown)grant('G09',winner,0);
 if(sides.every(s=>first.has(s)&&first.get(s)===last.get(s)))for(const s of sides)grant('S42',s,1);
 return [...out.values()];
}
