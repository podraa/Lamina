import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
import {cataloguePokemonId} from './lamina-form-identity.mjs';
/** Manual commissioner roster transactions, not automated trade negotiation.
 * All removals/additions are planned together against one published snapshot.
 * Existing roster metadata is preserved; FA acquisitions use published cost.
 */
import {loadPilotLeague} from './lamina-league.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {readSeasonSnapshot,projectRosters,reconcileOwnership,ownershipKey} from './lamina-ownership.mjs';
import {normalizeTradeRules,validateRosterProposal} from './lamina-rules.mjs';
import {tradeTiming,pendingMovements,orderedMovements} from './lamina-trade-timing.mjs';
import {formId,rosterAtWeek} from './lamina-replay-facts.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const changed=r=>Number(r?.meta?.changes??r?.changes??0);
const name=x=>typeof x==='string'?x:x?.name;
const key=x=>ownershipKey(name(x));
const norm=x=>String(x??'').trim().toLowerCase();
// The optional cap exception is internal only; request payloads cannot set it.
export function planRosterTransaction(snapshot,directory,rules,payload,{historicalInverse=false}={}){
 const data=structuredClone(readSeasonSnapshot(snapshot));
 const reconciled=reconcileOwnership(data,directory);
 if(reconciled.status!=='reconciled'||reconciled.freeAgency.status!=='published'||!rules)throw Error('Published ownership, Free Agency and rules must be reconciled first');
 const kind=payload?.kind,ops=payload?.operations;
 if(!['correction','free_agency','manual_trade'].includes(kind)||!Array.isArray(ops)||ops.length!==(kind==='manual_trade'?2:1))throw Error('Invalid transaction type or franchise count');
 const reason=typeof payload.reason==='string'?payload.reason.trim():'';
 if(!reason||reason.length>500)throw Error('Enter a transaction reason (maximum 500 characters)');
 const raw=data.settings.rosters,owners=new Map(),pool=new Map(reconciled.freeAgency.pokemon.map(m=>[key(m),m]));
 for(const [team,mons] of Object.entries(raw))for(const mon of mons)owners.set(key(mon),{team,mon});
 const seenTeams=new Set(),removed=new Map(),added=new Map(),operations=[];
 for(const op of ops){
   const team=directory.find(d=>d.franchiseName===op?.franchise&&d.participation==='participating');
   const matches=Object.keys(raw).filter(x=>norm(x)===norm(op?.franchise));
   if(!team||matches.length!==1||seenTeams.has(team.franchiseId))throw Error('Select distinct participating franchises with published rosters');
   seenTeams.add(team.franchiseId);
   const rosterKey=matches[0],remove=op.remove,add=op.add;
   if(!Array.isArray(remove)||!Array.isArray(add)||remove.length>80||add.length>80||!remove.length&&!add.length||[...remove,...add].some(x=>typeof x!=='string'||!x.trim()||x.length>120))throw Error('Invalid Pokémon changes');
   const record={franchise:team.franchiseName,rosterKey,remove:[],add:[]};
   for(const n of remove){
     const k=key(n),old=owners.get(k);
     if(!old||old.team!==rosterKey||removed.has(k))throw Error('Removal is not uniquely owned by '+team.franchiseName+': '+n);
     removed.set(k,old);record.remove.push(name(old.mon));
   }
   for(const n of add){
     const k=key(n);if(!k||added.has(k))throw Error('Duplicate acquisition: '+n);
     added.set(k,{rosterKey,requested:n,record});
   }
   operations.push(record);
 }
 if(kind==='manual_trade'&&(!operations.every(o=>o.remove.length)||removed.size!==added.size||[...removed.keys()].some(k=>!added.has(k))))throw Error('A manual trade must transfer every removed Pokémon between the two franchises');
 for(const [k,a] of added){
   const old=owners.get(k);
   if(old){
     if(!removed.has(k)||old.team===a.rosterKey||kind!=='manual_trade')throw Error('Pokémon already owned: '+a.requested);
     a.mon=old.mon;
   }else{
     if(kind==='manual_trade')throw Error('Manual trade cannot acquire a free Pokémon');
     const entry=pool.get(k);
     if(!entry||entry.availability!=='available'||entry.points==null)throw Error('Pokémon is not a verified priced Free Agent: '+a.requested);
     a.mon={name:entry.name,points:entry.points};
   }
   a.record.add.push(name(a.mon));
 }
 if(kind==='free_agency'&&!added.size)throw Error('Free Agency transaction requires an acquisition');
 // Preserve exact dropped roster entries for future reversal. Ensure a
 // roster-only drop has a published priced pool entry after the acquisition.
 const droppedEntries=kind==='free_agency'?[...removed.values()].map(x=>structuredClone(x.mon)):null;
 if(droppedEntries){
  const published=new Set(data.settings.freeAgency.mons.map(key));
  for(const mon of droppedEntries)if(!published.has(key(mon))){
   if(typeof mon!=='object'||mon.points==null||!Number.isFinite(Number(mon.points)))throw Error('Dropped Pokémon has no verified pool price');
   data.settings.freeAgency.mons.push({name:mon.name,points:mon.points,...(mon.isMega===true?{isMega:true}:{})});published.add(key(mon));
  }
 }
 for(const op of operations){
   raw[op.rosterKey]=raw[op.rosterKey].filter(mon=>!removed.has(key(mon)));
   for(const a of added.values())if(a.rosterKey===op.rosterKey)raw[op.rosterKey].push(a.mon);
 }
 const projected=projectRosters(data);
 for(const op of operations){
   const team=projected.teams.find(t=>t.franchiseName===op.rosterKey);
   if(team.pokemon.some(m=>m.points==null))throw Error('Unknown roster cost for '+op.franchise);
   const validation=validateRosterProposal(rules,{franchiseName:op.franchise,points:team.knownPoints,count:team.pokemonCount});
   const errors=validation.errors.filter(e=>!historicalInverse||e!=='Roster exceeds configured salary cap');
   if(errors.length)throw Error(op.franchise+': '+errors.join('; '));
 }
 if(reconcileOwnership(data,directory).status!=='reconciled')throw Error('Resulting ownership is inconsistent');
 return {data,kind,reason,operations:operations.map(({rosterKey,...op})=>op),...(droppedEntries?{droppedEntries}:{})};
}
async function context(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 if(!isLeagueAdminRole(access.body.league.role))return res(404,{error:'League management not available'});
 const season=await db.prepare("SELECT id AS seasonId,name AS seasonName,data AS seasonData FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
 if(!season)return res(409,{error:'No active season'});
 const directory=(await db.prepare("SELECT f.id AS franchiseId,f.name AS franchiseName,sm.status AS participation FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=? WHERE a.league_id=? AND a.status='active' ORDER BY f.name LIMIT 201").bind(season.seasonId,leagueId).all()).results||[];
 if(directory.length>200)return res(409,{error:'Franchise directory exceeds verification limit'});
 const ruleRow=await db.prepare("SELECT league_id,season_id,salary_cap,team_salary_caps,min_roster_size,max_roster_size,team_trade_limit,free_agency_trade_limit,updated_at FROM league_trade_rules WHERE league_id=? AND season_id=?").bind(leagueId,season.seasonId).first();
 const rules=normalizeTradeRules(ruleRow);
 return res(200,{season,directory,ruleRow,rules,league:access.body.league});
}
function fixtureWeeks(snapshot){
 return [...new Set(projectPublishedFixtures(snapshot).rounds.map(r=>Number(String(r.week).replace(/^week\s*/i,''))).filter(n=>Number.isSafeInteger(n)&&n>0&&n<=100))].sort((a,b)=>a-b);
}
function weeklyRosterView(snapshot,records,teams){
 return fixtureWeeks(snapshot).map(week=>{
  const projected=rosterAtWeek(snapshot,records,week,{historyComplete:records.length<=1000,weeklyEligibility:true});
  return {week,teams:teams.map(t=>{const key=t.franchiseName.trim().toLowerCase(),confirmed=projected.confirmed?.has(key)===true;return {name:t.franchiseName,pokemon:[...(projected.teams.get(key)?.values()||[])],confirmed,uncertain:!confirmed&&(projected.unknownAll||[...projected.blocked].some(k=>JSON.parse(k)[0]===key)),revision:snapshot.settings?.laminaWeeklyRosters?.[String(week)]?.[t.franchiseName]?.revision||null};})};
 });
}
async function saveWeeklyRoster(db,c,userId,leagueId,payload){
 const {season,directory}=c.body,snapshot=readSeasonSnapshot(season.seasonData),week=Number(payload.week);
 if(payload.confirm!==true||!fixtureWeeks(snapshot).includes(week))return res(400,{error:'Confirm a published fixture week'});
 const published=projectRosters(snapshot),team=published.teams.find(t=>t.franchiseName===payload.franchise);
 if(!team||!directory.some(d=>d.franchiseName===team.franchiseName&&d.participation==='participating'))return res(400,{error:'Select a participating franchise'});
 const pokemon=Array.isArray(payload.pokemon)?payload.pokemon.map(n=>typeof n==='string'?n.trim():''):[];
 if(!pokemon.length||pokemon.length>80||pokemon.some(n=>!n||n.length>120||!formId(n))||new Set(pokemon.map(formId)).size!==pokemon.length)return res(400,{error:'Provide a complete roster with unique Pokémon forms'});
 const previous=snapshot.settings?.laminaWeeklyRosters?.[String(week)]?.[team.franchiseName];
 if((previous?.revision||null)!==(payload.expectedRevision??null))return res(409,{error:'Weekly roster changed; refresh'});
 const records=await movementRecords(db,leagueId,season.seasonId);
 const data=structuredClone(snapshot),revision=crypto.randomUUID();
 const all=data.settings.laminaWeeklyRosters||(data.settings.laminaWeeklyRosters={});
 const weekData=all[String(week)]||(all[String(week)]={});
 // Store only the confirmed eligibility list and revision. Do not amend
 // current roster or transaction history.
 Object.defineProperty(weekData,team.franchiseName,{value:{pokemon,revision,confirmedAt:new Date().toISOString()},enumerable:true,configurable:true,writable:true});
 const check=rosterAtWeek(data,records,week,{historyComplete:records.length<=1000,weeklyEligibility:true});
 const own=team.franchiseName.trim().toLowerCase();
 if(!check.confirmed?.has(own))return res(400,{error:'Invalid weekly roster'});
 if([...check.hardBlocked].some(([k,why])=>JSON.parse(k)[0]===own&&why==='Duplicate ownership across franchises'))return res(409,{error:'A Pokémon is also on another reconstructed or confirmed roster for this week. Reconcile that roster first.'});
 const result=await db.prepare("UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))").bind(JSON.stringify(data),leagueId,season.seasonId,season.seasonData,userId).run();
 if(changed(result)!==1)return res(409,{error:'Season or access changed; refresh'});
 return res(200,{saved:true,week,franchise:team.franchiseName,revision});
}
// Admin-only picker and board DTOs. Never pass projected snapshots to public reads.
function ownershipChoices(ownership,directory){
 return {teams:ownership.rosters.teams.filter(t=>t.franchise.participation==='participating').map(t=>({name:directory.find(d=>d.franchiseId===t.franchise.franchiseId)?.franchiseName||t.franchiseName,pokemon:t.pokemon.map(m=>m.name)})),
  available:ownership.freeAgency.pokemon.filter(m=>m.availability==='available').map(m=>({name:m.name,points:m.points}))};
}
export function projectedFreeAgencyBoard(snapshot,directory,rules){
 const queue=orderedMovements(pendingMovements(snapshot));
 const reserved=[...new Map(queue.flatMap(q=>q.operations.flatMap(o=>[...o.remove,...o.add])).map(n=>[ownershipKey(n),n])).values()];
 const releaseWeeks=new Map();
 for(const q of queue){
  for(const o of q.operations)for(const n of o.remove)releaseWeeks.set(ownershipKey(n),q.week);
  for(const o of q.operations)for(const n of o.add)releaseWeeks.delete(ownershipKey(n));
 }
 const projected=validatePending(snapshot,directory,rules,queue);
 return {available:ownershipChoices(reconcileOwnership(projected,directory),directory).available.map(m=>({...m,releaseWeek:releaseWeeks.get(ownershipKey(m.name))??null})),
  reserved,throughWeek:queue.at(-1)?.week??null};
}
export async function loadRosterEditor(db,userId,email,leagueId,enabled){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,directory,rules,league}=c.body;
 const snapshot=readSeasonSnapshot(season.seasonData),queue=pendingMovements(snapshot);
 const ownership=reconcileOwnership(snapshot,directory);
 const records=await movementRecords(db,leagueId,season.seasonId);
 let projectedBoard=null,projectionError=null;
 if(rules&&ownership.status==='reconciled'&&ownership.freeAgency.status==='published'){try{projectedBoard=projectedFreeAgencyBoard(snapshot,directory,rules);}catch(e){projectionError=e.message;}}
 const draftPrices=records.some(row=>isEffectiveMovement(row)&&decodeMovement(row).kind==='free_agency')?await loadDraftPrices(db,leagueId,season.seasonId):[];
 const applied=records.filter(isEffectiveMovement).slice(0,100).map(row=>{
  const prior=decodeMovement(row);let reason=null,teams=null,availableDelta=null,restoreWarnings=[];
  try{const reversed=reverseAppliedTrade(snapshot,directory,rules,prior,records,draftPrices,{allowHistoricalCap:true,warnings:restoreWarnings});const restored=reconcileOwnership(reversed,directory);teams=restored.rosters.teams.filter(t=>t.franchise.participation==='participating').map(t=>({name:directory.find(d=>d.franchiseId===t.franchise.franchiseId)?.franchiseName||t.franchiseName,pokemon:t.pokemon.map(m=>m.name)}));if(prior.kind==='free_agency'){const affected=touched(prior.operations);availableDelta={remove:prior.operations[0].remove,add:restored.freeAgency.pokemon.filter(m=>affected.has(key(m))&&m.availability==='available').map(m=>({name:m.name,points:m.points}))};}}catch(e){reason=e.message;}
  const {rawMetadata,rawOperations,...safe}=prior;return {...safe,canReverse:!reason,blockedReason:reason,teams,availableDelta,restoreWarnings:reason?[]:restoreWarnings};
 });
 return res(200,{league:{leagueId,leagueName:league.leagueName},season:{id:season.seasonId,name:season.seasonName},
  teams:ownership.rosters.teams.filter(t=>t.franchise.participation==='participating').map(t=>({name:directory.find(d=>d.franchiseId===t.franchise.franchiseId)?.franchiseName||t.franchiseName,pokemon:t.pokemon.map(m=>m.name)})),
  freeAgencyRevision:snapshot.settings?.freeAgencyRevision||null,projectedBoard,projectionError,
  available:ownership.freeAgency.pokemon.filter(m=>m.availability==='available').map(m=>({name:m.name,points:m.points})),
  writeAvailable:!!(enabled&&rules&&ownership.status==='reconciled'&&ownership.freeAgency.status==='published'),
  applied,appliedPartial:records.filter(isEffectiveMovement).length>100,weeklyRosters:weeklyRosterView(snapshot,records,ownership.rosters.teams.filter(t=>t.franchise.participation==='participating')),
  timing:tradeTiming(snapshot),pending:orderedMovements(queue).map(q=>({...q,overdue:Date.parse(q.effectiveAt)<=Date.now()})),
  status:ownership.status,rulesConfigured:!!rules,writesEnabled:!!enabled,reconciliation:ownership.report});
}
// Validate future movements in effective order against a private copy. A
// subsequent acquisition may use a released Pokémon only after its release.
export function validatePending(snapshot,directory,rules,queue){
 let data=structuredClone(readSeasonSnapshot(snapshot));
 for(const item of orderedMovements(queue)){
  try{data=planRosterTransaction(data,directory,rules,item).data;}
  catch(e){throw Error('Queued movement for Week '+item.week+' ('+item.operations.map(o=>o.franchise).join(' / ')+'): '+e.message);}
 }
 return data;
}
// Existing queues used ID ordering. Preserve that order, append new movements
// within the chosen week, and keep an edit in its original slot if not moved.
function scheduledSlot(queue,prior,choice,newId){
 const sameWeek=prior?.effectiveAt===choice.effectiveAt;
 const queueOrder=sameWeek?prior.queueOrder:Math.max(0,...queue.map(q=>q.queueOrder??0))+1;
 return {id:prior?.id||newId,week:choice.week,effectiveAt:choice.effectiveAt,...(queueOrder===undefined?{}:{queueOrder})};
}
function beforeScheduledSlot(snapshot,directory,rules,queue,slot){
 const ordered=orderedMovements(queue.filter(q=>q.id!==slot.id).concat(slot));
 return validatePending(snapshot,directory,rules,ordered.slice(0,ordered.indexOf(slot)));
}
function selectedTiming(data,payload,now){
 const timing=tradeTiming(data,now),choice=timing?.choices.find(c=>c.weeksAhead===payload.weeksAhead);
 if(!choice)throw Error('Choose an available next or following fixture week; configure the season start date and fixture first');
 if(payload.expectedEffectiveAt!==choice.effectiveAt)throw Error('Fixture week changed; refresh before confirming');
 return {timing,choice};
}
export function projectScheduledChoices(snapshot,directory,rules,payload,now=Date.now()){
 const data=readSeasonSnapshot(snapshot),queue=pendingMovements(data),prior=payload.editTradeId?queue.find(q=>q.id===payload.editTradeId):null;
 if(payload.editTradeId&&(!prior||prior.revision!==payload.expectedRevision))throw Error('Queued trade changed or no longer exists; refresh');
 const {choice}=selectedTiming(data,payload,now);
 const slot=scheduledSlot(queue,prior,choice,'__new_projection__');
 return ownershipChoices(reconcileOwnership(beforeScheduledSlot(data,directory,rules,queue,slot),directory),directory);
}
async function loadScheduledChoices(db,userId,email,leagueId,enabled,query){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,directory,rules}=c.body;
 if(!enabled||!rules)return res(423,{error:'Roster writes unavailable'});
 if(query.get('seasonId')!==season.seasonId)return res(409,{error:'Active season changed; refresh'});
 try{
  let data=readSeasonSnapshot(season.seasonData);
  const expectedRevision=query.get('expectedRevision')||null;
  if(query.get('requeueTradeId')){
   const records=await movementRecords(db,leagueId,season.seasonId),row=records.find(r=>r.id===query.get('requeueTradeId'));
   if(!row||!isEffectiveMovement(row))throw Error('Applied movement changed or no longer exists; refresh');
   const prior=decodeMovement(row);
   if(prior.revision!==expectedRevision)throw Error('Transaction changed; refresh');
   const prices=prior.kind==='free_agency'?await loadDraftPrices(db,leagueId,season.seasonId):[];
   data=reverseAppliedTrade(data,directory,rules,prior,records,prices,{allowHistoricalCap:true,warnings:[]});
  }
  const choices=projectScheduledChoices(data,directory,rules,{weeksAhead:Number(query.get('weeksAhead')),expectedEffectiveAt:query.get('expectedEffectiveAt'),editTradeId:query.get('editTradeId'),expectedRevision});
  return res(200,{seasonId:season.seasonId,leagueId,...choices});
 }catch(e){return res(400,{error:e.message});}
}
export function prepareRosterMutation(snapshot,directory,rules,payload,now=Date.now(),newId=crypto.randomUUID()){
 const data=structuredClone(readSeasonSnapshot(snapshot)),queue=pendingMovements(data);
 const editId=payload?.editTradeId,prior=editId?queue.find(q=>q.id===editId):null;
 if(editId&&(!prior||payload.expectedRevision!==prior.revision))throw Error('Queued trade changed or no longer exists; refresh');
 if(prior&&payload.kind!==prior.kind)throw Error('Transaction type cannot change when editing');
 if(payload.kind==='correction'){
  if(editId)throw Error('Cannot edit a queued trade into a correction');
  const plan=planRosterTransaction(data,directory,rules,payload);
  const reserved=new Set(queue.flatMap(q=>q.operations.flatMap(o=>[...o.remove,...o.add])).map(ownershipKey));
  if(plan.operations.some(o=>[...o.remove,...o.add].some(n=>reserved.has(ownershipKey(n)))))throw Error('Edit or resolve the queued movement before correcting these Pokémon');
  validatePending(plan.data,directory,rules,queue);
  return {...plan,id:newId,status:'effective',previous:null};
 }
 const {timing,choice}=selectedTiming(data,payload,now);
 const slot=scheduledSlot(queue,prior,choice,newId);
 const projected=beforeScheduledSlot(data,directory,rules,queue,slot);
 const plan=planRosterTransaction(projected,directory,rules,payload);
 const item={...slot,kind:plan.kind,reason:plan.reason,operations:plan.operations,seasonStartDate:timing.seasonStartDate,revision:newId};
 const next=queue.filter(q=>q.id!==item.id).concat(item);
 if(next.length>200)throw Error('Pending movement limit reached');
 validatePending(data,directory,rules,next);
 data.settings.laminaPendingMovements=orderedMovements(next);
 return {...item,data,status:'queued',previous:prior||null};
}
// Only current-season, recorded trades and Free Agency movements can be reversed.
// No hard deletes: retain original operations and revisions for audit.
async function movementRecords(db,leagueId,seasonId){
 const rows=(await db.prepare("SELECT id,transaction_type AS transactionType,operations,metadata,reason,created_at AS createdAt FROM admin_roster_transactions WHERE league_id=? AND season_id=? ORDER BY created_at DESC,id DESC LIMIT 1001").bind(leagueId,seasonId).all()).results||[];
 if(rows.length>1000)throw Error('Movement history too large to verify safely');
 return rows;
}
function decodeMovement(row){
 const meta=JSON.parse(row.metadata||'{}'),operations=JSON.parse(row.operations);
 return {id:row.id,kind:row.transactionType==='manual_trade'?'manual_trade':meta.kind,reason:row.reason,operations,status:meta.status||'effective',revision:meta.revision||null,effectiveAt:meta.effectiveAt||null,week:meta.effectiveWeek||null,createdAt:row.createdAt,appliedAt:meta.appliedAt||null,appliedManually:meta.appliedManually===true,scheduledEffectiveAt:meta.scheduledEffectiveAt||null,scheduledEffectiveWeek:meta.scheduledEffectiveWeek??null,rawMetadata:row.metadata,rawOperations:row.operations};
}
function isEffectiveMovement(row){try{const x=decodeMovement(row);return ['manual_trade','free_agency'].includes(x.kind)&&x.status==='effective';}catch{return false;}}
const touched=ops=>new Set(ops.flatMap(o=>[...o.remove,...o.add]).map(ownershipKey));
// Draft ledger is league/season scoped, excludes reverted picks and never
// supplies a default price. A missing or conflicting price remains blocked.
async function loadDraftPrices(db,leagueId,seasonId){
 const rows=(await db.prepare("SELECT mon_name AS name,points FROM draft_picks WHERE league_id=? AND season_id=? AND reverted_at IS NULL LIMIT 3001").bind(leagueId,seasonId).all()).results||[];
 if(rows.length>3000)throw Error('Draft price history exceeds verification limit');
 return rows;
}
const validPrice=x=>x!==null&&x!==undefined&&x!==''&&typeof x!=='boolean'&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=999;
export function restoreMissingDropPrices(snapshot,prior,draftPrices=[]){
 const data=structuredClone(readSeasonSnapshot(snapshot)),recovered=[];
 if(prior.kind!=='free_agency')return {data,recovered};
 const meta=JSON.parse(prior.rawMetadata||'{}'),pool=data.settings.freeAgency?.mons;
 if(!Array.isArray(pool))throw Error('Published Free Agency pool required');
 const draft=data.settings.draft||{};
 for(const n of prior.operations[0].remove){
  const k=ownershipKey(n),existing=pool.filter(m=>key(m)===k);
  if(existing.length>1)throw Error('Duplicate Free Agency price: '+n);
  if(existing.length===1&&validPrice(existing[0]?.points))continue;
  const exact=Array.isArray(meta.droppedEntries)?meta.droppedEntries.filter(m=>key(m)===k&&validPrice(m?.points)):[];
  const ledger=draftPrices.filter(m=>key(m)===k&&validPrice(m?.points));
  const picks=Array.isArray(draft.picks)?draft.picks.filter(m=>key(m)===k&&validPrice(m?.points)):[];
  const candidates=exact.length?exact:[...ledger,...picks];
  const fallback=Array.isArray(draft.pool)?draft.pool.filter(m=>key(m)===k&&!m.costTbd&&validPrice(m?.points)):[];
  const evidence=candidates.length?candidates:fallback;
  const values=[...new Set(evidence.map(m=>Number(m.points)))];
  if(values.length!==1)throw Error(values.length?'Conflicting historical prices for '+n:'No verified historical price for '+n);
  const points=values[0],source=exact.length?'original_dropped_entry':ledger.length?'season_draft_ledger':picks.length?'season_draft_picks':'season_draft_pool';
  const entry={...(typeof existing[0]==='object'?existing[0]:{}),name:typeof existing[0]==='string'?existing[0]:existing[0]?.name||n,points};
  if(existing.length)pool[pool.indexOf(existing[0])]=entry;else pool.push(entry);
  recovered.push({name:n,points,source});
 }
 return {data,recovered};
}
export function reverseAppliedTrade(snapshot,directory,rules,prior,records,draftPrices=[],{allowHistoricalCap=false,warnings=[]}={}){
 if(!['manual_trade','free_agency'].includes(prior.kind)||prior.status!=='effective')throw Error('Only effective trades or Free Agency movements can be reversed');
 if(!Array.isArray(prior.operations)||prior.operations.length!==(prior.kind==='manual_trade'?2:1))throw Error('Invalid original movement');
 const meta=JSON.parse(prior.rawMetadata||'{}');
 if(meta.tradeCreditsApplied===true)throw Error('Trade credit history requires manual review');
 const keys=touched(prior.operations),stamp=Date.parse(prior.appliedAt||prior.createdAt);
 if(!Number.isFinite(stamp))throw Error('Original transaction date unavailable');
 for(const row of records){
  if(row.id===prior.id)continue;
  const other=decodeMovement(row);
  if(['cancelled','queued'].includes(other.status))continue;
  const time=Date.parse(other.appliedAt||other.createdAt);
  if((!Number.isFinite(time)||time>=stamp)&&[...touched(other.operations)].some(k=>keys.has(k)))throw Error('A later or same-time roster movement touches this exchange; reverse it first');
 }
 const queue=pendingMovements(readSeasonSnapshot(snapshot));
 if(queue.some(q=>[...touched(q.operations)].some(k=>keys.has(k))))throw Error('A queued movement already involves these Pokémon');
 const recovered=restoreMissingDropPrices(snapshot,prior,draftPrices);
 const reversed=planRosterTransaction(recovered.data,directory,rules,{kind:prior.kind==='manual_trade'?'manual_trade':'correction',reason:'Reverse recorded movement',operations:prior.operations.map(o=>({franchise:o.franchise,remove:o.add,add:o.remove}))},{historicalInverse:true}).data;
 if(prior.kind==='free_agency'){
  const op=prior.operations[0],pool=reversed.settings.freeAgency.mons;
  // A removed acquisition must actually return to the priced published pool.
  for(const n of op.add)if(!pool.some(m=>key(m)===ownershipKey(n)&&typeof m==='object'&&m.points!=null&&Number.isFinite(Number(m.points))))throw Error('Acquired Pokémon no longer has a verified Free Agency price: '+n);
  if(Array.isArray(meta.droppedEntries)){
   const restore=new Map(meta.droppedEntries.map(m=>[key(m),m]));
   if(restore.size!==op.remove.length||op.remove.some(n=>!restore.has(ownershipKey(n))))throw Error('Original dropped roster entries do not match recorded movement');
   const team=Object.keys(reversed.settings.rosters).find(n=>norm(n)===norm(op.franchise));
   reversed.settings.rosters[team]=reversed.settings.rosters[team].map(m=>restore.has(key(m))?structuredClone(restore.get(key(m))):m);
   const projected=projectRosters(reversed).teams.find(t=>t.franchiseName===team);
   if(projected.pokemon.some(m=>m.points==null))throw Error('Restored roster has unknown points');
   if(reconcileOwnership(reversed,directory).status!=='reconciled')throw Error('Restored ownership is inconsistent');
  }
 }
 // Evaluate final historical roster costs, after exact entries are restored.
 // Only the cap can be acknowledged, not size, unknown prices or ownership.
 for(const op of prior.operations){
  const t=projectRosters(reversed).teams.find(x=>norm(x.franchiseName)===norm(op.franchise));
  if(!t||t.pokemon.some(m=>m.points==null))throw Error('Restored roster has unknown points');
  const v=validateRosterProposal(rules,{franchiseName:op.franchise,points:t.knownPoints,count:t.pokemonCount});
  const errors=v.errors.filter(e=>e!=='Roster exceeds configured salary cap');
  if(errors.length)throw Error(op.franchise+': '+errors.join('; '));
  if(v.cap!==null&&t.knownPoints>v.cap){
   if(!allowHistoricalCap)throw Error(op.franchise+': historical roster '+t.knownPoints+' points exceeds configured cap '+v.cap+'; explicit restoration acknowledgement required');
   warnings.push({franchise:op.franchise,points:t.knownPoints,cap:v.cap,overBy:t.knownPoints-v.cap});
  }
 }
 validatePending(reversed,directory,rules,queue);
 return reversed;
}
export function planFreeAgencyBoard(snapshot,directory,rules,edits,catalogue){
 const data=structuredClone(readSeasonSnapshot(snapshot));
 if(reconcileOwnership(data,directory).status!=='reconciled'||!Array.isArray(data.settings?.freeAgency?.mons))throw Error('Reconcile published ownership first');
 if(!Array.isArray(edits)||!edits.length||edits.length>100)throw Error('Provide 1 to 100 edits');
 const pool=data.settings.freeAgency.mons,owned=new Set(projectRosters(data).teams.flatMap(t=>t.pokemon.map(key))),seen=new Set();
 const reserved=new Set(pendingMovements(data).flatMap(q=>q.operations.flatMap(o=>[...o.remove,...o.add])).map(ownershipKey));
 for(const e of edits){
  const k=key(e?.name);if(!k||seen.has(k)||owned.has(k))throw Error('Duplicate or rostered Pokémon');
  seen.add(k);const i=pool.findIndex(m=>key(m)===k);
  if(reserved.has(k))throw Error('Resolve the queued movement before editing this Pokémon');
  if(e.action!=='add'&&(i<0||!Object.hasOwn(e,'expectedPoints')||(pool[i]?.points==null?null:Number(pool[i].points))!==e.expectedPoints))throw Error('Board price changed; refresh before editing');
  if(e.action==='remove'){if(i<0)throw Error('Pokémon not on board');pool.splice(i,1);continue;}
  if(!['add','price'].includes(e.action)||!Number.isSafeInteger(e.points)||e.points<0||e.points>999)throw Error('Invalid point value or action');
  if(e.action==='price'){if(i<0)throw Error('Pokémon not on board');pool[i]={...(typeof pool[i]==='object'?pool[i]:{name:pool[i]}),points:e.points};}
  else{const mon=catalogue.get(k);if(i>=0||!mon)throw Error('Duplicate or unknown catalogue Pokémon');pool.push({name:mon.name,points:e.points});}
 }
 if(reconcileOwnership(data,directory).status!=='reconciled')throw Error('Resulting ownership is inconsistent');
 validatePending(data,directory,rules,pendingMovements(data));
 return data;
}
async function saveFreeAgencyBoard(db,c,userId,leagueId,payload){
 const {season,directory,rules}=c.body;
 if(payload.confirm!==true||!rules)return res(400,{error:'Confirm edits and configure season rules'});
 const snapshot=readSeasonSnapshot(season.seasonData);
 if((snapshot.settings.freeAgencyRevision||null)!==(payload.expectedRevision??null))return res(409,{error:'Board changed; refresh'});
 if(!Array.isArray(payload.edits)||payload.edits.length>100)return res(400,{error:'Invalid edits'});
 const catalogue=new Map();
 for(const e of payload.edits.filter(e=>e?.action==='add')){
  const id=cataloguePokemonId(e.name),canonical=key(e.name);
  const query=()=>db.prepare("SELECT p.name FROM pokemon_catalog p JOIN pokemon_catalog_meta m ON m.active_version=p.source_version AND m.singleton=1 WHERE p.pokemon_id=?");
  const row=await query().bind(id).first()||(id!==canonical?await query().bind(canonical).first():null);
  if(row&&key(row.name)===canonical)catalogue.set(canonical,row);
 }
 let data;try{data=planFreeAgencyBoard(snapshot,directory,rules,payload.edits,catalogue);}catch(e){return res(400,{error:e.message});}
 const revision=crypto.randomUUID();data.settings.freeAgencyRevision=revision;
 const update=db.prepare("UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members WHERE league_id=? AND user_id=? AND status='active' AND role IN ('owner','admin','commissioner','manager'))").bind(JSON.stringify(data),leagueId,season.seasonId,season.seasonData,leagueId,userId);
 const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'free_agency_board_edit','Free Agency board edited',?,? WHERE EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.freeAgencyRevision')=?)").bind(userId,JSON.stringify({seasonId:season.seasonId,revision,edits:payload.edits}),leagueId,leagueId,season.seasonId,revision);
 const result=await db.batch([update,audit]);
 if(changed(result[0])!==1||changed(result[1])!==1)return res(409,{error:'Board or permission changed; refresh'});
 return res(200,{saved:true,revision});
}

