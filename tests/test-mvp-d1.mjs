import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {loadPilotMvp,loadPrivateMvp,castPilotCoachBallot,castPilotAdminBallot,setPilotMvpWindow,handlePilotMvp,verifyPicks,manageMvpPolicy,mvpWritesEnabled} from '../worker/lamina-mvp.mjs';
const A='11111111-1111-4111-8111-111111111111';
const B='22222222-2222-4222-8222-222222222222';
const COACH='33333333-3333-4333-8333-333333333333';
const RIVAL='44444444-4444-4444-8444-444444444444';
const ADMIN='55555555-5555-4555-8555-555555555555';
const EMAIL='pilot@example.test';
const seasonData=JSON.stringify({settings:{
 fixture:{rounds:[{week:'1',matches:[{home:'Alpha',away:'Beta'}]}]},
 rosters:{Alpha:[{name:'Pikachu'},{name:'Gengar'},{name:'Eevee'}],Beta:[{name:'Dragonite'},{name:'Mew'},{name:'Ditto'}]}
}});
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`
 CREATE TABLE legacy_auth_users(id TEXT,email TEXT);
 CREATE TABLE profiles(id TEXT PRIMARY KEY,username TEXT);
 CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,role TEXT,status TEXT,member_type TEXT);
 CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT,assigned_at TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,name TEXT,status TEXT);
 CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,season_key TEXT,name TEXT,status TEXT,data TEXT,created_at TEXT,updated_at TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE sbl_mvp_matches(league_id TEXT,season_id TEXT,week TEXT,home_team TEXT,away_team TEXT,voting_open INTEGER,updated_by TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
   PRIMARY KEY(league_id,season_id,week,home_team,away_team));
 CREATE TABLE sbl_mvp_ballots(league_id TEXT,season_id TEXT,week TEXT,home_team TEXT,away_team TEXT,voter_id TEXT,voter_role TEXT,first_pick TEXT,second_pick TEXT,third_pick TEXT,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
   PRIMARY KEY(league_id,season_id,week,home_team,away_team,voter_id,voter_role));
 CREATE UNIQUE INDEX sbl_mvp_one_admin_per_game ON sbl_mvp_ballots(league_id,season_id,week,home_team,away_team) WHERE voter_role='admin';
`);
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(A,'League A','active');
 sqlite.prepare('INSERT INTO leagues VALUES (?,?,?)').run(B,'League B','active');
 for(const id of [COACH,RIVAL,ADMIN]){
  sqlite.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(id,EMAIL);
  sqlite.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(A,id,id===ADMIN?'commissioner':'coach','active','player');
  sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(A,'s1',id,'participating');
 }
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run('f1',A,'Alpha','active');
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run('f2',A,'Beta','active');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(A,'f1',COACH,'active','2026-01-01');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(A,'f2',RIVAL,'active','2026-01-01');
 sqlite.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?,?,?)').run('s1',A,'s1','Season 1','active',seasonData,'2026-01-01','2026-01-01');
 const audit=readFileSync(new URL('../d1/003_mvp_audit.sql',import.meta.url),'utf8');
 sqlite.exec(audit);
 sqlite.exec(readFileSync(new URL('../d1/005_mvp_publication.sql',import.meta.url),'utf8'));
 const db={prepare(sql){return{bind(...args){return{
  async first(){return sqlite.prepare(sql).get(...args)||null},
  async all(){return {results:sqlite.prepare(sql).all(...args)}},
  async run(){return sqlite.prepare(sql).run(...args)}
 }}}}};
 sqlite.exec('CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT)');
 db.batch=async stmts=>{sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}};
 return {sqlite,db};
}
const ballot={operation:'coach-ballot',seasonId:'s1',week:'1',home:'Alpha',away:'Beta',picks:['Pikachu','Dragonite','Ditto']};
const win={operation:'window',seasonId:'s1',week:'1',home:'Alpha',away:'Beta',open:true};
const request=(method,body,league=A)=>new Request('https://example.test/api/pilot/mvp/'+league,{method,headers:method==='POST'?{'content-type':'application/json'}:{},body:method==='POST'?JSON.stringify(body):undefined});
const auth=(id,email=EMAIL)=>async()=>({session:{id:'sess'},user:{id,email}});
test('published fixture and roster bounds validate 3 distinct eligible Pokémon',()=>{
 assert.deepEqual(verifyPicks(seasonData,{home:'Alpha',away:'Beta'},ballot.picks),ballot.picks);
 assert.equal(verifyPicks(seasonData,{home:'Alpha',away:'Beta'},['Pikachu','pikachu','Ditto']),null);
 assert.equal(verifyPicks(seasonData,{home:'Alpha',away:'Beta'},['Pikachu','Ditto','Not In Roster']),null);
});
test('only the authenticated coach sees their own ballot; other coaches votes stay private',async()=>{
 const {db,sqlite}=fixture();
 assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,A,win)).status,200);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,200);
 assert.equal((await castPilotCoachBallot(db,RIVAL,EMAIL,A,{...ballot,picks:['Mew','Gengar','Eevee']})).status,200);
 const mine=await loadPilotMvp(db,COACH,EMAIL,A);
 assert.equal(mine.status,200);
 assert.equal(mine.body.matches.length,1);
 assert.equal(mine.body.matches[0].ownBallots.length,1);
 assert.equal(mine.body.matches[0].ownBallots[0].firstPick,'Pikachu');
 const manager=await loadPilotMvp(db,ADMIN,EMAIL,A);
 assert.deepEqual(manager.body.matches[0].ownBallots,[]);
 assert.deepEqual(manager.body.matches[0].candidates,[]);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_event_log').get().n,3);
});
test('coach vote replaces existing while open, never after close',async()=>{
 const {db,sqlite}=fixture();
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,200);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,{...ballot,picks:['Eevee','Mew','Gengar']})).status,200);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_ballots').get().n,1);
 assert.equal(sqlite.prepare('SELECT first_pick FROM sbl_mvp_ballots').get().first_pick,'Eevee');
 assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,A,{...win,open:false})).status,200);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,409);
 assert.equal(sqlite.prepare('SELECT first_pick FROM sbl_mvp_ballots').get().first_pick,'Eevee');
 assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sbl_mvp_event_log WHERE event_type='ballot_updated'").get().n,1);
});
test('sitouts, unassigned members, unauthorized league and admin-only window are blocked',async()=>{
 const {db,sqlite}=fixture();
 assert.equal((await setPilotMvpWindow(db,COACH,EMAIL,A,win)).status,404);
 assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,B,win)).status,404);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,B,ballot)).status,404);
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 sqlite.prepare("UPDATE league_season_memberships SET status='sitting_out' WHERE user_id=?").run(COACH);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,403);
 sqlite.prepare("UPDATE league_season_memberships SET status='participating' WHERE user_id=?").run(COACH);
 sqlite.prepare("UPDATE franchise_assignments SET status='vacated' WHERE user_id=?").run(COACH);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,403);
});
test('handler refuses mutation when default-off, rejects outsiders and never queries before auth',async()=>{
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:{prepare(){throw Error('must not query')}}};
 assert.equal((await handlePilotMvp(request('POST',ballot),env,{},auth(COACH))).status,423);
 assert.equal((await handlePilotMvp(request('GET'),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotMvp(request('GET'),env,{},auth(COACH,'not-pilot@test.invalid'))).status,403);
 assert.equal((await handlePilotMvp(request('POST',ballot),{...env,LAMINA_WRITE_PILOT_ENABLED:'true'}, {},async()=>null)).status,401);
 const config=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
 assert.doesNotMatch(config,/LAMINA_WRITE_PILOT_ENABLED/);
});
test('MVP audit does not contain private vote selections or permit user-supplied voter IDs',async()=>{
 const {db,sqlite}=fixture();
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 await castPilotCoachBallot(db,COACH,EMAIL,A,{...ballot,voterId:ADMIN});
 const events=sqlite.prepare('SELECT * FROM sbl_mvp_event_log').all();
 assert.ok(!JSON.stringify(events).includes('Pikachu'));
 assert.equal(sqlite.prepare('SELECT voter_id AS id FROM sbl_mvp_ballots').get().id,COACH);
});

