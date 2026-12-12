// Offline, private core acceptance. No network, writes, IDs or raw log output.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const sha=x=>createHash('sha256').update(x).digest('hex');
const id=x=>String(x??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const species=x=>String(x??'').split(',')[0].trim();
const isMega=x=>/-mega(?:-[xyz])?$/i.test(x);
// Match only named stones with an exact, explicitly observed Mega form in the
// same switch stint. Unknown/custom/stone-less events are never certified.
export function megaFacts(raw){
 const active=new Map(),stints=[];let events=0,unknown=0;
 for(const line of raw.log.split('\n')){
  const p=line.split('|'),op=p[1],slot=p[2]?.match(/^(p[12][a-f]):/)?.[1];if(!slot)continue;
  if(op==='switch'||op==='drag'){const s={side:slot.slice(0,2),forms:new Set(),base:species(p[3]),stones:[],transformed:false};if(isMega(s.base))s.forms.add(s.base);stints.push(s);active.set(slot,s);continue;}
  const s=active.get(slot);if(op==='-mega')events++;
  if(!s){if(op==='-mega')unknown++;continue;}
  if(op==='replace'){s.base=species(p[3]);s.forms.clear();if(isMega(s.base))s.forms.add(s.base);}
  if(op==='-transform')s.transformed=true;
  if(!s.transformed&&['detailschange','-formechange'].includes(op)&&isMega(species(p[3])))s.forms.add(species(p[3]));
  if(op==='-mega'){
   const stone=String(p[4]&&!p[4].startsWith('[')?p[4]:p[3]??'').replace(/^item:\s*/i,'').trim();
   const base=id(s.base.replace(/-mega(?:-[xyz])?$/i,''));
   if(s.transformed||!/^\w[\w .'-]*ite(?:[ -]+[xyz])?$/i.test(stone)||id(stone)===base){unknown++;continue;}
   s.stones.push(stone);
  }
  if(op==='faint')active.delete(slot);
 }
 const facts=[];
 for(const s of stints){if(s.forms.size!==1){unknown+=s.stones.length;continue;}for(const stone of s.stones)facts.push({side:s.side,form:[...s.forms][0],stone});}
 return {events,unknown,facts};
}
export function auditMegaStoneEvidence(raw,parsed){
 const {events,unknown,facts}=megaFacts(raw);let matched=0,missing=0,ambiguous=0;
 for(const f of facts){const owners=Object.values(parsed?.mons||{}).filter(m=>m.side===f.side&&id(m.species)===id(f.form));if(owners.length!==1){ambiguous++;continue;}
  const m=owners[0];if(m.confirmedItems?.[f.stone]===1&&m.gameSets?.some(g=>g.confirmedItems?.[f.stone]===1))matched++;else missing++;
 }
 return {events,unknown,matched,missing,ambiguous};
}
const parseFrom=source=>{const window={SBL:{}};vm.runInNewContext(source,{window});return window.SBL.replays.parseLog;};
const protectedOutput=x=>JSON.stringify(x,(k,v)=>['parserRelease','confirmedItems','itemEvidence'].includes(k)?undefined:v);
export function auditMegaBundle(bundle,baselineSource,candidateSource){
 const baseline=parseFrom(baselineSource),candidate=parseFrom(candidateSource),records=new Map(),seen=new Set(),hashes=new Set();
 const out={baselineSha:sha(baselineSource),candidateSha:sha(candidateSource),expected:bundle.records.length,checked:0,integrityFailures:0,parserFailures:0,protectedChanges:0,itemRegressions:0,unexpectedItemAdds:0,newConfirmedItems:0,affectedBattles:0,baseline:{},candidate:{}};
 for(const r of bundle.records){if(records.has(r.replayId)||r.validated!==true||r.readOnly!==true||r.testOnly!==true){out.integrityFailures++;continue;}records.set(r.replayId,r);}
 for(const l of bundle.logs){const r=records.get(l.replayId);if(!r||seen.has(l.replayId)||hashes.has(l.logSha)||r.logSha!==l.logSha||typeof l.raw?.log!=='string'||sha(l.raw.log)!==l.logSha){out.integrityFailures++;continue;}seen.add(l.replayId);hashes.add(l.logSha);
  try{const a=baseline(l.raw,l.replayId,{auditEvidence:true}),b=candidate(l.raw,l.replayId,{auditEvidence:true}),facts=megaFacts(l.raw).facts;
   for(const [which,p] of [['baseline',a],['candidate',b]])for(const [k,v] of Object.entries(auditMegaStoneEvidence(l.raw,p)))out[which][k]=(out[which][k]||0)+v;
   if(protectedOutput(a)!==protectedOutput(b))out.protectedChanges++;
   let adds=0;for(const [k,m] of Object.entries(b.mons)){const old=a.mons[k];if(!old){out.itemRegressions++;continue;}
    for(const [item,n] of Object.entries(old.confirmedItems||{}))if(m.confirmedItems?.[item]!==n)out.itemRegressions++;
    for(const [item,n] of Object.entries(m.confirmedItems||{}))if(!old.confirmedItems?.[item]){adds++;if(n!==1||!facts.some(f=>f.side===m.side&&id(f.form)===id(m.species)&&f.stone===item))out.unexpectedItemAdds++;}
    for(const [item,ev] of Object.entries(old.itemEvidence||{}))if(ev.some(e=>!m.itemEvidence?.[item]?.includes(e)))out.itemRegressions++;
   }
   out.newConfirmedItems+=adds;out.affectedBattles+=Number(adds>0);out.checked++;
  }catch{out.parserFailures++;}
 }
 out.passed=out.checked===out.expected&&out.expected>0&&out.integrityFailures===0&&out.parserFailures===0&&out.protectedChanges===0&&out.itemRegressions===0&&out.unexpectedItemAdds===0&&out.candidate.missing===0&&out.candidate.ambiguous===0;return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [bundle,baseline='public/parser-v2.38.js',candidate='public/parser-v2.39.js']=process.argv.slice(2);if(!bundle)throw Error('Usage: node tools/audit-core-mega-items.mjs PRIVATE_BUNDLE [BASELINE] [CANDIDATE]');const out=auditMegaBundle(JSON.parse(readFileSync(bundle,'utf8')),readFileSync(baseline,'utf8'),readFileSync(candidate,'utf8'));console.log(JSON.stringify(out,null,2));if(!out.passed)process.exitCode=1;}
