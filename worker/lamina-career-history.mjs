import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {formId} from './lamina-replay-facts.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const clean=(value,max=160)=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=max?value.trim():null;
const key=x=>String(x??'').trim().toLowerCase();
const seasonKey=x=>key(x).replace(/[^a-z0-9]/g,'');
const seasonNumber=x=>key(x).match(/\bseason[\s_-]*(\d{1,3})(?!\d)/)?.[1]||null;
const sameSeason=(a,b)=>seasonKey(a)===seasonKey(b)||!!seasonNumber(a)&&seasonNumber(a)===seasonNumber(b);
const limits={rows:800,seasons:100,members:1000,aliases:3000,catalog:5000};
const r=(status,body)=>({status,body});
const send=x=>new Response(JSON.stringify(x.body),{status:x.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const parse=x=>{try{return JSON.parse(x);}catch{return null;}};
const rows=x=>x.results||[];
const adminGuard="EXISTS (SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id WHERE m.league_id=? AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager') AND l.status='active')";
async function admin(db,league,user){return !!await db.prepare("SELECT 1 AS allowed WHERE "+adminGuard).bind(league,user).first();}
const hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function seasonDirectory(db,league){
 const [native,legacy,imports]=await db.batch([
  db.prepare("SELECT id,name,season_key AS seasonKey,status FROM league_seasons WHERE league_id=? ORDER BY created_at DESC LIMIT ?").bind(league,limits.seasons+1),
  db.prepare("SELECT id,name,season_label AS seasonKey,status FROM sbl_legacy_seasons WHERE league_id=? ORDER BY created_at DESC LIMIT ?").bind(league,limits.seasons+1),
  db.prepare("SELECT season_ref AS ref,season_name AS name,revision,updated_at AS updatedAt,(SELECT COUNT(*) FROM json_each(records) WHERE json_extract(value,'$.type')<>'pending') AS recordCount,(SELECT COUNT(*) FROM json_each(records) WHERE json_extract(value,'$.type')='pending') AS pendingCount FROM lamina_career_history_imports WHERE league_id=? ORDER BY updated_at DESC LIMIT ?").bind(league,limits.seasons+1)
 ]);
 if([native,legacy,imports].some(x=>rows(x).length>limits.seasons))throw Error('Too many seasons for a safe historical import');
 const seasons=[...rows(native).map(s=>({...s,ref:'season:'+s.id})),...rows(legacy).map(s=>({...s,ref:'legacy:'+s.id}))];
 const saved=rows(imports);
 const entries=seasons.filter(s=>!['active','draft'].includes(s.status)).map(s=>({...s,source:s.ref.startsWith('season:')?'Archived season':'Legacy season',saved:saved.find(x=>x.ref===s.ref)||null}));
 for(const x of saved.filter(s=>s.ref.startsWith('manual:')))entries.push({...x,source:'Imported history',saved:x});
 return {seasons,entries,saved};
}
async function memberDirectory(db,league){
 const [members,aliases,catalog]=await db.batch([
  db.prepare("SELECT m.user_id AS id,p.username,m.status FROM league_members m LEFT JOIN profiles p ON p.id=m.user_id WHERE m.league_id=? AND m.status IN ('active','removed') ORDER BY m.user_id LIMIT ?").bind(league,limits.members+1),
  db.prepare("SELECT user_id AS id,showdown_username AS name FROM showdown_account_aliases WHERE league_id=? ORDER BY id LIMIT ?").bind(league,limits.aliases+1),
  db.prepare("SELECT DISTINCT pokemon_id AS id,name FROM pokemon_catalog ORDER BY id,name LIMIT ?").bind(limits.catalog+1)
 ]);
 if(rows(members).length>limits.members||rows(aliases).length>limits.aliases||rows(catalog).length>limits.catalog)throw Error('Directory exceeds safe import limit');
 const all=rows(members).map(m=>({...m,aliases:rows(aliases).filter(a=>a.id===m.id).map(a=>a.name)}));
 return {members:all.map(m=>({id:m.id,name:m.username||m.aliases[0]||m.id,aliases:m.aliases,status:m.status})),catalog:rows(catalog)};
}
export function validateHistoryRows(input,members,catalog,{partial=false}={}){
 const errors=[],records=[],pending=[],skipped=[],seen=new Set(),teamOwners=new Map(),coachTeams=new Map();let champion=false;
 if(!Array.isArray(input)||input.length<1||input.length>limits.rows)return {records,errors:['Provide between 1 and '+limits.rows+' rows.'],pending,skipped};
 const names=new Map(),showdownNames=new Map();
 for(const m of members)for(const alias of m.aliases||[]){const k=key(alias).replace(/[^a-z0-9]/g,'');if(!k)continue;if(!showdownNames.has(k))showdownNames.set(k,new Set());showdownNames.get(k).add(m.id);}
 for(const m of members)for(const x of [m.id,m.name,...m.aliases]){const k=key(x);if(!k)continue;if(!names.has(k))names.set(k,new Set());names.get(k).add(m.id);}
 const mons=new Map();
 for(const p of catalog){const k=formId(p.name);if(!mons.has(k))mons.set(k,new Map());mons.get(k).set(p.id,p.name);}
 for(let i=0;i<input.length;i++){
  const x=input[i],fail=message=>errors.push('Row '+(i+2)+': '+message);
  const type=key(x?.type),coach=clean(x?.coach,160),team=clean(x?.team,160),pokemon=clean(x?.pokemon,120);
  const defer=(message,departed=false)=>{if(!partial){fail(message);return;}const entry={row:i+2,reason:message,original:{type,coach,team,pokemon:pokemon||''}};if(departed)skipped.push(entry);else pending.push(entry);};
  if(!['draft','roster','champion','mvp'].includes(type)){fail('Type must be draft, roster, champion or mvp.');continue;}
  if(!coach||!team){fail('Coach and historical team are required.');continue;}
  if(['draft','roster'].includes(type)&&!pokemon){fail('A Pokémon is required for each draft pick or historical roster entry.');continue;}
  if(type==='champion'&&x.pokemon){fail('The champion row must not include a Pokémon.');continue;}
  if(x.pokemon&&!pokemon){fail('Invalid Pokémon name.');continue;}
  const exact=members.find(m=>m.id===coach),matches=names.get(key(coach))||showdownNames.get(key(coach).replace(/[^a-z0-9]/g,'')),id=exact?.id||(matches?.size===1?[...matches][0]:null);
  if(!id){defer('Coach not found or ambiguous. Use the member ID shown in the directory.');continue;}
  const member=members.find(m=>m.id===id);
  if(partial&&member.status==='removed'){defer('Departed coach; excluded from personal career import.',true);continue;}
  let mon=null;
  if(pokemon){const options=mons.get(formId(pokemon));if(options?.size!==1){defer('Unknown or ambiguous Pokémon form: '+pokemon);continue;}const [catalogId,name]=[...options][0];mon={id:formId(name),name,catalogId};}
  // A coach can have several historical franchises, but a team cannot be
  // assigned to different coaches in this import. Avoid guessed co-ownership.
  const owner=teamOwners.get(key(team));
  if(owner&&owner!==id){fail('Historical team is assigned to different coaches.');continue;}
  const coachTeam=coachTeams.get(id);
  if(coachTeam&&key(coachTeam)!==key(team)){fail('Use one historical team per coach in this season.');continue;}
  if(type==='champion'&&champion){fail('Only one season champion is supported.');continue;}
  const identity=JSON.stringify([type,id,key(team),mon?.id||null]);
  if(seen.has(identity)){fail('Duplicate record.');continue;}
  if(type==='champion')champion=true;
  teamOwners.set(key(team),id);coachTeams.set(id,team);seen.add(identity);
  records.push({type,userId:id,coach:member.name,team,pokemon:mon?{id:mon.id,name:mon.name}:null});
 }
 return {records,errors,pending,skipped};
}
async function official(db,league,ref){
 if(!ref.startsWith('season:'))return {draft:false,champion:false};
 const id=ref.slice(7);
 const [p,s]=await db.batch([db.prepare("SELECT 1 AS present FROM draft_picks WHERE league_id=? AND season_id=? AND reverted_at IS NULL LIMIT 1").bind(league,id),
 db.prepare("SELECT season_state AS snapshot FROM sbl_season_frozen_snapshots WHERE league_id=? AND season_id=?").bind(league,id)]);
 return {draft:rows(p).length>0,champion:!!parse(rows(s)[0]?.snapshot)?.laminaArchiveSummary?.champion};
}
function resolveSeason(directory,ref,name){
 if(ref==='new'){
  name=clean(name,100);const slug=seasonKey(name);
  if(!name||!slug||slug.length>100)return {error:'Enter a historical season name.'};
  if(directory.seasons.some(s=>[s.name,s.seasonKey].some(v=>sameSeason(v,name))))return {error:'This season already exists. Select the existing archived or legacy season.'};
  ref='manual:'+slug;
  if(directory.saved.some(s=>s.ref===ref))return {error:'This historical season already exists. Select it to edit the import.'};
  if(directory.saved.length>=limits.seasons)return {error:'Historical import limit reached.'};
  return {ref,name,revision:0};
 }
 const entry=directory.entries.find(s=>s.ref===ref);
 if(!entry)return {error:'Select an archived season in this league.'};
 if(ref.startsWith('legacy:')&&directory.seasons.some(s=>s.ref.startsWith('season:')&&[s.name,s.seasonKey].some(v=>seasonKey(v)===seasonKey(entry.name))))return {error:'An official season has this name. Select the official archived season.'};
 if(ref.startsWith('manual:')&&directory.seasons.some(s=>[s.name,s.seasonKey].some(v=>seasonKey(v)===ref.slice(7))))return {error:'An official season now has this name. Clear the manual import and use the official archived season.'};
 return {ref,name:entry.name,revision:entry.saved?.revision||0};
}
async function getImport(db,league,ref){return await db.prepare("SELECT season_ref AS ref,season_name AS name,records,revision FROM lamina_career_history_imports WHERE league_id=? AND season_ref=?").bind(league,ref).first();}
export async function careerHistoryAdmin(db,league,actor,input=null){
 if(!await admin(db,league,actor))return r(404,{error:'League administration not available'});
 const directory=await seasonDirectory(db,league);
 if(input?.action==='clear'){
  const old=directory.saved.find(s=>s.ref===input.ref);
  if(!old||input.revision!==old.revision||input.confirm!==true)return r(409,{error:'Import changed. Refresh and confirm removal.'});
  const q=await db.prepare("DELETE FROM lamina_career_history_imports WHERE league_id=? AND season_ref=? AND revision=? AND "+adminGuard).bind(league,old.ref,old.revision,league,actor).run();
  return q.meta?.changes===1?r(200,{saved:true}):r(409,{error:'Import or permission changed. Refresh.'});
 }
 if(input?.action==='load'){
  const entry=directory.entries.find(s=>s.ref===input.ref);
  if(!entry)return r(404,{error:'Historical season not available'});
  const found=await getImport(db,league,entry.ref);
  return r(200,{records:found?parse(found.records):[],revision:found?.revision||0,official:await official(db,league,entry.ref)});
 }
 const {members,catalog}=await memberDirectory(db,league);
 if(!input){const l=await db.prepare('SELECT name FROM leagues WHERE id=?').bind(league).first();return r(200,{ready:true,leagueId:league,leagueName:l?.name||'',seasons:directory.entries,members});}
 if(!['preview','save'].includes(input.action))return r(400,{error:'Invalid import action'});
 const season=resolveSeason(directory,input.ref,input.name);
 if(season.error)return r(400,{error:season.error});
 const partial=input.partial===true;
 const existing=await official(db,league,season.ref);
 const {records,errors,pending,skipped}=validateHistoryRows(input.rows,members,catalog,{partial});
 const officialReason=type=>type==='draft'&&existing.draft?'Official draft picks already exist for this season.':type==='champion'&&existing.champion?'An official frozen champion already exists.':null;
 if(partial){
  for(let i=records.length-1;i>=0;i--){const rec=records[i],reason=officialReason(rec.type);if(reason){skipped.push({reason,original:{type:rec.type,coach:rec.coach,team:rec.team,pokemon:rec.pokemon?.name||''}});records.splice(i,1);}}
  for(let i=pending.length-1;i>=0;i--){const reason=officialReason(pending[i].original.type);if(reason){skipped.push({...pending[i],reason});pending.splice(i,1);}}
 }else{
  if(existing.draft&&records.some(x=>x.type==='draft'))errors.push('Official draft picks already exist for this season. Import only missing awards to avoid duplicate draft records.');
  if(existing.champion&&records.some(x=>x.type==='champion'))errors.push('An official frozen champion already exists. Do not import a second champion.');
 }
 if(errors.length)return r(200,{valid:false,errors,records:[],pending,skipped});
 // Pending evidence stays in the admin-only history document without a userId.
 // Career and trophy projections only read verified record types/owner IDs.
 const stored=[...records,...pending.map(x=>({type:'pending',original:x.original,reason:x.reason}))];
 if(!stored.length)return r(200,{valid:false,errors:['No verified or pending records to save.'],records:[],pending,skipped});
 const token=await hash({league,actor,season,stored,skipped});
 if(input.action==='preview')return r(200,{valid:true,errors:[],season,records,pending,skipped,token});
 if(input.confirm!==true||input.token!==token||input.revision!==season.revision)return r(409,{error:'The import or directory changed. Preview the records again.'});
 // One atomic upsert, guarded against role removal, season changes and
 // concurrent editors. Never changes official drafts, standings or awards.
 const existsGuard=season.ref.startsWith('season:')?" AND EXISTS (SELECT 1 FROM league_seasons s WHERE s.id=? AND s.league_id=? AND s.status NOT IN ('active','draft'))":season.ref.startsWith('legacy:')?" AND EXISTS (SELECT 1 FROM sbl_legacy_seasons s WHERE s.id=? AND s.league_id=? AND s.status NOT IN ('active','draft'))":"";
 const binds=existsGuard?[season.ref.split(':')[1],league]:[];
 const update=await db.prepare("INSERT INTO lamina_career_history_imports(league_id,season_ref,season_name,records,revision,updated_by) SELECT ?,?,?,?,1,? WHERE "+adminGuard+existsGuard+" AND (?=0 OR EXISTS(SELECT 1 FROM lamina_career_history_imports WHERE league_id=? AND season_ref=? AND revision=?)) ON CONFLICT(league_id,season_ref) DO UPDATE SET season_name=excluded.season_name,records=excluded.records,revision=lamina_career_history_imports.revision+1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP WHERE lamina_career_history_imports.revision=?").bind(league,season.ref,season.name,JSON.stringify(stored),actor,league,actor,...binds,season.revision,league,season.ref,season.revision,season.revision).run();
 return update.meta?.changes===1?r(200,{saved:true,ref:season.ref}):r(409,{error:'Import changed. Preview again.'});
}
export async function handleCareerHistoryAdmin(req,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return send(r(404,{error:'Not found'}));
 if(!['GET','POST'].includes(req.method))return send(r(405,{error:'Method not allowed'}));
 const league=new URL(req.url).pathname.split('/').at(-1);if(!uuid.test(league))return send(r(400,{error:'Invalid league'}));
 if(req.method==='POST'&&(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json')))return send(r(403,{error:'Same-origin JSON request required'}));
 try{
  const session=await getSession(req,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!await authorizedPilotAccount(env,u))return send(r(401,{error:'Sign in first'}));
  if(!env.AUTH_DB)return send(r(503,{error:'History storage unavailable'}));
  let input=null;if(req.method==='POST'){const raw=await req.text();if(raw.length>340000)return send(r(413,{error:'Import too large'}));try{input=JSON.parse(raw);}catch{return send(r(400,{error:'Invalid JSON'}));}if(!input||typeof input!=='object')return send(r(400,{error:'Invalid import'}));}
  return send(await careerHistoryAdmin(env.AUTH_DB,league,u.id,input));
 }catch(e){console.warn('[Lamina career history]',e?.message||'unknown');return send(r(503,{error:'Historical career imports unavailable. Check migration 015 and retry.'}));}
}