test('admin ballot is unique, only its author can replace it, and closed totals exclude open votes',async()=>{
 const {db,sqlite}=fixture();
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 assert.equal((await castPilotAdminBallot(db,COACH,EMAIL,A,ballot)).status,404);
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,ballot)).status,200);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,200);
 assert.deepEqual((await loadPilotMvp(db,RIVAL,EMAIL,A)).body.totals,[]);
 sqlite.prepare("UPDATE league_members SET role='manager' WHERE user_id=?").run(RIVAL);
 assert.equal((await castPilotAdminBallot(db,RIVAL,EMAIL,A,ballot)).status,403);
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,{...ballot,picks:['Mew','Eevee','Gengar']})).status,200);
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,{...win,open:false});
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,ballot)).status,409);
 assert.deepEqual((await loadPilotMvp(db,RIVAL,EMAIL,A)).body.totals,[]);
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,{...win,operation:'release'})).status,409);
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 await castPilotCoachBallot(db,RIVAL,EMAIL,A,{...ballot,picks:['Mew','Gengar','Eevee']});
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,{...win,open:false});
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,{...win,operation:'release'})).status,200);
 const totals=(await loadPilotMvp(db,RIVAL,EMAIL,A)).body.totals;
 assert.equal(totals.reduce((n,x)=>n+x.points,0),18);
 assert.equal(totals.find(x=>x.name==='Mew').points,6);
 assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,A,win)).status,409);
 assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sbl_mvp_ballots WHERE voter_role='admin'").get().n,1);
});
test('stale season payloads and missing audit migration fail closed',async()=>{
 const {db,sqlite}=fixture();
 assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,A,{...win,seasonId:'old'})).status,409);
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,{...ballot,seasonId:'old'})).status,409);
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:db,LAMINA_WRITE_PILOT_ENABLED:'true'};
 assert.equal((await (await handlePilotMvp(request('GET'),env,{},auth(COACH))).json()).writeAvailable,true);
 assert.equal((await handlePilotMvp(request('POST',ballot),env,{},auth(COACH))).status,403);
 sqlite.exec('DROP TRIGGER mvp_vote_insert_audit');
 assert.equal((await (await handlePilotMvp(request('GET'),env,{},auth(COACH))).json()).writeAvailable,false);
 assert.equal((await handlePilotMvp(request('POST',ballot),env,{},auth(COACH))).status,423);
});

