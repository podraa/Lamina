import {siteAdminFor} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {readSeasonSnapshot,projectRosters,ownershipKey} from './lamina-ownership.mjs';
import {reviewedParsers} from './generated-parsers/index.mjs';
const required={table:['legacy_auth_users','user','account','session','verification','rateLimit','lamina_account_access','profiles','leagues','league_members','franchises','franchise_assignments','league_seasons','league_season_memberships','league_member_preferences','match_prep_layouts','match_prep_notes','match_prep_items','pokemon_catalog','pokemon_catalog_meta','pokemon_moves','pokemon_learnsets','replay_parser_versions','replay_parser_active','replays','league_replays','sbl_mvp_ballots','sbl_mvp_matches','sbl_mvp_event_log','lamina_mvp_assignments','lamina_mvp_publications','admin_logs'],trigger:['mvp_vote_insert_audit','mvp_vote_update_audit','mvp_window_insert_audit','mvp_window_update_audit','lamina_mvp_lock_reopen','lamina_mvp_lock_insert','lamina_mvp_lock_update'],index:['sbl_mvp_one_admin_per_game','franchise_assignments_one_active_franchise','franchise_assignments_one_active_user']};
const first=async(db,q,...v)=>db.prepare(q).bind(...v).first();
const count=async(db,q,...v)=>Number((await first(db,q,...v))?.n||0);
export async function infrastructureAudit(db){
 const objects=(await db.prepare("SELECT name,type FROM sqlite_master WHERE type IN ('table','trigger','index')").all()).results||[];
 const missing=Object.entries(required).flatMap(([type,names])=>names.filter(name=>!objects.some(o=>o.type===type&&o.name===name)));
 const checks=[];
 function add(id,label,status,detail){checks.push({id,label,status,detail});}
 add('schema','Required database objects',missing.length?'blocked':'pass',missing.length?missing.join(', '):'Required auth, catalogue, ownership and MVP objects present.');
 async function check(id,label,fn){try{await fn();}catch{add(id,label,'blocked','Check unavailable; verify schema and live data.');}}
 await check('accounts','Account identity and access',async()=>{
  const missingGrant=await count(db,`SELECT COUNT(*) n FROM legacy_auth_users l WHERE EXISTS(SELECT 1 FROM league_members m WHERE m.user_id=l.id AND m.status='active') AND NOT EXISTS(SELECT 1 FROM lamina_account_access g JOIN "user" u ON u.id=g.user_id JOIN "account" a ON a."userId"=u.id AND a."providerId"='credential' AND a."accountId"=u.id WHERE g.user_id=l.id AND g.status='active' AND lower(u.email)=lower(l.email))`);
  const mismatched=await count(db,`SELECT COUNT(*) n FROM lamina_account_access g LEFT JOIN legacy_auth_users l ON l.id=g.user_id LEFT JOIN "user" u ON u.id=g.user_id WHERE g.status='active' AND (l.id IS NULL OR u.id IS NULL OR lower(l.email)<>lower(u.email))`);
  add('accounts','Account identity and access',missingGrant||mismatched?'review':'pass',missingGrant+' active-member identities without a usable grant; '+mismatched+' inconsistent grants. Revoked accounts are never restored automatically.');
 });
 await check('ownership','Active ownership integrity',async()=>{
  const invalid=await count(db,`SELECT COUNT(*) n FROM franchise_assignments a WHERE a.status='active' AND (NOT EXISTS(SELECT 1 FROM league_members m WHERE m.user_id=a.user_id AND m.league_id=a.league_id AND m.status='active') OR NOT EXISTS(SELECT 1 FROM franchises f WHERE f.id=a.franchise_id AND f.league_id=a.league_id AND f.status='active'))`);
  const duplicate=await count(db,`SELECT COUNT(*) n FROM (SELECT league_id,user_id FROM franchise_assignments WHERE status='active' GROUP BY league_id,user_id HAVING count(*)>1 UNION ALL SELECT league_id,franchise_id FROM franchise_assignments WHERE status='active' GROUP BY league_id,franchise_id HAVING count(*)>1)`);
  const multiple=await count(db,`SELECT COUNT(*) n FROM (SELECT league_id FROM league_seasons WHERE status='active' GROUP BY league_id HAVING count(*)>1)`);
  add('ownership','Active ownership integrity',invalid||duplicate||multiple?'blocked':'pass',invalid+' invalid assignments; '+duplicate+' conflicting ownership groups; '+multiple+' leagues with multiple active seasons.');
 });
 await check('catalogue','Catalogue data and roster coverage',async()=>{
  const m=await first(db,'SELECT active_version AS version,species_count AS species,move_count AS moves,learnset_count AS learnsets FROM pokemon_catalog_meta WHERE singleton=1');
  if(!m?.version){add('catalogue','Catalogue data and roster coverage','blocked','No active catalogue version.');return;}
  const [species,moves,learnsets,covered,seasons]=await Promise.all([
   count(db,'SELECT COUNT(*) n FROM pokemon_catalog WHERE source_version=?',m.version),
   count(db,'SELECT COUNT(*) n FROM pokemon_moves WHERE source_version=?',m.version),
   count(db,'SELECT COUNT(*) n FROM pokemon_learnsets WHERE source_version=?',m.version),
   db.prepare('SELECT pokemon_id FROM pokemon_catalog WHERE source_version=? LIMIT 3501').bind(m.version).all(),
   db.prepare("SELECT data FROM league_seasons WHERE status='active' LIMIT 101").all()]);
  if(covered.results.length>3500||seasons.results.length>100)throw Error('Audit bound exceeded');
  const ids=new Set(covered.results.map(x=>x.pokemon_id)),rostered=new Set();let invalid=0;
  for(const row of seasons.results){try{for(const t of projectRosters(readSeasonSnapshot(row.data)).teams)for(const mon of t.pokemon)rostered.add(ownershipKey(mon.name));}catch{invalid++;}}
  const absent=[...rostered].filter(x=>!ids.has(x)),mismatch=species!==Number(m.species)||moves!==Number(m.moves)||learnsets!==Number(m.learnsets);
  const status=!species||!moves||!learnsets||absent.length||invalid||mismatch?'blocked':'pass';
  add('catalogue','Catalogue data and roster coverage',status,'Version '+m.version+': '+species+' species, '+moves+' moves, '+learnsets+' learnset rows; '+absent.length+' missing roster forms; '+invalid+' invalid snapshots; manifest '+(mismatch?'counts differ':'counts match')+'.'+(absent.length?' Missing: '+absent.slice(0,30).join(', '):''));
 });
 await check('replays','Replay stores and active parser',async()=>{
  const parser=await first(db,'SELECT v.version_label AS version,v.sha256 AS sha,v.status,v.source_text AS source FROM replay_parser_active a JOIN replay_parser_versions v ON v.id=a.parser_id WHERE a.singleton=1');
  const checksum=parser?.source?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(parser.source)))).map(x=>x.toString(16).padStart(2,'0')).join(''):null;
  const ready=parser?.status==='deployed'&&checksum===parser.sha&&reviewedParsers.some(p=>p.version===parser.version&&p.sha===parser.sha);
  const conflict=await count(db,`SELECT COUNT(*) n FROM league_replays a JOIN replays b ON a.league_id=b.league_id AND a.season_id=b.season_id AND a.replay_id=b.replay_id JOIN league_seasons s ON s.id=a.season_id AND s.league_id=a.league_id AND s.status='active' WHERE json_valid(a.replay_data) AND json_valid(b.replay_data) AND (json_extract(a.replay_data,'$.winner') IS NOT json_extract(b.replay_data,'$.winner') OR json_extract(a.replay_data,'$.week') IS NOT json_extract(b.replay_data,'$.week') OR json_extract(a.replay_data,'$.weekOverride') IS NOT json_extract(b.replay_data,'$.weekOverride'))`);
  add('replays','Replay stores and active parser',!ready||conflict?'blocked':'pass',(ready?'Verified parser v'+parser.version:'No verified active parser')+'; '+conflict+' conflicting replay records.');
 });
 add('external','External cutover verification','review','Fresh source-system reconciliation, backup restore test and live user acceptance require operator verification. No automatic cutover or legacy deletion.');
 return {checks,readOnly:true,readyForReview:checks.every(c=>c.status!=='blocked'),backendCutoverComplete:false};
}
export async function handleInfrastructure(req,env,ctx,getSession){
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
 if(req.method!=='GET')return reply(405,{error:'Method not allowed'});if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 try{const s=await getSession(req,env,ctx),u=s?.user;if(!s?.session?.id||!u?.id)return reply(401,{error:'Sign in first'});if(!await authorizedPilotAccount(env,u)||!(await siteAdminFor(env.AUTH_DB,u.id)).isSiteAdmin)return reply(403,{error:'Site admin required'});return reply(200,await infrastructureAudit(env.AUTH_DB));}catch{return reply(503,{error:'Infrastructure audit unavailable'});}
}
