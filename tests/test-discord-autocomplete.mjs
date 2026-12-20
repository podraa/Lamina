import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleDiscordInteraction,discordSprite} from '../worker/lamina-discord-companion.mjs';
import {buildDiscordChoices,focusedDiscordOption} from '../worker/lamina-discord-autocomplete.mjs';

const app='100000000000000001',guild='100000000000000002',otherGuild='100000000000000003',channel='100000000000000004',user='100000000000000005';
const snapshot={settings:{rosters:{'Alpha Squad':['Mega Charizard X','Mega Charizard Y','Qwilfish-Hisui','Flabébé'],'Beta':['Greninja']},fixture:{rounds:[{week:'Week 10',matches:[{home:'Alpha Squad',away:'Beta'}]},{week:'Week 2',matches:[]},{week:1,matches:[]}]}}};
const option={stats:'pokemon',coach:'name',team:'name',roster:'name',fixture:'name',schedule:'week'};
const choices=(command,query='',s=snapshot,coachDirectory=[])=>buildDiscordChoices({command,query,snapshot:s,coachDirectory});
test('form aliases, partial names, accents, numeric weeks and maximum choice count',()=>{
 assert.deepEqual(choices('stats','Charizard Mega Y').map(x=>x.value),['Mega Charizard Y']);
 assert.deepEqual(choices('stats','Qwilfish H').map(x=>x.value),['Qwilfish-Hisui']);
 assert.deepEqual(choices('stats','flabebe').map(x=>x.value),['Flabébé']);
 assert.deepEqual(choices('stats','charizard').map(x=>x.value),['Mega Charizard X','Mega Charizard Y']);
 assert.deepEqual(choices('schedule','2').map(x=>x.value),['Week 2']);
 assert.deepEqual(choices('schedule').map(x=>x.value),['1','Week 2','Week 10']);
 const many={settings:{rosters:{Team:[...Array.from({length:30},(_,i)=>'Pokemon '+i),'Pokemon 1']}}};
 assert.equal(choices('stats','',many).length,25);
 assert.equal(new Set(choices('stats','',many).map(x=>x.value)).size,25);
 assert.deepEqual(choices('coach','nic',{settings:{rosters:'invalid'}},[{franchise:'Alpha Squad',coach:'Nick',aliases:['NicNeg']}]).map(x=>x.value),['Alpha Squad']);
 assert.equal(focusedDiscordOption({name:'stats',options:[{name:'wrong',type:3,value:'a',focused:true}]}),null);
});
test('signed interaction uses one scoped read, published active season and authentic guild identity',async()=>{
 const db=new DatabaseSync(':memory:'); let reads=0;
 db.exec(`CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT,name TEXT,state TEXT);
 CREATE TABLE league_seasons(id TEXT PRIMARY KEY,league_id TEXT,status TEXT,name TEXT,data TEXT,created_at TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE franchise_assignments(league_id TEXT,franchise_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE franchises(id TEXT,league_id TEXT,status TEXT,name TEXT);
 CREATE TABLE league_season_memberships(league_id TEXT,season_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE profiles(id TEXT,username TEXT);
 CREATE TABLE showdown_account_aliases(user_id TEXT,league_id TEXT,showdown_username TEXT);`);
 db.exec(readFileSync(new URL('../d1/016_lamina_discord_companion.sql',import.meta.url),'utf8'));
 const keys=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 const pub=Buffer.from(await crypto.subtle.exportKey('raw',keys.publicKey)).toString('hex');
 for(const [league,g,team,coach,alias,s] of [['A',guild,'Alpha Squad','Nick','NicNeg',snapshot],['B',otherGuild,'Other Team','Other Coach','SecretAlias',{settings:{rosters:{'Other Team':['Mew']}}}]]){
  db.prepare('INSERT INTO leagues VALUES (?,?,?,?)').run(league,'active','League '+league,JSON.stringify({discordMvpConnection:{guildId:g,channelId:channel,revision:'rev'}}));
  db.prepare('INSERT INTO lamina_discord_companion(league_id,connection_revision,guild_id,results_channel_id,commands_enabled,application_id,verify_key,enabled_at) VALUES (?,?,?,?,?,?,?,?)').run(league,'rev',g,channel,1,app,pub,1);
  db.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?)').run('season'+league,league,'active','Active',JSON.stringify(s),'2026-12-01');
  db.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?)').run('old'+league,league,'archived','Archived',JSON.stringify({settings:{rosters:{Old:['Pikachu']}}}),'2026-12-20');
  db.prepare('INSERT INTO franchises VALUES (?,?,?,?)').run('team'+league,league,'active',team);
  db.prepare('INSERT INTO franchise_assignments VALUES (?,?,?,?)').run(league,'team'+league,'coach'+league,'active');
  db.prepare('INSERT INTO league_members VALUES (?,?,?)').run(league,'coach'+league,'active');
  db.prepare('INSERT INTO league_season_memberships VALUES (?,?,?,?)').run(league,'season'+league,'coach'+league,'participating');
  db.prepare('INSERT INTO profiles VALUES (?,?)').run('coach'+league,coach);
  db.prepare('INSERT INTO showdown_account_aliases VALUES (?,?,?)').run('coach'+league,league,alias);
 }
 const env={AUTH_PILOT_ENABLED:'true',AUTH_DB:{prepare(sql){return {bind(...args){return {async all(){reads++;return {results:db.prepare(sql).all(...args)};}};}};}}};
 async function send(payload,valid=true){
  const timestamp=String(Math.floor(Date.now()/1000)),body=JSON.stringify(payload);
  const signature=valid?Buffer.from(await crypto.subtle.sign('Ed25519',keys.privateKey,new TextEncoder().encode(timestamp+body))).toString('hex'):'0'.repeat(128);
  const before=reads;
  const response=await handleDiscordInteraction(new Request('https://laminaapp.org/api/discord/interactions',{method:'POST',headers:{'X-Signature-Ed25519':signature,'X-Signature-Timestamp':timestamp},body}),env,{waitUntil(){assert.fail('Autocomplete must not defer');}});
  assert.equal(reads-before,1);
  return {status:response.status,body:await response.json()};
 }
 const payload=(command,query='',g=guild)=>({type:4,application_id:app,guild_id:g,member:{user:{id:user}},data:{name:command,options:[{name:option[command],type:3,value:query,focused:true}]}});
 async function expect(p,values){const r=await send(p);assert.equal(r.status,200);assert.equal(r.body.type,8);assert.deepEqual(r.body.data.choices.map(x=>x.value),values);}
 await expect(payload('stats','Charizard Mega Y'),['Mega Charizard Y']);
 await expect(payload('coach','NicNeg'),['Alpha Squad']);
 await expect(payload('fixture','alpha'),['Alpha Squad']);
 await expect(payload('team','other'),[]);
 await expect(payload('coach','SecretAlias'),[]);
 await expect(payload('stats','Pikachu'),[]);
 await expect(payload('stats','Mew',otherGuild),['Mew']);
 await expect(payload('roster',''),['Alpha Squad','Beta']);
 await expect(payload('schedule','2'),['Week 2']);
 const partial=payload('coach','Nick');delete partial.guild_id;partial.guild={id:guild};await expect(partial,['Alpha Squad']);
 const wrong=payload('stats','');wrong.data.options[0].name='wrong';await expect(wrong,[]);
 assert.equal((await send(payload('stats','', '100000000000000099'))).status,401);
 assert.equal((await send(payload('stats',''),false)).status,401);
 const ping=await send({type:1,application_id:app});assert.deepEqual(ping,{status:200,body:{type:1}});
 db.prepare("UPDATE league_seasons SET status='archived' WHERE id='seasonA'").run();
 await expect(payload('stats',''),[]);
 db.prepare("UPDATE lamina_discord_companion SET commands_enabled=0 WHERE league_id='A'").run();
 assert.equal((await send(payload('stats',''))).status,401);
 db.close();
});
test('sprite references differentiate Mega forms and regional aliases',()=>{
 assert.notEqual(discordSprite('Mega Charizard X'),discordSprite('Mega Charizard Y'));
 assert.equal(discordSprite('Mega Charizard Y'),discordSprite('Charizard-Mega-Y'));
 assert.equal(discordSprite('Qwilfish-H'),discordSprite('Qwilfish-Hisui'));
 assert.notEqual(discordSprite('Qwilfish'),discordSprite('Qwilfish-Hisui'));
});
