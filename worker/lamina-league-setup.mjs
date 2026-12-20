import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {normalizeTradeRules,validateRosterProposal} from './lamina-rules.mjs';
import {ownershipKey,reconcileOwnership} from './lamina-ownership.mjs';
import {cataloguePokemonId} from './lamina-form-identity.mjs';
import {projectPublishedFixtures} from './lamina-fixtures.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(status,body)=>({status,body});
const fail=(status,error)=>reply(status,{error});
const ownerGuard="EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active')";
const noStartedSeason="NOT EXISTS(SELECT 1 FROM league_seasons s WHERE s.league_id=? AND s.status<>'draft' AND NOT (s.status='archived' AND EXISTS(SELECT 1 FROM sbl_season_frozen_snapshots fs WHERE fs.league_id=s.league_id AND fs.season_id=s.id)))";
const verified=out=>Number(out.at(-1)?.results?.[0]?.verified)===1;
const revisionGate="EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='draft' AND json_extract(data,'$.setupRevision')=?)";
const label=(x,max)=>typeof x==='string'&&x.trim().length>=2&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x)?x.trim().replace(/\s+/g,' '):null;
async function owner(db,league,user){return db.prepare("SELECT l.id,l.name,l.join_code AS joinCode FROM leagues l JOIN league_members m ON m.league_id=l.id WHERE l.id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND l.status='active'").bind(league,user).first();}
// Circle method: each pair meets once per cycle, with one bye per round for odd counts.
export function generateSetupFixtures(franchises,cycles=1){
 if(![1,2].includes(cycles))throw Error('Choose single or double round robin');
 if(!Array.isArray(franchises)||franchises.length<2||franchises.length>64)throw Error('Add between 2 and 64 franchises');
 const names=franchises.map(f=>f.name);
 if(names.some(n=>!label(n,80))||new Set(names.map(n=>n.toLowerCase())).size!==names.length)throw Error('Franchise names must be unique');
 const ring=[...names];if(ring.length%2)ring.push(null);
 if((ring.length-1)*cycles>80||names.length*(names.length-1)/2*cycles>2000)throw Error('Schedule exceeds current fixture limits. Choose fewer teams or a single round robin.');
 const rounds=[];
 for(let i=0;i<ring.length-1;i++){
  const matches=[];
  for(let j=0;j<ring.length/2;j++){
   const a=ring[j],b=ring[ring.length-1-j];if(a===null||b===null)continue;
   const swap=j===0?i%2===1:j%2===1;
   matches.push({home:swap?b:a,away:swap?a:b});
  }
  rounds.push({week:String(i+1),matches});ring.splice(1,0,ring.pop());
 }
 if(cycles===2){const first=[...rounds];for(const round of first)rounds.push({week:String(rounds.length+1),matches:round.matches.map(m=>({home:m.away,away:m.home}))});}
 return rounds;
}
const franchiseKey=rows=>JSON.stringify(rows.map(f=>[f.id,f.name]).sort((a,b)=>a[0].localeCompare(b[0])));

