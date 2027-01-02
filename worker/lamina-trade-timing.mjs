// Trade calendar: date-only season start at 00:00 AEST (fixed UTC+10).
// Store the chosen date and week at confirmation; calendar edits cannot silently
// change accepted movements. No browser timezone or automatic Friday cutoff.
const WEEK=604800000;
export function tradeTiming(snapshot,now=Date.now()){
 const settings=snapshot?.settings||{},raw=settings.seasonStartDate;
 if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw))return null;
 const start=Date.parse(raw+'T00:00:00+10:00');
 if(!Number.isFinite(start)||new Date(start+36000000).toISOString().slice(0,10)!==raw||!Number.isFinite(now))return null;
 const week=Math.floor((now-start)/WEEK)+1;
 const rounds=settings.fixture?.rounds;
 if(!Array.isArray(rounds)||!rounds.length||week<1)return null;
 const published=new Set(rounds.map(r=>{const m=String(r.week??'').trim().match(/^(?:week\s*)?([1-9]\d*)$/i);return m?Number(m[1]):null;}));
 const choices=[1,2].filter(n=>published.has(week+n)).map(n=>({weeksAhead:n,week:week+n,effectiveAt:new Date(start+(week+n-1)*WEEK).toISOString()}));
 return {currentWeek:week,seasonStartDate:raw,choices};
}
export function pendingMovements(snapshot){
 const q=snapshot?.settings?.laminaPendingMovements;
 if(q===undefined)return [];
 if(!Array.isArray(q)||q.length>200||q.some(x=>!x||typeof x.id!=='string'||typeof x.effectiveAt!=='string'||!Number.isFinite(Date.parse(x.effectiveAt))||!['manual_trade','free_agency'].includes(x.kind)||!Array.isArray(x.operations)))throw Error('Invalid scheduled movement queue');
 if(new Set(q.map(x=>x.id)).size!==q.length)throw Error('Duplicate scheduled movement');
 return q;
}
export const orderedMovements=q=>[...q].sort((a,b)=>a.effectiveAt.localeCompare(b.effectiveAt)||(a.queueOrder??0)-(b.queueOrder??0)||a.id.localeCompare(b.id));
