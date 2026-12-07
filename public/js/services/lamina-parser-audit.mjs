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
 return {baseline:inspectParsed(b),candidate,changes,sections,checks,evidence,reviewRequired:changes.length>0||sections.length>0||candidate.issues.length>0||!!c.attribution?.invalidHpEvents||!!c.attribution?.unattributedFaints};
}

export function compareReplay(raw,id,base,candidate,expected=null){return {id,...compareParsed(base.parse(raw,id),candidate.parse(raw,id,{auditEvidence:true}),expected)};}