test('without publication migration, closed ballots never leak',async()=>{
 const {db,sqlite}=fixture();
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 await castPilotCoachBallot(db,COACH,EMAIL,A,ballot);
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,{...win,open:false});
 sqlite.exec('DROP TABLE lamina_mvp_publications');
 const response=await loadPilotMvp(db,RIVAL,EMAIL,A,{writeAvailable:true});
 assert.deepEqual(response.body.totals,[]);assert.equal(response.body.writeAvailable,false);
 assert.deepEqual(response.body.matches[0].ownBallots,[]);
});
test('admin playing a fixture has a personal ballot but cannot be its reviewer',async()=>{
 const {db,sqlite}=fixture();
 sqlite.prepare("UPDATE league_members SET role='manager' WHERE user_id=?").run(COACH);
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,200);
 assert.equal((await castPilotAdminBallot(db,COACH,EMAIL,A,ballot)).status,403);
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,ballot)).status,200);
 assert.equal((await loadPilotMvp(db,COACH,EMAIL,A)).body.matches[0].canAdminVote,false);
});

test('independent MVP gate and emergency stop',()=>{assert.equal(mvpWritesEnabled({}),false);assert.equal(mvpWritesEnabled({LAMINA_MVP_WRITE_ENABLED:'true'}),true);assert.equal(mvpWritesEnabled({LAMINA_MVP_WRITE_ENABLED:'false',LAMINA_WRITE_PILOT_ENABLED:'true'}),false);});
test('independent MVP gate retains private votes and requires installed schemas',async()=>{const {db,sqlite}=fixture();const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:db,LAMINA_MVP_WRITE_ENABLED:'true'};const get=()=>handlePilotMvp(request('GET'),env,{},auth(COACH));assert.equal((await (await get()).json()).writeAvailable,true);sqlite.exec('DROP TRIGGER mvp_vote_insert_audit');const r=await (await get()).json();assert.equal(r.writeAvailable,false);assert.equal(r.activation.auditInstalled,false);assert.deepEqual(r.totals,[]);});

