import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getPlatformProxy} from 'wrangler';
import {MVP_SETUP_SQL} from '../worker/lamina-mvp-setup.mjs';
import {castPilotAdminBallot,castPilotCoachBallot,setPilotMvpWindow,loadPilotMvp} from '../worker/lamina-mvp.mjs';
test('actual local D1 confirms MVP insert and update with audit triggers, and rejects zero-row writes',{timeout:30000},async()=>{
 const mf=await getPlatformProxy({configPath:'wrangler.jsonc',persist:false,remoteBindings:false});
 try{
  const db=mf.env.AUTH_DB,id=()=>crypto.randomUUID(),league=id(),season=id(),admin=id(),coach=id(),rival=id(),a=id(),b=id();
  const email='admin@example.test',ce='coach@example.test',re='rival@example.test';
  const sql=readFileSync(new URL('../d1/001_staging_schema.sql',import.meta.url),'utf8').split('\n').filter(l=>!l.trim().startsWith('--')).join('\n');
  const statements=sql.split(';').map(x=>x.trim()).filter(Boolean);
  for(let i=0;i<statements.length;i+=40)await db.batch(statements.slice(i,i+40).map(s=>db.prepare(s)));
  await db.batch(MVP_SETUP_SQL.map(s=>db.prepare(s)));
  for(const [user,e] of [[admin,email],[coach,ce],[rival,re]])await db.prepare('INSERT INTO legacy_auth_users(id,email) VALUES (?,?)').bind(user,e).run();
  await db.prepare('INSERT INTO leagues(id,name,created_by) VALUES (?,?,?)').bind(league,'Test league',admin).run();
  const data=JSON.stringify({settings:{fixture:{rounds:[{week:'1',matches:[{home:'Alpha',away:'Beta'}]}]},rosters:{Alpha:[{name:'Pikachu'},{name:'Gengar'},{name:'Eevee'}],Beta:[{name:'Mew'},{name:'Ditto'},{name:'Dragonite'}]}}});
  await db.prepare('INSERT INTO league_seasons(id,league_id,season_key,name,data) VALUES (?,?,?,?,?)').bind(season,league,'1','Season 1',data).run();
  for(const [user,role] of [[admin,'commissioner'],[coach,'player'],[rival,'player']]){
   await db.prepare("INSERT INTO league_members(id,league_id,user_id,role,status) VALUES (?,?,?,?,'active')").bind(id(),league,user,role).run();
   await db.prepare("INSERT INTO league_season_memberships(league_id,season_id,user_id,status) VALUES (?,?,?,?)").bind(league,season,user,user===admin?'sitting_out':'participating').run();
  }
  for(const [franchise,name,user] of [[a,'Alpha',coach],[b,'Beta',rival]]){
   await db.prepare('INSERT INTO franchises(id,league_id,name) VALUES (?,?,?)').bind(franchise,league,name).run();
   await db.prepare('INSERT INTO franchise_assignments(id,league_id,franchise_id,user_id) VALUES (?,?,?,?)').bind(id(),league,franchise,user).run();
  }
  const game={seasonId:season,week:'1',home:'Alpha',away:'Beta'},ballot={...game,picks:['Pikachu','Mew','Ditto']};
  const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.body));};
  await expect(setPilotMvpWindow(db,admin,email,league,{...game,open:true}),200);
  await expect(castPilotAdminBallot(db,admin,email,league,ballot),200);
  await expect(castPilotAdminBallot(db,admin,email,league,{...ballot,picks:['Mew','Pikachu','Ditto']}),200);
  await expect(castPilotCoachBallot(db,coach,ce,league,ballot),200);
  await expect(castPilotCoachBallot(db,admin,email,league,{...ballot,franchise:'Beta',reference:'Discord test',confirm:true},{manual:true}),200);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM admin_logs WHERE action_type='mvp_discord_ballot' AND admin_id=?").bind(admin).first()).n,1);
  const result=await loadPilotMvp(db,admin,email,league);
  assert.deepEqual(result.body.matches[0].ballotProgress,{coaches:2,admins:1,complete:true});
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_ballots').first()).n,3);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_event_log').first()).n,5);
  await expect(setPilotMvpWindow(db,admin,email,league,{...game,open:false}),200);
  await expect(castPilotAdminBallot(db,admin,email,league,ballot),409);
  await expect(castPilotCoachBallot(db,coach,ce,league,ballot),409);
 }finally{await mf.dispose();}
});
