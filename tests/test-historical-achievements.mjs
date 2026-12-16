import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {historicalAwardIds,recordHistoricalAwards,readHistoricalAwards} from '../worker/lamina-historical-achievements.mjs';
const id='gen9-test-123',log='|gametype|singles\n|player|p1|A\n|player|p2|B\n|turn|1\n|faint|p2a: Pikachu\n|win|A';
const parsed={players:{p1:'A',p2:'B'},winner:'A',teamRoster:{p2:['Pikachu']},mons:{x:{side:'p2',species:'Pikachu',deaths:1}}};
test('archive awards persist for approved former coaches and suppress changed mappings or current duplicates',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 sql.exec("CREATE TABLE leagues(id TEXT PRIMARY KEY); INSERT INTO leagues VALUES('L'); CREATE TABLE sbl_legacy_replays(league_id TEXT,legacy_season_id TEXT,replay_id TEXT,replay_url TEXT); CREATE TABLE sbl_legacy_username_mappings(league_id TEXT,legacy_season_id TEXT,status TEXT,showdown_username TEXT,account_user_id TEXT); CREATE TABLE league_replays(league_id TEXT,replay_id TEXT); CREATE TABLE replays(league_id TEXT,replay_id TEXT);");
 sql.exec(readFileSync(new URL('../d1/011_historical_battle_achievements.sql',import.meta.url),'utf8'));
 sql.prepare('INSERT INTO sbl_legacy_replays VALUES(?,?,?,?)').run('L','old',id,null);
 sql.exec("INSERT INTO sbl_legacy_username_mappings VALUES('L','old','approved','A','former'),('L','old','approved','B','other');");
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})})})};
 const opts={fetcher:async()=>new Response(JSON.stringify({id,log})),loadParser:async()=>({status:'ready',parse:()=>parsed})};
 assert.deepEqual((await historicalAwardIds(db,'L')).ids,[id]);
 const dry=await recordHistoricalAwards(db,'L',id,{...opts,dryRun:true});assert.equal(dry.status,200);assert.equal(dry.body.saved,false);assert.equal(dry.body.dryRun,true);assert.equal(dry.body.awardCount,1);assert.equal((await readHistoricalAwards(db,'L','former')).length,0);
 assert.equal((await recordHistoricalAwards(db,'L',id,opts)).status,200);
 assert.equal((await recordHistoricalAwards(db,'L',id,opts)).status,200);
 assert.equal((await readHistoricalAwards(db,'L','former')).length,1);
 assert.equal((await readHistoricalAwards(db,'L','other')).length,0);
 assert.equal((await readHistoricalAwards(db,'other','former')).length,0);
 sql.exec("UPDATE sbl_legacy_username_mappings SET status='pending' WHERE showdown_username='A'");
 assert.equal((await readHistoricalAwards(db,'L','former')).length,0);
 assert.equal((await recordHistoricalAwards(db,'L',id,opts)).status,409);
 sql.exec("UPDATE sbl_legacy_username_mappings SET status='approved'; INSERT INTO league_replays VALUES('L','gen9-test-123');");
 assert.equal((await readHistoricalAwards(db,'L','former')).length,0);
 assert.equal((await recordHistoricalAwards(db,'L',id,opts)).status,409);
 assert.equal((await recordHistoricalAwards(db,'L',id,{...opts,dryRun:true})).status,409);
 }finally{sql.close();}
});
