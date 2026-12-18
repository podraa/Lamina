import {projectPrepUtility} from './lamina-utility-projection.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
import {projectRosters,projectFreeAgency,readSeasonSnapshot} from './lamina-ownership.mjs';
import {readReplayIndex} from './lamina-replay-index.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina canonical replay fact read model.
 * Input is ONLY previously processed replays from D1, never a second parser.
 * UUID-to-franchise lookup uses active league-scoped Showdown alias assignments.
 * No raw replay JSON, private account IDs, or parser internals leave the Worker.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {buildStatsDetail,publicStatsDetail} from './lamina-stats-detail.mjs';
import {siteAdminFor} from './lamina-admin.mjs';

const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const norm=x=>String(x??'').trim().toLowerCase();
const showdown=x=>norm(x).replace(/[^a-z0-9]/g,'');
const parse=x=>{try{const obj=typeof x==='string'?JSON.parse(x):x;return obj&&typeof obj==='object'&&!Array.isArray(obj)?obj:null;}catch{return null;}};
const integer=x=>{const n=Number(x);return Number.isFinite(n)&&n>=0&&n<10000?n:0;};
const resp=(status,value)=>new Response(JSON.stringify(value),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-robots-tag':'noindex, nofollow'
}});
export function formId(name){
 let id=norm(name).replace(/[’']/g,'').replace(/♀/g,'-f').replace(/♂/g,'-m')
   .replace(/[.:_]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
 const regional=id.match(/^(alolan|galarian|hisuian)-(.+)$/);
 if(regional){const suffix={alolan:'alola',galarian:'galar',hisuian:'hisui'}[regional[1]];if(!regional[2].endsWith('-'+suffix))id=regional[2]+'-'+suffix;}
 const pre=id.match(/^mega-(.+?)(?:-([xyz]))?$/);
 if(pre)id=pre[1]+'-mega'+(pre[2]?'-'+pre[2]:'');
 const primal=id.match(/^primal-(kyogre|groudon)$/);
 if(primal)id=primal[1]+'-primal';
 const ending=id.match(/^(.+)-mega([xyz])$/);
 if(ending)id=ending[1]+'-mega-'+ending[2];
 // These family-size/segment variants are cosmetic roster aliases, not
 // alternate competitive forms. Do not use catalogue learnset inheritance
 // to infer roster equivalence: that would merge distinct Megas and forms.
 if(/^(?:squawkabilly-?b|squawkabilly-?blue(?:-?plumage)?)$/.test(id))return 'squawkabilly-blue';
 if(/^squawkabilly-?(?:green)(?:-?plumage)?$/.test(id))return 'squawkabilly';
 const plumage=id.match(/^squawkabilly-?(yellow|white)(?:-?plumage)?$/);if(plumage)return 'squawkabilly-'+plumage[1];
 if(/^maushold-(?:four|three)$/.test(id))return 'maushold';
 if(/^dudunsparce-(?:two|three)-segment$/.test(id))return 'dudunsparce';
 return id;
}
function permanentBase(id){
 const match=id.match(/^(.+)-mega(?:-[xyz])?$/);
 if(match)return match[1];
 const primal=id.match(/^(kyogre|groudon)-primal$/);
 return primal?.[1]||null;
}
function resolvedAliases(rows){
 const map=new Map(),bad=new Set();
 for(const a of rows||[]){
  const key=showdown(a.showdownUsername);
  const id=String(a.franchiseId||'').trim();
  const team=String(a.franchiseName||'').trim();
  if(!key||!id||!team)continue;
  const obj={franchiseId:id,franchiseName:team,coachName:typeof a.coachName==='string'?a.coachName.trim().slice(0,80):null};
  if(map.has(key)&&map.get(key).franchiseId!==id)bad.add(key);
  else map.set(key,obj);
 }
 for(const key of bad)map.delete(key);
 return map;
}
/** D1-scoped aliases are the only replay-to-franchise authority. */
export async function readSeasonReplayInputs(db,leagueId,seasonId,{coachNames=false}={}){
 const [index,aliases]=await Promise.all([
   readReplayIndex(db,leagueId,seasonId),
   db.prepare(`SELECT a.showdown_username AS showdownUsername,f.id AS franchiseId,f.name AS franchiseName${coachNames?',p.username AS coachName':''}
     FROM showdown_account_aliases a
     JOIN franchise_assignments fa ON fa.user_id=a.user_id AND fa.league_id=a.league_id AND fa.status='active'
     JOIN franchises f ON f.id=fa.franchise_id AND f.league_id=fa.league_id AND f.status='active'
     JOIN league_members lm ON lm.user_id=a.user_id AND lm.league_id=a.league_id AND lm.status='active'
     ${coachNames?'LEFT JOIN profiles p ON p.id=a.user_id':''}
     JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id
        AND sm.season_id=? AND sm.status='participating'
     WHERE a.league_id=? LIMIT 501`).bind(seasonId,leagueId).all()
 ]);
 const rows=index.entries.filter(e=>!e.conflict).map(({replayId,replayData,source})=>({replayId,replayData,source}));
 return {rows,aliases:aliases.results||[],conflictCount:index.conflictIds.length,
   limited:index.truncated||(aliases.results||[]).length>500,partial:index.truncated||index.conflictIds.length>0||(aliases.results||[]).length>500};
}
// Only one replay per published fixture, matching both league-scoped aliases.
const fixtureWeek=x=>String(x??'').trim().toLowerCase().replace(/^week\s*/,'');
export function fixtureStatRows(rows,aliases,snapshot){
 const map=resolvedAliases(aliases),fixture=projectPublishedFixtures(snapshot);
 const k=(w,a,b)=>JSON.stringify([fixtureWeek(w),...[norm(a),norm(b)].sort()]);
 const valid=new Map(),found=new Map();
 for(const r of fixture.rounds)for(const m of r.matches){const key=k(r.week,m.home,m.away);valid.set(key,(valid.get(key)||0)+1);}
 for(const row of rows){const r=parse(row.replayData??row.replay_data),a=map.get(showdown(r?.players?.p1)),b=map.get(showdown(r?.players?.p2));
  if(!a||!b||a.franchiseId===b.franchiseId||!r?.mons||![showdown(r.players.p1),showdown(r.players.p2)].includes(showdown(r.winner)))continue;
  const key=k(r.week,a.franchiseName,b.franchiseName);if(valid.get(key)!==1)continue;
  if(!found.has(key))found.set(key,[]);found.get(key).push(row);
 }
 return [...found.values()].filter(x=>x.length===1).map(x=>x[0]);
}
// A roster-only hint is not historical proof if any movement touched the
// species. Observed evolution evidence remains scoped to the replay side.
export function rosterFormHints(snapshot,movements=[]){
 const touched=new Set();
 for(const row of movements){try{const ops=typeof row.operations==='string'?JSON.parse(row.operations):row.operations;for(const o of ops)for(const n of [...o.remove,...o.add]){const id=formId(n);touched.add(permanentBase(id)||id);}}catch{return new Map();}}
 const out=new Map();
 for(const t of projectRosters(readSeasonSnapshot(snapshot)).teams){
  const map=new Map(),ids=t.pokemon.map(m=>formId(m.name));
  for(const m of t.pokemon){const id=formId(m.name),base=permanentBase(id);if(base&&!touched.has(base)&&ids.filter(x=>(permanentBase(x)||x)===base).length===1)map.set(base,{id,label:m.name});}
  out.set(norm(t.franchiseName),map);
 }
 return out;
}
// Effective roster at a fixture week, reversing only verified later
// transactions. A correction/reversal with missing effective-week history
// must not silently rewrite past ownership. No cross-franchise form fallback.
const family=id=>permanentBase(id)||id;
const rosterFamily=(team,id)=>JSON.stringify([norm(team),family(id)]);
const weekNumber=w=>{const m=String(w??'').trim().match(/^(?:week\s*)?(\d+)$/i);return m?Number(m[1]):null;};
const WEEK_MS=7*86400000;
const timestamp=x=>{if(x==null||x==='')return NaN;const n=Number(x);return Number.isFinite(n)?(n<1e12?n*1000:n):Date.parse(x);};
function transactionWeek(meta,start){
 const explicit=weekNumber(meta.effectiveWeek);
 if(explicit!==null)return explicit;
 // effectiveAt is an intended effective date, not a creation/import timestamp.
 // Undated corrections cannot be dated by when an administrator entered them.
 if(!['manual_trade','free_agency'].includes(meta.kind)||!Number.isFinite(start))return null;
 const at=timestamp(meta.effectiveAt);if(!Number.isFinite(at))return null;
 const n=Math.floor((at-start)/WEEK_MS)+1;return n>0?n:null;
}
export function rosterAtWeek(snapshot,movements,week,{historyComplete=true,replayUploadTime=null,weeklyEligibility=false}={}){
 const data=readSeasonSnapshot(snapshot),published=projectRosters(data),teams=new Map(),blocked=new Set(),hardBlocked=new Map(),timingCandidates=new Map(),timingDetails=new Map(),correctionOnly=new Set(),otherUncertainty=new Set(),w=weekNumber(week);
 const start=/^\d{4}-\d{2}-\d{2}$/.test(data.settings?.seasonStartDate||'')?Date.parse(data.settings.seasonStartDate+'T00:00:00Z'):NaN,upload=timestamp(replayUploadTime);
 if(published.status!=='published')return {available:false,teams,blocked,unknownAll:true};
 for(const t of published.teams){
  const slots=new Map();for(const m of t.pokemon){const id=formId(m.name);if(slots.has(id)){const k=rosterFamily(t.franchiseName,id);blocked.add(k);hardBlocked.set(k,'Duplicate roster slots');}else slots.set(id,m.name);}
  teams.set(norm(t.franchiseName),slots);
 }
 // Free Agency is corroborating present-day evidence only, not a dated
 // roster record. Use the same published projection as the FA page and
 // reject canonical alias collisions or any form still owned by a franchise.
 const currentTeams=new Map([...teams].map(([name,slots])=>[name,new Map(slots)]));
 const currentOwned=new Set([...currentTeams.values()].flatMap(slots=>[...slots.keys()]));
 const freeForms=new Set();
 try{
  const pool=projectFreeAgency(data,published),counts=new Map();
  for(const p of pool.pokemon){const id=formId(p.name);counts.set(id,(counts.get(id)||0)+1);}
  if(pool.status==='published')for(const p of pool.pokemon){const id=formId(p.name);if(p.availability==='available'&&counts.get(id)===1&&!currentOwned.has(id))freeForms.add(id);}
 }catch{/* Invalid or unavailable FA data must not affect historical stats. */}
 let unknownAll=!historyComplete;const later=[];
 const mark=(ops,reason='Conflicting or revised roster transaction',timingOnly=false,context=null)=>{for(const o of ops)for(const n of [...o.remove,...o.add]){
   const id=formId(n),k=rosterFamily(o.franchise,id);blocked.add(k);
   if(timingOnly){if(!timingCandidates.has(k))timingCandidates.set(k,new Map());timingCandidates.get(k).set(id,n);if(context?.correctionFamily===family(id))correctionOnly.add(k);else otherUncertainty.add(k);if(!timingDetails.has(k))timingDetails.set(k,new Map());if(context)timingDetails.get(k).set(JSON.stringify([context.kind,context.week,context.effectiveAt,reason]),{kind:context.kind,week:context.week,effectiveAt:context.effectiveAt,reason});}
   else hardBlocked.set(k,reason);
 }};
 const opsValid=o=>Array.isArray(o)&&o.length>0&&o.every(x=>typeof x.franchise==='string'&&Array.isArray(x.remove)&&Array.isArray(x.add)&&[...x.remove,...x.add].every(n=>typeof n==='string'&&formId(n)));
 for(const row of movements||[]){
  try{
   const ops=typeof row.operations==='string'?JSON.parse(row.operations):row.operations;
   const meta=typeof row.metadata==='string'?JSON.parse(row.metadata||'{}'):row.metadata||{};
   if(!opsValid(ops)){unknownAll=true;continue;}
   if(Array.isArray(meta.edits))for(const e of meta.edits)if(e.status==='effective'){if(opsValid(e.operations))mark(e.operations);else unknownAll=true;mark(ops);}
   const status=meta.status||'effective';
   if(status==='queued'||status==='cancelled')continue;
   const kind=meta.kind|| (row.transactionType==='manual_trade'?'manual_trade':null);
   const n=transactionWeek({...meta,kind},start);
   const at=timestamp(meta.appliedAt||meta.effectiveAt);
   const context={kind:kind||'unknown',week:n,effectiveAt:typeof meta.effectiveAt==='string'?meta.effectiveAt.slice(0,40):null};
   if(status!=='effective'||w===null){mark(ops,'Unrecognized transaction status or fixture week');continue;}
   if(n===null){
    // A correction which merely replaces one form label with another in
    // the same family is not evidence of simultaneous roster access.
    // Mark each operation/family separately; actual trades remain uncertain.
    for(const o of ops){
     const families=new Set([...o.remove,...o.add].map(x=>family(formId(x))));
     for(const fam of families){
      const remove=o.remove.filter(x=>family(formId(x))===fam),add=o.add.filter(x=>family(formId(x))===fam);
      const relabel=kind==='correction'&&remove.length===1&&add.length===1&&formId(remove[0])!==formId(add[0]);
      mark([{franchise:o.franchise,remove,add}],'Effective week missing',true,{...context,correctionFamily:relabel?fam:null});
     }
    }
    continue;
   }
   // A replay uploaded before an applied movement proves the battle happened
   // before that movement. Upload after a movement does NOT prove play after it.
   const beforeManual=n===w&&meta.appliedManually===true&&Number.isFinite(at)&&Number.isFinite(upload)&&upload<at;
   if(!weeklyEligibility&&n===w&&meta.appliedManually===true&&!beforeManual){mark(ops,'Manual transaction in fixture week',true,context);continue;}
   if(n>w||(!weeklyEligibility&&beforeManual))later.push({ops,n,stamp:String(meta.appliedAt||meta.effectiveAt||row.createdAt||''),id:String(row.id||'')});
  }catch{unknownAll=true;}
 }
 later.sort((a,b)=>b.n-a.n||b.stamp.localeCompare(a.stamp)||b.id.localeCompare(a.id));
 for(const {ops} of later){
  // Reverse each transaction atomically. If the snapshot cannot be
  // reconciled, quarantine just the affected families.
  if(ops.some(o=>{const t=teams.get(norm(o.franchise));return !t||o.add.some(x=>!t.has(formId(x)))||o.remove.some(x=>t.has(formId(x))&&!o.add.some(y=>formId(y)===formId(x)));})){mark(ops,'Later transaction cannot be reversed against roster snapshot');continue;}
  // Remove all incoming slots first, then restore all outgoing slots. This
  // keeps multi-franchise swaps atomic and preserves the old owner's history.
  for(const o of ops){const t=teams.get(norm(o.franchise));for(const x of o.add)t.delete(formId(x));}
  for(const o of ops){const t=teams.get(norm(o.franchise));for(const x of o.remove)t.set(formId(x),x);}
 }
 // Explicit commissioner-confirmed eligibility is scoped to exactly one
 // fixture week and franchise. It replaces reconstructed candidates, never
 // current ownership, draft records or other weeks.
 const confirmed=new Set();
 const confirmations=data.settings?.laminaWeeklyRosters?.[String(w)];
 if(confirmations&&typeof confirmations==='object'&&!Array.isArray(confirmations))for(const [name,entry] of Object.entries(confirmations)){
   const team=norm(name);if(!teams.has(team)||!Array.isArray(entry?.pokemon)||!entry.pokemon.length||entry.pokemon.length>80)continue;
   const slots=new Map();for(const label of entry.pokemon){if(typeof label==='string'&&formId(label))slots.set(formId(label),label);}
   if(slots.size!==entry.pokemon.length)continue;
   teams.set(team,slots);confirmed.add(team);
   for(const key of [...blocked])if(JSON.parse(key)[0]===team){blocked.delete(key);hardBlocked.delete(key);timingCandidates.delete(key);timingDetails.delete(key);correctionOnly.delete(key);otherUncertainty.delete(key);}
 }
 const owners=new Map();for(const [team,owned] of teams)for(const id of owned.keys()){if(owners.has(id)&&owners.get(id)!==team){for(const owner of [team,owners.get(id)]){const k=rosterFamily(owner,id);blocked.add(k);hardBlocked.set(k,'Duplicate ownership across franchises');}}else owners.set(id,team);}
 const historicalOwned=new Set([...teams.values()].flatMap(slots=>[...slots.keys()]));
 return {available:true,teams,blocked,hardBlocked,timingCandidates,timingDetails,correctionOnly,otherUncertainty,currentTeams,freeForms,historicalOwned,confirmed,unknownAll};
}
export function resolveRosterForms(roster,team,mons,brought,{allowObservedTiming=false,opponentIds=new Set()}={}){
 const owned=roster.teams.get(norm(team)),mapping=new Map();
 const names=[...new Set([...mons.map(m=>m.species),...(Array.isArray(brought)?brought.map(x=>typeof x==='string'?x:x?.species||x?.name):[])].filter(x=>typeof x==='string'&&formId(x)))];
 const observed=new Set(mons.map(m=>formId(m.species)));
 const broughtIds=new Set((Array.isArray(brought)?brought:[]).map(x=>formId(typeof x==='string'?x:x?.species||x?.name)).filter(Boolean));
 for(const name of names){
  const id=formId(name),f=family(id);let selected=null;
  const k=rosterFamily(team,id);
  if(!owned||(roster.unknownAll&&!roster.confirmed?.has(norm(team)))){mapping.set(id,null);continue;}
  if(roster.blocked.has(k)){
   // A fixture-verified replay establishes actual participation, not legal
   // roster timing. Recover only an explicitly observed, same-side form with
   // a locally documented roster identity. Never override duplicate ownership,
   // failed reversals, edited transactions or conflicting competitive forms.
   const possible=new Map([...owned].filter(([x])=>family(x)===f));
   for(const [x,label] of roster.timingCandidates?.get(k)||[])if(!possible.has(x))possible.set(x,label);
   if(allowObservedTiming&&!roster.hardBlocked?.has(k)&&roster.timingCandidates?.has(k)){
    let choice=null;
    const conflicting=[...observed,...broughtIds].filter(x=>family(x)===f&&permanentBase(x));
    if(possible.has(id)&&permanentBase(id)&&conflicting.every(x=>x===id))choice=id;
    else {
     // Prefer the reconstructed roster after a documented form-only correction,
     // not the union of every historical spelling. Never do this for real
     // undated trades, mixed uncertainties or simultaneous base/Mega slots.
     const effective=[...owned.keys()].filter(x=>family(x)===f);
     const corrected=roster.correctionOnly?.has(k)&&!roster.otherUncertainty?.has(k)&&effective.length===1;
     // Legacy undated, untyped movement records can retain an old
     // form label even when the sole owned slot matches the replay and every
     // alternative is explicitly in FA. This is a qualified inference, not
     // a claim that present availability proves historical availability.
     const current=[...(roster.currentTeams?.get(norm(team))?.keys()||[])].filter(x=>family(x)===f);
     const details=[...(roster.timingDetails?.get(k)?.values()||[])];
     const alternatives=[...possible.keys()].filter(x=>x!==effective[0]);
     const freeAlternative=effective.length===1&&effective[0]===id&&current.length===1&&current[0]===id&&
       alternatives.length>0&&alternatives.every(x=>roster.freeForms?.has(x)&&!roster.historicalOwned?.has(x))&&
       details.length>0&&details.every(x=>x.kind==='unknown'&&x.week===null&&!x.effectiveAt&&x.reason==='Effective week missing');
     const only=possible.size===1?[...possible.keys()][0]:corrected||freeAlternative?effective[0]:null;
     if(only&&(only===id||permanentBase(only)===id)&&conflicting.every(x=>x===only))choice=only;
    }
    if(choice&&!opponentIds.has(choice)&&(observed.has(id)||broughtIds.has(id))){mapping.set(id,{id:choice,label:possible.get(choice),timingUnverified:true});continue;}
   }
   mapping.set(id,null);continue;
  }
  const candidates=[...owned.keys()].filter(x=>family(x)===f);
  // Exact permanent evolution is never redirected to another Mega or base.
  if(permanentBase(id)){if(owned.has(id))selected=id;}
  else if(candidates.length===1){const only=candidates[0];const conflict=[...observed,...broughtIds].some(x=>family(x)===f&&permanentBase(x)&&x!==only);if(!conflict)selected=only;}
  else if(candidates.length>1&&owned.has(id)){
   // When multiple slots share a base family, a generic preview/entry
   // cannot establish which slot it was. Keep exact Mega records only.
   selected=null;
  }
  mapping.set(id,selected?{id:selected,label:owned.get(selected)}:null);
 }
 return mapping;
}

// Prep-only ownership episode resolver. Do not change existing Stats projection,
// roster eligibility, scores or ballots. An episode is derived only from a
// reconciled exact-form ownership chain; a weekly confirmation proves eligibility
// for that week, not continuous ownership. No synthetic ID for uncertain chains.
export function prepOwnershipEpisode(snapshot,movements,{leagueId,seasonId,franchiseId,franchiseName,exactForm,week,current=false,historyComplete=true,replayUploadTime=null,reconstruction=null}={}){
 const unknown=reason=>({status:'unknown',episodeId:null,reason});
 const w=current?Number.MAX_SAFE_INTEGER:weekNumber(week),id=formId(exactForm),team=norm(franchiseName);
 if(!leagueId||!seasonId||!franchiseId||!team||!id||!Number.isInteger(w)||w<1)return unknown('scope_or_week_missing');
 if(!historyComplete||!Array.isArray(movements)||movements.length>1000)return unknown('movement_history_incomplete');
 let data,roster;
 try{data=reconstruction?.data??readSeasonSnapshot(snapshot);roster=reconstruction?.roster??rosterAtWeek(data,movements,w,{historyComplete,replayUploadTime});}
 catch{return unknown('roster_unavailable');}
 const owned=roster.teams?.get(team),familyKey=rosterFamily(team,id);
 if(!roster.available||roster.unknownAll||!owned)return unknown('roster_unavailable');
 if(roster.blocked.has(familyKey))return unknown('roster_identity_unresolved');
 if(!owned.has(id))return unknown('form_not_on_reconstructed_roster');
 // A published roster slot and explicit confirmed ownership are not interchangeable.
 const currentSlots=roster.currentTeams?.get(team);
 if(!currentSlots)return unknown('current_roster_unavailable');
 const start=/^\d{4}-\d{2}-\d{2}$/.test(data.settings?.seasonStartDate||'')?Date.parse(data.settings.seasonStartDate+'T00:00:00Z'):NaN;
 const upload=timestamp(replayUploadTime),events=[],ids=new Set(),weeks=new Set();
 const validOps=ops=>Array.isArray(ops)&&ops.length>0&&ops.every(o=>typeof o?.franchise==='string'&&norm(o.franchise)&&Array.isArray(o.remove)&&Array.isArray(o.add)&&[...o.remove,...o.add].every(x=>typeof x==='string'&&formId(x)));
 const touchesFamily=ops=>ops.some(o=>norm(o.franchise)===team&&[...o.remove,...o.add].some(x=>family(formId(x))===family(id)));
 for(const row of movements){
  let ops,meta;
  try{ops=typeof row.operations==='string'?JSON.parse(row.operations):row.operations;meta=typeof row.metadata==='string'?JSON.parse(row.metadata||'{}'):row.metadata||{};}
  catch{return unknown('movement_record_unreadable');}
  if(!validOps(ops)||!meta||typeof meta!=='object'||Array.isArray(meta))return unknown('movement_record_unreadable');
  if(Array.isArray(meta.edits))for(const edit of meta.edits){
   if(edit?.status!=='effective')continue;
   if(!validOps(edit.operations))return unknown('movement_revision_unreadable');
   if(touchesFamily(edit.operations)||touchesFamily(ops))return unknown('effective_movement_revised');
  }
  const status=meta.status||'effective';
  if(status==='queued'||status==='cancelled'||!touchesFamily(ops))continue;
  if(status!=='effective')return unknown('movement_status_unresolved');
  const kind=meta.kind||(row.transactionType==='manual_trade'?'manual_trade':null);
  const n=transactionWeek({...meta,kind},start);
  if(!Number.isInteger(n)||n<1)return unknown('movement_week_unresolved');
  if(kind!=='manual_trade'&&kind!=='free_agency')return unknown('ownership_correction_unresolved');
  const teamOps=ops.filter(o=>norm(o.franchise)===team);
  if(teamOps.length!==1)return unknown('movement_chain_conflict');
  const op=teamOps[0],adds=op.add.map(formId).filter(x=>x===id).length,removes=op.remove.map(formId).filter(x=>x===id).length;
  if(!adds&&!removes)continue; // a different exact competitive form
  if(adds+removes!==1)return unknown('movement_chain_conflict');
  const movementId=typeof row.id==='string'?row.id.trim():'';
  if(!movementId||ids.has(movementId)||weeks.has(n))return unknown('movement_order_unresolved');
  ids.add(movementId);weeks.add(n);
  const applied=timestamp(meta.appliedAt||meta.effectiveAt);
  const beforeManual=n===w&&meta.appliedManually===true&&Number.isFinite(applied)&&Number.isFinite(upload)&&upload<applied;
  if(n===w&&meta.appliedManually===true&&!beforeManual)return unknown('manual_movement_timing_unresolved');
  events.push({id:movementId,week:n,add:adds===1,afterBattle:n>w||beforeManual});
 }
 // Reconcile the full exact-form chain backwards from today's snapshot.
 // This also catches impossible repeated acquisitions/departures before the
 // requested week that the ordinary per-week projection need not reverse.
 events.sort((a,b)=>b.week-a.week);
 let present=currentSlots.has(id),atBattle=present;
 for(const event of events){
  if(event.add!==present)return unknown('movement_chain_conflict');
  present=!present;
  if(event.afterBattle)atBattle=present;
 }
 if(!atBattle)return unknown('movement_chain_conflict');
 const latest=events.find(e=>!e.afterBattle);
 if(latest&&!latest.add)return unknown('movement_chain_conflict');
 const origin=latest?['movement',latest.id]:['initial'];
 // Do not put account identifiers, replay URLs or private selections in this key.
 return {status:'derived',episodeId:JSON.stringify([leagueId,seasonId,franchiseId,id,...origin]),formId:id,franchiseId,
   startWeek:latest?.week??null,basis:latest?'dated_acquisition':'reconstructed_initial_roster'};
}

export function projectReplayFacts(replayRows,aliasRows=[],{scouting=false,rosterHints=new Map(),rosterForWeek=null,includeIdentityMap=false,battleObserved=false,allowObservedTiming=false,episodeFor=null}={}){
 const map=resolvedAliases(aliasRows),output=new Map(),seen=new Set();
 let attributed=0,skipped=0,partialRows=0,unresolvedRosterForms=0,observedTimingRecoveries=0;const history=[],scoutingGames=[],observations=new Map(),identityMap={},unresolvedDetails=[];
 for(const raw of replayRows||[]){
  const id=String(raw.replayId||raw.replay_id||'');
  if(!id||id.startsWith('__')||seen.has(id))continue;
  seen.add(id);
  const r=parse(raw.replayData??raw.replay_data);
  const p1=map.get(showdown(r?.players?.p1)),p2=map.get(showdown(r?.players?.p2));
  if(!r?.mons||typeof r.mons!=='object'||!p1||!p2||p1.franchiseId===p2.franchiseId){skipped++;continue;}
  attributed++;
  const game=scouting&&/^[a-z0-9-]{5,180}$/i.test(id)?{id,week:String(r.week??'Unassigned').slice(0,80),teams:[p1.franchiseName,p2.franchiseName],franchiseIds:[p1.franchiseId,p2.franchiseId],winner:showdown(r.winner)===showdown(r.players.p1)?p1.franchiseName:showdown(r.winner)===showdown(r.players.p2)?p2.franchiseName:null}:null;
  if(game)history.push(game);
  const scout=game&&scoutingGames.length<300?{...game,lineups:[]}:null;
  if(scout)scoutingGames.push(scout);
  const prepResolvers={};
  for(const [side,franchise] of [['p1',p1],['p2',p2]]){
   const mons=Object.values(r.mons).filter(m=>m&&m.side===side&&typeof m.species==='string'&&formId(m.species));
   const specials=new Map(),ambiguous=new Set(),labels=new Map();
   for(const m of mons){
     const key=formId(m.species),base=permanentBase(key);
     if(base){labels.set(key,m.species);if(specials.has(base)&&specials.get(base)!==key)ambiguous.add(base);else specials.set(base,key);}
   }
   for(const [base,hint] of rosterHints.get(norm(franchise.franchiseName))||[]){if(!specials.has(base)&&!ambiguous.has(base)){specials.set(base,hint.id);labels.set(hint.id,hint.label);}}
   for(const base of ambiguous)specials.delete(base);
   const brought=r?.teamRoster?.[side];
   const roster=battleObserved?null:rosterForWeek?.(r.week,r),strict=!!roster;
   const other=side==='p1'?'p2':'p1';
   const opponentIds=new Set([...Object.values(r.mons).filter(m=>m?.side===other).map(m=>formId(m.species)),...(Array.isArray(r.teamRoster?.[other])?r.teamRoster[other].map(x=>formId(typeof x==='string'?x:x?.species||x?.name)):[])].filter(Boolean));
   const mapped=strict?resolveRosterForms(roster,franchise.franchiseName,mons,brought,{allowObservedTiming,opponentIds}):null;
   const mappedLabels=new Map([...(mapped?.values()||[])].filter(Boolean).map(x=>[x.id,x.label]));
   const timingIds=new Set([...(mapped?.values()||[])].filter(x=>x?.timingUnverified).map(x=>x.id));observedTimingRecoveries+=timingIds.size;
   const actual=key=>strict?mapped.get(key)?.id||null:specials.get(key)||key;
   if(scout&&episodeFor)prepResolvers[side]=actual;
   const labelFor=(key,fallback)=>strict?mappedLabels.get(key)||roster.teams.get(norm(franchise.franchiseName))?.get(key)||fallback:labels.get(key)||fallback;
   if(strict&&includeIdentityMap){identityMap[side]=Object.fromEntries(mapped);for(const [observed,match] of mapped)if(!match){const owned=roster.teams.get(norm(franchise.franchiseName));unresolvedDetails.push({team:franchise.franchiseName,observed,candidates:[...new Set([...(owned?.keys()||[]),...(roster.timingCandidates?.get(rosterFamily(franchise.franchiseName,observed))?.keys()||[])])].filter(x=>family(x)===family(observed)),movementEvidence:[...(roster.timingDetails?.get(rosterFamily(franchise.franchiseName,observed))?.values()||[])].slice(0,8),reason:!roster.available?'Roster unavailable':roster.unknownAll&&!roster.confirmed?.has(norm(franchise.franchiseName))?'Incomplete roster history':!owned?'Franchise roster missing':roster.hardBlocked?.get(rosterFamily(franchise.franchiseName,observed))||(roster.blocked.has(rosterFamily(franchise.franchiseName,observed))?'Unverified transaction timing; replay form not uniquely supported':'No unambiguous matching roster form')});}}
   const hasBrought=Array.isArray(brought)&&brought.length>0&&brought.length<=6;
   const seenBrought=new Set(),seenSent=new Set(),seenFallback=new Set();
   const add=(key,label,stats={},games=0)=>{
     if(!key)return;
     const compound=franchise.franchiseId+'|'+key;
     let entry=output.get(compound);
     if(!entry){
       entry={franchiseId:franchise.franchiseId,franchiseName:franchise.franchiseName,
         formId:key,species:label,games:0,sentInGames:0,sentOut:0,kills:0,deaths:0,damageDealt:0,damageTaken:0,assists:0,directDamage:0,indirectDamage:0,damageSplitKnown:true};
       output.set(compound,entry);
     }
     if(timingIds.has(key))entry.rosterTimingUnverified=true;
     entry.games+=games;entry.sentOut+=integer(stats.sentOut);if(stats.sentInGames)entry.sentInGames+=1;
     for(const col of ['kills','deaths','damageDealt','damageTaken','assists'])
       entry[col]+=integer(stats[col]);
     entry.directDamage+=integer(stats.directDamage);entry.indirectDamage+=integer(stats.indirectDamage);
     if(stats.damageSplitKnown===false)entry.damageSplitKnown=false;
   };
   if(hasBrought){
     for(const item of brought){
       const name=typeof item==='string'?item:item?.species||item?.name;
       if(typeof name!=='string'||!name.trim())continue;
       const key=actual(formId(name));
       if(!key){unresolvedRosterForms++;continue;}
       if(seenBrought.has(key))continue;
       seenBrought.add(key);
       const observed=mons.find(m=>formId(m.species)===key);
       add(key,labelFor(key,observed?.species||name),{},1);
     }
   }else partialRows++;
   const gameMoves=new Map();
   for(const m of mons){
     const key=actual(formId(m.species));
     if(!key){unresolvedRosterForms++;continue;}
     if(scouting){const k=franchise.franchiseId+'|'+key,perGame=gameMoves.get(k)||new Map();for(const [name,uses] of Object.entries(m.moves||{}).slice(0,150)){if(typeof name!=='string'||name.length>100||!name.trim()||integer(uses)===0)continue;const mid=showdown(name),prior=perGame.get(mid)||{name,uses:0};prior.uses+=integer(uses);perGame.set(mid,prior);}gameMoves.set(k,perGame);}
     // Match original Stats damage semantics. Legacy parser versions assigned
     // all damage to direct; current versions explicitly record both classes.
     const legacy=Number(r.parserVersion||0)<3;
     const known=legacy||(m.directDamage!=null&&m.indirectDamage!=null&&Number.isFinite(Number(m.directDamage))&&Number(m.directDamage)>=0&&Number.isFinite(Number(m.indirectDamage))&&Number(m.indirectDamage)>=0);
     const direct=legacy?integer(m.damageDealt):integer(m.directDamage),indirect=legacy?0:integer(m.indirectDamage);
     const sent=m.sentOut!=null?integer(m.sentOut):integer(m.switches)+integer(m.leads);
     const stat={sentOut:sent,sentInGames:sent>0&&!seenSent.has(key),kills:m.kills,deaths:m.deaths,damageDealt:known?direct+indirect:m.damageDealt,
       directDamage:direct,indirectDamage:indirect,damageSplitKnown:known,
       damageTaken:m.damageTaken,assists:Array.isArray(m.assistLog)?m.assistLog.length:m.assists};
     // Without a submitted roster, rely only on documented parser appearance.
     if(sent>0)seenSent.add(key);
     const games=hasBrought||seenFallback.has(key)?0:Math.min(1,integer(m.appearances));if(games)seenFallback.add(key);
     add(key,labelFor(key,m.species),stat,games);
   }
   if(scout){
     const formKeys=new Set([...seenBrought,...seenSent]);
     const records=[],previewComplete=hasBrought&&brought.length===6&&seenBrought.size===6&&[...seenSent].every(key=>seenBrought.has(key));
     for(const key of formKeys){
       const matching=mons.filter(m=>actual(formId(m.species))===key);
       const perGame=gameMoves.get(franchise.franchiseId+'|'+key);
       const entered=seenSent.has(key);
       const moves=entered&&matching.length&&(perGame?.size||0)<=80&&matching.every(m=>m.moves&&typeof m.moves==='object'&&!Array.isArray(m.moves))?[...(perGame?.values()||[])].slice(0,80):null;
       const items=entered&&matching.length&&matching.every(m=>m.confirmedItems&&typeof m.confirmedItems==='object'&&!Array.isArray(m.confirmedItems))?[...new Set(matching.flatMap(m=>Object.keys(m.confirmedItems)).filter(n=>n&&n.length<=100))].slice(0,30):null;
       const abilities=entered&&Array.isArray(r.abilityEvidence?.events)&&r.abilityEvidence.limited===false?[...new Set(r.abilityEvidence.events.filter(e=>e?.side===side&&actual(formId(e.pokemon))===key&&['revealed','activated','effect','changed'].includes(e.kind)).map(e=>e.ability).filter(n=>typeof n==='string'&&n&&n.length<=100))].slice(0,30):null;
       const ownership=episodeFor?(timingIds.has(key)?{status:'unknown',episodeId:null,reason:'roster_timing_unverified'}:episodeFor(franchise,key,r.week)):null;
       records.push({formId:key,species:labelFor(key,matching[0]?.species||key),brought:seenBrought.has(key)?true:null,entered,moves,items,abilities,...(episodeFor?{ownership}: {})});
     }
     // The parser marks first send-outs explicitly. Never infer a lead from
     // team-preview order, switch totals, or the first available record.
     let leads=null;
     if(episodeFor){
       const opening=mons.filter(m=>Number.isInteger(m.leads)&&m.leads>0);
       const ids=opening.map(m=>actual(formId(m.species)));
       if(opening.length&&ids.every(id=>id&&!timingIds.has(id))&&new Set(ids).size===ids.length&&opening.every(m=>m.leads===1)){
         leads=opening.map((m,i)=>({formId:ids[i],species:labelFor(ids[i],m.species)}));
       }
     }
     scout.lineups.push({franchiseId:franchise.franchiseId,previewComplete,records,...(episodeFor?{leads}:{})});
   }
   if(scouting)for(const [k,moves] of gameMoves){const total=observations.get(k)||new Map();for(const [id,m] of moves){const v=total.get(id)||{name:m.name,uses:0,games:0};v.uses+=m.uses;v.games++;total.set(id,v);}observations.set(k,total);}
  }
  if(scout&&episodeFor){
   const teams={p1:p1.franchiseName,p2:p2.franchiseName};
   const records=scout.lineups.flatMap(l=>l.records.map(record=>({...record,franchiseName:l.franchiseId===p1.franchiseId?teams.p1:teams.p2})));
   const resolve=(side,species)=>{if(!prepResolvers[side]||!species)return null;const id=prepResolvers[side](formId(species));return records.find(record=>record.franchiseName===teams[side]&&record.formId===id)||null;};
   const utility=projectPrepUtility(r,records,teams,resolve);
   for(const lineup of scout.lineups){const team=lineup.franchiseId===p1.franchiseId?teams.p1:teams.p2;lineup.utility=utility.find(x=>x.team===team)?.metrics;for(const record of lineup.records){record.utility=records.find(x=>x.franchiseName===team&&x.formId===record.formId)?.utility||null;}}
  }
 }
 const entries=[...output.values()].map(row=>({...row,
   ...(scouting?{observedMoves:[...(observations.get(row.franchiseId+'|'+row.formId)?.values()||[])].sort((a,b)=>b.games-a.games||b.uses-a.uses).slice(0,80)}:{}),
   kdRatio:row.deaths===0?null:Math.round(row.kills/row.deaths*100)/100
 })).sort((a,b)=>b.games-a.games||b.kills-a.kills||a.franchiseName.localeCompare(b.franchiseName)||a.formId.localeCompare(b.formId));
 return {status:seen.size===0?'no_replays':skipped||partialRows||unresolvedRosterForms?'partial':'projected',
   replaysInspected:seen.size,replaysAttributed:attributed,unattributedReplays:skipped,partialSideRosters:partialRows,unresolvedRosterForms,observedTimingRecoveries,...(includeIdentityMap?{identityMap,unresolvedDetails}:{}),
   pokemon:entries.slice(0,2500),truncated:entries.length>2500,...(scouting?{history:history.slice(0,1500),scoutingGames,scoutingLimited:history.length>scoutingGames.length}:{}),
   evidence:'processed_replay_facts',note:'Derived from imported processed replay records and D1 season-scoped aliases. Missing identities and unsupported records are excluded.'};
}
// The existing league membership gate runs first. Only an active coach in
// this exact season, or a site admin with league access, may read Prep facts.
export function canReadPrepFacts(access,seasonId,admin=false){
 return access?.status===200&&!!seasonId&&(admin===true||(
   access.body?.league?.membershipStatus==='active'&&!!access.body?.activeFranchise?.franchiseId&&
   (access.body?.seasons||[]).some(s=>s.seasonId===seasonId&&s.seasonStatus==='active'&&s.myParticipationStatus==='participating')
 ));
}
export async function loadPilotReplayFacts(db,userId,email,leagueId,{detail=false,diagnostics=false,scouting=false,prepIdentity=false}={}){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const row=await db.prepare(`SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons
   WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1`).bind(leagueId).first();
 const league={leagueId,leagueName:access.body.league.leagueName};
 if(!row)return {status:200,body:{league,readOnly:true,status:'no_active_season',
   season:null,pokemon:[],source:'cloudflare-d1-staging'}};
 const needsAdmin=(detail&&diagnostics===true)||prepIdentity===true,admin=needsAdmin&&(await siteAdminFor(db,userId)).isSiteAdmin===true;
 if(prepIdentity&&!canReadPrepFacts(access,row.seasonId,admin))return {status:403,body:{error:'Participating coach required'}};
 const showDiagnostics=detail&&diagnostics===true&&admin;
 const raw=await readSeasonReplayInputs(db,leagueId,row.seasonId,{coachNames:detail});
 // Current-season stats follow the canonical store. Legacy-only rows must be
 // reconciled by Site Admin before contributing; they cannot resurrect deletions.
 const canonical=raw.rows.filter(r=>r.source==='league_replays');
 const rows=fixtureStatRows(canonical,raw.aliases,row.seasonData);
 const movements=(await db.prepare('SELECT id,transaction_type AS transactionType,operations,metadata,created_at AS createdAt FROM admin_roster_transactions WHERE league_id=? AND season_id=? ORDER BY created_at DESC,id DESC LIMIT 1001').bind(leagueId,row.seasonId).all()).results||[];
 const rosterCache=new Map();const rosterForWeek=week=>{const key=String(week??'');if(!rosterCache.has(key))rosterCache.set(key,rosterAtWeek(row.seasonData,movements,week,{historyComplete:movements.length<=1000,weeklyEligibility:true}));return rosterCache.get(key);};
 // Only canonical, uniquely fixture-matched rows reach this projection.
 const project=(r,a,o={})=>projectReplayFacts(r,a,{...o,rosterForWeek,allowObservedTiming:true});
 // Opt-in Prep prototype. Do not use upload-after-movement as proof of
 // when a battle was played. Unknown episodes retain their historical evidence.
 const episodeCache=new Map(),prepRosterCache=new Map();
 const prepData=prepIdentity&&scouting?readSeasonSnapshot(row.seasonData):null;
 const episode=(franchise,exactForm,week,current=false)=>{
  const key=JSON.stringify([franchise.franchiseId,exactForm,week,current]);
  if(!episodeCache.has(key)){
   const w=current?Number.MAX_SAFE_INTEGER:weekNumber(week);
   if(!prepRosterCache.has(w))prepRosterCache.set(w,rosterAtWeek(prepData,movements,w,{historyComplete:movements.length<=1000}));
   episodeCache.set(key,prepOwnershipEpisode(row.seasonData,movements,{leagueId,seasonId:row.seasonId,franchiseId:franchise.franchiseId,franchiseName:franchise.franchiseName,exactForm,week,current,historyComplete:movements.length<=1000,reconstruction:{data:prepData,roster:prepRosterCache.get(w)}}));
  }
  return episodeCache.get(key);
 };
 const facts=project(rows,raw.aliases,{scouting,...(prepIdentity&&scouting?{episodeFor:episode}:{})});
 let prepOwnership=null;
 if(prepIdentity&&scouting){
  const roster=projectRosters(readSeasonSnapshot(row.seasonData));
  const directory=(await db.prepare("SELECT id AS franchiseId,name AS franchiseName FROM franchises WHERE league_id=? AND status='active' ORDER BY id LIMIT 501").bind(leagueId).all()).results||[];
  const byName=new Map(),duplicates=new Set();
  for(const f of directory){const key=norm(f.franchiseName);if(byName.has(key))duplicates.add(key);else byName.set(key,f);}
  const current=[];
  for(const team of roster.teams||[]){const key=norm(team.franchiseName),f=byName.get(key);if(!f||duplicates.has(key))continue;
    for(const mon of team.pokemon||[]){const form=formId(mon.name);current.push({franchiseId:f.franchiseId,formId:form,ownership:directory.length>500?{status:'unknown',episodeId:null,reason:'franchise_directory_incomplete'}:episode(f,form,null,true)});}
  }
  prepOwnership={version:1,current,partial:directory.length>500||roster.status!=='published'||movements.length>1000};
 }
 return {status:200,body:{league,readOnly:true,season:{id:row.seasonId,name:row.seasonName},
   ...facts,...(prepOwnership?{prepOwnership}:{}),...(detail?{detail:publicStatsDetail(buildStatsDetail(rows,raw.aliases,project,resolvedAliases,formId),showDiagnostics),diagnosticsAvailable:showDiagnostics}:{}),excludedNonFixtureReplays:canonical.length-rows.length,excludedLegacyOnlyReplays:raw.rows.length-canonical.length,partialImport:raw.partial||raw.rows.length!==canonical.length,source:'cloudflare-d1-staging'}};
}
export async function handlePilotReplayFacts(request,env,ctx,getSession){
 if(request.method!=='GET')return resp(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return resp(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return resp(503,{error:'Replay facts unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/replay-facts\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return resp(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return resp(503,{error:'Session verification unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return resp(401,{error:'Sign in to the pilot first'});
 if (!(await authorizedPilotAccount(env,user)))return resp(403,{error:'Outside pilot'});
 try{
   const result=await loadPilotReplayFacts(env.AUTH_DB,user.id,user.email,match[1],{scouting:new URL(request.url).searchParams.get('scouting')==='1',detail:new URL(request.url).searchParams.get('detail')==='1',diagnostics:new URL(request.url).searchParams.get('diagnostics')==='1',prepIdentity:new URL(request.url).searchParams.get('prepIdentity')==='1'});
   return resp(result.status,result.body);
 }catch(e){console.warn('[Lamina replay facts] Request failed:',e?.message||'unknown');
   return resp(503,{error:'Replay facts unavailable'});}
}
