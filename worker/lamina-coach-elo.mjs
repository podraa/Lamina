import {expectedWin,START_RATING,K_FACTOR,eloWeek} from './lamina-elo.mjs';
export const COACH_ELO_MODEL='elo-coach-v1';
const round=x=>Math.round(x*10)/10;
const key=(week,a,b)=>JSON.stringify([week,...[a,b].sort()]);
export function buildCoachElo(ladder,fixture,history,participants,verified){
 if(ladder?.status!=='verified_fixture_based'||ladder.partialReplayIndex||!Array.isArray(fixture?.rounds))return null;
 const ratings=new Map(),active=new Map(),conflicts=new Set();
 const get=(id,name)=>{if(!ratings.has(id))ratings.set(id,{id,coach:name||id,rating:START_RATING,games:0,wins:0,losses:0,lastChange:null,lastWeek:null});return ratings.get(id);};
 for(const p of participants||[]){if(p.participation!=='participating'||!p.coachId||!p.franchiseName)continue;
  if(active.has(p.franchiseName)&&active.get(p.franchiseName)!==p.coachId)conflicts.add(p.franchiseName);
  active.set(p.franchiseName,p.coachId);get(p.coachId,p.coachName);
 }
 for(const name of conflicts)active.delete(name);
 const apply=(a,b,win,week=null)=>{const d=K_FACTOR*(Number(win)-expectedWin(a.rating,b.rating));for(const [t,change,w] of [[a,d,win],[b,-d,!win]]){t.rating+=change;t.games++;t.wins+=Number(w);t.losses+=Number(!w);t.lastChange=change;t.lastWeek=week;}};
 const seen=new Set();let historicalMatches=0,currentMatches=0,unresolved=0;
 for(const h of [...history].sort((a,b)=>a.playedAt-b.playedAt||a.replayId.localeCompare(b.replayId))){
  if(!h.replayId||seen.has(h.replayId)||!h.p1||!h.p2||h.p1===h.p2||!['p1','p2'].includes(h.winnerSide)){unresolved++;continue;}
  seen.add(h.replayId);apply(get(h.p1,h.p1Name),get(h.p2,h.p2Name),h.winnerSide==='p1');historicalMatches++;
 }
 const results=new Map();
 for(const r of verified||[]){const w=eloWeek(r.week);if(w===null)continue;const k=key(w,r.home,r.away);if(results.has(k))return null;results.set(k,r);}
 const fixtures=[],rounds=[...fixture.rounds].filter(r=>eloWeek(r.week)!==null).sort((a,b)=>eloWeek(a.week)-eloWeek(b.week));
 const completed=new Set((ladder.matchResults||[]).map(r=>key(eloWeek(r.week),r.home,r.away)));
 for(const r of rounds){const week=eloWeek(r.week),delta=new Map();
  for(const m of r.matches||[]){const k=key(week,m.home,m.away),result=results.get(k);
   if(result){
    if(!result.homeCoach||!result.awayCoach||result.homeCoach===result.awayCoach||![m.home,m.away].includes(result.winner)){unresolved++;continue;}
    const a=get(result.homeCoach,result.homeCoachName),b=get(result.awayCoach,result.awayCoachName);
    const d=K_FACTOR*(Number(result.winner===m.home)-expectedWin(a.rating,b.rating));
    for(const [t,change,w] of [[a,d,result.winner===m.home],[b,-d,result.winner===m.away]]){const x=delta.get(t.id)||{t,change:0,games:0,wins:0};x.change+=change;x.games++;x.wins+=Number(w);delta.set(t.id,x);}currentMatches++;continue;
   }
   if(completed.has(k)){unresolved++;continue;}
   const ai=active.get(m.home),bi=active.get(m.away);if(!ai||!bi||ai===bi)continue;
   const a=get(ai),b=get(bi),homePercent=Math.max(1,Math.min(99,Math.round(expectedWin(a.rating,b.rating)*100))),awayPercent=100-homePercent;
   fixtures.push({week,home:m.home,away:m.away,homePercent,awayPercent,homeOdds:100/homePercent,awayOdds:100/awayPercent,homeGames:a.games,awayGames:b.games,matches:historicalMatches+currentMatches,early:Math.min(a.games,b.games)<5,partial:!!(ladder.unverifiedMatches||ladder.unreadableReplayCount||unresolved),model:COACH_ELO_MODEL});
  }
  for(const {t,change,games,wins} of delta.values()){t.rating+=change;t.games+=games;t.wins+=wins;t.losses+=games-wins;t.lastChange=change;t.lastWeek=week;}
 }
 const counts=new Map();for(const id of active.values())counts.set(id,(counts.get(id)||0)+1);
 const visible=[...active].filter(([,id])=>counts.get(id)===1).map(([team,id])=>{const {id:_,...t}=get(id);return {...t,team,rating:round(t.rating),lastChange:t.lastChange===null?null:round(t.lastChange)};}).sort((a,b)=>b.rating-a.rating||a.coach.localeCompare(b.coach));
 return {fixtures,admin:{model:COACH_ELO_MODEL,startRating:START_RATING,kFactor:K_FACTOR,matches:historicalMatches+currentMatches,historicalMatches,currentMatches,unresolved,departedCoaches:ratings.size-new Set(active.values()).size,ratings:visible,partial:!!(ladder.unverifiedMatches||ladder.unreadableReplayCount||unresolved),scope:'league coach identities; historical results then current fixture weeks'}};
}
