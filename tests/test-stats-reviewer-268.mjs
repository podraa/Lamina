import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {projectReplayFacts,rosterFormHints,fixtureStatRows} from '../worker/lamina-replay-facts.mjs';
import {balanceReviewers,matchKey} from '../worker/lamina-mvp-policy.mjs';
const aliases=[{showdownUsername:'Alpha',franchiseName:'A',franchiseId:'a'},{showdownUsername:'Beta',franchiseName:'B',franchiseId:'b'}];
const snapshot={settings:{rosters:{A:[{name:'Delphox-Mega',points:10},{name:'Excadrill-Mega',points:10}],B:[{name:'Pikachu',points:5}]},fixture:{rounds:[{week:'1',matches:[{home:'A',away:'B'}]},{week:'2',matches:[{home:'A',away:'B'}]}]}}};
const row=(id,week,mega=false)=>({replayId:id,replayData:JSON.stringify({week,players:{p1:'Alpha',p2:'Beta'},winner:'Alpha',teamRoster:{p1:['Delphox','Excadrill'],p2:['Pikachu']},mons:{a:{side:'p1',species:mega?'Delphox-Mega':'Delphox',sentOut:1,kills:1,appearances:1},b:{side:'p2',species:'Pikachu',sentOut:1,deaths:1,appearances:1}}})});
test('permanent roster forms count even without evolution; brought and entered are distinct',()=>{
 const rows=[row('gen9-1','1',true),row('gen9-2','2')];
 const result=projectReplayFacts(rows,aliases,{rosterHints:rosterFormHints(snapshot)});
 const a=result.pokemon.filter(x=>x.franchiseId==='a');
 assert.equal(a.length,2);
 assert.deepEqual(a.find(x=>x.formId==='delphox-mega')&&[a.find(x=>x.formId==='delphox-mega').games,a.find(x=>x.formId==='delphox-mega').sentInGames,a.find(x=>x.formId==='delphox-mega').sentOut],[2,2,2]);
 const e=a.find(x=>x.formId==='excadrill-mega');assert.equal(e.games,2);assert.equal(e.sentInGames,0);
 const hints=rosterFormHints(snapshot,[{operations:[{franchise:'A',remove:['Delphox-Mega'],add:['Gengar']}]}]);
 assert.equal(hints.get('a').has('delphox'),false);
});
test('test games outside fixtures and ambiguous duplicate fixtures are excluded',()=>{
 const valid=row('gen9-1','1'),other=row('gen9-2','2'),extra=row('gen9-test','9');
 assert.deepEqual(fixtureStatRows([valid,other,extra],aliases,snapshot).map(r=>r.replayId),['gen9-1','gen9-2']);
 assert.deepEqual(fixtureStatRows([valid,other,row('gen9-duplicate','1')],aliases,snapshot).map(r=>r.replayId),['gen9-2']);
});
test('round balance distributes work independently and preserves voted assignments',()=>{
 const admins=['a','b','c'].map(adminId=>({adminId,franchises:[]}));
 const matches=Array.from({length:4},(_,i)=>Array.from({length:7},(_,j)=>({week:String(i+1),home:'H'+j,away:'A'+j}))).flat();
 const fixed={...matches[0],adminId:'c'},p=balanceReviewers(matches,admins,[fixed],[fixed]);
 const all=[fixed,...p.additions];
 assert.equal(all.length,28);
 for(const w of ['1','2','3','4']){const counts=admins.map(a=>all.filter(m=>m.week===w&&m.adminId===a.adminId).length);assert.ok(Math.max(...counts)-Math.min(...counts)<=1);}
 assert.equal(all.find(m=>matchKey(m)===matchKey(fixed)).adminId,'c');
 const restricted=balanceReviewers([{week:'1',home:'H0',away:'A0'}],[{adminId:'a',franchises:['H0']},{adminId:'b',franchises:[]}]);
 assert.equal(restricted.additions[0].adminId,'b');
});
test('parser v2.9 counts an item reveal only as evidence, not consumption',()=>{
 const window={SBL:{}};
 vm.runInNewContext(readFileSync(new URL('../public/parser-v2.9.js',import.meta.url),'utf8'),{window});
 const log=['|player|p1|Alpha','|player|p2|Beta','|poke|p1|Excadrill','|poke|p2|Pikachu','|start','|switch|p1a: Excadrill|Excadrill|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|-item|p1a: Excadrill|Air Balloon','|turn|1','|-item|p1a: Excadrill|Air Balloon','|-enditem|p1a: Excadrill|Air Balloon','|win|Alpha'].join('\n');
 const parsed=window.SBL.replays.parseLog({log},'gen9-item');
 assert.equal(parsed.misc.itemConsumed['Air Balloon'],1);
 assert.equal(parsed.misc.itemRemoved['Air Balloon'],1);
 assert.equal(parsed.parserRelease,'2.9');
});