test('selected reviewer pool excludes unselected admins without changing coach eligibility',async()=>{const {db,sqlite}=fixture();sqlite.prepare('UPDATE league_seasons SET data=?').run(JSON.stringify({...JSON.parse(seasonData),settings:{...JSON.parse(seasonData).settings,mvpReviewerIds:[]}}));const res=await loadPilotMvp(db,ADMIN,EMAIL,A);assert.deepEqual(res.body.reviewerSelection,[]);assert.equal(res.body.reviewerWorkloads[0].selected,false);assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,A,win)).status,409);assert.equal((await loadPilotMvp(db,COACH,EMAIL,A)).body.matches[0].canCoachVote,true);});

test('reviewer selection saves atomically, clears unsubmitted assignments and preserves cast ballots',async()=>{
 const {db,sqlite}=fixture();
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 const body={operation:'reviewers',seasonId:'s1',reviewerIds:[],previousReviewerIds:null};
 assert.equal((await manageMvpPolicy(db,COACH,EMAIL,A,body)).status,404);
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,{...body,reviewerIds:[COACH]})).status,400);
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,body)).status,200);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM lamina_mvp_assignments').get().n,0);
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,body)).status,409);
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,{...body,reviewerIds:[ADMIN],previousReviewerIds:[]})).status,200);
 await manageMvpPolicy(db,ADMIN,EMAIL,A,{operation:'assign',seasonId:'s1'});
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,ballot)).status,200);
 assert.equal((await manageMvpPolicy(db,ADMIN,EMAIL,A,{...body,previousReviewerIds:[ADMIN]})).status,200);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM lamina_mvp_assignments').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_ballots').get().n,1);
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,ballot)).status,403);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,200);
 assert.deepEqual((await loadPilotMvp(db,COACH,EMAIL,A)).body.totals,[]);
});

function completedReplay(sqlite){
 sqlite.exec('CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);CREATE TABLE showdown_account_aliases(league_id TEXT,user_id TEXT,showdown_username TEXT);');
 sqlite.prepare('INSERT INTO showdown_account_aliases VALUES (?,?,?)').run(A,COACH,'alpha');
 sqlite.prepare('INSERT INTO showdown_account_aliases VALUES (?,?,?)').run(A,RIVAL,'beta');
 const replay={week:'1',players:{p1:'alpha',p2:'beta'},winner:'alpha',teamRoster:{p1:['Pikachu','Gengar','Eevee'],p2:['Dragonite','Mew','Ditto']},mons:{a:{side:'p1',species:'Pikachu',deaths:0},b:{side:'p2',species:'Mew',deaths:1}}};
 sqlite.prepare('INSERT INTO league_replays VALUES (?,?,?,?)').run(A,'s1','gen9-12345',JSON.stringify(replay));
}
test('automatic voting opens verified completed fixtures without manual windows and blocks unplayed matches',async()=>{
 const {db,sqlite}=fixture();completedReplay(sqlite);
 const opts={automatic:true},before=await loadPilotMvp(db,COACH,EMAIL,A,opts);assert.equal(before.body.matches[0].votingOpen,true);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_matches').get().n,0);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot,opts)).status,200);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,{...ballot,picks:['Mew','Eevee','Ditto']},opts)).status,200);
 assert.equal((await loadPilotMvp(db,RIVAL,EMAIL,A,opts)).body.matches[0].ownBallots.length,0);
 sqlite.exec('DELETE FROM league_replays');assert.equal((await loadPilotMvp(db,COACH,EMAIL,A,opts)).body.matches[0].votingOpen,false);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot,opts)).status,409);
});
test('automatic voting closes only by authorized season action, cannot be manually reopened',async()=>{
 const {db,sqlite}=fixture();completedReplay(sqlite);
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:db,LAMINA_MVP_WRITE_ENABLED:'true',LAMINA_MVP_SEASON_VOTING_ENABLED:'true'};
 const post=(id,p)=>handlePilotMvp(new Request('https://example.test/api/pilot/mvp/'+A,{method:'POST',headers:{'content-type':'application/json',origin:'https://example.test'},body:JSON.stringify(p)}),env,{},auth(id));
 assert.equal((await post(COACH,ballot)).status,200);const p={operation:'close-season',seasonId:'s1',confirm:true};
 assert.equal((await post(COACH,p)).status,404);assert.equal((await post(ADMIN,p)).status,409);
 assert.equal((await post(ADMIN,{operation:'assign',seasonId:'s1'})).status,200);
 assert.equal((await post(RIVAL,ballot)).status,200);
 assert.equal((await post(ADMIN,{...ballot,operation:'admin-ballot'})).status,200);
 assert.equal((await post(ADMIN,p)).status,200);
 assert.equal((await post(COACH,ballot)).status,409);assert.equal((await post(ADMIN,win)).status,409);
 assert.equal(sqlite.prepare('SELECT voting_open FROM sbl_mvp_matches').get().voting_open,0);
});

