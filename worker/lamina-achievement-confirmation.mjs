// Independent positive-event confirmation for provisional achievements.
// Do not use absent events as positive evidence unless complete roster/turn coverage is required.
export const CONFIRMED_BATCH_IDS=Object.freeze(['A04','A05','A07','A08','A10','A12','B05','B07','B08','B09','C01','C09','C10','C12','D01','D06','D07','D09','E01','E07','E08','E09','E10','E12','E19','E20','F03','F09','F10','F11','G02','G11','S02','S03','S04','S05','S08','S09','S11','S21','S26','S31','S48']);
const sides=['p1','p2'], side=x=>String(x||'').slice(0,2), opp=s=>s==='p1'?'p2':'p1';
const actorId=x=>/^p[12]a: .+/.test(x||'');
const hp=x=>{const t=String(x||'').split(' ')[0];return t==='0'?0:/^\d+\/100$/.test(t)&&Number(t.split('/')[0])<=100?Number(t.split('/')[0]):null;};
const species=x=>String(x||'').split(',')[0].trim().toLowerCase();
const statuses=new Set(['par','psn','tox','brn','slp','frz']), hz=new Set(['Stealth Rock','Spikes','Toxic Spikes','Sticky Web']);
const recovery=new Set(['Recover','Roost','Slack Off','Soft-Boiled','Milk Drink','Synthesis','Moonlight','Morning Sun','Shore Up','Heal Order']);
const k=(...v)=>JSON.stringify(v), add=(m,key)=>{const n=(m.get(key)||0)+1;m.set(key,n);return n;};
export function confirmBatch(log){
 if(typeof log!=='string'||log.length>524288)return {eligible:false,reason:'invalid-log',matches:[]};
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 const fail=reason=>({eligible:false,reason,matches:[]});
 if(!rows.some(r=>r[0]==='gametype'&&r[1]==='singles')||rows.some(r=>r[0]==='gametype'&&r[1]!=='singles'||r[0]==='tie'||['replace','-transform','-revive','-sethp','-swapboost','-invertboost','-clearpositiveboost','-clearnegativeboost'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return fail('ambiguous-protocol');
 if(rows.some(r=>['message','-message','raw','html'].includes(r[0])&&/forfeit|inactivity|timed out|disconnected/i.test(r.slice(1).join(' '))))return fail('forfeit');
 const players=new Map(),wins=rows.filter(r=>r[0]==='win'),turns=rows.filter(r=>r[0]==='turn').map(r=>Number(r[1]));
 for(const r of rows)if(r[0]==='player'&&sides.includes(r[1])&&r[2]){if(players.has(r[1])&&players.get(r[1])!==r[2])return fail('identity');players.set(r[1],r[2]);}
 if(players.size!==2||new Set(players.values()).size!==2||wins.length!==1||!turns.length||!turns.every((t,i)=>t===i+1))return fail('incomplete');
 const winner=sides.find(s=>players.get(s)===wins[0][1]);if(!winner)return fail('winner');const loser=opp(winner);
 const sizes=new Map(),rosters=new Map(sides.map(s=>[s,new Set()]));
 for(const r of rows){if(r[0]==='teamsize'&&sides.includes(r[1]))sizes.set(r[1],Number(r[2]));if(r[0]==='poke'&&sides.includes(r[1]))rosters.get(r[1]).add(species(r[2]));}
 const full=sides.every(s=>sizes.get(s)===6&&rosters.get(s).size===6);
 const active=new Map(),mons=new Map(),identities=new Set(),dead=new Map(sides.map(s=>[s,new Set()])),seen=new Map(sides.map(s=>[s,new Set()])),moves=new Map(),switches=new Map(),immune=new Map(),hazards=new Map(sides.map(s=>[s,new Map()])),koActors=new Map(sides.map(s=>[s,new Set()])),out=new Map();
 let turn=0,action=null,lastFaint=null,weather=null,owner=null,comeback=false,hazardAmbiguous=false;
 const grant=(id,s,value=1,m=null,t=turn)=>{if(sides.includes(s)&&!out.has(k(id,s)))out.set(k(id,s),{id,side:s,value,source:m?.species||null,turn:t});};
 const finish=()=>{if(!action)return;const a=action,m=mons.get(a.actor);const victim=mons.get(a.target);if(a.survivingCrit&&victim&&!victim.dead&&victim.hp>0)grant('B08',victim.side,victim.hp,victim,a.turn);if(a.sashCandidate&&victim&&!victim.dead&&victim.hp===1)victim.sash={attacker:a.actor,turn:a.turn};if(m&&!a.called){const key=k(m.actor,a.name),c=m.moves.get(key)||{attempts:0,misses:0,failures:0};c.attempts++;if(a.missed){c.misses++;m.missStreak++;if(m.missStreak>=3)grant('C01',m.side,m.missStreak,m,a.turn);}else if(a.hit)m.missStreak=0;if(a.failed){c.failures++;if(c.failures>=5)grant('E20',m.side,c.failures,m,a.turn);}if(a.hit&&a.critical&&m.previousMiss===a.name)grant('S26',m.side,1,m,a.turn);m.previousMiss=a.missed?a.name:null;m.moves.set(key,c);
  if(a.name==='Protect'){if(a.protected&&!a.failed&&m.protectTurn!==a.turn){m.protect=m.protectTurn===a.turn-1?m.protect+1:1;m.protectTurn=a.turn;if(m.protect>=3)grant('B07',m.side,m.protect,m,a.turn);}else{m.protect=0;m.protectTurn=null;}}else{m.protect=0;m.protectTurn=null;}}
  action=null;};
 for(const r of rows){const [op,a,b,c]=r,s=side(a),m=mons.get(a);
  if(op==='turn'){finish();turn=Number(a);for(const x of mons.values()){if(!x.dead&&active.get(x.side)===x.actor&&turn-x.entry>=30)grant('B05',x.side,turn-x.entry,x);if(!x.dead&&x.poison!==null&&turn-x.poison>=15)grant('F09',x.side,turn-x.poison,x);}continue;}
  if(op==='switch'||op==='drag'){if(!actorId(a)||!b)return fail('actor');finish();const sp=species(b),key=k(s,sp),prev=mons.get(active.get(s));if(m&&m.species!==sp||!m&&identities.has(key)||m?.dead)return fail('species-identity');if(prev){prev.boost.clear();prev.protect=0;prev.protectTurn=null;prev.lastMiss=null;}identities.add(key);const x=m||{actor:a,side:s,species:sp,first:turn,dead:false,used:false,entries:0,moves:new Map(),koMoves:new Map(),boost:new Map(),statuses:new Set(),poison:null,missStreak:0,protect:0,protectTurn:null,typeEvents:0};x.entry=turn;x.hp=hp(c);x.lethal=null;x.acted=false;x.entries++;x.survived=null;mons.set(a,x);active.set(s,a);seen.get(s).add(sp);add(switches,s);if(x.entries>=10)grant('D01',s,x.entries,x);const st=String(c||'').split(' ')[1];if(statuses.has(st)){x.statuses.add(st==='tox'?'psn':st);if(['psn','tox'].includes(st)&&x.poison===null)x.poison=turn;}continue;}
  if(op==='detailschange'||op==='-formechange'){if(!m||active.get(s)!==a)return fail('form-identity');continue;}
  if(op==='move'){finish();if(!m||m.dead||active.get(s)!==a)return fail('move-identity');m.used=true;m.acted=true;m.lastMiss=null;m.policy=false;add(moves,s);action={actor:a,side:s,name:b,target:c,turn,called:r.slice(4).some(x=>x.startsWith('[from]')),tags:r.slice(4),hit:false,critical:false,resisted:false,super:false,missed:false,failed:false,protected:false};if(recovery.has(b)&&m.hp===100&&!action.called)grant('E09',s,100,m);if(hz.has(b)&&r.includes('[from] ability: Magic Bounce'))grant('F10',s,1,m);continue;}
  if(op==='cant'&&m){finish();m.acted=true;m.lastMiss=null;m.protect=0;m.protectTurn=null;continue;}
  const q=action,att=q&&mons.get(q.actor),target=q&&q.target===a&&att?.side===opp(s);
  if(op==='-miss'&&q?.actor===a){q.missed=true;q.failed=true;m.lastMiss=turn;}
  if(op==='-fail'&&q&&(q.actor===a||q.target===a))q.failed=true;
  if(op==='-immune'&&target&&!q.called&&!q.immune){q.immune=true;q.failed=true;const n=add(immune,att.side);if(n>=3)grant('E10',att.side,n,att);}
  if(op==='-crit'&&target)q.critical=true;if(op==='-resisted'&&target)q.resisted=true;if(op==='-supereffective'&&target)q.super=true;if(op==='-ohko'&&q&&(target||!a)&&side(q.target)===opp(q.side))q.ohko=true;
  if(op==='-singleturn'&&q?.actor===a&&q.name==='Protect'&&['Protect','move: Protect'].includes(b))q.protected=true;
  if(op==='-enditem'&&m&&target){if(b==='Focus Sash'&&r.length===3)q.sashCandidate=true;if(b==='Heavy-Duty Boots'&&q.name==='Knock Off'&&r.includes('[from] move: Knock Off'))m.boots=true;}
  if(op==='-enditem'&&m&&m.first===turn&&['Knock Off','Thief','Covet'].some(x=>r.includes('[from] move: '+x))&&r.some(x=>x.startsWith('[of] '+opp(s))))grant('E08',s,1,m);
  if(op==='-weather'&&!r.includes('[upkeep]')){weather=a==='none'?null:a;owner=weather?r.find(x=>x.startsWith('[of] p'))?.slice(5,7):null;}
  if(op==='-sidestart'&&sides.includes(s)&&hz.has(String(b||'').replace(/^move: /,''))){const h=hazards.get(s),name=b.replace(/^move: /,'');add(h,name);if(!hazardAmbiguous&&h.get('Stealth Rock')>=1&&h.get('Spikes')>=3&&h.get('Toxic Spikes')>=2&&att?.side===opp(s)&&!q.called)grant('F03',att.side,6,att);}
  if(op==='-sideend'&&sides.includes(s))hazards.get(s).delete(String(b||'').replace(/^move: /,''));if(op==='-swapsideconditions'){hazardAmbiguous=true;hazards.get('p1').clear();hazards.get('p2').clear();out.delete(k('F03','p1'));out.delete(k('F03','p2'));}
  if(['-boost','-unboost','-setboost'].includes(op)&&m){const n=Number(c);if(!Number.isInteger(n))return fail('boost');m.boost.set(b,Math.max(-6,Math.min(6,op==='-setboost'?n:(m.boost.get(b)||0)+(op==='-boost'?n:-n))));if(op==='-boost'&&r.includes('[from] item: Weakness Policy'))m.policy=true;}
  if(op==='-copyboost'&&m&&mons.has(b))m.boost=new Map(mons.get(b).boost);
  if(op==='-clearboost'||op==='-clearallboost'){for(const x of (op==='-clearboost'?[m]:[...active.values()].map(y=>mons.get(y))).filter(Boolean)){if([...x.boost.values()].includes(6))grant('S11',x.side,6,x);if(q?.name==='Haze'&&att&&x.side!==att.side&&(x.boost.get('atk')===6||x.boost.get('spa')===6))grant('E07',att.side,6,att);x.boost.clear();}}
  if(op==='-status'&&m&&statuses.has(b)){m.statuses.add(b==='tox'?'psn':b);if(['psn','tox'].includes(b)&&m.poison===null)m.poison=turn;if(m.statuses.size>=3)grant('F11',s,m.statuses.size,m);}
  if(op==='-curestatus'&&m)m.poison=null;if(op==='-cureteam')for(const x of mons.values())if(x.side===s)x.poison=null;
  if(op==='-start'&&m&&['typechange','typeadd'].includes(b)){m.typeEvents++;if(m.typeEvents>=3)grant('S31',s,m.typeEvents,m);}
  if(op==='-heal'&&m){m.hp=hp(b);m.lethal=null;}
  if(op==='-damage'&&m){const old=m.hp,v=hp(b);m.hp=v;const direct=target&&r.length===3;if(direct){q.hit=true;if(v!==null&&v>0&&q.critical&&q.super)q.survivingCrit=true;if(old!==null&&old>1&&v===1)m.survived={actor:q.actor,turn};}if(v===0){m.lethal={turn,direct,action:direct?q:null,old,hazard:r.slice(3).some(t=>['[from] Stealth Rock','[from] Spikes'].includes(t)),weather:!!weather&&owner===s&&r.includes('[from] '+weather),recoil:r.includes('[from] Recoil')};}else m.lethal=null;}
  if(op==='faint'){if(!m||m.dead||active.get(s)!==a)return fail('faint-identity');const d=m.lethal; m.dead=true;dead.get(s).add(a);active.delete(s);lastFaint={side:s,turn,action:null};if(!m.used)grant('E01',s,1,m);if(s===winner&&turn===1)grant('G11',s,1,m);if(m.lastMiss!==null&&m.lastMiss!==undefined)grant('C12',s,1,m);if(m.policy)grant('S48',s,1,m);if(d?.turn===turn){if(d.weather)grant('E12',s,1,m);if(d.hazard&&m.entry===turn&&!m.acted)grant('D07',s,1,m);if(d.hazard&&m.boots)grant('S09',s,1,m);if(d.direct&&d.action===q&&att&&q.target===a){q.ko=a;lastFaint.action=q;koActors.get(att.side).add(att.actor);if(d.old===100)grant('A04',att.side,100,att);if(q.name==='Struggle')grant('A05',att.side,1,att);if(q.resisted)grant('A07',att.side,1,att);if(q.tags.includes('[from] move: Metronome'))grant('A10',att.side,1,att);if(q.ohko)grant('C09',att.side,1,att);if(q.critical&&m.entry===turn)grant('S04',att.side,1,att);if(q.critical&&m.lastMiss===turn)grant('S05',s,1,m);if(!q.called){const n=add(att.koMoves,q.name);if(n>=3)grant('A08',att.side,n,att);}if(att.sash){grant('B09',att.side,1,att);if(att.sash.attacker===a&&att.sash.turn===turn)grant('S02',att.side,1,att);}if(att.survived?.actor===a&&att.survived.turn===turn&&att.hp===1)grant('S03',att.side,1,att);}
    if(d.recoil&&q?.actor===a&&q.ko)grant('S08',s,1,m);}
   if(full&&dead.get(winner).size===5&&dead.get(loser).size===0)comeback=true;
  }
 }
 finish();if(lastFaint?.side!==loser||lastFaint.turn!==turns.at(-1)||!Number.isInteger(sizes.get(loser))||sizes.get(loser)!==dead.get(loser).size)return fail('normal-completion');
 for(const m of mons.values())for(const c of m.moves.values())if(c.attempts>=3&&c.misses===c.attempts)grant('C10',m.side,c.attempts,m);
 if(full){for(const s of sides){if([...seen.get(s)].every(x=>rosters.get(s).has(x))&&seen.get(s).size<6)grant('D06',s,6-seen.get(s).size);if(koActors.get(s).size===6)grant('A12',s,6);}if(seen.get(winner).size<=3)grant('D09',winner,seen.get(winner).size);if(comeback)grant('G02',winner,5);}
 if(lastFaint.action?.name==='Struggle'&&lastFaint.action.side===winner)grant('E19',winner,1,null,lastFaint.turn);
 if(moves.get('p1')>0&&moves.get('p1')===moves.get('p2')&&switches.get('p1')===switches.get('p2'))for(const s of sides)grant('S21',s,moves.get(s));
 return {eligible:true,reason:null,matches:[...out.values()]};
}
