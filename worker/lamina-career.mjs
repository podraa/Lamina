import {trophyNames,trophyNameFor} from './lamina-championship-names.mjs';
import {mergeHistoricalCareer} from './lamina-historical-career.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {readReplayIndex,decodeReplay} from './lamina-replay-index.mjs';
import {fixtureStatRows,formId,projectReplayFacts} from './lamina-replay-facts.mjs';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const key=x=>String(x??'').trim().toLowerCase(),aliasKey=x=>key(x).replace(/[^a-z0-9]/g,'');
const text=(x,max=160)=>typeof x==='string'&&x.trim()&&x.trim().length<=max?x.trim():null;
const array=x=>Array.isArray(x)?x:[];
const read=x=>{try{return typeof x==='string'?JSON.parse(x):x;}catch{return null;}};
const date=x=>typeof x==='number'&&Number.isFinite(x)?(x<1e12?x*1000:x):Date.parse(x??'');
const publicId=x=>String(x??'').replace(/-[a-z0-9]{31}pw$/i,'');
const result=(status,body)=>({status,body});
const send=r=>new Response(JSON.stringify(r.body),{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const seasonLimit=20,aliasLimit=2000,assignmentLimit=2000,pickLimit=2000;
const form=x=>{const name=text(x,120),id=name&&formId(name);return id&&/^[a-z0-9-]{1,120}$/.test(id)?{id,name}:null;};

// No present-day team is projected onto an archived season. Frozen ownership
// and franchise definitions are used for closed seasons; unlinked legacy
// records remain a gap. Alias collisions never produce a coach identity.
export function careerDirectory({assignments,franchises,aliases,seasonStart,seasonEnd}){
 const start=date(seasonStart),end=date(seasonEnd),names=new Map();
 for(const f of array(franchises)){if(text(f?.id,100)&&text(f?.name)&&!names.has(f.id))names.set(f.id,f.name);else if(f?.id)names.set(f.id,null);}
 const nameCounts=new Map();for(const name of names.values())if(name)nameCounts.set(key(name),(nameCounts.get(key(name))||0)+1);
 for(const [id,name] of names)if(name&&nameCounts.get(key(name))!==1)names.set(id,null);
 const rows=array(assignments).filter(a=>a?.participation==='participating'&&text(a.userId,100)&&names.get(a.franchiseId)&&
  (a.status==='active'||a.vacatedAt)&&
  (!Number.isFinite(start)||!Number.isFinite(date(a.vacatedAt))||date(a.vacatedAt)>start)&&
  (!Number.isFinite(end)||!Number.isFinite(date(a.assignedAt))||date(a.assignedAt)<=end));
 const users=new Map(),keys=new Map();
 for(const a of rows){if(!users.has(a.userId))users.set(a.userId,new Set());users.get(a.userId).add(a.franchiseId);}
 for(const a of array(aliases)){if(!a||Number.isFinite(end)&&Number.isFinite(date(a.createdAt))&&date(a.createdAt)>end)continue;const k=aliasKey(a.showdownUsername);if(!k||!text(a.userId,100))continue;if(!keys.has(k))keys.set(k,new Set());keys.get(k).add(a.userId);}
 const resolved=new Map(),fixtureAliases=[],unresolvedUsers=new Set();
 for(const [k,ids] of keys){if(ids.size!==1){for(const id of ids)unresolvedUsers.add(id);continue;}const userId=[...ids][0],teams=users.get(userId);if(teams?.size!==1){if(teams)unresolvedUsers.add(userId);continue;}
  const franchiseId=[...teams][0],franchiseName=names.get(franchiseId);if(!franchiseName)continue;
  resolved.set(k,{userId,franchiseId,franchiseName});fixtureAliases.push({showdownUsername:k,franchiseId,franchiseName});
 }
 return {rows,names,users,resolved,fixtureAliases,unresolvedUsers};
}
function ownerAt(directory,team,at){
 if(!Number.isFinite(at))return null;
 const ids=[...directory.names].filter(([,name])=>name&&key(name)===key(team)).map(([id])=>id);
 if(ids.length!==1)return null;
 const owners=new Set(directory.rows.filter(a=>a.franchiseId===ids[0]&&Number.isFinite(date(a.assignedAt))&&date(a.assignedAt)<=at&&
  (a.vacatedAt?Number.isFinite(date(a.vacatedAt))&&date(a.vacatedAt)>at:a.status==='active')).map(a=>a.userId));
 return owners.size===1?[...owners][0]:null;
}
function championFor(season,directory,userId){
 const summary=read(season.snapshot)?.laminaArchiveSummary,champion=text(summary?.champion);
 if(!season.frozenAt||summary?.version!==1||!Number.isInteger(summary.matchCount)||summary.matchCount<1||!champion)return null;
 return ownerAt(directory,champion,date(season.frozenAt))===userId?champion:null;
}
const n=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000?x:0;
function ownLeads(parsed,side){
 const lead=Object.values(parsed.mons||{}).filter(m=>m?.side===side&&Number.isInteger(m.leads)&&m.leads>0);
 if(lead.length!==1||lead[0].leads!==1)return null;
 return form(lead[0].species);
}
export function projectCareerSeason({season,userId,directory,replayRows,picks,partial=false}){
 const ownIds=directory.users.get(userId),teams=[...(ownIds||[])].map(id=>directory.names.get(id)).filter(Boolean);
 const drafted=[],pickNumbers=new Map();
 for(const p of array(picks))pickNumbers.set(p.pickNumber,(pickNumbers.get(p.pickNumber)||0)+1);
 // The commissioner recorded the draft, but made_by is not the pick owner.
 // Require an exact official, unreverted pick and dated franchise ownership.
 for(const p of array(picks)){
  const mon=form(p.name),ownTeam=teams.some(t=>key(t)===key(p.team)),owner=ownerAt(directory,p.team,date(p.createdAt));
  if(p.revertedAt!=null)continue;
  if(ownTeam&&(!mon||!Number.isInteger(p.pickNumber)||p.pickNumber<1||pickNumbers.get(p.pickNumber)!==1||!owner))partial=true;
  if(mon&&Number.isInteger(p.pickNumber)&&p.pickNumber>0&&pickNumbers.get(p.pickNumber)===1&&owner===userId)drafted.push(mon);
 }
 const games=[],personalCandidates=array(replayRows).filter(row=>{
  const p=decodeReplay(row.replayData);return [p?.players?.p1,p?.players?.p2].some(name=>directory.resolved.get(aliasKey(name))?.userId===userId);
 });
 let valid=[];try{if(season.snapshot)valid=fixtureStatRows(replayRows,directory.fixtureAliases,season.snapshot);else partial=true;}catch{partial=true;}
 for(const row of valid){
  const parsed=decodeReplay(row.replayData),a=directory.resolved.get(aliasKey(parsed?.players?.p1)),b=directory.resolved.get(aliasKey(parsed?.players?.p2));
  if(!a||!b||a.userId===b.userId||![a.userId,b.userId].includes(userId))continue;
  const side=a.userId===userId?'p1':'p2',self=side==='p1'?a:b,other=side==='p1'?b:a,winner=directory.resolved.get(aliasKey(parsed.winner));
  if(!winner||![self.userId,other.userId].includes(winner.userId))continue;
  // Reuse the established battle-observed replay projection, which handles
  // base/Mega normalization without inferring an unobserved evolution from
  // a present-day roster. Preview-only Pokémon do not count as used.
  const facts=projectReplayFacts([row],directory.fixtureAliases,{battleObserved:true});
  if(facts.replaysAttributed!==1)continue;
  const used=[],defeated=[];
  for(const m of facts.pokemon){
   const mon=form(m.species);if(!mon)continue;
   const id=text(m.formId,120)||mon.id;
   if(m.franchiseId===self.franchiseId&&m.sentInGames>0)used.push({id,name:m.species,kills:n(m.kills),deaths:n(m.deaths)});
   if(m.franchiseId===other.franchiseId&&m.deaths>0)defeated.push({id,name:m.species,faints:n(m.deaths)});
  }
  const turns=Number(parsed.misc?.longestBattle);
  games.push({id:publicId(row.replayId),won:winner.userId===userId,team:self.franchiseName,used,defeated,lead:ownLeads(parsed,side),turns:Number.isSafeInteger(turns)&&turns>0&&turns<10000?turns:null});
 }
 return {seasonId:season.seasonId,name:season.name,status:season.status,teams,participating:season.participation==='participating'||teams.length>0,champion:championFor(season,directory,userId),drafted,games,partial:partial||directory.unresolvedUsers.has(userId)||personalCandidates.length!==games.length};
}
function top(map){return [...map.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))[0]||null;}
function quirks(games,uniqueUsed){
 const out=[],used=new Map(),leads=new Map();
 const count=(map,m)=>{const prior=map.get(m.id)||{id:m.id,name:m.name,count:0};prior.count++;map.set(m.id,prior);};
 for(const g of games){for(const m of g.used)count(used,m);if(g.lead)count(leads,g.lead);}
 if(games.length<5)return out;
 const favourite=top(used),lead=top(leads),leadGames=games.filter(g=>g.lead).length;
 if(favourite&&favourite.count/games.length>=0.7)out.push({name:'Creature of habit',description:favourite.name+' entered '+favourite.count+' of your '+games.length+' verified battles.',pokemon:favourite.name});
 if(lead&&leadGames>=5&&lead.count/leadGames>=0.6)out.push({name:'Opening act',description:lead.name+' led '+lead.count+' of '+leadGames+' battles with verified leads.',pokemon:lead.name});
 const known=games.filter(g=>g.turns!==null);
 if(known.length>=5&&known.length>=games.length*.8){const avg=Math.round(known.reduce((sum,g)=>sum+g.turns,0)/known.length*10)/10;
  if(avg>=40)out.push({name:'Marathon enjoyer',description:'Your '+known.length+' battles with turn counts averaged '+avg+' turns.'});
  else if(avg<=20)out.push({name:'Places to be',description:'Your '+known.length+' battles with turn counts averaged '+avg+' turns.'});
 }
 if(uniqueUsed>=20)out.push({name:'Rotation enthusiast',description:'You have sent '+uniqueUsed+' different competitive forms into verified battles.'});
 return out;
}
function trophies(totals,seasons){
 const rules=[
  ['First victory','Win your first verified battle',totals.wins,1],
  ['Double digits','Win 10 verified battles',totals.wins,10],
  ['Veteran','Win 25 verified battles',totals.wins,25],
  ['Century club','Win 100 verified battles',totals.wins,100],
  ['The rotation','Use 25 different Pokémon forms',totals.used,25],
  ['Field researcher','Defeat 50 different opponent forms',totals.defeated,50],
  ['Three-season club','Play a verified battle in three seasons',totals.playedSeasons,3]
 ];
 const milestones=rules.map(([name,description,value,target])=>({name,description,value,target,earned:value>=target,kind:'milestone'}));
 const champions=seasons.filter(s=>s.champion).map(s=>({name:s.name+' champion',season:s.name,franchise:s.champion,description:s.name+' · '+s.champion,earned:true,kind:'championship',seasonId:s.seasonId,imported:!!s.importedChampion}));
 const mvps=seasons.flatMap(s=>(s.mvpAwards||[]).map(a=>({name:'Season MVP',description:s.name+' · '+a.team+(a.pokemon?' · '+a.pokemon.name:''),earned:true,kind:'mvp',seasonId:s.seasonId,imported:true})));
 return [...champions,...mvps,...milestones];
}
export function combineCareer(seasons,{partial=false,legacyCount=0}={}){
 const idCounts=new Map();
 for(const s of seasons)for(const g of s.games)idCounts.set(g.id,(idCounts.get(g.id)||0)+1);
 const dex=new Map(),games=[],history=[];
 const fields=['drafted','rostered','used','defeated','kills','deaths','opponentFaints'];
 const zeros=()=>Object.fromEntries(fields.map(k=>[k,0]));
 const record=(m,season,counts)=>{
  const old=dex.get(m.id)||{formId:m.id,name:m.name,...zeros(),seasons:new Set(),bySeason:new Map()};
  old.seasons.add(season.name);const entry=old.bySeason.get(season.seasonId)||{seasonId:season.seasonId,name:season.name,...zeros()};
  for(const k of fields){const value=counts[k]||0;old[k]+=value;entry[k]+=value;}
  old.bySeason.set(season.seasonId,entry);dex.set(m.id,old);
 };
 for(const s of seasons){
  const valid=s.games.filter(g=>idCounts.get(g.id)===1),wins=valid.filter(g=>g.won).length;
  const dup=valid.length!==s.games.length;partial||=s.partial||dup;
  for(const m of s.drafted)record(m,s,{drafted:1});
  for(const m of s.rostered||[])record(m,s,{rostered:1});
  for(const g of valid){
   games.push(g);
   for(const m of g.used)record(m,s,{used:1,kills:m.kills,deaths:m.deaths});
   for(const m of g.defeated)record(m,s,{defeated:1,opponentFaints:m.faints});
  }
  history.push({seasonId:s.seasonId,name:s.name,status:s.status,teams:s.teams,participating:s.participating,games:valid.length,archivedBattleCount:valid.filter(g=>g.archived).length,wins,losses:valid.length-wins,draftPicks:s.drafted.length,champion:s.champion,importedChampion:!!s.importedChampion,importedDraftPicks:s.importedDraftPicks||0,rosterEntries:(s.rostered||[]).length,mvpAwards:s.mvpAwards||[],importedHistory:!!s.importedHistory,partial:s.partial||dup});
 }
 const pokemon=[...dex.values()].map(r=>({...r,seasons:[...r.seasons],bySeason:[...r.bySeason.values()]})).sort((a,b)=>b.used-a.used||b.drafted-a.drafted||b.defeated-a.defeated||a.name.localeCompare(b.name));
 const wins=games.filter(g=>g.won).length;
 const totals={games:games.length,wins,losses:games.length-wins,winRate:games.length?wins/games.length*100:null,playedSeasons:history.filter(s=>s.games>0).length,championships:history.filter(s=>s.champion).length,mvpAwards:history.reduce((n,s)=>n+s.mvpAwards.length,0),
  drafted:pokemon.filter(p=>p.drafted>0).length,rostered:pokemon.filter(p=>p.rostered>0).length,used:pokemon.filter(p=>p.used>0).length,defeated:pokemon.filter(p=>p.defeated>0).length,discovered:pokemon.length};
 return {totals,pokemon,history,quirks:quirks(games,totals.used),trophies:trophies(totals,history),partial:partial||legacyCount>0,legacyCount};
}
// Imported historical records supplement missing official evidence only. A
// native draft or frozen title always wins, even if imported before it existed.
export function mergeImportedCareer(projections,imports,userId){
 let linkedLegacy=0;
 for(const row of imports){
  const all=read(row.records);
  if(!Array.isArray(all)||all.length>800)continue;
  const own=all.filter(x=>x&&x.userId===userId);if(!own.length)continue;
  const native=row.ref.startsWith('season:'),id=native?row.ref.slice(7):row.ref;
  const draft=own.filter(x=>x.type==='draft'&&!row.officialDraft&&x.pokemon?.id&&x.pokemon?.name);
  const roster=own.filter(x=>x.type==='roster'&&x.pokemon?.id&&x.pokemon?.name);
  const champion=own.find(x=>x.type==='champion'&&!row.officialChampion);
  const mvpAwards=own.filter(x=>x.type==='mvp').map(x=>({team:x.team,pokemon:x.pokemon||null}));
  if(!draft.length&&!roster.length&&!champion&&!mvpAwards.length)continue;
  let s=projections.find(x=>x.seasonId===id);
  if(!s){s={seasonId:id,name:row.name,status:'archived',teams:[],participating:true,champion:null,drafted:[],games:[],partial:true};projections.push(s);}
  s.importedHistory=true;s.participating=true;
  s.teams=[...new Set([...s.teams,...own.map(x=>x.team).filter(Boolean)])];
  const ids=new Set(s.drafted.map(m=>m.id));for(const x of draft){if(ids.has(x.pokemon.id))continue;ids.add(x.pokemon.id);s.drafted.push(x.pokemon);s.importedDraftPicks=(s.importedDraftPicks||0)+1;}
  s.rostered=s.rostered||[];const rosterIds=new Set(s.rostered.map(m=>m.id));for(const x of roster){if(rosterIds.has(x.pokemon.id))continue;rosterIds.add(x.pokemon.id);s.rostered.push(x.pokemon);}
  if(champion&&!s.champion){s.champion=champion.team;s.importedChampion=true;}
  s.mvpAwards=mvpAwards;
  if(!native&&row.ref.startsWith('legacy:'))linkedLegacy++;
 }
 return linkedLegacy;
}
export async function importedHistory(db,leagueId,userId){
 // Old deployments keep the original career view until the migration is applied.
 const available=await db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='lamina_career_history_imports'").bind().first();
 if(!available)return [];
 const list=(await db.prepare(`SELECT h.season_ref AS ref,COALESCE(s.name,l.name,h.season_name) AS name,h.records,
  EXISTS(SELECT 1 FROM draft_picks p WHERE p.league_id=h.league_id AND p.season_id=s.id AND p.reverted_at IS NULL) AS officialDraft,
  COALESCE(json_extract(f.season_state,'$.laminaArchiveSummary.champion'),'') AS officialChampion
  FROM lamina_career_history_imports h
  LEFT JOIN league_seasons s ON h.season_ref='season:'||s.id AND s.league_id=h.league_id
  LEFT JOIN sbl_legacy_seasons l ON h.season_ref='legacy:'||l.id AND l.league_id=h.league_id
  LEFT JOIN sbl_season_frozen_snapshots f ON f.season_id=s.id AND f.league_id=h.league_id
  WHERE h.league_id=? ${userId===null?'':"AND EXISTS(SELECT 1 FROM json_each(h.records) a WHERE json_extract(a.value,'$.userId')=?)"}
  AND ((s.id IS NOT NULL AND s.status NOT IN ('active','draft')) OR (l.id IS NOT NULL AND l.status NOT IN ('active','draft')) OR h.season_ref LIKE 'manual:%')
  ORDER BY h.updated_at DESC LIMIT 100`).bind(leagueId,...(userId===null?[]:[userId])).all()).results||[];
 // Suppress a manual/legacy duplicate when a native season of that name
 // is subsequently registered. Do not silently reattribute to a new season.
 const seasons=(await db.prepare("SELECT name,season_key AS seasonKey FROM league_seasons WHERE league_id=?").bind(leagueId).all()).results||[];
 const legacy=(await db.prepare("SELECT name,season_label AS seasonKey FROM sbl_legacy_seasons WHERE league_id=?").bind(leagueId).all()).results||[];
 const norm=x=>key(x).replace(/[^a-z0-9]/g,''),nativeKeys=new Set(seasons.flatMap(s=>[norm(s.name),norm(s.seasonKey)]).filter(Boolean)),allKeys=new Set([...nativeKeys,...legacy.flatMap(s=>[norm(s.name),norm(s.seasonKey)]).filter(Boolean)]);
 return list.filter(x=>x.ref.startsWith('season:')||x.ref.startsWith('legacy:')&&!nativeKeys.has(norm(x.name))||x.ref.startsWith('manual:')&&!allKeys.has(x.ref.slice(7)));
}
// League-public honours: no replay/personal notebook data and no current-team attribution.
// Use the same frozen ownership and accepted history imports as Career.
export async function publicChampionships(db,leagueId,memberIds){
 const permitted=new Set(memberIds),out=new Map(),seen=new Set(),names=await trophyNames(db,leagueId);
 function add(userId,seasonRef,name,team,imported){if(!permitted.has(userId)||!text(name)||!text(team)||seen.has(seasonRef))return;seen.add(seasonRef);const list=out.get(userId)||[];const trophyName=trophyNameFor(names,name);list.push({season:name,franchise:team,imported,...(trophyName?{trophyName}:{})});out.set(userId,list);}
 try{
  const rows=(await db.prepare(`SELECT s.id AS seasonId,s.name,s.created_at AS seasonStart,f.frozen_at AS frozenAt,f.season_state AS snapshot,f.franchise_definitions AS franchises,f.ownership_assignments AS assignments
   FROM league_seasons s JOIN sbl_season_frozen_snapshots f ON f.season_id=s.id AND f.league_id=s.league_id
   WHERE s.league_id=? AND s.status NOT IN ('active','draft') ORDER BY f.frozen_at DESC LIMIT 100`).bind(leagueId).all()).results||[];
  for(const row of rows){
   const a=read(row.assignments),f=read(row.franchises);if(!Array.isArray(a)||!Array.isArray(f)||a.length>assignmentLimit||f.length>assignmentLimit)continue;
   const directory=careerDirectory({assignments:a,franchises:f,aliases:[],seasonStart:row.seasonStart,seasonEnd:row.frozenAt});
   const summary=read(row.snapshot)?.laminaArchiveSummary,userId=ownerAt(directory,summary?.champion,date(row.frozenAt));
   if(userId&&championFor(row,directory,userId))add(userId,'season:'+row.seasonId,row.name,summary.champion,false);
  }
 }catch(e){if(!/no such table: sbl_season_frozen_snapshots/i.test(String(e?.message)))throw e;}
 try{
  for(const row of await importedHistory(db,leagueId,null)){
   if(row.officialChampion)continue;const records=read(row.records);
   if(!Array.isArray(records)||records.length>800)continue;const champions=records.filter(x=>x?.type==='champion');
   if(champions.length===1)add(champions[0].userId,row.ref,row.name,champions[0].team,true);
  }
 }catch(e){if(!/no such table: (lamina_career_history_imports|sbl_legacy_seasons|sbl_season_frozen_snapshots)/i.test(String(e?.message)))throw e;}
 return out;
}
export async function loadCareer(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);if(access.status!==200)return access;
 const [seasonResult,aliasResult,legacyResult]=await db.batch([
  db.prepare(`SELECT s.id AS seasonId,s.name,s.status,s.created_at AS seasonStart,s.data AS currentSnapshot,sm.status AS participation,
   fs.frozen_at AS frozenAt,fs.season_state AS frozenSnapshot,fs.franchise_definitions AS frozenFranchises,fs.ownership_assignments AS frozenAssignments
   FROM league_seasons s LEFT JOIN league_season_memberships sm ON sm.league_id=s.league_id AND sm.season_id=s.id AND sm.user_id=?
   LEFT JOIN sbl_season_frozen_snapshots fs ON fs.season_id=s.id AND fs.league_id=s.league_id
   WHERE s.league_id=? AND s.status<>'draft' AND (sm.status='participating' OR EXISTS(SELECT 1 FROM json_each(fs.ownership_assignments) a WHERE json_extract(a.value,'$.userId')=? AND json_extract(a.value,'$.participation')='participating'))
   ORDER BY CASE WHEN s.status='active' THEN 0 ELSE 1 END,s.created_at DESC,s.id DESC LIMIT ?`).bind(userId,leagueId,userId,seasonLimit+1),
  db.prepare('SELECT user_id AS userId,showdown_username AS showdownUsername,created_at AS createdAt FROM showdown_account_aliases WHERE league_id=? ORDER BY id LIMIT ?').bind(leagueId,aliasLimit+1),
  db.prepare("SELECT COUNT(*) AS n FROM sbl_legacy_seasons WHERE league_id=? AND status NOT IN ('draft','active')").bind(leagueId)
 ]);
 const seasons=seasonResult.results||[],aliases=aliasResult.results||[],legacyCount=Number(legacyResult.results?.[0]?.n)||0;
 let partial=seasons.length>seasonLimit||aliases.length>aliasLimit;
 const projections=[];
 for(const s of seasons.slice(0,seasonLimit)){
  const closed=s.status!=='active';let assignments,franchises;
  const season={...s,snapshot:closed?s.frozenSnapshot:s.currentSnapshot};
  if(closed){
   assignments=read(s.frozenAssignments);franchises=read(s.frozenFranchises);
   if(!s.frozenAt||!season.snapshot||!Array.isArray(assignments)||!Array.isArray(franchises)){projections.push({seasonId:s.seasonId,name:s.name,status:s.status,teams:[],participating:true,champion:null,drafted:[],games:[],partial:true});continue;}
  }else{
   const [a,f]=await db.batch([
    db.prepare(`SELECT a.user_id AS userId,a.franchise_id AS franchiseId,a.status,a.assigned_at AS assignedAt,a.vacated_at AS vacatedAt,sm.status AS participation
      FROM franchise_assignments a JOIN league_season_memberships sm ON sm.league_id=a.league_id AND sm.user_id=a.user_id AND sm.season_id=?
      WHERE a.league_id=? ORDER BY a.id LIMIT ?`).bind(s.seasonId,leagueId,assignmentLimit+1),
    db.prepare('SELECT id,name FROM franchises WHERE league_id=? ORDER BY id LIMIT ?').bind(leagueId,assignmentLimit+1)
   ]);assignments=a.results||[];franchises=f.results||[];
  }
  const excessive=assignments.length>assignmentLimit||franchises.length>assignmentLimit||aliases.length>aliasLimit;
  const directory=careerDirectory({assignments:excessive?[]:assignments,franchises:excessive?[]:franchises,aliases:excessive?[]:aliases,seasonStart:s.seasonStart,seasonEnd:s.frozenAt});
  if(excessive||!directory.users.has(userId)){projections.push(projectCareerSeason({season,userId,directory,replayRows:[],picks:[],partial:true}));continue;}
  const [index,pickResult]=await Promise.all([
   readReplayIndex(db,leagueId,s.seasonId),
   db.prepare('SELECT pick_number AS pickNumber,team,mon_name AS name,created_at AS createdAt,reverted_at AS revertedAt FROM draft_picks WHERE league_id=? AND season_id=? AND reverted_at IS NULL ORDER BY pick_number LIMIT ?').bind(leagueId,s.seasonId,pickLimit+1).all()
  ]);
  const picks=pickResult.results||[],skip=index.truncated||index.conflictIds.length>0;
  if(!directory.fixtureAliases.some(a=>directory.resolved.get(a.showdownUsername)?.userId===userId)&&index.entries.length)partial=true;
  projections.push(projectCareerSeason({season,userId,directory,replayRows:skip?[]:index.entries.filter(e=>!e.conflict),picks:picks.length>pickLimit?[]:picks,partial:skip||picks.length>pickLimit}));
 }
 mergeImportedCareer(projections,await importedHistory(db,leagueId,userId),userId);
 await mergeHistoricalCareer(db,leagueId,userId,projections);
 const linkedLegacy=new Set(projections.filter(s=>s.seasonId.startsWith('legacy:')).map(s=>s.seasonId)).size;
 const career=combineCareer(projections,{partial,legacyCount:Math.max(0,legacyCount-linkedLegacy)}),names=await trophyNames(db,leagueId);
 for(const s of career.history)if(s.champion)s.trophyName=trophyNameFor(names,s.name);
 for(const t of career.trophies)if(t.kind==='championship'){const name=trophyNameFor(names,t.season);if(name){t.trophyName=name;t.name=name;}}
 return result(200,{league:{leagueId,leagueName:access.body.league.leagueName},readOnly:true,...career});
}
export async function handleCareer(request,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return send(result(404,{error:'Not found'}));
 if(request.method!=='GET')return send(result(405,{error:'Method not allowed'}));
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/career\/([^/]+)$/),leagueId=match?.[1];
 if(!uuid.test(leagueId||''))return send(result(400,{error:'Invalid league identifier'}));
 if(!env.AUTH_DB)return send(result(503,{error:'Career unavailable'}));
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return send(result(401,{error:'Sign in first'}));
  if(!await authorizedPilotAccount(env,u))return send(result(403,{error:'Outside pilot'}));
  const r=await loadCareer(env.AUTH_DB,u.id,u.email,leagueId);
  if(r.status===200&&!await env.AUTH_DB.prepare("SELECT 1 AS active FROM league_members WHERE user_id=? AND league_id=? AND status='active' LIMIT 1").bind(u.id,leagueId).first())return send(result(404,{error:'League not available'}));
  return send(r);
 }catch(e){console.warn('[Lamina career]',e?.message||'unknown');return send(result(503,{error:'Career records unavailable'}));}
}

