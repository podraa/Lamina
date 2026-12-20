import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {parseDiscordTrade,proposeTrade,tradeFormKey} from '../worker/lamina-discord-trades.mjs';
import {detectMessage,replayLinks,verifyDiscordSignature,pollDiscordCompanion,handleDiscordInteraction} from '../worker/lamina-discord-companion.mjs';
const mention='600534112972963842',channel='600536023470178305',results='605629785758105600',user='605629785758105601',message='605629785758105602';
const trade=(s)=>parseDiscordTrade(s);
test('real Discord FA formats: commas, plus, point totals, multiline and chatter',()=>{
 const cases=[
  ['Out: Mega Aggron (12), Sigilyph (5)\nIN: Mega Meowstic (15), Gorebyss (2)',2,2],
  ['Out: Mega Chimeco (15), Mega Beedril (9), Sqwuakabilly (1) = 25\n\nIn: Mega Aggron (12), Smeargle (8), Sigilyph (5)',3,3],
  ['i would like to request a trade:\nOUT: Zapdos (16) + Nihilego (13) + Tsareena (6) + Espeon (5)\nIN: Zeraora (15) + Latias (14) + Amoongus (7) + Zangoose (2) + Cutie fly (1)\n\nI am not sure if that is 4 trades or 1 but open to both!',4,5],
  ['OUT: Mega Pyroar (14)\nIN: Mega Houndoom (13)\nLeafeon (2)',1,2],
  ['OUT: Skuntank (4)\nIN: Qwilfish-H (6) and Beartic (1)\n\nShould have 2 points left over',1,2],
  ['OUT- Ambipom (3), Batiodon (1) + 8 points\nIN- Cinccino (6), Iron Leaves (6)',2,2],
  ['Out: Kommo-o (12), Qwilfish Hisui (6) In: Sylveon (8), Overqwil (9)',2,2]
 ];
 for(const [raw,out,incoming] of cases){const p=trade(raw);assert.equal(p?.kind,'free_agency',raw);assert.equal(p.out.length,out,raw);assert.equal(p.in.length,incoming,raw);}
});
test('real bilateral trade requests with Discord mentions',()=>{
 for(const [line,a,b] of [['Trade with <@'+mention+'>\nDarmanitan G for Mew','Darmanitan G','Mew'],['Team trade w <@!'+mention+'>\nGalvantula (8) for Smeargle (8)','Galvantula','Smeargle']]){
  const p=trade(line);assert.equal(p.kind,'manual_trade');assert.equal(p.counterpartyId,mention);assert.equal(p.out[0].name,a);assert.equal(p.in[0].name,b);
 }
 assert.equal(trade('Who want smeargle'),null);assert.equal(trade('Overqwil is already on Tarcos roster'),null);assert.equal(trade('OUT: Pikachu'),null);
});
test('canonical forms remain distinct; abbreviations are explicit',()=>{
 assert.equal(tradeFormKey('Darmanitan G'),tradeFormKey('Darmanitan-Galar'));
 assert.equal(tradeFormKey('Qwilfish-H'),tradeFormKey('Qwilfish Hisui'));
 assert.equal(tradeFormKey('Mega Charizard Y'),tradeFormKey('Charizard-Mega-Y'));
 assert.notEqual(tradeFormKey('Mega Charizard Y'),tradeFormKey('Charizard-Mega-X'));
 assert.notEqual(tradeFormKey('Qwilfish'),tradeFormKey('Qwilfish-H'));
 assert.equal(tradeFormKey('Cutie fly'),tradeFormKey('Cutiefly'));
});
const roster={teams:[{name:'A',pokemon:['Darmanitan-Galar','Mega Aggron','Sigilyph','Kommo-o','Qwilfish-Hisui']},{name:'B',pokemon:['Mew','Overqwil']}],available:[{name:'Meowstic-Mega',points:15},{name:'Gorebyss',points:2},{name:'Sylveon',points:8}]};
test('free agency and bilateral trades resolve exact current owners',()=>{
 const fa=proposeTrade(trade('Out: Mega Aggron (12), Sigilyph (5)\nIN: Mega Meowstic (15), Gorebyss (2)'),roster);
 assert.equal(fa.complete,true);assert.deepEqual(fa.operations,[{franchise:'A',remove:['Mega Aggron','Sigilyph'],add:['Meowstic-Mega','Gorebyss']}]);
 const team=proposeTrade(trade('Trade with <@'+mention+'>\nDarmanitan G for Mew'),roster);
 assert.equal(team.complete,true);assert.deepEqual(team.operations.map(o=>[o.franchise,o.remove]),[['A',['Darmanitan-Galar']],['B',['Mew']]]);
});
test('never auto-convert an occupied free agent into a team trade or guess typos',()=>{
 const fa=proposeTrade(trade('Out: Kommo-o (12), Qwilfish Hisui (6)\nIn: Sylveon (8), Overqwil (9)'),roster);
 assert.equal(fa.complete,false);assert.match(fa.warnings.join(' '),/already rostered/);
 const typo=proposeTrade(trade('Out: Kommo-o\nIn: Sylveonn'),roster);
 assert.equal(typo.complete,false);assert.match(typo.warnings.join(' '),/Not found/);
 const wrongPoints=proposeTrade(trade('Out: Kommo-o\nIn: Sylveon (2)'),roster);assert.equal(wrongPoints.complete,false);
});
test('replay detection preserves protected links, does not accept spoofed host or bot messages',()=>{
 const password='a'.repeat(31),base='gen9draft-12345',link='https://replay.pokemonshowdown.com/'+base+'-'+password+'pw';
 assert.deepEqual(replayLinks('<'+link+'>'),[{base,id:base+'-'+password+'pw',url:link}]);
 assert.deepEqual(replayLinks('https://replay.pokemonshowdown.com.evil.example/'+base),[]);
 const m={id:message,channel_id:results,author:{id:user,username:'Coach'},timestamp:new Date().toISOString(),type:0,content:link};
 assert.equal(detectMessage(m,'replay',results,0).length,1);
 assert.equal(detectMessage(m,'replay',channel,0).length,0);
 assert.equal(detectMessage({...m,author:{id:user,bot:true}},'replay',results,0).length,0);
 assert.equal(detectMessage({...m,type:21},'replay',results,0).length,0);
});
test('migration is additive, idempotent, and prevents cross-league duplicate channel/command registration',()=>{
 const d=new DatabaseSync(':memory:'),sql=readFileSync(new URL('../d1/016_lamina_discord_companion.sql',import.meta.url),'utf8');
 d.exec('CREATE TABLE leagues(id TEXT PRIMARY KEY); INSERT INTO leagues VALUES (\'keep\');');d.exec(sql);d.exec(sql);
 assert.equal(d.prepare('SELECT id FROM leagues').get().id,'keep');
 const q=d.prepare('INSERT INTO lamina_discord_companion(league_id,connection_revision,guild_id,results_channel_id,trade_channel_id,commands_enabled,enabled_at) VALUES (?,?,?,?,?,?,?)');
 q.run('a','r',mention,results,channel,1,0);
 assert.throws(()=>q.run('b','r',mention,'other','other',1,0),/UNIQUE/);
 assert.throws(()=>q.run('c','r','other','other',channel,0,0),/UNIQUE/);
});
test('Discord interaction signatures require the exact body and fresh timestamp',async()=>{
 const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']),key=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('hex'),ts=String(Math.floor(Date.now()/1000)),body='{"type":1}';
 const sig=Buffer.from(await crypto.subtle.sign('Ed25519',pair.privateKey,new TextEncoder().encode(ts+body))).toString('hex');
 assert.equal(await verifyDiscordSignature(key,sig,ts,body),true);
 assert.equal(await verifyDiscordSignature(key,sig,ts,body+' '),false);
 assert.equal(await verifyDiscordSignature(key,sig,ts,body,Date.now()+600000),false);
 assert.equal(await verifyDiscordSignature(key,'00',ts,body),false);
 const resp=await handleDiscordInteraction(new Request('https://laminaapp.org/api/discord/interactions',{method:'POST',body}),{AUTH_PILOT_ENABLED:'true'},{});
 assert.equal(resp.status,401);
});
test('cron safely tolerates the optional migration not yet applied',async()=>{
 await pollDiscordCompanion({DISCORD_BOT_TOKEN:'fake',AUTH_DB:{prepare(){throw Error('no such table')}}});
});
test('polling writes only pending evidence, filters imported replay, and does not reopen dismissed requests',async()=>{
 const d=new DatabaseSync(':memory:'),sql=readFileSync(new URL('../d1/016_lamina_discord_companion.sql',import.meta.url),'utf8');
 d.exec("CREATE TABLE leagues(id TEXT PRIMARY KEY,status TEXT,name TEXT,state TEXT); CREATE TABLE league_seasons(id TEXT,league_id TEXT,status TEXT,name TEXT,data TEXT,created_at TEXT); CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT);");d.exec(sql);
 const c={guildId:mention,channelId:results,revision:'revision'};
 d.prepare('INSERT INTO leagues VALUES (?,?,?,?)').run('a','active','A',JSON.stringify({discordMvpConnection:c}));
 d.prepare('INSERT INTO league_seasons VALUES (?,?,?,?,?,?)').run('s','a','active','Season','{}','2020-01-01');
 d.prepare('INSERT INTO league_replays VALUES (?,?,?)').run('a','s','gen9draft-1');
 d.prepare('INSERT INTO lamina_discord_companion(league_id,connection_revision,guild_id,results_channel_id,trade_channel_id,replay_enabled,trade_enabled,enabled_at) VALUES (?,?,?,?,?,?,?,?)').run('a',c.revision,mention,results,channel,1,1,0);
 const db={prepare:q=>({bind:(...a)=>({first:async()=>d.prepare(q).get(...a)||null,all:async()=>({results:d.prepare(q).all(...a)}),run:async()=>({meta:{changes:Number(d.prepare(q).run(...a).changes)}})})})};
 const m=(id,ch,content)=>({id,channel_id:ch,content,author:{id:user,username:'Coach'},timestamp:new Date().toISOString(),type:0});
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,'Bot fake');assert.match(url,/^https:\/\/discord\.com\/api\/v10\//);
  let body;
  if(url.endsWith('/channels/'+channel))body={id:channel,guild_id:mention,type:0};
  else if(url.endsWith('/channels/'+results))body={id:results,guild_id:mention,type:0};
  else if(url.endsWith('/threads/active')||url.includes('/threads/archived/public'))body={threads:[]};
  else if(url.endsWith('/channels/'+channel+'/messages?limit=100'))body=[m(message,channel,'Out: Pikachu\nIn: Raichu')];
  else if(url.endsWith('/channels/'+results+'/messages?limit=100'))body=[m('605629785758105603',results,'https://replay.pokemonshowdown.com/gen9draft-1 https://replay.pokemonshowdown.com/gen9draft-2')];
  else throw Error('Unexpected request');
  return Response.json(body);
 };
 try{
  await pollDiscordCompanion({DISCORD_BOT_TOKEN:'fake',AUTH_DB:db});
  const rows=d.prepare('SELECT kind,source_key,state FROM lamina_discord_inbox ORDER BY kind').all().map(x=>({...x}));
  assert.deepEqual(rows,[{kind:'replay',source_key:'gen9draft-2',state:'pending'},{kind:'trade',source_key:message,state:'pending'}]);
  d.exec("UPDATE lamina_discord_inbox SET state='dismissed' WHERE kind='trade'");
  await pollDiscordCompanion({DISCORD_BOT_TOKEN:'fake',AUTH_DB:db});
  assert.equal(d.prepare("SELECT state FROM lamina_discord_inbox WHERE kind='trade'").get().state,'dismissed');
  assert.equal(d.prepare('SELECT COUNT(*) n FROM league_replays').get().n,1);
  assert.match(d.prepare('SELECT last_status FROM lamina_discord_companion').get().last_status,/Scan completed/);
 }finally{globalThis.fetch=original;}
});
