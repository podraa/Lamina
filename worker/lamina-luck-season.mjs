// Private, explicit league/season mapping. Never aggregate by replay player name or
// average per-battle standardized scores. No public ranking/production authority.
const fields=['opportunities','expected','observed','positive','negative','net','variance','deterministic'];
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const fresh=()=>Object.fromEntries(fields.map(k=>[k,0]));
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
function add(map,key,b,replay){
 if(!b||!fields.every(k=>finite(b[k])))throw Error('Invalid score bucket');
 if(!map.has(key))map.set(key,{...fresh(),battles:new Set()});
 const t=map.get(key);for(const k of fields)t[k]+=b[k];t.battles.add(replay);
}
function finish(map,minVariance,minBattles){
 return [...map].map(([key,b])=>{const {battles,...totals}=b;return {key,...totals,battles:battles.size,adjusted:totals.variance>=minVariance&&battles.size>=minBattles?totals.net/Math.sqrt(totals.variance):null};});
}
export function auditSeasonScores(reviews,manifest,{minimumVariance=5,minimumBattles=5}={}){
 if(!Array.isArray(reviews)||!id(manifest?.leagueId)||!id(manifest?.seasonId)||!sha(manifest?.candidateSha)||!Array.isArray(manifest?.replays)||!finite(minimumVariance)||minimumVariance<=0||!Number.isSafeInteger(minimumBattles)||minimumBattles<1)throw Error('Explicit scoped season manifest required');
 const byHash=new Map(),seen=new Set(),teams=new Map(),pokemon=new Map(),unallocated=new Map();
 for(const row of manifest.replays){
  if(!sha(row?.logSha)||byHash.has(row.logSha)||!id(row.teams?.p1)||!id(row.teams?.p2)||row.teams.p1===row.teams.p2)throw Error('Invalid or duplicate season mapping');
  byHash.set(row.logSha,row);
 }
 let mapped=0,unmapped=0,verified=0,recorded=0,limited=0,missingPokemon=0;
 const blockers=[];
 for(const r of reviews){
  if(!sha(r?.logSha)||seen.has(r.logSha))throw Error('Invalid or duplicate reviewed replay');seen.add(r.logSha);
  if(r.candidateSha!==manifest.candidateSha)throw Error('Mixed candidate checksums');
  const m=byHash.get(r.logSha);if(!m){unmapped++;continue;}
  const v=r.review;if(!v?.available||!v.score){blockers.push('Unavailable review');continue;}
  mapped++;if(v.limited)limited++;verified+=v.verifiedCandidates;recorded+=v.recordedCandidates;
  for(const side of ['p1','p2']){add(teams,m.teams[side],v.score.teams[side],r.logSha);add(unallocated,m.teams[side],v.score.unallocated[side],r.logSha);}
  for(const [key,b] of Object.entries(v.score.pokemon)){
   const split=key.indexOf('|'),side=key.slice(0,split),species=key.slice(split+1);
   const form=m.pokemon?.[side]?.[species];
   if(!['p1','p2'].includes(side)||!id(form)){missingPokemon++;continue;}
   add(pokemon,m.teams[side]+'|'+form,b,r.logSha);
  }
 }
 if(mapped!==byHash.size)blockers.push('Incomplete scoped replay review');
 if(unmapped)blockers.push('Unmapped replay reviews');
 if(limited)blockers.push('Truncated evidence');
 if(missingPokemon)blockers.push('Unresolved Pokemon identity');
 if(!verified)blockers.push('No verified candidates');
 // A complete observed-candidate denominator still does not prove complete
 // RNG coverage. Diagnostic adjusted residuals are never public rankings.
 return {version:1,leagueId:manifest.leagueId,seasonId:manifest.seasonId,candidateSha:manifest.candidateSha,mapped,expected:byHash.size,unmapped,limited,missingPokemon,verified,recorded,recordedCoverage:recorded?verified/recorded:null,minimumVariance,minimumBattles,teams:finish(teams,minimumVariance,minimumBattles),pokemon:finish(pokemon,minimumVariance,minimumBattles),unallocated:finish(unallocated,minimumVariance,minimumBattles),blockers,rankable:false,scope:'private partial verified-roll diagnostics; not a complete RNG metric'};
}
