// Source-pinned reference only, not proof of a historical server revision.
export const REFERENCE_REVISION='75b873fd929db7ebf13288ba446ed5acde2c80d4';
const formats={gen9natdexdraft:{tier:'[Gen 9] NatDex Draft',profile:'standard-gen9'},gen9nationaldexubers:{tier:'[Gen 9] National Dex Ubers',profile:'standard-gen9'},gen9championsnatdexdraft:{tier:'[Gen 9 Champions] NatDex Draft',profile:'champions-gen9'}};
export function formatEvidence(raw){
 const f=formats[raw?.formatid];const lines=String(raw?.log||'').split('\n');
 const values=op=>lines.filter(l=>l.startsWith('|'+op+'|')).map(l=>l.split('|')[2]);
 const exact=(op,value)=>{const a=values(op);return a.length===1&&a[0]===value;};
 const profile=f&&exact('tier',f.tier)&&exact('gen','9')&&exact('gametype','singles')?f.profile:'unknown';
 return {profile,format:raw?.formatid||null,rules:values('rule').sort(),revision:REFERENCE_REVISION,verified:false};
}
export function profileFromReplayId(id){
 const m=String(id||'').match(/^([a-z0-9]+)-\d+(?:-|$)/i);return formats[m?.[1]?.toLowerCase()]?.profile||'unknown';
}
export function referenceParalysis(profile){return profile==='standard-gen9'?.75:profile==='champions-gen9'?.875:null;}
// Independently scan public protocol action evidence. This is not a simulator
// trace: a successful check followed by an unlogged cancellation remains unknown.
export function auditRawActionChecks(log,rows){
 const active=new Map(),raw=new Map(),candidate=new Map(),confusion=new Map(),issues=[];let turn=0;
 const slot=x=>/^p[12]a(?::|$)/.test(x||'')?x.slice(0,3):null;
 const add=(map,kind,side,t,success)=>{const key=[kind,side,t,success?'success':'failure'].join('|');map.set(key,(map.get(key)||0)+1);};
 for(const line of String(log||'').split('\n')){
  const p=line.split('|'),op=p[1],s=slot(p[2]);if(op==='turn'){turn=Number(p[2]);confusion.clear();continue;}if(!s)continue;
  if(['switch','drag','replace'].includes(op)){const status=String(p[4]||'').match(/\b(par|slp|frz|brn|psn|tox)\b/)?.[1]||'';active.set(s,status);confusion.delete(s);continue;}
  if(op==='faint'){active.delete(s);confusion.delete(s);continue;}
  if(op==='-status')active.set(s,p[3]);
  if(op==='-curestatus')active.set(s,'');
  if(op==='-activate'&&p[3]==='confusion')confusion.set(s,true);
  if(op==='-damage'&&confusion.has(s)&&p.slice(4).some(x=>/^\[from\]\s*(?:move:\s*)?confusion$/i.test(x))){add(raw,'confusion',s.slice(0,2),turn,false);confusion.delete(s);}
  if(op==='cant'&&p[3]==='par'){add(raw,'paralysis',s.slice(0,2),turn,false);if(confusion.has(s)){add(raw,'confusion',s.slice(0,2),turn,true);confusion.delete(s);}}
  if(op==='move'&&!p.slice(4).some(x=>/^\[from\]/i.test(x))){if(active.get(s)==='par')add(raw,'paralysis',s.slice(0,2),turn,true);if(confusion.has(s)){add(raw,'confusion',s.slice(0,2),turn,true);confusion.delete(s);}}
 }
 for(const r of rows||[]){if(!['p1','p2'].includes(r.actor?.side))continue;if(r.kind==='paralysis'&&['acted','blocked'].includes(r.outcome))add(candidate,r.kind,r.actor.side,r.turn,r.outcome==='acted');if(r.kind==='confusion'&&r.context?.activationObserved===true&&['acted-observed','self-hit-observed'].includes(r.outcome))add(candidate,r.kind,r.actor.side,r.turn,r.outcome==='acted-observed');}
 const counts={};for(const k of new Set([...raw.keys(),...candidate.keys()])){const [kind,,,outcome]=k.split('|'),a=raw.get(k)||0,b=candidate.get(k)||0,t=counts[kind]??={rawSuccess:0,rawFailure:0,candidateSuccess:0,candidateFailure:0,missing:0,extra:0};t[outcome==='success'?'rawSuccess':'rawFailure']+=a;t[outcome==='success'?'candidateSuccess':'candidateFailure']+=b;t.missing+=Math.max(0,a-b);t.extra+=Math.max(0,b-a);if(a!==b)issues.push({key:k,raw:a,candidate:b});}
 return {counts,issues,scope:'independent public protocol evidence only; not complete simulator denominators',verified:false};
}