test('two playing admins are player voters; a sitting-out third admin is the sole independent reviewer',async()=>{
 const {db,sqlite}=fixture();
 sqlite.prepare("UPDATE league_members SET role='manager' WHERE user_id IN (?,?)").run(COACH,RIVAL);
 sqlite.prepare("UPDATE league_season_memberships SET status='sitting_out' WHERE user_id=?").run(ADMIN);
 assert.equal((await setPilotMvpWindow(db,ADMIN,EMAIL,A,win)).status,200);
 const review=await loadPilotMvp(db,ADMIN,EMAIL,A,{writeAvailable:true});
 assert.equal(review.body.viewer.participating,false);
 assert.equal(review.body.matches[0].canCoachVote,false);
 assert.equal(review.body.matches[0].canAdminVote,true);
 assert.equal((await castPilotCoachBallot(db,ADMIN,EMAIL,A,ballot)).status,403);
 for(const id of [COACH,RIVAL]){
  assert.equal((await castPilotCoachBallot(db,id,EMAIL,A,ballot)).status,200);
  assert.equal((await castPilotAdminBallot(db,id,EMAIL,A,ballot)).status,403);
 }
 assert.equal((await castPilotAdminBallot(db,ADMIN,EMAIL,A,ballot)).status,200);
 const status=(await loadPilotMvp(db,ADMIN,EMAIL,A)).body;
 assert.deepEqual(status.matches[0].ballotProgress,{coaches:2,admins:1,complete:true});
 assert.equal(status.allBallotsComplete,true);
 assert.equal((await loadPilotMvp(db,COACH,EMAIL,A)).body.matches[0].ownBallots.length,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sbl_mvp_ballots').get().n,3);
});
test('a second owner of the same franchise cannot submit an extra coach ballot',async()=>{
 const {db,sqlite}=fixture();
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 await castPilotCoachBallot(db,COACH,EMAIL,A,ballot);
 const duplicate='66666666-6666-4666-8666-666666666666';
 sqlite.prepare('INSERT INTO legacy_auth_users VALUES (?,?)').run(duplicate,EMAIL);
 sqlite.prepare('INSERT INTO league_members VALUES (?,?,?,?,?)').run(A,duplicate,'player','active','player');
 sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(A,'s1',duplicate,'participating');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?,?)').run(A,'f1',duplicate,'active','2026-01-01');
 assert.equal((await castPilotCoachBallot(db,duplicate,EMAIL,A,ballot)).status,409);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sbl_mvp_ballots').get().n,1);
});

