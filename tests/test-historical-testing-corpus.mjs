import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {corpusRows,addHistoricalTestLinks} from '../worker/lamina-historical-testing-corpus.mjs';

test('test-only archive validates inputs, deduplicates private references, and never changes live records',async()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT); INSERT INTO leagues VALUES('l1','active'),('l2','active'); CREATE TABLE league_replays(id TEXT); INSERT INTO league_replays VALUES('live');");
 const db={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...args)||null,run:async()=>sql.prepare(q).run(...args)}),first:async()=>sql.prepare(q).get()||null})};
 const privateId='gen9ou-12345-'+ 'a'.repeat(31)+'pw';
 assert.equal(corpusRows(['https://example.com/replay']),null);
 assert.equal(corpusRows(['https://replay.pokemonshowdown.com/gen9ou-12345?x=1']),null);
 assert.equal(corpusRows(['gen9ou-12345',privateId]).length,1);
 assert.equal((await addHistoricalTestLinks(db,{league:'l1',season:'Season 10',replays:[privateId]})).status,503);
 sql.exec(readFileSync(new URL('../d1/016_lamina_historical_testing_corpus.sql',import.meta.url),'utf8'));
 const p={league:'l1',season:'Season 10',replays:['gen9ou-12345',privateId,'gen9ou-12346']};
 const result=await addHistoricalTestLinks(db,p);
 assert.equal(result.status,200);assert.deepEqual(result.body,{saved:true,testOnly:true,count:2,season:'Season 10'});
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM lamina_historical_test_replays').get().n,2);
 assert.equal((await addHistoricalTestLinks(db,{...p,replays:['gen9ou-12345']})).body.count,1);
 assert.equal(sql.prepare("SELECT replay_url FROM lamina_historical_test_replays WHERE replay_id='gen9ou-12345'").get().replay_url,'https://replay.pokemonshowdown.com/'+privateId);
 assert.equal((await addHistoricalTestLinks(db,{...p,league:'missing'})).status,404);
 assert.equal((await addHistoricalTestLinks(db,{...p,replays:['gen9ou-12347','https://wrong.test']})).status,400);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM lamina_historical_test_replays').get().n,2);
 assert.deepEqual(sql.prepare('SELECT id FROM league_replays').all().map(x=>x.id),['live']);
 sql.close();
});
