import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {validSelection,validFixture,worksheetKey,readWorksheet,writeWorksheet,handleWorksheet} from '../worker/lamina-worksheet.mjs';
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);
const snapshot=JSON.stringify({settings:{rosters:{A:['Mew','Gengar'],B:['Scizor']},fixture:{rounds:[{week:1,matches:[{home:'A',away:'B'}]},{week:2,matches:[{home:'B',away:'A'}]}]}}});
async function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec("CREATE TABLE match_prep_notes(id TEXT PRIMARY KEY,user_id TEXT,league_id TEXT,season_id TEXT,note_type TEXT,scope_key TEXT,opponent_team TEXT,content TEXT,week_key TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);CREATE TABLE leagues(id TEXT,status TEXT);CREATE TABLE league_seasons(id TEXT,league_id TEXT,status TEXT,data TEXT,created_at TEXT);CREATE TABLE league_members(user_id TEXT,league_id TEXT,status TEXT);CREATE TABLE league_season_memberships(user_id TEXT,league_id TEXT,season_id TEXT,status TEXT);CREATE TABLE franchise_assignments(user_id TEXT,league_id TEXT,franchise_id TEXT,status TEXT);CREATE TABLE franchises(id TEXT,league_id TEXT,status TEXT)");
 const s={userId:id(1),leagueId:id(2),seasonId:id(3),ownId:id(4),opponentId:id(5),opponentUserId:id(6),opponent:'B',week:'1',snapshot,roster:[{name:'Mew'},{name:'Gengar'}]};
 s.id=await worksheetKey(s.userId,s.leagueId,s.seasonId,s.ownId,s.opponentId,s.week);
 sqlite.prepare('INSERT INTO leagues VALUES (?,?)').run(s.leagueId,'active');
 sqlite.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?)').run(s.seasonId,s.leagueId,'active',snapshot,'1');
 for(const [user,franchise] of [[s.userId,s.ownId],[s.opponentUserId,s.opponentId]]){
 sqlite.prepare('INSERT INTO league_members VALUES (?,?,?)').run(user,s.leagueId,'active');
 sqlite.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(user,s.leagueId,s.seasonId,'participating');
 sqlite.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?)').run(user,s.leagueId,franchise,'active');
 sqlite.prepare('INSERT INTO franchises VALUES (?,?,?)').run(franchise,s.leagueId,'active');
 }
 const db={prepare(sql){return{bind(...params){const q=sqlite.prepare(sql);return{async first(){return q.get(...params)||null},async all(){return {results:q.all(...params)}}};}};}};
 return {sqlite,db,s};
}
test('selection and fixture must match published roster and unique fixture',()=>{
 assert.equal(validSelection(['Mew'],[{name:'Mew'}]),true);
 assert.equal(validSelection(['Mew','Mew'],[{name:'Mew'}]),false);
 assert.equal(validSelection(['Mew-Mega'],[{name:'Mew'}]),false);
 assert.equal(validSelection([],[]),true);
 assert.equal(validFixture(snapshot,'1','A','B'),true);assert.equal(validFixture(snapshot,'3','A','B'),false);
 assert.equal(validFixture(snapshot,'','A','B'),true);
 const dupe=JSON.parse(snapshot);dupe.settings.fixture.rounds[0].matches.push({home:'B',away:'A'});
 assert.equal(validFixture(dupe,'1','A','B'),false);
});
test('fixture worksheets persist, isolate scopes and reject concurrent or stale-roster writes',async()=>{
 const {sqlite,db,s}=await fixture();
 const initial=await readWorksheet(db,s);assert.equal(initial.revision,null);
 const first=await writeWorksheet(db,s,{revision:null,selected:['Mew'],notes:'private'});assert.equal(first.status,200);
 assert.deepEqual((await readWorksheet(db,s)).selected,['Mew']);
 assert.equal((await readWorksheet(db,{...s,userId:id(7)})).notes,'');
 assert.equal((await readWorksheet(db,{...s,week:'2'})).notes,'');
 assert.equal((await writeWorksheet(db,s,{revision:null,selected:['Gengar'],notes:'stale'})).status,409);
 const second=await writeWorksheet(db,s,{revision:first.body.revision,selected:['Gengar'],notes:'updated'});assert.equal(second.status,200);
 assert.equal((await readWorksheet(db,s)).notes,'updated');
 const changed={...s,roster:[{name:'Mew'}]};assert.deepEqual((await readWorksheet(db,changed)).unavailable,['Gengar']);
 sqlite.prepare('UPDATE league_seasons SET data=? WHERE id=?').run('{}',s.seasonId);
 assert.equal((await writeWorksheet(db,s,{revision:second.body.revision,selected:['Mew'],notes:'no'})).status,409);
});
test('worksheet requires an authenticated session before any D1 access',async()=>{
 const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{prepare(){throw Error('no db access')}}};
 assert.equal((await handleWorksheet(new Request('https://example.test/api/pilot/personal/worksheet/'+id(2)),env,{},async()=>null)).status,401);
});

test('stale account worksheet requests fail before accessing the private notes table',async()=>{
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'pilot@example.test',AUTH_DB:{prepare(){throw Error('no db access')}}};
 const session=async()=>({session:{id:'ok'},user:{id:id(1),email:'pilot@example.test'}});
 const url='https://example.test/api/pilot/personal/worksheet/'+id(2);
 for(const method of ['GET','PUT']){
 const req=new Request(url,{method,headers:{origin:'https://example.test','content-type':'application/json','x-lamina-expected-account':id(7)},...(method==='PUT'?{body:'{}'}:{})});
 assert.equal((await handleWorksheet(req,env,{},session)).status,409);
 }
});
