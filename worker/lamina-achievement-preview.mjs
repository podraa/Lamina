// Read-only achievement preview. Never grants awards.
export function previewAchievements(log) {
  if(typeof log !== 'string' || log.length > 524288) throw new Error('Invalid replay log');
  const rows=log.split(/\r?\n/).filter(x=>x.startsWith('|')).map(x=>x.split('|').slice(1));
  const players=new Map(), wins=[], turns=[];
  for(const [kind,a,b] of rows){
    if(kind==='player' && /^p[12]$/.test(a)) players.set(a,b);
    if(kind==='win') wins.push(a);
    if(kind==='turn') turns.push(Number(a));
  }
  const winner=[...players].filter(([,name])=>name===wins[0]);
  const valid=rows.filter(r=>r[0]==='gametype').length===1 && rows.some(r=>r[0]==='gametype'&&r[1]==='singles') && players.size===2 && wins.length===1 && winner.length===1 && turns.length>0 && turns.every((n,i)=>Number.isSafeInteger(n)&&n===i+1) && !rows.some(r=>r[0]==='tie');
  const last=turns.at(-1);
  return [['G04',n=>n<10],['G05',n=>n>50],['G06',n=>n>100]].map(([id,rule])=>({id,status:!valid?'unresolved':rule(last)?'matched':'not-matched',side:valid?winner[0][0]:null,turn:valid?last:null}));
}
