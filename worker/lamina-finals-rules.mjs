/** Season-scoped single-elimination formats. No parser dependencies. */
export function validateConfig(x){
 const mode=x?.mode,mainDraw=x?.mainDraw,playIns=x?.playIns,a=x?.conferenceA,b=x?.conferenceB;
 if(!['overall','conference'].includes(mode)||![2,4,8,16,32].includes(mainDraw)||!Number.isInteger(playIns)||playIns<0||playIns>=mainDraw||typeof x.reseed!=='boolean')throw Error('Choose a valid main bracket and play-in count.');
 if(mode==='conference'&&(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a+b!==mainDraw+playIns))throw Error('Conference places must add up to '+(mainDraw+playIns)+'.');
 return {mode,mainDraw,playIns,conferenceA:mode==='conference'?a:null,conferenceB:mode==='conference'?b:null,reseed:x.reseed};
}
export function readConfig(settings){try{return validateConfig(settings?.laminaFinalsConfig);}catch{return null;}}
const compare=(a,b)=>b.wins-a.wins||b.differential-a.differential||b.damageDealt-a.damageDealt||a.team.localeCompare(b.team,undefined,{sensitivity:'base'});
export function qualify(groups,c){
 if(!c)return [];
 return (c.mode==='overall'?groups.flatMap(g=>g.standings).sort(compare).slice(0,c.mainDraw+c.playIns):[...(groups.find(g=>g.code==='a')?.standings||[]).slice(0,c.conferenceA),...(groups.find(g=>g.code==='b')?.standings||[]).slice(0,c.conferenceB)].sort(compare)).map((r,i)=>({seed:i+1,team:r.team}));
}
function order(n){let out=[1,2];while(out.length<n){const size=out.length*2+1;out=out.flatMap(x=>[x,size-x]);}return out;}
const match=(id,a,b)=>({id,a,b,teamA:null,teamB:null,scoreA:null,scoreB:null,winner:null});
export function resolveBracket(raw){
 const b=structuredClone(raw),seeds=new Map(b.seeds.map((t,i)=>[i+1,t])),slots=new Map(seeds),winners=new Map(),pi=b.rounds.find(r=>r.key==='playin');
 if(pi){
  for(const m of pi.matches){m.teamA=seeds.get(m.a.seed)||null;m.teamB=seeds.get(m.b.seed)||null;}
  const sorted=pi.matches.map(m=>m.winner).filter(Boolean).sort((x,y)=>b.seeds.indexOf(x)-b.seeds.indexOf(y));
  pi.matches.forEach((m,i)=>slots.set(m.a.seed,b.config.reseed?(sorted.length===pi.matches.length?sorted[i]:null):m.winner));
 }
 for(const r of b.rounds){if(r.key==='playin')continue;for(const m of r.matches){const get=s=>s.seed?slots.get(s.seed)||null:winners.get(s.winner)||null;m.teamA=get(m.a);m.teamB=get(m.b);winners.set(m.id,m.winner);}}
 b.champion=b.rounds.at(-1)?.matches[0]?.winner||null;return b;
}
export function generate(config,seeds,allowed,start){
 const c=validateConfig(config),n=c.mainDraw+c.playIns;
 if(!Array.isArray(seeds)||seeds.length!==n||new Set(seeds).size!==n||seeds.some(t=>!allowed.includes(t)))throw Error('Select '+n+' distinct qualifying teams.');
 if(typeof start!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isFinite(Date.parse(start))||new Date(start).toISOString().slice(0,10)!==start)throw Error('Choose a valid start date.');
 const rounds=[];
 if(c.playIns){const matches=[];for(let i=0;i<c.playIns;i++){const a=c.mainDraw-c.playIns+1+i;matches.push(match('pi-'+i,{seed:a},{seed:n-i}));}rounds.push({key:'playin',name:'Play-ins',matches});}
 let sources=order(c.mainDraw).map(seed=>({seed})),size=c.mainDraw;
 while(size>=2){const key='round-'+size,name=size===2?'Grand Final':size===4?'Semifinals':size===8?'Quarterfinals':'Round of '+size,matches=[];for(let i=0;i<sources.length;i+=2)matches.push(match(key+'-'+i/2,sources[i],sources[i+1]));rounds.push({key,name,matches});sources=matches.map(m=>({winner:m.id}));size/=2;}
 rounds.forEach((r,i)=>{const d=new Date(start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+7*i);r.start=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);r.end=d.toISOString().slice(0,10);});
 return resolveBracket({config:c,seeds:[...seeds],rounds,champion:null});
}
export function score(raw,id,a,b){
 const bracket=resolveBracket(raw),i=bracket.rounds.findIndex(r=>r.matches.some(m=>m.id===id)),m=bracket.rounds[i]?.matches.find(m=>m.id===id);
 if(!m?.teamA||!m.teamB)throw Error('Both teams must be known.');
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>999||b>999||a===b)throw Error('Enter distinct non-negative whole-number scores.');
 const winner=a>b?m.teamA:m.teamB;
 if(m.winner&&m.winner!==winner&&bracket.rounds.slice(i+1).some(r=>r.matches.some(m=>m.winner)))throw Error('A later round already has results. Correction requires reconciliation.');
 m.scoreA=a;m.scoreB=b;m.winner=winner;return resolveBracket(bracket);
}