export async function applyRosterTransaction(db,userId,email,leagueId,payload,now=Date.now()){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,directory,rules}=c.body;
 if(payload?.seasonId!==season.seasonId)return res(409,{error:'Active season changed; refresh'});
 if(payload.action==='edit-free-agency-board')return saveFreeAgencyBoard(db,c,userId,leagueId,payload);
 if(payload.action==='confirm-week-roster')return saveWeeklyRoster(db,c,userId,leagueId,payload);
 let plan;try{
  if(payload.action==='apply-now'){
   if(payload.confirm!==true)throw Error('Confirm immediate application');
   const data=readSeasonSnapshot(season.seasonData),queue=pendingMovements(data),item=queue.find(q=>q.id===payload.transactionId);
   if(!item||item.revision!==payload.expectedRevision)throw Error('Queued movement changed or no longer exists; refresh');
   const row=(await movementRecords(db,leagueId,season.seasonId)).find(r=>r.id===item.id);
   if(!row)throw Error('Queued movement history missing');
   const prior=decodeMovement(row);
   if(prior.status!=='queued'||prior.revision!==item.revision||prior.kind!==item.kind||prior.reason!==item.reason||prior.effectiveAt!==item.effectiveAt||prior.week!==item.week||JSON.stringify(prior.operations)!==JSON.stringify(item.operations))throw Error('Queue and history disagree; refresh');
   const next=planRosterTransaction(data,directory,rules,item);
   next.data.settings.laminaPendingMovements=queue.filter(q=>q.id!==item.id);
   validatePending(next.data,directory,rules,next.data.settings.laminaPendingMovements);
   plan={...next,id:item.id,status:'effective',revision:crypto.randomUUID(),previous:prior,manualApply:true,scheduledEffectiveAt:item.effectiveAt,scheduledEffectiveWeek:item.week,effectiveAt:new Date(now).toISOString(),week:tradeTiming(data,now)?.currentWeek??null};
  }else if(payload.action==='cancel'||payload.action==='requeue'){
   if(payload.confirm!==true)throw Error('Confirm the reversal or cancellation');
   const records=await movementRecords(db,leagueId,season.seasonId),row=records.find(r=>r.id===payload.transactionId);
   if(!row)throw Error('Transaction not found in active season');
   const prior=decodeMovement(row);
   if(prior.revision!==(payload.expectedRevision??null))throw Error('Transaction changed; refresh');
   if(!['queued','effective'].includes(prior.status))throw Error('Transaction is no longer active');
   let data=structuredClone(readSeasonSnapshot(season.seasonData));
   let priceRecoveries=[],restoreWarnings=[];
   if(prior.status==='effective'){
    const draftPrices=prior.kind==='free_agency'?await loadDraftPrices(db,leagueId,season.seasonId):[];
    priceRecoveries=restoreMissingDropPrices(data,prior,draftPrices).recovered;
    data=reverseAppliedTrade(data,directory,rules,prior,records,draftPrices,{allowHistoricalCap:true,warnings:restoreWarnings});
    if(restoreWarnings.length&&JSON.stringify(payload.acknowledgedRestorationCaps)!==JSON.stringify(restoreWarnings))throw Error('Restored roster exceeds the configured cap; refresh and acknowledge the exact restoration warning');
   }
   else{
    const queued=pendingMovements(data).find(q=>q.id===prior.id);
    if(!queued||queued.revision!==prior.revision)throw Error('Queue and history disagree; refresh');
    data.settings.laminaPendingMovements=pendingMovements(data).filter(q=>q.id!==prior.id);
    validatePending(data,directory,rules,data.settings.laminaPendingMovements);
   }
   const revision=crypto.randomUUID();
   if(payload.action==='cancel'){
    plan={...prior,data,status:'cancelled',revision,previous:prior,historyMutation:true};
   }else{
    if(prior.status!=='effective'||payload.kind!==prior.kind)throw Error('Only an effective trade or Free Agency movement can be requeued');
    plan=prepareRosterMutation(data,directory,rules,payload,now,revision);
    plan.id=prior.id;plan.data.settings.laminaPendingMovements=orderedMovements(plan.data.settings.laminaPendingMovements.map(q=>q.id===revision?{...q,id:prior.id}:q));validatePending(plan.data,directory,rules,plan.data.settings.laminaPendingMovements);
    plan.previous=prior;plan.historyMutation=true;
    // A replacement must repair the over-cap historical team itself.
    for(const w of restoreWarnings)if(!plan.operations.some(o=>o.franchise===w.franchise))throw Error('Replacement must include '+w.franchise+' to restore cap compliance');
   }
   if(restoreWarnings.length)plan.restoreWarnings=restoreWarnings;
   if(priceRecoveries.length)plan.priceRecoveries=priceRecoveries;
  }else if(payload.applyNow===true){
   if(payload.confirm!==true||payload.editTradeId||!['manual_trade','free_agency'].includes(payload.kind))throw Error('Confirm a new immediate trade or Free Agency acquisition');
   const data=readSeasonSnapshot(season.seasonData),queue=pendingMovements(data);
   const next=planRosterTransaction(data,directory,rules,payload),reserved=new Set(queue.flatMap(q=>q.operations.flatMap(o=>[...o.remove,...o.add])).map(ownershipKey));
   if(next.operations.some(o=>[...o.remove,...o.add].some(n=>reserved.has(ownershipKey(n)))))throw Error('Edit or apply the existing queued movement first');
   validatePending(next.data,directory,rules,queue);
   plan={...next,id:crypto.randomUUID(),revision:crypto.randomUUID(),status:'effective',previous:null,manualApply:true,effectiveAt:new Date(now).toISOString(),week:tradeTiming(data,now)?.currentWeek??null};
  }else plan=prepareRosterMutation(season.seasonData,directory,rules,payload,now);
 }catch(e){return res(400,{error:e.message});}
 return commitMovement(db,c.body,userId,leagueId,plan);
}
async function commitMovement(db,context,userId,leagueId,plan){
 const {season,directory,ruleRow,league}=context;
 if(typeof db.batch!=='function')return res(503,{error:'Transactional writes unavailable'});
 const id=plan.id,mutation=crypto.randomUUID();plan.data.settings.rosterMutationId=mutation;
 let sql=String.raw`
 UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP
 WHERE league_id=? AND id=? AND status='active' AND data=?
 AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))
 AND EXISTS(SELECT 1 FROM league_trade_rules r WHERE r.league_id=league_seasons.league_id AND r.season_id=league_seasons.id
  AND r.salary_cap IS ? AND r.team_salary_caps=? AND r.min_roster_size=? AND r.max_roster_size IS ? AND r.team_trade_limit=? AND r.free_agency_trade_limit=? AND r.updated_at=?)
 AND (SELECT COUNT(*) FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' WHERE a.league_id=league_seasons.league_id AND a.status='active')=?
 AND NOT EXISTS(SELECT 1 FROM json_each(?) expected WHERE NOT EXISTS(
  SELECT 1 FROM franchise_assignments a JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active'
  JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active'
  LEFT JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=league_seasons.id
  WHERE a.league_id=league_seasons.league_id AND a.status='active' AND f.id=json_extract(expected.value,'$[0]') AND f.name=json_extract(expected.value,'$[1]') AND sm.status IS json_extract(expected.value,'$[2]')))`;
 const args=[JSON.stringify(plan.data),leagueId,season.seasonId,season.seasonData,userId,ruleRow.salary_cap,ruleRow.team_salary_caps,ruleRow.min_roster_size,ruleRow.max_roster_size,ruleRow.team_trade_limit,ruleRow.free_agency_trade_limit,ruleRow.updated_at,directory.length,JSON.stringify(directory.map(x=>[x.franchiseId,x.franchiseName,x.participation??null]))];
 const meta={kind:plan.kind,source:'lamina-d1',tradeCreditsApplied:false,status:plan.status,...(plan.revision?{revision:plan.revision}:{}),...(plan.effectiveAt?{effectiveAt:plan.effectiveAt,effectiveWeek:plan.week}:{}),...(plan.status==='effective'&&plan.effectiveAt?{appliedAt:new Date().toISOString()}: {})};
 if(plan.manualApply){meta.appliedManually=true;meta.appliedBy=userId;meta.appliedAt=plan.effectiveAt;if(plan.scheduledEffectiveAt){meta.scheduledEffectiveAt=plan.scheduledEffectiveAt;meta.scheduledEffectiveWeek=plan.scheduledEffectiveWeek;}}
 if(plan.status==='queued'||plan.status==='cancelled'){meta.appliedManually=null;meta.appliedBy=null;meta.scheduledEffectiveAt=null;meta.scheduledEffectiveWeek=null;meta.appliedAt=null;}
 if(plan.kind==='free_agency'&&plan.status==='effective'&&Array.isArray(plan.droppedEntries))meta.droppedEntries=plan.droppedEntries;
 if(plan.kind==='free_agency'&&plan.historyMutation)meta.droppedEntries=null;
 let audit, auditArgs;
 if(plan.previous){
  const prior=plan.previous;
  if(plan.historyMutation||plan.manualApply){
   sql+=" AND EXISTS(SELECT 1 FROM admin_roster_transactions t WHERE t.id=? AND t.league_id=league_seasons.league_id AND t.season_id=league_seasons.id AND t.metadata IS ? AND t.operations IS ?)";
   args.push(id,prior.rawMetadata,prior.rawOperations);
  }else{
   sql+=" AND EXISTS(SELECT 1 FROM admin_roster_transactions t WHERE t.id=? AND t.league_id=league_seasons.league_id AND t.season_id=league_seasons.id AND json_extract(t.metadata,'$.status')='queued' AND json_extract(t.metadata,'$.revision')=?)";
   args.push(id,prior.revision);
  }
  // Keep confirmation date, original actor and previous revisions in metadata.
  audit="UPDATE admin_roster_transactions SET operations=?,reason=?,metadata=json_patch(metadata,json(?)) WHERE id=? AND league_id=? AND season_id=? AND json_extract(metadata,'$.revision')=? AND EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.rosterMutationId')=?)";
  const previousRow=await db.prepare("SELECT metadata FROM admin_roster_transactions WHERE id=? AND league_id=? AND season_id=?").bind(id,leagueId,season.seasonId).first();
  if(!previousRow)return res(409,{error:'Queued movement history missing'});
  const old=JSON.parse(previousRow.metadata||'{}');
  if(plan.status==='queued'||plan.historyMutation||plan.manualApply){const revisions=Array.isArray(old.edits)?old.edits:[];if(revisions.length>=50)return res(409,{error:'Trade edit limit reached'});meta.edits=[...revisions,{at:new Date().toISOString(),actorId:userId,operations:prior.operations,reason:prior.reason,effectiveAt:prior.effectiveAt,effectiveWeek:prior.week,status:prior.status||'queued',appliedAt:prior.appliedAt||null,...(old.appliedManually?{appliedManually:true,appliedBy:old.appliedBy,scheduledEffectiveAt:old.scheduledEffectiveAt,scheduledEffectiveWeek:old.scheduledEffectiveWeek}:{}),...(Array.isArray(old.droppedEntries)?{droppedEntries:old.droppedEntries}:{})}];}
  if(plan.historyMutation){if(plan.restoreWarnings?.length)meta.historicalRestorations=[...(Array.isArray(old.historicalRestorations)?old.historicalRestorations:[]),{at:new Date().toISOString(),actorId:userId,action:plan.status,capWarnings:plan.restoreWarnings}];if(plan.priceRecoveries?.length)meta.priceRecoveries=[...(Array.isArray(old.priceRecoveries)?old.priceRecoveries:[]),...plan.priceRecoveries.map(x=>({...x,recoveredAt:new Date().toISOString(),actorId:userId}))];meta.appliedAt=null;if(plan.status==='cancelled'){meta.cancelledAt=new Date().toISOString();meta.cancelledBy=userId;}else{meta.requeuedAt=new Date().toISOString();meta.requeuedBy=userId;}}
  if(plan.historyMutation||plan.manualApply){
   audit="UPDATE admin_roster_transactions SET operations=?,reason=?,metadata=json_patch(COALESCE(metadata,'{}'),json(?)) WHERE id=? AND league_id=? AND season_id=? AND metadata IS ? AND operations IS ? AND EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.rosterMutationId')=?)";
   auditArgs=[JSON.stringify(plan.operations),plan.reason,JSON.stringify(meta),id,leagueId,season.seasonId,prior.rawMetadata,prior.rawOperations,leagueId,season.seasonId,mutation];
  }else auditArgs=[JSON.stringify(plan.operations),plan.reason,JSON.stringify(meta),id,leagueId,season.seasonId,prior.revision,leagueId,season.seasonId,mutation];
 }else{
  audit="INSERT INTO admin_roster_transactions(id,league_id,season_id,actor_id,league_name,season_name,reason,transaction_type,operations,metadata) SELECT ?,league_id,id,?,?,?,?,?,?,? FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.rosterMutationId')=?";
  auditArgs=[id,userId,league.leagueName,season.seasonName,plan.reason,plan.kind==='manual_trade'?'manual_trade':'roster_edit',JSON.stringify(plan.operations),JSON.stringify(meta),leagueId,season.seasonId,mutation];
 }
 const result=await db.batch([db.prepare(sql).bind(...args),db.prepare(audit).bind(...auditArgs)]);
 if(changed(result[0])!==1)return res(409,{error:'Roster, rules, role or participation changed; refresh'});
 if(changed(result[1])!==1)return res(503,{error:'Roster transaction audit not confirmed'});
 return res(200,{saved:true,transactionId:id,kind:plan.kind,status:plan.status,effectiveAt:plan.effectiveAt??null,effectiveWeek:plan.week??null});
}
// Activate from current data, not the stale snapshot recorded when queued.
// A blocked movement is retained for admin review; independent leagues continue.
export async function activateDueMovements(db,now=Date.now()){
 const seasons=(await db.prepare("SELECT id,league_id AS leagueId,data FROM league_seasons WHERE status='active' AND CASE WHEN json_valid(data) THEN json_type(data,'$.settings.laminaPendingMovements')='array' AND json_array_length(data,'$.settings.laminaPendingMovements')>0 ELSE 0 END ORDER BY id LIMIT 201").all()).results||[];
 let applied=0,blocked=0;
 for(const row of seasons.slice(0,200)){
  try{
   const queue=orderedMovements(pendingMovements(readSeasonSnapshot(row.data)));
   for(const item of queue.filter(q=>Date.parse(q.effectiveAt)<=now)){
    const actor=await db.prepare("SELECT l.id,l.email FROM league_members m JOIN legacy_auth_users l ON l.id=m.user_id WHERE m.league_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager') ORDER BY CASE WHEN m.role IN ('owner','commissioner') THEN 0 ELSE 1 END,m.user_id LIMIT 1").bind(row.leagueId).first();
    if(!actor){blocked++;break;}
    const c=await context(db,actor.id,actor.email,row.leagueId);if(c.status!==200||c.body.season.seasonId!==row.id){blocked++;break;}
    const data=readSeasonSnapshot(c.body.season.seasonData),current=pendingMovements(data).find(q=>q.id===item.id);
    if(!current||current.revision!==item.revision||Date.parse(current.effectiveAt)>now)continue;
    const rounds=data.settings.fixture?.rounds||[];
    if(data.settings.seasonStartDate!==current.seasonStartDate||!rounds.some(r=>Number(String(r.week).replace(/^week\s*/i,''))===current.week)){blocked++;break;}
    let plan;try{plan=planRosterTransaction(data,c.body.directory,c.body.rules,current);plan.data.settings.laminaPendingMovements=pendingMovements(data).filter(q=>q.id!==current.id);validatePending(plan.data,c.body.directory,c.body.rules,plan.data.settings.laminaPendingMovements);}catch{blocked++;break;}
    const result=await commitMovement(db,c.body,actor.id,row.leagueId,{...plan,...current,data:plan.data,previous:current,status:'effective'});
    if(result.status===200)applied++;else{blocked++;break;}
   }
  }catch{blocked++;}
 }
 return {applied,blocked};
}

