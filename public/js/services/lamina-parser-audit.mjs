// Pure parser acceptance logic shared by the offline lab and authenticated live preview.
const metrics=['appearances','sentOut','leads','switches','kills','deaths','assists','damageDealt','damageTaken','directDamage','indirectDamage'];
const n=x=>Number.isFinite(x)?x:0;
export function inspectParsed(r){
 const issues=[],mons=Object.values(r?.mons||{}),sum=k=>mons.reduce((a,m)=>a+n(m[k]),0),eq=(a,b)=>Math.abs(a-b)<1e-7;
 if(!r?.winner||!r?.players?.p1||!r?.players?.p2||!mons.length)issues.push('Incomplete completed battle');
 for(const m of mons){
  const k=m.side+' '+m.species;
  for(const field of metrics)if(!Number.isFinite(m[field])||m[field]<0)issues.push(k+': invalid '+field);
  if(!eq(n(m.damageDealt),n(m.directDamage)+n(m.indirectDamage)))issues.push(k+': damage split mismatch');
  for(const [field,log] of [['kills','killLog'],['deaths','deathLog'],['assists','assistLog']])if(n(m[field])!==(m[log]||[]).length)issues.push(k+': '+field+' and log disagree');
 }
 const a=r?.attribution;
 if(a){
  if(!eq(a.observedDamage,a.creditedDirect+a.creditedIndirect+a.unattributedDamage))issues.push('Damage attribution does not reconcile');
  if(!eq(sum('damageTaken'),a.observedDamage))issues.push('Received damage does not reconcile');
  if(!eq(sum('damageDealt'),a.creditedDirect+a.creditedIndirect))issues.push('Credited damage does not reconcile');
  if(sum('kills')+a.unattributedFaints!==sum('deaths'))issues.push('Faint attribution does not reconcile');
 }
 if(sum('kills')>sum('deaths'))issues.push('More credited KOs than actual faints');
 return {issues,totals:Object.fromEntries(metrics.map(k=>[k,sum(k)])),attribution:a??null,warnings:(r.parseWarnings||[]).map(w=>({turn:w.turn,code:w.code,...(w.code==='invalid-hp'&&typeof w.hpToken==='string'?{event:['switch','drag','-damage','-heal','-sethp'].includes(w.event)?w.event:null,slot:/^p[1-4][a-f]$/.test(w.slot)?w.slot:null,hpToken:w.hpToken.slice(0,64)}:{})}))};
}
const labels=r=>Object.fromEntries(Object.values(r.mons||{}).map(m=>[m.side+'|'+m.species,Object.fromEntries(metrics.map(k=>[k,m[k]??null]))]));
// Diagnostic classification only: never award or remove a KO. The parser's
// trace is evidence to review, not independent ground truth.
const effectKey=s=>String(s||'').toLowerCase().replace(/^(?:move|item|ability):\s*/,'').replace(/[^a-z0-9]/g,'');
const selfFaintEffects=new Set(['lifeorb','recoil','strugglerecoil','explosion','selfdestruct','mistyexplosion','healingwish','lunardance','memento','finalgambit','mindblown','steelbeam','chloroblast','confusion','selfinflicted']);
const sacrificeMoves=new Set(['explosion','selfdestruct','mistyexplosion','healingwish','lunardance','memento','finalgambit']);
export function reviewFaintAttribution(comparison){
 const e=comparison?.evidence||{},candidate=comparison?.candidate||{},rows=Array.isArray(e.uncreditedFaints)?e.uncreditedFaints:[],trace=Array.isArray(e.faintTrace)?e.faintTrace:[];
 const reported=candidate.attribution?.unattributedFaints,expected=Number.isSafeInteger(reported)&&reported>=0?reported:null;
 const available=Number.isSafeInteger(e.uncreditedFaintCount)&&e.uncreditedFaintCount>=0,issues=[];
 if(!available||expected===null)issues.push('Uncredited faint total unavailable');
 if(available&&expected!==null&&e.uncreditedFaintCount!==expected)issues.push('Uncredited faint totals disagree');
 if(available&&rows.length!==e.uncreditedFaintCount)issues.push('Uncredited faint rows incomplete');
 if(expected!==null&&Number.isFinite(candidate.totals?.deaths)&&Number.isFinite(candidate.totals?.kills)&&candidate.totals.deaths-candidate.totals.kills!==expected)issues.push('KO/death totals disagree');
 const traceComplete=Number.isSafeInteger(e.faintTraceCount)&&trace.length===e.faintTraceCount;
 const keys=x=>x?.pokemon+'|'+x?.turn,traceKey=t=>t?.targetSide+'|'+t?.target+'|'+t?.turn;
 const byKey=new Map(),rowCounts=new Map();for(const t of trace){if(t?.credited!==false)continue;const k=traceKey(t);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(t);}
 for(const r of rows){const k=keys(r);rowCounts.set(k,(rowCounts.get(k)||0)+1);}
 const cases=rows.map(r=>{
  const matches=byKey.get(keys(r))||[],t=matches.length===1&&rowCounts.get(keys(r))===1?matches[0]:null;
  let classification='needs-review',reason='Missing or ambiguous faint trace';
  if(t){
   const cause=effectKey(t.lastDamageCause),deathCause=effectKey(r.cause),move=effectKey(t.lastMove),sameTurn=t.lastDamageTurn===r.turn;
   if(t.lastDamageSource&&t.lastDamageSourceSide===t.targetSide&&sameTurn&&t.lastDamageLethal===true&&t.hp===0&&!t.hpUnknown&&cause===deathCause){classification='self-faint-supported';reason='Matching lethal same-side source; no opposing KO credit';}
   else if(t.lastDamageSource&&sameTurn&&t.lastDamageLethal===true){classification='possible-missed-credit';reason='Lethal source recorded but no opposing KO credited';}
   else if(!t.lastDamageSource&&sameTurn&&t.lastDamageLethal===true&&selfFaintEffects.has(cause)&&cause===deathCause){classification='self-faint-supported';reason='Matching lethal self-damage or sacrifice evidence';}
   else if(!t.lastDamageSource&&sameTurn&&t.hp===0&&!t.hpUnknown&&['recoil','strugglerecoil','confusion'].includes(cause)&&cause===deathCause){classification='self-faint-supported';reason='Matching self-damage cause and observed zero HP';}
   else if(t.lastMoveTurn===r.turn&&t.lastMoveSource===t.target&&sacrificeMoves.has(move)){classification='possible-sacrifice';reason='Own sacrifice move observed; confirm completion and lethal event from raw log';}
   else if(t.hpUnknown||t.hp!==0){classification='needs-review';reason='Faint without confirmed zero HP or resolved lethal self-cause';}
   else{reason='Lethal source not established';}
  }
  return {pokemon:r.pokemon,turn:r.turn,cause:r.cause,classification,reason,trace:t};
 });
 const counts={supportedSelfFaints:0,possibleSacrifices:0,possibleMissedCredit:0,needsReview:0};for(const r of cases){counts[{'self-faint-supported':'supportedSelfFaints','possible-sacrifice':'possibleSacrifices','possible-missed-credit':'possibleMissedCredit','needs-review':'needsReview'}[r.classification]]++;}
 return {version:1,available:available&&expected!==null,reported:expected,traceComplete,issues,counts,unreviewed:expected===null?null:Math.max(0,expected-rows.length),cases,scope:'Diagnostic only; raw replay review required for correctness'};
}
export function compareParsed(b,c,expected=null){
 const old=labels(b),next=labels(c),checks=[];
 const changes=[];
 for(const k of new Set([...Object.keys(old),...Object.keys(next)])){
  for(const metric of metrics){const before=old[k]?.[metric]??null,after=next[k]?.[metric]??null;if(before!==after)changes.push({pokemon:k,metric,before,after});}
 }
 for(const [key,values] of Object.entries(expected?.pokemon||{}))for(const [metric,value] of Object.entries(values)){
  if(!metrics.includes(metric))throw Error('Unknown expected metric: '+metric);
  checks.push({pokemon:key,metric,expected:value,actual:next[key]?.[metric]??null,pass:next[key]?.[metric]===value});
 }
 if(expected&&Object.hasOwn(expected,'winnerSide')){const actual=c.winner===c.players?.p1?'p1':c.winner===c.players?.p2?'p2':null;checks.push({metric:'winnerSide',expected:expected.winnerSide,actual,pass:expected.winnerSide===actual});}
 const stable=v=>v==null?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
 const monMap=r=>new Map(Object.values(r.mons||{}).map(m=>[m.side+'|'+m.species,m]));
 const left=monMap(b),right=monMap(c),sections=[];
 for(const k of new Set([...left.keys(),...right.keys()])){
  for(const field of ['killLog','deathLog','assistLog','moves','moveDamage','items','confirmedItems','inferredItems','itemEvidence'])if(stable(left.get(k)?.[field])!==stable(right.get(k)?.[field]))sections.push({pokemon:k,section:field});
 }
 for(const field of ['teamRoster','luck','luckPokemon','misc','missImpact','damageCalcCases','hpFlow','abilityEvidence','luckOpportunities'])if(stable(b[field])!==stable(c[field]))sections.push({section:field});
 // Compare the semantic contents of KO/assist events rather than simply
 // saying the array changed when the new parser adds finishing damage.
 const safe=x=>typeof x==='string'?x.slice(0,100):null;
 const event=e=>({turn:Number.isFinite(e?.turn)?e.turn:null,killer:safe(e?.killer),victim:safe(e?.victim),cause:safe(e?.cause),damage:Number.isFinite(e?.damage)?e.damage:null,percent:Number.isFinite(e?.percent)?e.percent:null});
 const eventChanges=[],uncreditedFaints=[];
 let eventChangeCount=0,uncreditedFaintCount=0;
 for(const k of new Set([...left.keys(),...right.keys()])){
  for(const field of ['killLog','deathLog','assistLog']){
   const a=(left.get(k)?.[field]||[]).map(event),b=(right.get(k)?.[field]||[]).map(event);
   const remaining=[...b];
   for(const x of a){const i=remaining.findIndex(y=>stable(x)===stable(y));if(i>=0)remaining.splice(i,1);else{const same=remaining.findIndex(y=>x.turn===y.turn&&x.killer===y.killer&&x.victim===y.victim);const after=same>=0?remaining.splice(same,1)[0]:null;eventChangeCount++;if(eventChanges.length<200)eventChanges.push({pokemon:k,field,before:x,after});}}
   for(const after of remaining){eventChangeCount++;if(eventChanges.length<200)eventChanges.push({pokemon:k,field,before:null,after});}
   if(field==='deathLog')for(const x of b)if(!x.killer){uncreditedFaintCount++;if(uncreditedFaints.length<100)uncreditedFaints.push({pokemon:k,...x});}
  }
 }
 const changedSources=new Set(changes.filter(x=>['damageDealt','directDamage','indirectDamage'].includes(x.metric)).map(x=>x.pokemon));
 const damageRows=Array.isArray(c.auditEvidence?.damage)?c.auditEvidence.damage:[];
 const faintTargets=new Set(uncreditedFaints.map(x=>x.pokemon+'|'+x.turn));
 const relevant=damageRows.filter(x=>x.kind==='uncredited'||changedSources.has(x.sourceSide+'|'+x.source)||faintTargets.has(x.targetSide+'|'+x.target+'|'+x.turn));
 const evidence={luckOpportunities:c.luckOpportunities||null,abilityEvidence:c.abilityEvidence||null,hpFlow:c.hpFlow||null,faintTrace:c.auditEvidence?.faintTrace||[],faintTraceCount:c.auditEvidence?.faintTraceCount??0,lifeOrbAssists:c.auditEvidence?.lifeOrbAssists||[],lifeOrbAssistCount:c.auditEvidence?.lifeOrbAssistCount??0,eventChanges,eventChangeCount,uncreditedFaints,uncreditedFaintCount,damageTraceAvailable:!!c.auditEvidence,damageTraceCount:c.auditEvidence?.damageCount??null,damageTraceCaptured:damageRows.length,relevantDamageCount:relevant.length,damageTrace:relevant.slice(0,300),provenanceCount:c.auditEvidence?.provenanceCount??null,provenance:c.auditEvidence?.provenance?.slice(0,300)||[]};
 const candidate=inspectParsed(c);
 evidence.faintReview=reviewFaintAttribution({candidate,evidence});
 return {baseline:inspectParsed(b),candidate,changes,sections,checks,evidence,reviewRequired:changes.length>0||sections.length>0||candidate.issues.length>0||!!c.attribution?.invalidHpEvents||!!c.attribution?.unattributedFaints};
}

export function compareReplay(raw,id,base,candidate,expected=null){return {id,...compareParsed(base.parse(raw,id),candidate.parse(raw,id,{auditEvidence:true}),expected)};}
