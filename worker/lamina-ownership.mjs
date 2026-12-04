import {franchiseColour} from './lamina-colours.mjs';
/**
 * One owner for current-season roster and Free Agency interpretation.
 * Canonical franchise identity comes from D1 league-scoped franchise rows;
 * season JSON is a published roster snapshot, NEVER an ownership assignment.
 * See docs/CENTRALISATION-AND-MIGRATION-AUDIT-2026-12-02.md.
 */
const own = (o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const text = (x,max=140)=> typeof x==='string' && x.trim() && x.trim().length<=max ? x.trim() : null;
export const ownershipKey = value => {
  let x=String(value||'').toLowerCase().replace(/♀/g,'-f').replace(/♂/g,'-m').replace(/^primal[ -]+(kyogre|groudon)$/,'$1-primal');
  // Preserve distinct forms. Support common Showdown Mega spellings without
  // treating base and Mega species as the same owned Pokémon.
  x=x.replace(/^mega[ -]+(.+?)[ -]+([xyz])$/,'$1-mega-$2')
    .replace(/^mega[ -]+(.+)$/,'$1-mega');
  return x.replace(/[^a-z0-9]/g,'');
};
const key=ownershipKey;
const num = x=>x===null||x===undefined||x===''?null:(Number.isFinite(Number(x)) && Number(x)>=0 && Number(x)<=999 ? Number(x):null);

export function readSeasonSnapshot(raw) {
  const data = typeof raw==='string' ? JSON.parse(raw) : raw;
  if (!data || typeof data!=='object' || Array.isArray(data)) throw new Error('Invalid season snapshot');
  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))
    return { settings:{} };
  return data;
}

/** Exact franchise names are authoritative: do not infer ownership through approximate names. */
export function projectRosters(data) {
  const rosters = data?.settings?.rosters;
  if (rosters===undefined || rosters===null) return {status:'not_published',teams:[]};
  if (typeof rosters!=='object' || Array.isArray(rosters) || Object.keys(rosters).length>200) throw new Error('Invalid roster source');
  const teams = [];
  for (const [teamName, entries] of Object.entries(rosters)) {
    const franchiseName = text(teamName,160);
    if (!franchiseName || !Array.isArray(entries) || entries.length>80) throw new Error('Invalid roster');
    const pokemon=entries.map(item=>{
      const name=text(typeof item==='string'?item:item?.name,120);
      if (!name) throw new Error('Invalid Pokémon entry');
      return {name, points:num(typeof item==='string'?null:item?.points)};
    });
    const colour=franchiseColour(data.settings,franchiseName);
    teams.push({franchiseName,pokemon,pokemonCount:pokemon.length,knownPoints:pokemon.reduce((a,x)=>a+(x.points||0),0),...(colour?{colour}:{})});
  }
  return {status:'published',teams:teams.sort((a,b)=>a.franchiseName.localeCompare(b.franchiseName))};
}

export function projectFreeAgency(data,rosters) {
  const pool=data?.settings?.freeAgency?.mons;
  if (pool===undefined || pool===null) return {status:'not_published',pokemon:[],available:0,taken:0};
  if (!Array.isArray(pool) || pool.length>3000) throw new Error('Invalid Free Agency pool');
  const owners=new Map();
  for (const team of rosters.teams) for(const mon of team.pokemon) {
    const k=key(mon.name);
    if (!owners.has(k)) owners.set(k,team.franchiseName);
    else if(owners.get(k)!==team.franchiseName) owners.set(k,'Multiple published rosters');
  }
  const used=new Set();
  const pokemon=pool.map(mon=>{
    const name=text(typeof mon==='string'?mon:mon?.name,120);
    if (!name) throw new Error('Invalid pool entry');
    const k=key(name);
    if (!k || used.has(k)) throw new Error('Duplicate or invalid pool entry');
    used.add(k);
    const owner=owners.get(k)||null;
    return {name,points:num(typeof mon==='string'?null:mon?.points),isMega:typeof mon==='string'?false:!!mon?.isMega,owner,availability:owner?'taken':rosters.status==='published'?'available':'unknown'};
  });
  for(const team of rosters.teams)for(const mon of team.pokemon){
    const k=key(mon.name);if(!k||used.has(k))continue;used.add(k);
    pokemon.push({name:mon.name,points:mon.points,isMega:/^mega[ -]|-mega(?:-[xyz])?$/i.test(mon.name),owner:owners.get(k)||team.franchiseName,availability:'taken',rosterOnly:true});
  }
  return {status:rosters.status==='published'?'published':'ownership_unverified',pokemon,
    available:pokemon.filter(x=>x.availability==='available').length,
    taken:pokemon.filter(x=>x.availability==='taken').length,
    unknown:pokemon.filter(x=>x.availability==='unknown').length};
}

/** Active coaches only. Sitting-out franchises remain reserved but are not season participants. */
export function attachFranchiseDirectory(rosters,rows) {
  const participants=new Map();
  for(const row of rows) {
    const id=text(row.franchiseId,80),name=text(row.franchiseName,160);
    if (!id || !name) continue;
    if (!participants.has(name)) participants.set(name,{franchiseId:id,conference:text(row.conference,80),participation:row.participation==='sitting_out'?'sitting_out':row.participation==='participating'?'participating':'not_recorded'});
  }
  const visible=rosters.teams.filter(t=>['participating','not_recorded'].includes(participants.get(t.franchiseName)?.participation));
  return {...rosters,teams:visible.map(t=>({...t,franchise:participants.get(t.franchiseName)})),
    excludedCount:rosters.teams.length-visible.length,
    participatingFranchises:[...participants.entries()].filter(([,v])=>v.participation==='participating').map(([name])=>name)};
}