test('Discord manual entry is one coach ballot with separate actor audit and explicit replacement',async()=>{
 const {db,sqlite}=fixture();await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 const p={...ballot,franchise:'Alpha',confirm:true,reference:'Discord message reference'};
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,p,{manual:true})).status,404);
 assert.equal((await castPilotCoachBallot(db,ADMIN,EMAIL,A,p,{manual:true})).status,200);
 assert.equal(sqlite.prepare('SELECT voter_id FROM sbl_mvp_ballots').get().voter_id,COACH);
 assert.equal(sqlite.prepare("SELECT admin_id FROM admin_logs WHERE action_type='mvp_discord_ballot'").get().admin_id,ADMIN);
 const privateView=await loadPrivateMvp(db,ADMIN,EMAIL,A);assert.equal(privateView.status,200);assert.equal(privateView.body.ballotCount,1);assert.equal(privateView.body.totals.reduce((n,x)=>n+x.points,0),6);assert.equal(privateView.body.matches[0].votes[0].source,'discord');
 assert.equal((await loadPrivateMvp(db,COACH,EMAIL,A)).status,404);assert.equal((await loadPrivateMvp(db,ADMIN,EMAIL,B)).status,404);
 const normal=await loadPilotMvp(db,RIVAL,EMAIL,A);assert.equal(normal.body.totals.length,0);assert.equal(normal.body.matches[0].ownBallots.length,0);assert.equal(normal.body.matches[0].votes,undefined);
 assert.equal((await castPilotCoachBallot(db,ADMIN,EMAIL,A,p,{manual:true})).status,409);
 const saved=privateView.body.matches[0].votes[0],replace={...p,replace:true,expectedPicks:saved.picks,expectedSubmittedAt:saved.submittedAt,picks:['Mew','Gengar','Eevee']};
 assert.equal((await castPilotCoachBallot(db,ADMIN,EMAIL,A,replace,{manual:true})).status,200);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sbl_mvp_ballots').get().n,1);
 assert.equal((await castPilotCoachBallot(db,ADMIN,EMAIL,A,replace,{manual:true})).status,409);
 assert.equal((await castPilotCoachBallot(db,COACH,EMAIL,A,ballot)).status,200);
 assert.equal((await loadPrivateMvp(db,ADMIN,EMAIL,A)).body.matches[0].votes[0].source,'website_or_imported');
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,{...win,open:false});
 assert.equal((await castPilotCoachBallot(db,ADMIN,EMAIL,A,{...p,replace:true,expectedPicks:ballot.picks,expectedSubmittedAt:sqlite.prepare('SELECT submitted_at FROM sbl_mvp_ballots').get().submitted_at},{manual:true})).status,409);
 assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM admin_logs WHERE action_type='mvp_discord_ballot'").get().n,2);
});

test('dedicated private MVP endpoint enforces admin role and returns JSON, legacy query remains supported',async()=>{
 const {db}=fixture(),env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:EMAIL,AUTH_DB:db,LAMINA_MVP_WRITE_ENABLED:'true'};
 await setPilotMvpWindow(db,ADMIN,EMAIL,A,win);
 await castPilotCoachBallot(db,ADMIN,EMAIL,A,{...ballot,franchise:'Alpha',confirm:true,reference:'Discord test'},{manual:true});
 const call=(id,path,method='GET')=>handlePilotMvp(new Request('https://example.test/api/pilot/mvp/'+A+path,{method}),env,{},id?auth(id):async()=>null);
 for(const suffix of ['/private','?private=1']){
  const r=await call(ADMIN,suffix);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/application\/json/);assert.match(r.headers.get('cache-control'),/no-store/);const body=await r.json();assert.equal(body.private,true);assert.equal(body.matches[0].votes[0].source,'discord');
  assert.equal((await call(COACH,suffix)).status,404);assert.equal((await call(null,suffix)).status,401);assert.equal((await call(ADMIN,suffix,'POST')).status,405);
 }
 const ordinary=await call(COACH,'');assert.equal((await ordinary.json()).private,undefined);
});
