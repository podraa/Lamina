import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadAdminAccess} from './lamina-admin.mjs';
import {auditReady,mvpWritesEnabled} from './lamina-mvp.mjs';
import {policyReady} from './lamina-mvp-policy.mjs';
// Only these reviewed, idempotent staging schema statements are executable.
// No caller-supplied SQL, no updates to existing ballots or league rows.
export const MVP_SETUP_SQL=[
  "CREATE TABLE IF NOT EXISTS sbl_mvp_event_log (\n id TEXT PRIMARY KEY NOT NULL,\n league_id TEXT NOT NULL,\n season_id TEXT NOT NULL,\n week TEXT NOT NULL,\n home_team TEXT NOT NULL,\n away_team TEXT NOT NULL,\n actor_id TEXT,\n event_type TEXT NOT NULL CHECK(event_type IN ('ballot_added','ballot_updated','window_added','window_updated')),\n event_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,\n FOREIGN KEY(league_id) REFERENCES leagues(id),\n FOREIGN KEY(season_id) REFERENCES league_seasons(id)\n);",
  "CREATE INDEX IF NOT EXISTS sbl_mvp_event_scope_idx ON sbl_mvp_event_log(league_id,season_id,event_at DESC);",
  "CREATE TRIGGER IF NOT EXISTS mvp_vote_insert_audit AFTER INSERT ON sbl_mvp_ballots BEGIN\n INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)\n VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.voter_id,'ballot_added');\nEND;",
  "CREATE TRIGGER IF NOT EXISTS mvp_vote_update_audit AFTER UPDATE ON sbl_mvp_ballots BEGIN\n INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)\n VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.voter_id,'ballot_updated');\nEND;",
  "CREATE TRIGGER IF NOT EXISTS mvp_window_insert_audit AFTER INSERT ON sbl_mvp_matches BEGIN\n INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)\n VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.updated_by,'window_added');\nEND;",
  "CREATE TRIGGER IF NOT EXISTS mvp_window_update_audit AFTER UPDATE ON sbl_mvp_matches BEGIN\n INSERT INTO sbl_mvp_event_log(id,league_id,season_id,week,home_team,away_team,actor_id,event_type)\n VALUES(lower(hex(randomblob(16))),new.league_id,new.season_id,new.week,new.home_team,new.away_team,new.updated_by,'window_updated');\nEND;",
  "CREATE TABLE IF NOT EXISTS lamina_mvp_assignments(\n league_id TEXT NOT NULL,season_id TEXT NOT NULL,week TEXT NOT NULL,home_team TEXT NOT NULL,away_team TEXT NOT NULL,\n admin_id TEXT NOT NULL,assigned_by TEXT NOT NULL,assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,\n PRIMARY KEY(league_id,season_id,week,home_team,away_team),\n FOREIGN KEY(league_id) REFERENCES leagues(id) ON DELETE CASCADE,\n FOREIGN KEY(season_id) REFERENCES league_seasons(id) ON DELETE CASCADE\n);",
  "CREATE TABLE IF NOT EXISTS lamina_mvp_publications(\n league_id TEXT NOT NULL,season_id TEXT NOT NULL,week TEXT NOT NULL,home_team TEXT NOT NULL,away_team TEXT NOT NULL,\n released_by TEXT NOT NULL,released_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,\n PRIMARY KEY(league_id,season_id,week,home_team,away_team),\n FOREIGN KEY(league_id,season_id,week,home_team,away_team) REFERENCES sbl_mvp_matches(league_id,season_id,week,home_team,away_team) ON DELETE CASCADE\n);",
  "CREATE TRIGGER IF NOT EXISTS lamina_mvp_lock_reopen BEFORE UPDATE OF voting_open ON sbl_mvp_matches\n WHEN NEW.voting_open=1 AND EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=OLD.league_id AND p.season_id=OLD.season_id AND p.week=OLD.week AND p.home_team=OLD.home_team AND p.away_team=OLD.away_team)\n BEGIN SELECT RAISE(ABORT,'Released MVP result cannot reopen'); END;",
  "CREATE TRIGGER IF NOT EXISTS lamina_mvp_lock_insert BEFORE INSERT ON sbl_mvp_ballots\n WHEN EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=NEW.league_id AND p.season_id=NEW.season_id AND p.week=NEW.week AND p.home_team=NEW.home_team AND p.away_team=NEW.away_team)\n BEGIN SELECT RAISE(ABORT,'Released MVP result is immutable'); END;",
  "CREATE TRIGGER IF NOT EXISTS lamina_mvp_lock_update BEFORE UPDATE ON sbl_mvp_ballots\n WHEN EXISTS(SELECT 1 FROM lamina_mvp_publications p WHERE p.league_id=OLD.league_id AND p.season_id=OLD.season_id AND p.week=OLD.week AND p.home_team=OLD.home_team AND p.away_team=OLD.away_team)\n BEGIN SELECT RAISE(ABORT,'Released MVP result is immutable'); END;"
];
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
export async function mvpSetupStatus(db,env){
 const [auditInstalled,publicationInstalled]=await Promise.all([auditReady(db),policyReady(db)]);
 return {auditInstalled,publicationInstalled,writesEnabled:mvpWritesEnabled(env),ready:auditInstalled&&publicationInstalled&&mvpWritesEnabled(env)};
}
export async function handleMvpSetup(request,env,ctx,getSession){
 const url=new URL(request.url);
 // Keep this capability on the migration-test Worker, never the production host.
 if(env.AUTH_PILOT_ENABLED!=='true'||env.LAMINA_MVP_SETUP_ENABLED!=='true'||url.hostname!=='battle-tower-staging.poorvanshshukla9.workers.dev')return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(!env.AUTH_DB?.batch)return reply(503,{error:'Setup unavailable'});
 let session;try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,user))return reply(403,{error:'Outside pilot'});
 try{
  const access=await loadAdminAccess(env.AUTH_DB,user.id,user.email);
  if(access.status!==200||!access.body.siteAdmin?.isSiteAdmin)return reply(403,{error:'Site administrator required'});
  if(request.method==='GET')return reply(200,await mvpSetupStatus(env.AUTH_DB,env));
  if(request.headers.get('origin')!==url.origin)return reply(403,{error:'Invalid origin'});
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
  // Fixed confirmation, without reading arbitrary or unbounded payloads.
  if(request.headers.get('x-lamina-confirm')!=='install-mvp-schema')return reply(400,{error:'Explicit setup confirmation required'});
  const before=await mvpSetupStatus(env.AUTH_DB,env);
  if(!before.auditInstalled||!before.publicationInstalled)await env.AUTH_DB.batch(MVP_SETUP_SQL.map(sql=>env.AUTH_DB.prepare(sql)));
  const after=await mvpSetupStatus(env.AUTH_DB,env);
  return reply(after.auditInstalled&&after.publicationInstalled?200:503,{...after,saved:after.auditInstalled&&after.publicationInstalled});
 }catch(e){console.warn('[Lamina MVP setup]',e?.message||'unknown');return reply(503,{error:'MVP schema setup failed; check staging D1 configuration'});}
}
