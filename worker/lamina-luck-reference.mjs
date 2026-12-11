// Conditional reference only, pinned to Showdown 75b873fd929db7ebf13288ba446ed5acde2c80d4.
// Never infer a held item, historical server revision, or roll eligibility from its outcome.
const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const championAccuracy={crabhammer:95,geargrind:90,makeitrain:95,syrupbomb:90};
const championSecondary={ironhead:{kind:'flinch',value:'flinch',p:.2},moonblast:{kind:'boosts',value:'spa:-1',p:.1},direclaw:{kind:'random-status',value:null,p:.3},freezedry:{kind:'none',value:null,p:0}};
const ref='75b873fd929db7ebf13288ba446ed5acde2c80d4';
export function referenceMoveOverride(row,profile){
 if(profile!=='champions-gen9')return null;
 const m=norm(row?.move),kind=row?.kind;
 if(kind==='accuracy'&&Object.hasOwn(championAccuracy,m))return {baseProbability:championAccuracy[m]/100,revision:ref,verified:false,scope:'base accuracy only; stages, items, ability and hit eligibility unresolved'};
 if(kind==='secondary'&&Object.hasOwn(championSecondary,m)){const e=championSecondary[m];return {baseProbability:e.p,effectKind:e.kind,effectValue:e.value,revision:ref,verified:false,scope:'base effect only; modifiers, eligibility and correlated outcomes unresolved'};}
 return null;
}
export function referenceFreezeCheck(profile,priorChecks){
 if(!Number.isSafeInteger(priorChecks)||priorChecks<0)return null;
 if(profile==='standard-gen9')return .2;
 if(profile==='champions-gen9')return priorChecks===0||priorChecks===1?.25:priorChecks===2?1:null;
 return null;
}
export function referenceSleepDistribution(profile){
 return profile==='standard-gen9'?[[1,1/3],[2,1/3],[3,1/3]]:profile==='champions-gen9'?[[1,1/3],[2,2/3]]:null;
}
export function referenceHitDistribution(profile,mechanic){
 if(!['standard-gen9','champions-gen9'].includes(profile))return null;
 return mechanic==='ordinary'?[[2,.35],[3,.35],[4,.15],[5,.15]]:mechanic==='loaded-dice'?[[4,.5],[5,.5]]:mechanic==='skill-link'?[[5,1]]:null;
}
// Only track explicitly started episodes. Switches, identity changes, missing
// origin, sleep-usable actions and ambiguous cures are not natural completion proof.
export function scanStatusEpisodes(log,profile){
 const episodes=[],active=new Map();let turn=0;
 const close=(slot,termination)=>{const e=active.get(slot);if(!e)return;e.termination=termination;episodes.push(e);active.delete(slot);};
 for(const line of String(log||'').split('\n')){
  const p=line.split('|'),op=p[1],slot=/^p[12]a(?::|$)/.test(p[2]||'')?p[2].slice(0,3):null;
  if(op==='turn'){for(const [s,e] of active)if(e.pendingWake)close(s,'ambiguous-cure');turn=Number(p[2]);continue;}
  if(!slot)continue;
  if(['switch','drag','replace','faint'].includes(op)){close(slot,op==='faint'?'faint':'switch-censored');continue;}
  if(op==='-status'&&['slp','frz'].includes(p[3])){close(slot,'replaced');active.set(slot,{kind:p[3]==='slp'?'sleep':'freeze',origin:p.slice(4).join('|')||null,startedTurn:turn,checks:0,sleepUsable:false,checkReferences:[],pendingWake:false,verified:false});continue;}
  const e=active.get(slot);if(!e)continue;
  if(op==='cant'&&p[3]===(e.kind==='sleep'?'slp':'frz')){
   if(e.pendingWake){close(slot,'ambiguous-cure');continue;}
   if(e.kind==='freeze')e.checkReferences.push({success:false,p:referenceFreezeCheck(profile,e.checks)});
   e.checks++;continue;
  }
  if(op==='-curestatus'&&p[3]===(e.kind==='sleep'?'slp':'frz')){
   // [msg] is consistent with natural waking but not independently sufficient.
   if(p.slice(4).length===1&&p[4]==='[msg]')e.pendingWake=true;
   else close(slot,p.slice(4).some(x=>x.startsWith('[from]'))?'external-cure':'ambiguous-cure');
   continue;
  }
  if(op==='move'){
   if(e.pendingWake&&!p.slice(4).some(x=>x.startsWith('[from]'))){
    if(e.kind==='freeze')e.checkReferences.push({success:true,p:referenceFreezeCheck(profile,e.checks)});
    close(slot,'possible-natural-wake');
   }else if(e.pendingWake)close(slot,'ambiguous-cure');
   else if(e.kind==='sleep')e.sleepUsable=true;
   else close(slot,'unresolved-action');
  }else if(e.pendingWake&&['-damage','-heal','-status','cant'].includes(op))close(slot,'ambiguous-cure');
 }
 for(const [s,e] of active)close(s,e.pendingWake?'ambiguous-cure':'battle-end');
 return episodes.map(e=>({...e,profile,distribution:e.kind==='sleep'&&!e.sleepUsable&&!/\bRest\b/i.test(e.origin||'')?referenceSleepDistribution(profile):null,scope:'observed checks only; origin, Early Bird, action order and natural cure require review'}));
}