export function rosterWritesEnabled(env){return env.LAMINA_ROSTER_WRITE_ENABLED!=='false'&&(env.LAMINA_ROSTER_WRITE_ENABLED==='true'||env.LAMINA_WRITE_PILOT_ENABLED==='true');}
export async function handleRosterWrite(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/roster-editor\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league'});
 const enabled=rosterWritesEnabled(env);
 if(request.method==='POST'&&!enabled)return reply(423,{error:'Roster writes disabled until cutover'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 if(!session?.session?.id||!session?.user?.id||!session?.user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,session.user))return reply(403,{error:'Outside pilot'});
 try{
  let r;
  if(request.method==='GET'){const query=new URL(request.url).searchParams;r=query.get('projection')==='1'?await loadScheduledChoices(env.AUTH_DB,session.user.id,session.user.email,match[1],enabled,query):await loadRosterEditor(env.AUTH_DB,session.user.id,session.user.email,match[1],enabled);}
  else{
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   const raw=await request.text();if(raw.length>24000)return reply(413,{error:'Transaction too large'});
   let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
   r=await applyRosterTransaction(env.AUTH_DB,session.user.id,session.user.email,match[1],body);
  }
  return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina roster editor]',e?.message||'unknown');return reply(503,{error:'Roster editor unavailable'});}
}
