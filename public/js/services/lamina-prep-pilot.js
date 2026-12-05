/* Restricted Match Prep pilot: pure display models, shared mechanics only. */
(()=>{
 const SBL=window.SBL=window.SBL||{};
 const ids=['overview','threats','typechart','coverage','switch','speed','notebook'];
 const priority=new Set(ids);
 function clean(raw,defaults){const seen=new Set();return (Array.isArray(raw)?raw:defaults).filter(x=>priority.has(x?.id)&&!seen.has(x.id)&&seen.add(x.id));}
 function coverage(attacker,opponents,I,types){
  const moves=I.candidateMoves(attacker),pairs=opponents.map(mon=>({mon,...I.pair(attacker,mon,moves)}));
  const rows=types.map(type=>{const candidates=moves.filter(m=>String(m.type).toLowerCase()===type.toLowerCase());const hits=pairs.flatMap(p=>p.attacks.filter(a=>a.type===type&&a.multiplier>=2&&a.estimatedPercent!==null&&a.estimatedPercent>=45).length?[p.mon.name]:[]);const advantage=pairs.filter(p=>p.attacks.some(a=>a.type===type&&a.multiplier>=2&&!['conditional','ruleset-unverified'].includes(a.evidence))).length;return {type,moves:candidates,hits,advantage};});
  const usable=rows.filter(r=>r.hits.length);let best=[],count=0,sum=0;
  function choose(start,chosen){const covered=new Set(chosen.flatMap(r=>r.hits)),total=chosen.reduce((n,r)=>n+r.hits.length,0);if(covered.size>count||covered.size===count&&total>sum){best=[...chosen];count=covered.size;sum=total;}if(chosen.length===4)return;for(let i=start;i<usable.length;i++)choose(i+1,[...chosen,usable[i]]);}
  choose(0,[]);return {pairs,rows,best,count};
 }
 function minimumSpeedEV(value,target,trick=false){if(!Number.isFinite(target))return null;for(let ev=0;ev<=252;ev+=4){const v=value(ev);if(v!==null&&(trick?v<target:v>target))return {ev,speed:v};}return null;}
 SBL.laminaPrepPilot={ids,clean,coverage,minimumSpeedEV};
})();