const normalName=value=>String(value||'').trim().toLocaleLowerCase('en-AU');
/**
 * Validate the season's roster-key map against the D1 franchise/assignment
 * directory. Ambiguous or renamed names must not silently become free picks.
 * The input directory contains only whitelisted franchise fields and statuses.
 */
export function reconcileOwnership(snapshot,directoryRows=[],{includePool=true}={}){
 const rosters=projectRosters(readSeasonSnapshot(snapshot));
 const byName=new Map(),byId=new Map();
 let contradictory=false;
 for(const row of directoryRows){
   const id=text(row.franchiseId,80),name=text(row.franchiseName,160);
   if(!id||!name){contradictory=true;continue;}
   const nameKey=normalName(name);
   if(byName.has(nameKey)&&byName.get(nameKey).franchiseId!==id)contradictory=true;
   if(byId.has(id)&&byId.get(id).franchiseName!==name)contradictory=true;
   byName.set(nameKey,row);byId.set(id,row);
 }
 const unmatched=rosters.teams.filter(t=>!byName.has(normalName(t.franchiseName))).map(t=>t.franchiseName);
 const participationUnrecorded=rosters.teams.filter(t=>{
   const d=byName.get(normalName(t.franchiseName));
   return d&&(d.participation==null||d.participation==='not_recorded');
 }).length;
 const seenSpecies=new Map();
 for(const team of rosters.teams)for(const mon of team.pokemon){
   const monKey=key(mon.name);
   if(seenSpecies.has(monKey)&&seenSpecies.get(monKey)!==team.franchiseName)contradictory=true;
   seenSpecies.set(monKey,team.franchiseName);
 }
 const publishedNames=new Set(rosters.teams.map(t=>normalName(t.franchiseName)));
 const missingParticipatingRosters=[...byName.entries()].filter(([n,d])=>d.participation==='participating'&&!publishedNames.has(n)).length;
 const verified=rosters.status==='published'&&unmatched.length===0&&!contradictory&&participationUnrecorded===0&&missingParticipatingRosters===0;
 const visible=rosters.teams.filter(t=>{
   const dir=byName.get(normalName(t.franchiseName));
   return dir&&(dir.participation==='participating'||dir.participation==null||dir.participation==='not_recorded');
 }).map(team=>{
   const dir=byName.get(normalName(team.franchiseName));
   return {...team,franchise:{franchiseId:dir.franchiseId,conference:text(dir.conference,80),
     participation:dir.participation==='participating'?'participating':'not_recorded'}};
 });
 const excluded=rosters.teams.length-visible.length;
 const pool=includePool?projectFreeAgency(readSeasonSnapshot(snapshot),rosters):{status:'not_requested',pokemon:[],available:0,taken:0,unknown:0};
 const poolPublished=includePool&&pool.status!=='not_published';
 if(!verified){
   // Do not infer available Pokémon while active franchise names or
   // duplicated owners remain unresolved.
   pool.pokemon=pool.pokemon.map(mon=>mon.availability==='available'?{...mon,availability:'unknown'}:mon);
   pool.available=0;pool.unknown=pool.pokemon.filter(x=>x.availability==='unknown').length;
   if(poolPublished)pool.status='ownership_unverified';
 }
 return {
   status:verified?'reconciled':'reconciliation_required',
   rosters:{status:rosters.status,teams:visible,excludedCount:excluded,
     participatingFranchises:visible.filter(x=>x.franchise.participation==='participating').map(x=>x.franchiseName)},
   freeAgency:pool,
   report:{unmatchedSnapshotTeams:unmatched.length,contradictoryOwnership:contradictory,
     participationUnrecorded,missingParticipatingRosters,snapshotFranchises:rosters.teams.length,
     snapshotPokemon:rosters.teams.reduce((n,t)=>n+t.pokemonCount,0),
     verifiedD1Franchises:byId.size,
     shownUnconfirmed:visible.filter(t=>t.franchise.participation==='not_recorded').length,
     poolPublished},
   ownershipSource:'season_roster_snapshot_checked_against_d1_franchise_assignments'
 };
}
/** The caller's franchise ID has already been checked against active D1 assignments. */
export function projectMyRoster(snapshot,activeFranchise){
 const rosters=projectRosters(readSeasonSnapshot(snapshot));
 if(rosters.status!=='published')return {rosterStatus:'unavailable',roster:[],rosterPoints:0};
 const matching=rosters.teams.filter(t=>normalName(t.franchiseName)===normalName(activeFranchise?.franchiseName));
 const team=matching.length===1?matching[0]:null;
 if(!team)return {rosterStatus:'not_found_for_franchise',roster:[],rosterPoints:0};
 return {rosterStatus:team.pokemon.length?'available':'empty',
   roster:team.pokemon,rosterPoints:team.knownPoints};
}
