import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/js/services/lamina-history-workbook.js';
const {parseWorkbooks,parseHallOfFame,seasonNumber}=globalThis.LaminaHistoryWorkbook;
test('workbook season auto-detection, post-draft team columns, latest honor ledger, private replay deduplication',()=>{
 const c=v=>({v}),row=(...xs)=>xs.map(c),privateId='gen9ou-12345-'+'a'.repeat(31)+'pw';
 const teams=[[],[],row('Team','Example',null,'All-Stars','Missing alias'),row('Coach','Alex',null,null,'Tyler'),row('Showdown Name','alex123','Other',null,null),row('Tier 1','Tauros-Aqua','Ting Lu','Pikachu','Pidgey'),row('Free','Gardevoir (Psychic, Fairy, Grass)','Mew','Mew','Raichu'),row('Total',0,0,0,0)];
 const hof=[row(null,'CHAMPIONS'),row('Season','Winning Coach','Runner up'),row(8,'alex123','Other'),row(9,'alex123','Other'),row(null,'MVPS'),row('Season','Coach','Pokemon'),row(8,'alex123','Tauros-Aqua'),row(9,'alex123','Pikachu')];
 const results=[[{v:'https://replay.pokemonshowdown.com/gen9ou-12345',l:{Target:'https://replay.pokemonshowdown.com/'+privateId}},{v:'https://play.pokemonshowdown.com/battle-gen9ou-12345'}]];
 const data=parseWorkbooks([{name:'SBL Season 9.xlsx',sheets:{Teams:teams,'Hall Of Fame':hof,Results:results}},{name:'SBL Season 8.xlsx',sheets:{Teams:teams,Results:results}}]);
 assert.equal(seasonNumber('SBL Season 15.xlsx'),15);assert.equal(seasonNumber('unknown.xlsx'),null);assert.deepEqual(data.map(x=>x.name),['Season 8','Season 9']);
 const [s]=data;assert.equal(s.rows.filter(r=>r.type==='draft').length,6);
 assert.ok(s.rows.some(r=>r.pokemon==='Tauros-Paldea-Aqua'&&r.type==='draft'));assert.ok(s.rows.some(r=>r.pokemon==='Gardevoir'));assert.ok(s.rows.some(r=>r.team==='Unrecorded franchise (Other)'));assert.ok(s.rows.some(r=>r.coach.includes('Unidentified coach')));
 assert.ok(!s.rows.some(r=>r.team==='All-Stars'||r.team==='[object Object]'));
 assert.ok(s.rows.some(r=>r.type==='champion'&&r.coach==='alex123'));assert.ok(s.rows.some(r=>r.type==='mvp'));
 assert.deepEqual(s.replays,['https://replay.pokemonshowdown.com/'+privateId]);assert.equal(s.unverified.length,1);
});
test('missing Teams ownership never inferred from another sheet',()=>{
 const [s]=parseWorkbooks([{name:'SBL Season 12.xlsx',sheets:{Teams:[[],[],['Team','Example'],['Coach','Alex'],['Showdown Name','alex']],Draft:[['Coach','Pikachu']]}}]);
 assert.equal(s.rows.length,0);assert.ok(s.notes.some(n=>n.includes('no Pokémon')));
});

test('Hall of Fame-only import reads all earlier seasons without draft sheets',()=>{
 const hof=[[null,'CHAMPIONS'],['Season','Winning Coach'],[1,'NonApplicable'],[2,'Old Coach'],[8,'Alex'],[null,'MVPS'],['Season','Coach','Pokemon'],[1,'Alex','Pikachu'],[2,'Old Coach','Mew & Mewtwo'],[8,'Alex','Dragonite']];
 const results=parseHallOfFame([{name:'SBL Season 8.xlsx',sheets:{'Hall of Fame':hof}}]);
 assert.deepEqual(results.map(x=>x.number),[1,2,8]);
 assert.ok(results.every(x=>x.honorsOnly&&x.rows.every(r=>['champion','mvp'].includes(r.type))));
 assert.equal(results[1].rows.length,3);assert.equal(results[0].rows.length,1);
});
