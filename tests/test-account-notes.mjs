import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadGeneralNote,saveGeneralNote,handlePilotPersonal} from '../worker/lamina-personal.mjs';
const USER='e2bbc96c-5297-49dd-b41e-691454bd37f0';
const LEAGUE='4c8706ad-7046-4b6e-8261-b51101766e42';
const SCOPE={id:'lamina-note-0000000000000000000000000000000000000000',userId:USER,leagueId:LEAGUE,seasonId:'season16',seasonName:'Season 16'};
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`CREATE TABLE match_prep_notes (
 id TEXT PRIMARY KEY,user_id TEXT,league_id TEXT,season_id TEXT,note_type TEXT,
 scope_key TEXT,content TEXT,week_key TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT DEFAULT CURRENT_TIMESTAMP
 );`);
 const db={prepare(sql){return{bind(...params){const statement=sqlite.prepare(sql);return{
   async first(){return statement.get(...params)||null;},
   async run(){return statement.run(...params);}
 };}};}};
 return {sqlite,db};
}
test('private D1 general notes are created, updated and isolated by account/league/season',async()=>{
 const {sqlite,db}=fixture();
 assert.equal((await loadGeneralNote(db,SCOPE)).content,'');
 assert.equal((await saveGeneralNote(db,SCOPE,'Threat: flying attacker')).content,'Threat: flying attacker');
 assert.equal((await saveGeneralNote(db,SCOPE,'Bring pivot')).content,'Bring pivot');
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM match_prep_notes').get().count,1);
 assert.equal((await loadGeneralNote(db,{...SCOPE,userId:'someone-else'})).content,'');
 assert.equal((await loadGeneralNote(db,{...SCOPE,seasonId:'other-season'})).content,'');
 assert.equal((await loadGeneralNote(db,{...SCOPE,leagueId:'other-league'})).content,'');
 assert.equal((await saveGeneralNote(db,SCOPE,'')).content,'');
});
test('notes disallow oversized content and non-string data',async()=>{
 const {db}=fixture();
 for(const content of [null,{},'x'.repeat(10001)])await assert.rejects(saveGeneralNote(db,SCOPE,content),/Invalid note length/);
});
test('staging notes API does not accept unsigned traffic or unsupported methods',async()=>{
 const path='https://battle-tower-staging.example.workers.dev/api/pilot/personal/notes/'+LEAGUE;
 const db={prepare(){throw Error('Auth should happen before any DB call');}};
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'pilot@example.test',AUTH_DB:db};
 const request=(method='GET',url=path)=>new Request(url,{method});
 assert.equal((await handlePilotPersonal(request('POST'),env,{},async()=>null)).status,405);
 assert.equal((await handlePilotPersonal(request(),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotPersonal(request('PUT'),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotPersonal(request('GET',path.replace(LEAGUE,'invalid')),env,{},async()=>null)).status,400);
 assert.equal((await handlePilotPersonal(request(),{...env,AUTH_PILOT_ENABLED:'false'}, {},async()=>null)).status,404);
 assert.equal((await handlePilotPersonal(request(),env,{},async()=>({session:{id:'ok'},user:{id:USER,email:'unverified@example.test'}}))).status,403);
});
test('existing UI shows account-synced status only after a confirmed D1 save',()=>{
 const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 assert.match(js,/\/api\/pilot\/personal\/notes\//);
 assert.match(js,/response\.ok/);
 assert.match(js,/D1 save failed/);
 assert.match(js,/Save private notes/);
 assert.match(js,/does not delete D1 notes/);
 assert.match(worker,/handlePilotPersonal/);
 assert.match(html,/data-view="my-team"/);
 assert.match(js,/\[\x27prep\x27,\x27Match Prep\x27\]/);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-personal.mjs',import.meta.url).pathname]);
 execFileSync(process.execPath,['--check',new URL('../public/js/pages/lamina-workspace.js',import.meta.url).pathname]);
});
