// Private, non-luck acceptance. This audits independently observable protocol facts;
// it does not imply perfect semantic correctness or authenticated roster ownership.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';
const hash=x=>createHash('sha256').update(x).digest('hex');
const norm=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const side=x=>String(x??'').match(/^(p[12])[a-f]?:/)?.[1]??null;
const add=(m,k,v=1)=>m.set(k,(m.get(k)||0)+v);
const sum=(m,k)=>m.reduce((n,x)=>n+x[k],0);
const eq=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7;
export function auditCoreReplay(raw,parsed){
 const issues=[],facts=new Map(),observed=new Map(),events=new Map(),mons=Object.values(parsed?.mons||{}),explicitItems=[],explicitAbilities=[],weatherFaints=[];
 const check=(ok,name)=>{if(!ok)issues.push(name);};let turn=0,winner=null,weather=null,lastDamage=new Map();
 for(const line of raw.log.split('\n')){
  const p=line.split('|'),op=p[1],s=side(p[2]),slot=p[2]?.split(':')[0],tags=p.slice(4);
  if(op==='turn')turn=Math.max(turn,Number(p[2]));
  if(op==='win')winner=p[2];
  if(['switch','drag','faint'].includes(op)&&s)add(facts,s+'|'+(op==='faint'?'faint':'entry'));
  if(op==='move'&&s)add(facts,s+'|move|'+norm(p[3]));
  if(op==='poke'&&/^p[12]$/.test(p[2]))add(facts,p[2]+'|preview');
  if(['-item','-enditem'].includes(op)&&s)explicitItems.push([s,norm(p[3])]);
  if(op==='-ability'&&s)explicitAbilities.push([s,norm(p[3])]);
  if(op==='-weather'&&!p.includes('[upkeep]')){const owner=p.find(x=>x.startsWith('[of] '));weather=p[2]==='none'?null:{kind:p[2],side:side(owner?.slice(5))};}
  if(['switch','drag','replace','-heal','-sethp'].includes(op))lastDamage.delete(slot);
  if(op==='-damage'&&s)lastDamage.set(slot,{turn,zero:/^0(?: fnt|\/\d+)?$/.test(p[3]),weather:tags.includes('[from] '+weather?.kind)?weather:null});
  if(op==='faint'&&s){const d=lastDamage.get(slot);if(d?.zero&&d.turn===turn&&d.weather?.side===s)weatherFaints.push({side:s,turn});lastDamage.delete(slot);}
  if(['-item','-enditem','-ability','-endability','replace','-transform','detailschange','-formechange','-mega','-primal','-sethp','-swapsideconditions','-sidestart','-sideend','-fieldstart','-fieldend','-weather','-heal','-damage','-hitcount'].includes(op))add(events,op);
 }
 for(const m of mons){
  check(['p1','p2'].includes(m.side)&&!!m.species,'identity-shape');
  add(observed,m.side+'|entry',m.sentOut);add(observed,m.side+'|faint',m.deaths);
  for(const [k,v] of Object.entries(m.moves||{}))add(observed,m.side+'|move|'+norm(k),v);
  for(const [n,k] of [['kills','killLog'],['deaths','deathLog'],['assists','assistLog']])check(Number.isSafeInteger(m[n])&&m[n]>=0&&m[n]===m[k]?.length,'event-count-'+n);
  check(eq(m.damageDealt,m.directDamage+m.indirectDamage),'damage-split');
  for(const k of ['damageDealt','damageTaken','directDamage','indirectDamage'])check(Number.isFinite(m[k])&&m[k]>=0,'invalid-'+k);
  for(const e of m.killLog||[]){const matches=mons.filter(v=>v.side!==m.side&&v.species===e.victim).flatMap(v=>(v.deathLog||[]).filter(x=>x.turn===e.turn&&x.killer===m.species&&x.cause===e.cause&&x.damage===e.damage));check(matches.length===1,'kill-death-pair');}
  for(const e of m.deathLog||[])if(e.killer){const matches=mons.filter(v=>v.side!==m.side&&v.species===e.killer).flatMap(v=>(v.killLog||[]).filter(x=>x.turn===e.turn&&x.victim===m.species&&x.cause===e.cause&&x.damage===e.damage));check(matches.length===1,'death-kill-pair');}
 }
 for(const s of ['p1','p2'])add(observed,s+'|preview',parsed.teamRoster?.[s]?.length??0);
 for(const k of new Set([...facts.keys(),...observed.keys()]))check((facts.get(k)||0)===(observed.get(k)||0),'raw-'+k.split('|')[1]);
 check(!!winner&&parsed.winner===winner,'winner');check(parsed.misc?.longestBattle===turn,'turn-count');
 check(eq(Object.values(parsed.misc?.moveUses||{}).reduce((a,b)=>a+b,0),[...facts].filter(([k])=>k.includes('|move|')).reduce((a,[,v])=>a+v,0)),'misc-moves');
 for(const [s,k] of explicitItems)check(mons.some(m=>m.side===s&&Object.keys(m.confirmedItems||{}).some(x=>norm(x)===k)),'explicit-item-side');
 for(const [s,k] of explicitAbilities)check(parsed.abilityEvidence?.events?.some(e=>e.side===s&&norm(e.ability)===k),'explicit-ability-side');
 const a=parsed.attribution||{};
 check(a.invalidHpEvents===0,'invalid-hp');check(parsed.hpFlow?.unknownEvents===0,'unknown-hp');
 check(eq(sum(mons,'damageTaken'),a.observedDamage),'received-damage');check(eq(sum(mons,'directDamage'),a.creditedDirect),'direct-damage');check(eq(sum(mons,'indirectDamage'),a.creditedIndirect),'indirect-damage');
 check(eq(a.observedDamage,a.creditedDirect+a.creditedIndirect+a.unattributedDamage),'damage-accounting');check(sum(mons,'kills')+a.unattributedFaints===sum(mons,'deaths'),'faint-accounting');
 check(parsed.abilityEvidence?.limited===false,'ability-evidence-limited');
 const recovery={groups:0,events:0},unknownDamage={groups:0,events:0};
 for(const row of parsed.hpFlow?.rows||[]){check(['damage','healing'].includes(row.direction)&&Number.isFinite(row.amount)&&row.amount>0&&Number.isSafeInteger(row.events)&&row.events>0&&['p1','p2'].includes(row.targetSide)&&!!row.target&&((row.source==null)===(row.sourceSide==null)),'hp-flow-shape');if(row.source==null){const t=row.direction==='damage'?unknownDamage:recovery;t.groups++;t.events+=row.events;}}
 check(unknownDamage.groups===0,'unknown-damage-source');
 // A same-side weather KO must remain an uncredited faint, not award the opponent a kill.
 for(const w of weatherFaints)check(mons.some(m=>m.side===w.side&&m.deathLog?.some(e=>e.turn===w.turn&&!e.killer&&/sandstorm|hail|snow/i.test(e.cause))),'same-side-weather-faint');
 return {issues,totals:{kills:sum(mons,'kills'),deaths:sum(mons,'deaths'),assists:sum(mons,'assists'),damage:sum(mons,'damageTaken'),direct:sum(mons,'directDamage'),indirect:sum(mons,'indirectDamage'),entries:sum(mons,'sentOut'),moves:[...facts].filter(([k])=>k.includes('|move|')).reduce((a,[,v])=>a+v,0),turns:turn,explicitItems:explicitItems.length,explicitAbilities:explicitAbilities.length,sameSideWeatherFaints:weatherFaints.length,unknownRecoveryGroups:recovery.groups,unknownRecoveryEvents:recovery.events,unknownDamageGroups:unknownDamage.groups},protocolEvents:Object.fromEntries(events)};
}
export function auditCoreBundle(bundle,source){
 const window={SBL:{}};vm.runInNewContext(source,{window});const parse=window.SBL.replays.parseLog;
 const out={parserSha:hash(source),expected:bundle.records.length,checked:0,failures:0,integrityFailures:0,issues:{},totals:{},protocolEvents:{}};
 const records=new Map(),seen=new Set(),hashes=new Set();for(const r of bundle.records){if(records.has(r.replayId)||r.validated!==true||r.readOnly!==true||r.testOnly!==true){out.integrityFailures++;continue;}records.set(r.replayId,r);}
 for(const l of bundle.logs){const r=records.get(l.replayId);if(!r||seen.has(l.replayId)||hashes.has(l.logSha)||r.logSha!==l.logSha||typeof l.raw?.log!=='string'||hash(l.raw.log)!==l.logSha){out.integrityFailures++;continue;}seen.add(l.replayId);hashes.add(l.logSha);
  try{const a=auditCoreReplay(l.raw,parse(l.raw,l.replayId,{auditEvidence:true}));out.checked++;for(const e of a.issues)out.issues[e]=(out.issues[e]||0)+1;for(const field of ['totals','protocolEvents'])for(const [k,v] of Object.entries(a[field]))out[field][k]=(out[field][k]||0)+v;}catch{out.failures++;}
 }
 out.passed=out.checked===out.expected&&out.failures===0&&out.integrityFailures===0&&Object.keys(out.issues).length===0;return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [bundle,parser='public/parser-v2.34.js']=process.argv.slice(2);if(!bundle)throw Error('Usage: node tools/audit-core-parser.mjs PRIVATE_BUNDLE [PARSER]');const out=auditCoreBundle(JSON.parse(readFileSync(bundle,'utf8')),readFileSync(parser,'utf8'));console.log(JSON.stringify(out,null,2));if(!out.passed)process.exitCode=1;}