// Conference schedules retain one match per team per week. The conference
// phase is followed by one cross-conference meeting per pair.
export function generateConferenceFixtures(franchises,cycles=1){
 if(![1,2].includes(cycles))throw Error('Choose single or double conference round robin');
 if(!Array.isArray(franchises)||franchises.length<4||franchises.length>64)throw Error('Add between 4 and 64 franchises');
 const groups=new Map(),names=new Set();
 for(const f of franchises){
  const key=typeof f.conference==='string'?f.conference.trim().toLowerCase():'';
  if(!key||!label(f.name,80)||names.has(f.name.toLowerCase()))throw Error('Every franchise needs a unique name and a conference');
  names.add(f.name.toLowerCase());if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f);
 }
 if(groups.size!==2)throw Error('Conference scheduling currently supports exactly two conferences');
 const [a,b]=[...groups.entries()].sort((x,y)=>x[0].localeCompare(y[0])).map(x=>x[1].slice().sort((x,y)=>x.name.localeCompare(y.name)));
 if(a.length!==b.length||a.length<2)throw Error('Conference scheduling requires two equally sized conferences');
 const left=generateSetupFixtures(a,cycles),right=generateSetupFixtures(b,cycles);
 const rounds=left.map((r,i)=>({week:String(i+1),matches:[...r.matches,...right[i].matches]}));
 for(let i=0;i<a.length;i++){
  const matches=a.map((f,j)=>{const g=b[(j+i)%b.length];return (i+j)%2===0?{home:f.name,away:g.name}:{home:g.name,away:f.name};});
  rounds.push({week:String(rounds.length+1),matches});
 }
 projectPublishedFixtures({settings:{fixture:{rounds}}});return rounds;
}
const setupSchedule=(franchises,cycles,format='league')=>format==='league'?generateSetupFixtures(franchises,cycles):format==='conference'?generateConferenceFixtures(franchises,cycles):(()=>{throw Error('Unknown fixture format');})();
const fixtureKey=(rows,format)=>format==='conference'?JSON.stringify(rows.map(f=>[f.id,f.name,f.conference??null]).sort((a,b)=>a[0].localeCompare(b[0]))):franchiseKey(rows);
// Import a spreadsheet-style tab-separated list with Pokémon, points, and optional franchise.
export function prepareInitialBoard(text,franchises,rules,catalogue){
 if(typeof text!=='string'||text.length>300000)throw Error('Paste a tab-separated board of up to 300,000 characters.');
 const lines=text.split(/\r?\n/).filter(l=>l.trim());
 if(lines[0]?.trim().toLowerCase()==='pokémon\tpoints\tfranchise'||lines[0]?.trim().toLowerCase()==='pokemon\tpoints\tfranchise')lines.shift();
 if(!lines.length||lines.length>3000)throw Error('Enter 1 to 3,000 board rows.');
 const byName=new Map(franchises.map(f=>[f.name.toLowerCase(),f.name]));
 const rosters=Object.fromEntries(franchises.map(f=>[f.name,[]])),mons=[],seen=new Set();
 for(const [i,line] of lines.entries()){
  const fields=line.split('\t'),name=fields[0]?.trim(),price=fields[1]?.trim(),team=fields[2]?.trim()||'';
  if(fields.length<2||fields.length>3||!name||!/^\d+(?:\.\d+)?$/.test(price||''))throw Error('Row '+(i+1)+': use Pokémon, points and optional franchise in separate tab-separated columns.');
  const key=ownershipKey(name),mon=catalogue.get(cataloguePokemonId(name))||catalogue.get(key),points=Number(price);
  if(!mon||ownershipKey(mon.name)!==key||seen.has(key)||!Number.isFinite(points)||points<0||points>999)throw Error('Row '+(i+1)+': unknown, duplicate or invalidly priced Pokémon: '+name);
  seen.add(key);const item={name:mon.name,points};mons.push(item);
  if(team){const canonical=byName.get(team.toLowerCase());if(!canonical)throw Error('Row '+(i+1)+': unknown franchise '+team);rosters[canonical].push({...item});}
 }
 const issues=[];for(const [team,entries] of Object.entries(rosters)){
  const result=validateRosterProposal(rules,{franchiseName:team,points:entries.reduce((n,m)=>n+m.points,0),count:entries.length});
  for(const error of result.errors)issues.push(team+': '+error);
 }
 return {mons,rosters,issues};
}
async function setupCatalogue(db){
 const meta=await db.prepare('SELECT active_version AS version FROM pokemon_catalog_meta WHERE singleton=1').bind().first();
 if(!meta?.version)throw Error('Active Pokémon catalogue unavailable');
 const rows=(await db.prepare('SELECT pokemon_id AS id,name FROM pokemon_catalog WHERE source_version=? LIMIT 3501').bind(meta.version).all()).results||[];
 if(!rows.length||rows.length>3500)throw Error('Active Pokémon catalogue unavailable');
 return {version:meta.version,map:new Map(rows.map(m=>[m.id,m]))};
}
const assignmentSql="SELECT f.id,f.name,f.conference,a.user_id AS userId FROM franchises f JOIN franchise_assignments a ON a.league_id=f.league_id AND a.franchise_id=f.id AND a.status='active' JOIN league_members m ON m.league_id=f.league_id AND m.user_id=a.user_id AND m.status='active' AND m.franchise_id=f.id WHERE f.league_id=? AND f.status='active' AND f.claim_state='claimed' ORDER BY f.id";
const boardText=board=>board.mons.map(m=>[m.name,m.points,Object.keys(board.rosters).find(n=>board.rosters[n].some(x=>ownershipKey(x.name)===ownershipKey(m.name)))||''].join('\t')).join('\n');
export async function loadSetup(db,league,user){
 const access=await owner(db,league,user);if(!access)return fail(404,'League setup not available');
 const seasons=(await db.prepare("SELECT s.id,s.name,s.status,s.season_key AS seasonKey,CASE WHEN s.status='draft' THEN s.data ELSE NULL END AS data,EXISTS(SELECT 1 FROM sbl_season_frozen_snapshots fs WHERE fs.league_id=s.league_id AND fs.season_id=s.id) AS frozen FROM league_seasons s WHERE s.league_id=? ORDER BY s.created_at,s.id LIMIT 101").bind(league).all()).results||[];
 const drafts=seasons.filter(s=>s.status==='draft'),draft=drafts.length===1?drafts[0]:null;
 const editable=seasons.length<=100&&drafts.length<=1&&seasons.every(s=>s.status==='draft'||(s.status==='archived'&&s.frozen===1));
 const nextSeasonNumber=Math.max(0,...seasons.map(s=>/^\d{1,6}$/.test(s.seasonKey||'')?Number(s.seasonKey):0))+1;
 const suggestedName='Season '+nextSeasonNumber;
 const franchises=(await db.prepare("SELECT f.id,f.name,f.conference,f.claim_state AS claimState,CASE WHEN a.id IS NOT NULL AND m.id IS NOT NULL AND m.franchise_id=f.id AND f.claim_state='claimed' THEN 1 ELSE 0 END AS assigned,CASE WHEN a.user_id=? THEN 1 ELSE 0 END AS yours FROM franchises f LEFT JOIN franchise_assignments a ON a.franchise_id=f.id AND a.league_id=f.league_id AND a.status='active' LEFT JOIN league_members m ON m.league_id=f.league_id AND m.user_id=a.user_id AND m.status='active' WHERE f.league_id=? AND f.status='active' ORDER BY f.name LIMIT 65").bind(user,league).all()).results||[];
 const ownerAssigned=!!await db.prepare("SELECT id FROM franchise_assignments WHERE league_id=? AND user_id=? AND status='active'").bind(league,user).first();
 const snapshot=draft?JSON.parse(draft.data||'{}'):{};
 const savedFixture=snapshot.setupFixture;
 const fixture=savedFixture&&savedFixture.franchiseKey===fixtureKey(franchises,savedFixture.format)?{status:'ready',cycles:savedFixture.cycles,format:savedFixture.format||'league',rounds:savedFixture.rounds}: {status:savedFixture?'stale':'not_generated',rounds:[]};
 const rule=draft?await db.prepare('SELECT * FROM league_trade_rules WHERE league_id=? AND season_id=?').bind(league,draft.id).first():null;
 const board=snapshot.setupBoard,roomStatus=snapshot.setupDraftRoom?.status||null;
 const boardStatus=board&&!board.rulesChanged&&board.franchiseKey===franchiseKey(franchises)?{status:'saved',text:boardText(board),count:board.mons.length,issues:board.issues}:{status:board?'stale':'not_imported',text:board?boardText(board):'',count:0,issues:[]};
 const readiness={franchises:franchises.length,assigned:franchises.filter(f=>f.assigned===1).length,ownerAssigned,fixturesReady:fixture.status==='ready',rulesReady:!!rule,activationAvailable:!!(editable&&draft&&(!roomStatus||roomStatus==='completed')&&rule&&fixture.status==='ready'&&franchises.length>=2&&franchises.every(f=>f.assigned===1)&&boardStatus.status==='saved'&&!boardStatus.issues.length)};
 return reply(200,{league:{leagueId:league,leagueName:access.name},joinCode:access.joinCode,editable,suggestedName,franchises,readiness,draft:draft?{id:draft.id,name:draft.name,revision:JSON.parse(draft.data||'{}').setupRevision??null,rules:normalizeTradeRules(rule),fixture,board:boardStatus,roomStatus}:null});
}
export async function mutateSetup(db,league,user,p){
 const access=await owner(db,league,user);if(!access)return fail(404,'League setup not available');
 if(p?.action==='close-season'){const {closeSeason}=await import('./lamina-season-rollover.mjs');return closeSeason(db,league,user,p);}
 const roomState=await db.prepare("SELECT json_extract(data,'$.setupDraftRoom.status') AS status FROM league_seasons WHERE league_id=? AND status='draft' LIMIT 1").bind(league).first();
 const locked=['configured','live','completed'].includes(roomState?.status);
 if(locked&&['add-franchise','save-draft','save-board'].includes(p?.action))return fail(409,'Draft configuration is locked. Cancel an unopened draft before editing its franchises, board or rules.');
 if(['configured','live'].includes(roomState?.status)&&p?.action==='activate')return fail(409,'Complete the draft before activating this season.');
 const available=await db.prepare("SELECT CASE WHEN "+noStartedSeason+" THEN 1 ELSE 0 END AS ok").bind(league).first();
 if(!available?.ok)return fail(409,'Close and freeze the active season before starting another season');
 if(p?.action==='claim-own-franchise'){
  if(!UUID.test(p.franchiseId||'')||p.confirm!==true)return fail(400,'Choose a franchise and confirm your assignment');
  const already=await db.prepare("SELECT franchise_id AS franchiseId FROM franchise_assignments WHERE league_id=? AND user_id=? AND status='active'").bind(league,user).first();
  if(already)return already.franchiseId===p.franchiseId?reply(200,{saved:true,franchiseId:p.franchiseId}):fail(409,'You already have a franchise in this league');
  const assignmentId=crypto.randomUUID();
  // Never override a pending coach claim or an existing assignment.
  const insert=db.prepare("INSERT INTO franchise_assignments(id,league_id,franchise_id,user_id,status) SELECT ?,?,?,?,'active' WHERE "+ownerGuard+" AND "+noStartedSeason+" AND EXISTS(SELECT 1 FROM league_members m WHERE m.league_id=? AND m.user_id=? AND m.franchise_id IS NULL AND m.requested_franchise_id IS NULL) AND EXISTS(SELECT 1 FROM franchises WHERE id=? AND league_id=? AND status='active' AND claim_state='available') AND NOT EXISTS(SELECT 1 FROM franchise_assignments WHERE league_id=? AND status='active' AND (franchise_id=? OR user_id=?)) AND NOT EXISTS(SELECT 1 FROM franchise_requests WHERE league_id=? AND franchise_id=? AND status IN ('pending','approving'))").bind(assignmentId,league,p.franchiseId,user,league,user,league,league,user,p.franchiseId,league,league,p.franchiseId,user,league,p.franchiseId);
  const member=db.prepare("UPDATE league_members SET franchise_id=?,member_type='player',updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND user_id=? AND role='owner' AND status='active' AND EXISTS(SELECT 1 FROM franchise_assignments WHERE id=? AND league_id=? AND franchise_id=? AND user_id=? AND status='active')").bind(p.franchiseId,league,user,assignmentId,league,p.franchiseId,user);
  const franchise=db.prepare("UPDATE franchises SET claim_state='claimed',updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND EXISTS(SELECT 1 FROM franchise_assignments WHERE id=? AND league_id=? AND franchise_id=? AND user_id=? AND status='active')").bind(league,p.franchiseId,assignmentId,league,p.franchiseId,user);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'owner_franchise_claim','Owner claimed available franchise',?,? WHERE EXISTS(SELECT 1 FROM franchise_assignments WHERE id=? AND league_id=? AND franchise_id=? AND user_id=? AND status='active')").bind(user,JSON.stringify({franchiseId:p.franchiseId}),league,assignmentId,league,p.franchiseId,user);
  const check=db.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM franchise_assignments WHERE id=? AND league_id=? AND franchise_id=? AND user_id=? AND status='active') AND EXISTS(SELECT 1 FROM league_members WHERE league_id=? AND user_id=? AND franchise_id=? AND status='active') AND EXISTS(SELECT 1 FROM franchises WHERE league_id=? AND id=? AND claim_state='claimed') THEN 1 ELSE 0 END AS verified").bind(assignmentId,league,p.franchiseId,user,league,user,p.franchiseId,league,p.franchiseId);
  const result=await db.batch([insert,member,franchise,audit,check]);
  return verified(result)?reply(200,{saved:true,franchiseId:p.franchiseId}):fail(409,'Franchise unavailable, pending claim exists, or setup changed');
 }
 if(p?.action==='add-franchise'){
  const name=label(p.name,80),conference=p.conference==null||p.conference===''?null:label(p.conference,40);
  if(!name||(p.conference&&conference===null))return fail(400,'Enter a valid franchise name and optional conference');
  if(!UUID.test(p.requestId||''))return fail(400,'Invalid request identifier');
  const existing=await db.prepare('SELECT id,name,conference FROM franchises WHERE league_id=? AND id=?').bind(league,p.requestId).first();
  if(existing)return existing.name===name&&existing.conference===conference?reply(200,{saved:true,id:existing.id}):fail(409,'Request already used');
  const insert=db.prepare("INSERT INTO franchises(id,league_id,name,conference,status,claim_state) SELECT ?,?,?,?,'active','available' WHERE "+ownerGuard+" AND "+noStartedSeason+" AND (SELECT count(*) FROM franchises WHERE league_id=?)<64 AND NOT EXISTS(SELECT 1 FROM franchises WHERE league_id=? AND lower(name)=lower(?)) AND NOT EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND status='draft' AND json_extract(data,'$.setupDraftRoom.status') IN ('configured','live','completed'))").bind(p.requestId,league,name,conference,league,user,league,league,league,name,league);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'franchise_created','Franchise created',?,? WHERE EXISTS(SELECT 1 FROM franchises WHERE league_id=? AND id=? AND name=? AND conference IS ?)").bind(user,JSON.stringify({franchiseId:p.requestId}),league,league,p.requestId,name,conference);
  const check=db.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM franchises WHERE league_id=? AND id=? AND name=? AND conference IS ?) THEN 1 ELSE 0 END AS verified").bind(league,p.requestId,name,conference);
  const out=await db.batch([insert,audit,check]);return verified(out)?reply(201,{saved:true,id:p.requestId}):fail(409,'Franchise name already used, league changed, or franchise limit reached');
 }
 if(p?.action==='generate-fixtures'){
  const existing=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND id=? AND status='draft'").bind(league,p.seasonId).first();
  if(!existing)return fail(409,'Save your draft season first');
  const snapshot=JSON.parse(existing.data||'{}');if(snapshot.setupRevision!==p.revision)return fail(409,'Setup changed. Refresh and try again.');
  const franchises=(await db.prepare("SELECT id,name,conference FROM franchises WHERE league_id=? AND status='active' ORDER BY name COLLATE NOCASE,id LIMIT 65").bind(league).all()).results||[];
  const format=p.format??'league';let rounds;try{rounds=setupSchedule(franchises,p.cycles,format);}catch(e){return fail(400,e.message);}
  const revision=crypto.randomUUID();snapshot.setupRevision=revision;snapshot.setupFixture={cycles:p.cycles,format,franchiseKey:fixtureKey(franchises,format),rounds};
  const write=db.prepare("UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='draft' AND data=? AND "+ownerGuard+" AND "+noStartedSeason+" AND (SELECT count(*) FROM franchises WHERE league_id=? AND status='active')=? AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM franchises f WHERE f.league_id=? AND f.status='active' AND f.id=json_extract(x.value,'$[0]') AND f.name=json_extract(x.value,'$[1]') AND (json_array_length(x.value)=2 OR f.conference IS json_extract(x.value,'$[2]'))))").bind(JSON.stringify(snapshot),league,p.seasonId,existing.data,league,user,league,league,franchises.length,fixtureKey(franchises,format),league);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'draft_fixtures_generated','Draft fixtures generated',?,? WHERE "+revisionGate).bind(user,JSON.stringify({revision,seasonId:p.seasonId}),league,league,p.seasonId,revision);
  const check=db.prepare("SELECT CASE WHEN "+revisionGate+" AND EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?) THEN 1 ELSE 0 END AS verified").bind(league,p.seasonId,revision,league,user,revision);
  const result=await db.batch([write,audit,check]);return verified(result)?reply(200,{saved:true,revision}):fail(409,'Setup or franchises changed. Refresh and try again.');
 }
 if(p?.action==='save-board'||p?.action==='activate'){
  const existing=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND id=? AND status='draft'").bind(league,p.seasonId).first();
  if(!existing)return fail(409,'Save your draft season first');
  const snapshot=JSON.parse(existing.data||'{}');if(snapshot.setupRevision!==p.revision)return fail(409,'Setup changed. Refresh and try again.');
  if(p.action==='save-board'&&snapshot.setupDraftRoom)return fail(409,'Draft board is locked');
  if(p.action==='activate'&&snapshot.setupDraftRoom&&snapshot.setupDraftRoom.status!=='completed')return fail(409,'Complete the draft before activating this season');
  const rule=await db.prepare('SELECT * FROM league_trade_rules WHERE league_id=? AND season_id=?').bind(league,p.seasonId).first(),rules=normalizeTradeRules(rule);
  if(!rules)return fail(409,'Save season rules first');
  const franchises=(await db.prepare("SELECT id,name,conference FROM franchises WHERE league_id=? AND status='active' ORDER BY name LIMIT 65").bind(league).all()).results||[];
  if(franchises.length<2)return fail(400,'Add at least two franchises');
  const catalogue=await setupCatalogue(db);
  let board;try{board=prepareInitialBoard(p.action==='save-board'?p.board:snapshot.setupBoard?boardText(snapshot.setupBoard):'',franchises,rules,catalogue.map);}catch(e){return fail(400,e.message);}
  const revision=crypto.randomUUID();
  const franchiseGuard=" AND (SELECT count(*) FROM franchises WHERE league_id=? AND status='active')=? AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM franchises f WHERE f.league_id=? AND f.status='active' AND f.id=json_extract(x.value,'$[0]') AND f.name=json_extract(x.value,'$[1]') AND (json_array_length(x.value)=2 OR f.conference IS json_extract(x.value,'$[2]'))))";
  const common=[league,p.seasonId,existing.data,league,user,league,league,franchises.length,fixtureKey(franchises,'conference'),league];
  const catalogueGuard=" AND EXISTS(SELECT 1 FROM pokemon_catalog_meta WHERE singleton=1 AND active_version=?)";
  if(p.action==='save-board'){
   snapshot.setupRevision=revision;snapshot.setupBoard={...board,franchiseKey:franchiseKey(franchises),catalogueVersion:catalogue.version};
   const write=db.prepare("UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='draft' AND data=? AND "+ownerGuard+" AND "+noStartedSeason+franchiseGuard+catalogueGuard).bind(JSON.stringify(snapshot),...common,catalogue.version);
   const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'draft_board_saved','Initial board and rosters saved',?,? WHERE "+revisionGate).bind(user,JSON.stringify({revision,seasonId:p.seasonId}),league,league,p.seasonId,revision);
   const check=db.prepare("SELECT CASE WHEN "+revisionGate+" AND EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?) THEN 1 ELSE 0 END AS verified").bind(league,p.seasonId,revision,league,user,revision);
   const out=await db.batch([write,audit,check]);return verified(out)?reply(200,{saved:true,revision}):fail(409,'Setup changed. Refresh and try again.');
  }
  if(p.confirm!==true||typeof p.startDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.startDate)||!Number.isFinite(Date.parse(p.startDate+'T00:00:00Z'))||new Date(p.startDate+'T00:00:00Z').toISOString().slice(0,10)!==p.startDate)return fail(400,'Confirm activation and enter a valid season start date');
  if(!snapshot.setupBoard||snapshot.setupBoard.rulesChanged||snapshot.setupBoard.franchiseKey!==franchiseKey(franchises)||board.issues.length)return fail(409,'Re-save the board and resolve all roster rule issues before activation');
  if(snapshot.setupFixture?.franchiseKey!==fixtureKey(franchises,snapshot.setupFixture?.format))return fail(409,'Generate current fixtures first');
  const assigned=(await db.prepare(assignmentSql).bind(league).all()).results||[];
  if(assigned.length!==franchises.length||new Set(assigned.map(a=>a.userId)).size!==assigned.length)return fail(409,'Assign one active coach to every franchise');
  const rounds=setupSchedule(franchises.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id)),snapshot.setupFixture.cycles,snapshot.setupFixture.format);
  // Use the exact reviewed saved schedule; validate pair coverage, not a regenerated order.
  const saved=snapshot.setupFixture.rounds,expected=rounds.flatMap(r=>r.matches.map(m=>[m.home,m.away].sort().join('\u0001'))).sort();
  const projected=projectPublishedFixtures({settings:{fixture:{rounds:saved}}});
  if(JSON.stringify(projected.rounds.flatMap(r=>r.matches.map(m=>[m.home,m.away].sort().join('\u0001'))).sort())!==JSON.stringify(expected))return fail(409,'Fixture validation failed');
  if(projected.rounds.some(r=>new Set(r.matches.flatMap(m=>[m.home,m.away])).size!==r.matches.length*2))return fail(409,'Fixture contains duplicate teams in a round');
  const data={settings:{...(snapshot.settings||{}),rosters:board.rosters,freeAgency:{mons:board.mons},freeAgencyRevision:revision,fixture:{rounds:projected.rounds,publicationId:revision},seasonStartDate:p.startDate,seasonCalendarRevision:revision},setupActivation:revision};
  const check=reconcileOwnership(data,assigned.map(a=>({franchiseId:a.id,franchiseName:a.name,conference:a.conference,participation:'participating'})));
  if(check.status!=='reconciled'||check.freeAgency.status!=='published')return fail(409,'Roster ownership reconciliation failed');
  const assignmentKey=JSON.stringify(assigned.map(a=>[a.id,a.userId]));
  const guard=" AND NOT EXISTS(SELECT 1 FROM league_season_memberships WHERE league_id=? AND season_id=?) AND (SELECT count(*) FROM ("+assignmentSql+"))=? AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM franchise_assignments a JOIN league_members m ON m.league_id=a.league_id AND m.user_id=a.user_id AND m.status='active' AND m.franchise_id=a.franchise_id JOIN franchises f ON f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active' AND f.claim_state='claimed' WHERE a.league_id=? AND a.status='active' AND a.franchise_id=json_extract(x.value,'$[0]') AND a.user_id=json_extract(x.value,'$[1]')))";
  const write=db.prepare("UPDATE league_seasons SET status='active',data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='draft' AND data=? AND "+ownerGuard+" AND "+noStartedSeason+franchiseGuard+catalogueGuard+guard).bind(JSON.stringify(data),...common,catalogue.version,league,p.seasonId,league,assigned.length,assignmentKey,league);
  const members=db.prepare("INSERT INTO league_season_memberships(league_id,season_id,user_id,status,updated_by) SELECT ?,?,json_extract(x.value,'$[1]'),'participating',? FROM json_each(?) x WHERE EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='active' AND json_extract(data,'$.setupActivation')=?)").bind(league,p.seasonId,user,assignmentKey,league,p.seasonId,revision);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'season_activated','Season activated',?,? WHERE EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.setupActivation')=?)").bind(user,JSON.stringify({revision,seasonId:p.seasonId}),league,league,p.seasonId,revision);
  const checkActivation=db.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='active' AND json_extract(data,'$.setupActivation')=?) AND (SELECT COUNT(*) FROM league_season_memberships WHERE league_id=? AND season_id=? AND status='participating')=? AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM league_season_memberships m WHERE m.league_id=? AND m.season_id=? AND m.user_id=json_extract(x.value,'$[1]') AND m.status='participating')) AND EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?) THEN 1 ELSE 0 END AS verified").bind(league,p.seasonId,revision,league,p.seasonId,assigned.length,assignmentKey,league,p.seasonId,league,user,revision);
  const out=await db.batch([write,members,audit,checkActivation]);return verified(out)?reply(200,{saved:true,activated:true}):fail(409,'Setup changed. Refresh and try again.');
 }
 if(p?.action==='save-draft'){
  const name=label(p.name,80);
  if(!name||!UUID.test(p.seasonId||''))return fail(400,'Enter a valid season name');
  let rules;try{
   if(typeof p.salaryCap!=='number'||typeof p.minRosterSize!=='number'||typeof p.maxRosterSize!=='number'||typeof p.teamTradeLimit!=='number'||typeof p.freeAgencyTradeLimit!=='number')throw Error('All rule fields are required');
   rules=normalizeTradeRules({leagueId:league,seasonId:p.seasonId,salaryCap:p.salaryCap,minRosterSize:p.minRosterSize,maxRosterSize:p.maxRosterSize,teamTradeLimit:p.teamTradeLimit,freeAgencyTradeLimit:p.freeAgencyTradeLimit,teamSalaryCaps:{}});
   if(rules.salaryCap<=0||rules.minRosterSize<1||rules.maxRosterSize>24)throw Error('Use a positive budget and roster sizes from 1 to 24');
  }catch(e){return fail(400,e.message);}
  const existing=await db.prepare("SELECT id,data FROM league_seasons WHERE league_id=? AND status='draft' LIMIT 1").bind(league).first();
  if(existing&&existing.id!==p.seasonId)return fail(409,'Another draft already exists. Refresh setup.');
  if(existing&&JSON.parse(existing.data||'{}').setupRevision!==p.revision)return fail(409,'Setup changed. Refresh and try again.');
  if(!existing&&p.revision!=null)return fail(409,'Draft no longer available');
  const revision=crypto.randomUUID(),snapshot=existing?JSON.parse(existing.data):{};
  if(snapshot.setupDraftRoom)return fail(409,'Draft rules are locked');
  const sequence=await db.prepare("SELECT count(*) AS n,COALESCE(MAX(CASE WHEN length(season_key)<=6 AND season_key<>'' AND season_key NOT GLOB '*[^0-9]*' THEN CAST(season_key AS INTEGER) ELSE 0 END),0)+1 AS next FROM league_seasons WHERE league_id=?").bind(league).first();
  if(!existing&&Number(sequence.n)>=100)return fail(409,'Season limit reached');
  snapshot.setupRevision=revision;if(snapshot.setupBoard)snapshot.setupBoard.rulesChanged=true;
  const write=existing?db.prepare("UPDATE league_seasons SET name=?,data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='draft' AND data=? AND "+ownerGuard+" AND "+noStartedSeason).bind(name,JSON.stringify(snapshot),league,p.seasonId,existing.data,league,user,league):db.prepare("INSERT INTO league_seasons(id,league_id,season_key,name,status,data) SELECT ?,?,?,?,'draft',? WHERE "+ownerGuard+" AND "+noStartedSeason+" AND NOT EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND status='draft') AND (SELECT count(*) FROM league_seasons WHERE league_id=?)=?").bind(p.seasonId,league,String(sequence.next),name,JSON.stringify(snapshot),league,user,league,league,league,sequence.n);
  const rule=db.prepare("INSERT INTO league_trade_rules(league_id,season_id,salary_cap,min_roster_size,max_roster_size,team_trade_limit,free_agency_trade_limit,updated_by) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM league_seasons WHERE league_id=? AND id=? AND status='draft' AND json_extract(data,'$.setupRevision')=?) ON CONFLICT(league_id,season_id) DO UPDATE SET salary_cap=excluded.salary_cap,min_roster_size=excluded.min_roster_size,max_roster_size=excluded.max_roster_size,team_trade_limit=excluded.team_trade_limit,free_agency_trade_limit=excluded.free_agency_trade_limit,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").bind(league,p.seasonId,rules.salaryCap,rules.minRosterSize,rules.maxRosterSize,rules.teamTradeLimit,rules.freeAgencyTradeLimit,user,league,p.seasonId,revision);
  const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'season_draft_saved','Season setup saved',?,? WHERE "+revisionGate).bind(user,JSON.stringify({revision,seasonId:p.seasonId}),league,league,p.seasonId,revision);
  const check=db.prepare("SELECT CASE WHEN "+revisionGate+" AND EXISTS(SELECT 1 FROM league_trade_rules WHERE league_id=? AND season_id=? AND salary_cap=? AND min_roster_size=? AND max_roster_size=? AND team_trade_limit=? AND free_agency_trade_limit=?) AND EXISTS(SELECT 1 FROM admin_logs WHERE league_id=? AND admin_id=? AND json_extract(metadata,'$.revision')=?) THEN 1 ELSE 0 END AS verified").bind(league,p.seasonId,revision,league,p.seasonId,rules.salaryCap,rules.minRosterSize,rules.maxRosterSize,rules.teamTradeLimit,rules.freeAgencyTradeLimit,league,user,revision);
  const out=await db.batch([write,rule,audit,check]);return verified(out)?reply(200,{saved:true,id:p.seasonId,revision}):fail(409,'Setup changed. Refresh and try again.');
 }
 return fail(400,'Unknown setup action');
}
export async function handleLeagueSetup(req,env,ctx,getSession){
 const send=r=>new Response(JSON.stringify(r.body),{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','referrer-policy':'no-referrer'}});
 if(env.AUTH_PILOT_ENABLED!=='true')return send(fail(404,'Not found'));
 const league=new URL(req.url).pathname.split('/').at(-1);if(!UUID.test(league))return send(fail(400,'Invalid league'));
 if(!['GET','POST'].includes(req.method))return send(fail(405,'Method not allowed'));
 try{
  const session=await getSession(req,env,ctx),user=session?.user;
  if(!session?.session?.id||!await authorizedPilotAccount(env,user))return send(fail(401,'Sign in first'));
  if(req.method==='GET')return send(await loadSetup(env.AUTH_DB,league,user.id));
  if(req.headers.get('origin')!==new URL(req.url).origin)return send(fail(403,'Invalid origin'));
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return send(fail(415,'JSON required'));
  const raw=await req.text();if(raw.length>350000)return send(fail(413,'Request too large'));
  let p;try{p=JSON.parse(raw);}catch{return send(fail(400,'Invalid JSON'));}
  return send(await mutateSetup(env.AUTH_DB,league,user.id,p));
 }catch(e){console.warn('[Lamina first-season setup]',e?.message||'unknown');return send(fail(503,'League setup unavailable; refresh and try again'));}
}
