import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {projectLadder,handlePilotLadder} from '../worker/lamina-ladder.mjs';

const data={teamMap:{alpha:'Blue Team',beta:'Red Team'},settings:{
  franchises:{'Blue Team':'a','Red Team':'a','Green Team':'b'},
  conferenceNames:{a:'East',b:'West'},
  qualificationPlaces:1,
  ladderDifferentials:{},
  fixture:{rounds:[{week:'Week 1',matches:[{home:'Blue Team',away:'Red Team'},{home:'Green Team',away:'Red Team'}]}]}
}};
const fixture={rounds:data.settings.fixture.rounds};
const people=['Blue Team','Red Team','Green Team'].map(franchiseName=>({franchiseName,participation:'participating'}));
const ALIASES=[{showdownUsername:'alpha',franchiseName:'Blue Team'},{showdownUsername:'beta',franchiseName:'Red Team'}];
const replay={
  replayId:'gen9ou-1234567',
  replayData:JSON.stringify({
    week:'Week 1',players:{p1:'alpha',p2:'beta'},winner:'alpha',
    teamRoster:{p1:['Mew','Pikachu','Gengar','Eevee','Golem','Onix'],p2:['Machamp','Magikarp','Clodsire','Clefable','Greninja','Haunter']},
    mons:{
      a:{side:'p1',species:'Mew',deaths:0,damageDealt:42},
      b:{side:'p2',species:'Machamp',deaths:1,damageDealt:17},
      c:{side:'p2',species:'Magikarp',deaths:0,damageDealt:9},
      d:{side:'p2',species:'Clodsire',deaths:0,damageDealt:3},
      e:{side:'p2',species:'Clefable',deaths:0,damageDealt:3},
      f:{side:'p2',species:'Greninja',deaths:0,damageDealt:8},
      g:{side:'p2',species:'Haunter',deaths:0,damageDealt:3},
    }
  })
};
test('fixture linked standings preserve win record, 6-5 differential and conferences',()=>{
 const d=projectLadder(data,fixture,people,[replay],ALIASES);
 assert.equal(d.playedMatches,1);
 assert.equal(d.unverifiedMatches,1);
 const a=d.groups.find(x=>x.code==='a');
 assert.equal(a.name,'East');
 assert.deepEqual(a.standings.map(x=>x.team),['Blue Team','Red Team']);
 assert.deepEqual([a.standings[0].wins,a.standings[0].losses,a.standings[0].differential],[1,0,1]);
 assert.deepEqual([a.standings[1].wins,a.standings[1].losses,a.standings[1].differential],[0,1,-1]);
 assert.equal(a.standings[0].finalsPlace,true);
 assert.equal(a.standings[1].finalsPlace,false);
 assert.equal(d.groups.find(x=>x.code==='b').standings[0].games,0);
 assert.equal(a.standings[0].damageDealt,42);
});
test('missing evidence, private aliases, duplicate replays do not manufacture wins',()=>{
 const incomplete={...replay,replayId:'gen9ou-1234568',replayData:JSON.stringify({players:{p1:'alpha',p2:'beta'},winner:'alpha',week:'Week 1'})};
 const d=projectLadder(data,fixture,people,[incomplete],ALIASES);
 assert.equal(d.playedMatches,0);
 assert.equal(d.unverifiedMatches,2);
 const duplicate=projectLadder(data,fixture,people,[replay,{...replay}],ALIASES);
 assert.equal(duplicate.playedMatches,1);
 const conflict=projectLadder(data,fixture,people,[replay,{...replay,replayId:'gen9ou-3333'}],ALIASES);
 assert.equal(conflict.playedMatches,0);
});
test('manual corrections follow the existing throughRoundIndex baseline contract',()=>{
 const copy=structuredClone(data);
 copy.settings.fixture.rounds.push({week:'Week 2',matches:[{home:'Blue Team',away:'Red Team'}]});
 copy.settings.ladderDifferentials={'Blue Team':{value:4,throughRoundIndex:0}};
 const later=structuredClone(replay);
 later.replayId='gen9ou-3333';const raw=JSON.parse(later.replayData);
 raw.week='Week 2';raw.winner='beta';raw.players={p1:'alpha',p2:'beta'};
 raw.mons={a:{side:'p1',species:'Mew',deaths:1},b:{side:'p1',species:'Pikachu',deaths:1}};
 // 4-6 loss is a two point margin.
 later.replayData=JSON.stringify(raw);
 const d=projectLadder(copy,{rounds:copy.settings.fixture.rounds},people,[replay,later],ALIASES);
 const blue=d.groups.find(x=>x.code==='a').standings.find(x=>x.team==='Blue Team');
 assert.equal(blue.differential,2);
 assert.equal(d.manualCorrections,1);
});
test('omits inactive/nonparticipant franchises without leaking their results',()=>{
 const subset=people.map(x=>({...x,participation:x.franchiseName==='Green Team'?'sitting_out':'participating'}));
 const d=projectLadder(data,fixture,subset,[replay],ALIASES);
 assert.ok(!d.groups.some(g=>g.standings.some(x=>x.team==='Green Team')));
});
test('stale snapshot teamMap cannot impersonate canonical alias ownership',()=>{
 const bad=projectLadder(data,fixture,people,[replay],[]);
 assert.equal(bad.playedMatches,0);
 assert.equal(bad.unverifiedMatches,2);
});
test('auth-gated endpoint rejects signed-out, wrong method and nonpilot callers without reads',async()=>{
 const db={prepare(){throw Error('No DB call should occur before authentication');}};
 const env={AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'pilot@example.test',AUTH_DB:db};
 const url='https://battle-tower-staging.example.workers.dev/api/pilot/ladder/4c8706ad-7046-4b6e-8261-b51101766e42';
 assert.equal((await handlePilotLadder(new Request(url),env,{},async()=>null)).status,401);
 assert.equal((await handlePilotLadder(new Request(url,{method:'POST'}),env,{},async()=>null)).status,405);
 assert.equal((await handlePilotLadder(new Request(url.replace(/4c8706ad[^/]+/,'wrong')),env,{},async()=>null)).status,400);
 assert.equal((await handlePilotLadder(new Request(url),env,{},async()=>({session:{id:'ok'},user:{id:'member',email:'other@example.test'}}))).status,403);
});
test('navigation and ladder binding use the same role-gated workspace',()=>{
 const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 assert.match(html,/data-view="season"/);
 assert.match(js,/\[\x27standings\x27,\x27Ladder\x27\]/);
 assert.match(js,/function renderLadder/);
 assert.match(js,/\/api\/pilot\/ladder\//);
 assert.match(worker,/handlePilotLadder/);
 assert.doesNotMatch(js,/\.from\(['"]league_replays/);
 execFileSync(process.execPath,['--check',new URL('../worker/lamina-ladder.mjs',import.meta.url).pathname]);
 execFileSync(process.execPath,['--check',new URL('../public/js/pages/lamina-workspace.js',import.meta.url).pathname]);
});

test('fixture results expose verified scores only; franchise-name impersonation is rejected',()=>{
 const result=projectLadder(data,fixture,people,[replay],ALIASES);
 assert.deepEqual(result.matchResults,[{week:'Week 1',home:'Blue Team',away:'Red Team',winner:'Blue Team',homeScore:6,awayScore:5}]);
 const fake=structuredClone(replay),raw=JSON.parse(fake.replayData);
 raw.players={p1:'Blue Team',p2:'Red Team'};raw.winner='Blue Team';fake.replayData=JSON.stringify(raw);
 assert.equal(projectLadder(data,fixture,people,[fake],[]).playedMatches,0);
});

test('Mega and Primal fainted identities count against their original brought slot',()=>{
 const copy=structuredClone(replay),raw=JSON.parse(copy.replayData);
 raw.teamRoster.p2=['Charizard','Magikarp','Clodsire','Clefable','Greninja','Haunter'];
 raw.mons.b={side:'p2',species:'Charizard-Mega-X',deaths:1,damageDealt:17};
 copy.replayData=JSON.stringify(raw);
 const d=projectLadder(data,fixture,people,[copy],ALIASES);
 assert.equal(d.matchResults[0].awayScore,5);
 raw.mons.b.species='Unmatched Pokémon';copy.replayData=JSON.stringify(raw);
 assert.equal(projectLadder(data,fixture,people,[copy],ALIASES).playedMatches,0);
});
