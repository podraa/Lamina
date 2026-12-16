import {achievementPlayers} from './lamina-achievement-players.mjs';
// Original recovered definitions. HP is the displayed public percentage, not exact HP.
export const RECOVERED_IDS=Object.freeze(['A06','B01','B02','G03','F05','B10','G10']);
export const RECOVERED_NAMES=Object.freeze({A06:'Nothing Left to Lose',B01:'Built Different',B02:'Plot Armour',G03:'By a Thread',F05:'Patient Zero',B10:'Infinite HP Glitch',G10:'Passive Income'});
const sides=['p1','p2'],side=x=>String(x||'').slice(0,2),opp=s=>s==='p1'?'p2':'p1';
const hp=x=>{const t=String(x||'').split(' ')[0];return t==='0'?0:/^\d+\/100$/.test(t)&&Number(t.split('/')[0])<=100?Number(t.split('/')[0]):null;};
const sp=x=>String(x||'').split(',')[0].trim().toLowerCase();
const status=new Set(['par','psn','tox','brn','slp','frz']);
// Caller enforces the normal-completion and identity gate and supplies only reviewed audit data.
export function confirmRecovered(log,audit=null){
 const rows=log.split(/\r?\n/).filter(l=>l.startsWith('|')).map(l=>l.split('|').slice(1));
 if(rows.some(r=>['replace','-transform','-revive','-sethp','detailschange','-formechange'].includes(r[0])||r[0]==='move'&&r[2]==='Revival Blessing'))return [];
 const players=achievementPlayers(rows);if(!players)return [];
 const winner=sides.find(s=>players[s]===rows.find(r=>r[0]==='win')?.[1]);if(!winner)return [];
 const loser=opp(winner),sizes=Object.fromEntries(rows.filter(r=>r[0]==='teamsize').map(r=>[r[1],Number(r[2])]));
 const roster=Object.fromEntries(sides.map(s=>[s,new Set(rows.filter(r=>r[0]==='poke'&&r[1]===s).map(r=>sp(r[2])))]));
 const active=new Map(),mons=new Map(),identities=new Set(),inflicted=new Map(sides.map(s=>[s,new Set()])),out=new Map();
 let turn=0,action=null;
 const grant=(id,s,value=1,source=null,t=turn)=>{const key=id+':'+s;if(sides.includes(s)&&!out.has(key))out.set(key,{id,side:s,value,source,turn:t});};
 const finish=()=>{if(action?.one){const m=mons.get(action.target);if(m&&!m.dead&&m.hp===1){grant('B01',m.side,1,m.species,action.turn);if(m.side===winner)grant('B02',m.side,1,m.species,action.turn);}}action=null;};
 for(const r of rows){const [op,a,b,c]=r,s=side(a),m=mons.get(a);
  if(op==='turn'){finish();turn=Number(a);continue;}
  if(op==='switch'||op==='drag'){finish();const name=sp(b),key=s+':'+name;if(!/^p[12]a: .+/.test(a)||!name||m?.dead||m&&m.species!==name||!m&&identities.has(key))return [];identities.add(key);const x=m||{actor:a,species:name,side:s,dead:false};x.hp=hp(c);mons.set(a,x);active.set(s,a);continue;}
  if(op==='move'){finish();if(!m||m.dead||active.get(s)!==a)return [];action={actor:a,target:c,turn,one:false,lethal:false,called:r.slice(4).some(x=>x.startsWith('[from]'))};continue;}
  if(op==='cant'||op==='upkeep'){finish();continue;}
  const q=action,att=q&&mons.get(q.actor),direct=q&&q.target===a&&att?.side===opp(s)&&active.get(s)===a;
  if(op==='-status'&&m&&direct&&!q.called&&status.has(b)&&r.length===3)inflicted.get(att.side).add(m.species);
  if(op==='-damage'&&m){const v=hp(b);if(direct&&r.length===3){q.one=v===1&&m.hp!==null&&m.hp>1;q.lethal=v===0;}else if(q?.target===a){q.one=false;q.lethal=false;}m.hp=v;}
  if(op==='-heal'&&m){m.hp=hp(b);if(q?.target===a){q.one=false;q.lethal=false;}}
  if(op==='faint'){if(!m||m.dead||active.get(s)!==a)return [];if(direct&&q.lethal&&att.hp===1&&!att.dead)grant('A06',att.side,1,att.species);m.dead=true;active.delete(s);}
 }
 finish();
 for(const s of sides){const targets=roster[opp(s)];if(sizes[opp(s)]===6&&targets.size===6&&[...targets].every(x=>inflicted.get(s).has(x)))grant('F05',s,6);}
 const own=[...mons.values()].filter(m=>m.side===winner),live=own.filter(m=>!m.dead);
 if(sizes[winner]===6&&roster[winner].size===6&&own.length===6&&own.every(m=>roster[winner].has(m.species))&&live.length===1&&live[0].hp===1)grant('G03',winner,1,live[0].species);
 const flow=audit?.hpFlow,trace=audit?.auditEvidence?.faintTrace,rawFaints=rows.filter(r=>r[0]==='faint').length;
 if(!flow||flow.unit!=='max-hp-percent'||flow.unknownEvents!==0||flow.limited||!Array.isArray(flow.rows)||!Array.isArray(trace)||trace.length!==rawFaints||audit.auditEvidence.faintTraceCount!==trace.length)return [...out.values()];
 if(flow.rows.some(q=>!Number.isFinite(q.amount)||q.amount<0||!sides.includes(q.targetSide)||typeof q.target!=='string'||!q.target))return [...out.values()];
 const byTarget=new Map();
 for(const q of flow.rows){const key=JSON.stringify([q.targetSide,q.target]);if(!byTarget.has(key))byTarget.set(key,{damage:0,heal:0});const t=byTarget.get(key);if(q.direction==='damage'&&q.sourceSide===opp(q.targetSide))t.damage+=q.amount;if(q.direction==='healing'&&q.category!=='HP redistribution'&&q.category!=='Other recovery')t.heal+=q.amount;}
 if(audit.attribution?.unattributedDamage===0&&audit.attribution?.invalidHpEvents===0)for(const [key,t] of byTarget){if(t.damage>0&&t.heal>t.damage){const [s,name]=JSON.parse(key);grant('B10',s,t.heal,name);}}
 const indirect=new Set(['Entry hazard','Status','Weather','Residual move','Item','Ability']);
 const effect=c=>({tox:'Bad poison',psn:'Poison',brn:'Burn'}[c.replace(/^residual /,'')]||c.replace(/^residual /,''));
 const enemy=trace.filter(z=>z.targetSide===loser);
 if(enemy.length&&enemy.length===sizes[loser]&&new Set(enemy.map(z=>z.target)).size===enemy.length&&enemy.every(z=>z.credited===true&&z.lastDamageLethal===true&&z.hpUnknown===false&&z.lastDamageTurn===z.turn&&typeof z.lastDamageSource==='string'&&z.lastDamageSource&&typeof z.lastDamageCause==='string'&&(()=>{const matches=flow.rows.filter(q=>q.direction==='damage'&&q.amount>0&&q.targetSide===loser&&q.target===z.target&&q.sourceSide===winner&&q.source===z.lastDamageSource&&q.effect===effect(z.lastDamageCause));return matches.length>0&&matches.every(q=>indirect.has(q.category));})()))grant('G10',winner,enemy.length,null,trace.at(-1).turn);
 return [...out.values()];
}
