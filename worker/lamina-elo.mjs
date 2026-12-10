// Season-scoped, deterministic read model for entertainment-only match estimates.
// Recomputed from verified fixture outcomes; never from parser luck or MVP scores.
export const ELO_MODEL='elo-season-v1';
export const START_RATING=1500,K_FACTOR=32;
export function eloWeek(x){const m=String(x??'').trim().match(/^(?:week\s*)?(\d+)$/i);return m&&Number.isSafeInteger(Number(m[1]))&&Number(m[1])>0?Number(m[1]):null;}
const key=(week,a,b)=>JSON.stringify([week,...[a,b].sort()]);
export const expectedWin=(a,b)=>1/(1+10**((b-a)/400));
const rounded=x=>Math.round(x*10)/10;
export function buildSeasonElo(ladder,fixture,history=[]){
 if(ladder?.status!=='verified_fixture_based'||ladder.partialReplayIndex||!Array.isArray(ladder.groups)||!Array.isArray(ladder.matchResults)||!Array.isArray(fixture?.rounds))return null;
 const teams=new Map(ladder.groups.flatMap(g=>(g.standings||[]).map(t=>[t.team,{team:t.team,rating:START_RATING,games:0,wins:0,losses:0,lastChange:null,lastWeek:null}])));
 const active=new Set(teams.keys());
 const make=team=>({team,rating:START_RATING,games:0,wins:0,losses:0,lastChange:null,lastWeek:null});
 let historicalMatches=0;
 const seen=new Set();
 for(const h of [...history].sort((a,b)=>a.playedAt-b.playedAt||a.replayId.localeCompare(b.replayId))){
  if(!h.replayId||seen.has(h.replayId)||!h.p1||!h.p2||h.p1===h.p2||!['p1','p2'].includes(h.winnerSide))return null;
  seen.add(h.replayId);
  for(const name of [h.p1,h.p2])if(!teams.has(name))teams.set(name,make(name));
  const a=teams.get(h.p1),b=teams.get(h.p2),d=K_FACTOR*(Number(h.winnerSide==='p1')-expectedWin(a.rating,b.rating));
  for(const [t,change,win] of [[a,d,h.winnerSide==='p1'],[b,-d,h.winnerSide==='p2']]){t.rating+=change;t.games++;t.wins+=Number(win);t.losses+=Number(!win);t.lastChange=change;}
  historicalMatches++;
 }
 const model=historicalMatches?'elo-history-v1':ELO_MODEL;
 const scheduled=new Map(),results=new Map(),weekSet=new Set();
 for(const round of fixture.rounds){
  const week=eloWeek(round.week);if(week===null)continue;
  for(const m of round.matches||[]){
   if(!active.has(m.home)||!active.has(m.away)||m.home===m.away)continue;
   const k=key(week,m.home,m.away);if(scheduled.has(k))return null;
   scheduled.set(k,{week,home:m.home,away:m.away});weekSet.add(week);
  }
 }
 for(const r of ladder.matchResults){
  const week=eloWeek(r.week);
  if(week===null)return null;
  const k=key(week,r.home,r.away);
  if(!scheduled.has(k)||results.has(k)||![r.home,r.away].includes(r.winner))return null;
  results.set(k,r);
 }
 const fixtures=[];let matches=historicalMatches;
 for(const week of [...weekSet].sort((a,b)=>a-b)){
  const delta=new Map();
  const entries=[...scheduled.entries()].filter(([,m])=>m.week===week).sort(([a],[b])=>a.localeCompare(b));
  for(const [k,m] of entries){
   const a=teams.get(m.home),b=teams.get(m.away),r=results.get(k),p=expectedWin(a.rating,b.rating);
   if(!r){
    const homePercent=Math.max(1,Math.min(99,Math.round(100*p))),awayPercent=100-homePercent;
    fixtures.push({...m,homePercent,awayPercent,homeOdds:100/homePercent,awayOdds:100/awayPercent,homeGames:a.games,awayGames:b.games,matches,early:Math.min(a.games,b.games)<5,partial:!!(ladder.unverifiedMatches||ladder.unreadableReplayCount),model});
    continue;
   }
   const d=K_FACTOR*((r.winner===m.home?1:0)-p);
   for(const [t,change] of [[a,d],[b,-d]]){const v=delta.get(t.team)||{change:0,games:0,wins:0};v.change+=change;v.games++;v.wins+=Number(r.winner===t.team);delta.set(t.team,v);}
  }
  for(const [name,d] of delta){const t=teams.get(name);t.rating+=d.change;t.games+=d.games;t.wins+=d.wins;t.losses+=d.games-d.wins;t.lastChange=d.change;t.lastWeek=week;matches+=d.games/2;}
 }
 const ratings=[...teams.values()].filter(t=>active.has(t.team)).sort((a,b)=>b.rating-a.rating||a.team.localeCompare(b.team)).map(t=>({...t,rating:rounded(t.rating),lastChange:t.lastChange===null?null:rounded(t.lastChange)}));
 return {fixtures,admin:{model,startRating:START_RATING,kFactor:K_FACTOR,matches,historicalMatches,currentMatches:matches-historicalMatches,ratings,partial:!!(ladder.unverifiedMatches||ladder.unreadableReplayCount),scope:historicalMatches?'historical battles in date order, followed by verified current fixture weeks':'active season only; recalculated from verified results in fixture-week order'}};
}
// Explicit projection: raw ratings never appear in ordinary ladder responses.
export function publicEloProjection(model,includeAdmin=false){return {fixtureOdds:model?.fixtures||[],...(includeAdmin?{elo:model?.admin||null}:{})};}
