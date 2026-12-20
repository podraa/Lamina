import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {parseMvpVote,replayBase,extractThreadEvidence,findVerifiedFixture,listThreads,inspectThread,probeConnection,saveConnection,handleDiscordMvp,fixtureVerifier,validThreadBatch,inspectThreadBatch,missingVoteCoverage,storedReplays} from '../worker/lamina-discord-mvp.mjs';
const id=n=>'600534112972963'+String(n).padStart(3,'0');
const guild=id(10),channel=id(20),thread=id(30),other=id(40),user=id(51),user2=id(52);
const league='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',league2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const env={AUTH_PILOT_ENABLED:'true',DISCORD_BOT_TOKEN:'example-secret-configured'};
const c={guildId:guild,channelId:channel};
const t={id:thread,type:11,guild_id:guild,parent_id:channel,owner_id:user,name:'3. Samurott 2. Incin 1. Bisharp',thread_metadata:{archived:false,archive_timestamp:'2026-12-18T00:00:00.000Z'}};
const m=(n,author,content)=>({id:id(n),author:{id:author,username:author===user?'Coach A':'Coach B'},content});
test('all screenshot ballot formats parse without guessing aliases',()=>{
 const cases=[
  ['3. Samurott 2. Incin 1. Bisharp',['Samurott','Incin','Bisharp']],
  ['3 - zapdos\n2 - charizard Y\n1 - gastrodon',['zapdos','charizard Y','gastrodon']],
  ['3. ribombee 2. iron jugulis 1. toxtricity',['ribombee','iron jugulis','toxtricity']],
  ['3. gren - 2. Gouging - 1.quaq',['gren','Gouging','quaq']],
  ['3: Gren\n2: QuaQ\n1: Tapu Lele’s Psychic Terrain',['Gren','QuaQ','Tapu Lele’s Psychic Terrain']],
  ['3 Skele 2 Corv 1 Arctozolt',['Skele','Corv','Arctozolt']]
 ];
 cases.push(['MVPs:\n**3** - Zapdos\n**2 points** - Charizard Y\n1 pt - Gastrodon',['Zapdos','Charizard Y','Gastrodon']]);
 for(const [text,picks] of cases)assert.deepEqual(parseMvpVote(text),picks,text);
 for(const text of ['agreed','3 Pikachu 2 Pikachu 1 Raichu','3 x 2 y','3 a 2 b 1 https://example.test','2 x 3 y 1 z'])assert.equal(parseMvpVote(text),null);
});
test('agreement, title ballot, ambiguity and protected links are evidence only',()=>{
 const url='https://replay.pokemonshowdown.com/gen9championsnatdexdraft-2728267899-'+ 'a'.repeat(31)+'pw';
 const e=extractThreadEvidence(t,[m(104,user2,'Works for me'),m(102,user,url),m(103,user,'3 Samurott 2 Incin 1 Bisharp')]);
 assert.deepEqual(e.replayIds,['gen9championsnatdexdraft-2728267899']);
 assert.equal(e.votes[0].source,'thread title');assert.equal(e.votes.at(-1).agreement,true);assert.deepEqual(e.votes.at(-1).picks,['Samurott','Incin','Bisharp']);assert.ok(!JSON.stringify(e).includes('a'.repeat(31)));
 const conflict=extractThreadEvidence({...t,name:'votes'},[m(100,user,'3 Aaa 2 Bbb 1 Ccc'),m(101,user,'3 Ccc 2 Bbb 1 Aaa'),m(102,user2,'^')]);assert.equal(conflict.votes.at(-1).picks,null);
 assert.equal(replayBase('gen9natdex-12345'), 'gen9natdex-12345');
});
function mock(routes,trace=[]){return async(url,opts)=>{assert.ok(url.startsWith('https://discord.com/api/v10/'));assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');assert.equal(opts.headers['User-Agent'],'DiscordBot (https://laminaapp.org, 1.1)');assert.equal(opts.headers.Authorization,'Bot example-secret-configured');const path=url.slice('https://discord.com/api/v10'.length);trace.push(path);const response=routes[path];if(!response)throw Error('unexpected '+path);return new Response(JSON.stringify(response.body??response),{status:response.status??200});};}
const urls={bot:'/users/@me',channel:'/channels/'+channel,active:'/guilds/'+guild+'/threads/active',archived:'/channels/'+channel+'/threads/archived/public?limit=25',thread:'/channels/'+thread,messages:'/channels/'+thread+'/messages?limit=100',starter:'/channels/'+channel+'/messages/'+thread};
test('probe reads only configured channel and allowed public threads',async()=>{
 const trace=[],routes={[urls.bot]:{id:user,bot:true,username:'Lamina'},[urls.channel]:{id:channel,guild_id:guild,type:0,name:'results'},[urls.active]:{threads:[t,{...t,id:other,parent_id:other},{...t,id:id(60),type:12}]},[urls.archived]:{threads:[],has_more:false},[urls.thread]:t,[urls.messages]:[m(100,user,'3 Aaa 2 Bbb 1 Ccc')],[urls.starter]:{...m(30,user,'https://replay.pokemonshowdown.com/gen9natdex-123'),channel_id:channel}};
 const proof=await probeConnection(env,c,mock(routes,trace));
 assert.equal(proof.content,'readable');assert.equal(proof.activeThreads,1);assert.ok(!JSON.stringify(proof).includes(env.DISCORD_BOT_TOKEN));
 assert.deepEqual(trace.sort(),Object.keys(routes).sort());
 const list=await listThreads(env,c,{fetcher:mock(routes)});assert.deepEqual(list.threads.map(x=>x.id),[thread]);
 await assert.rejects(inspectThread(env,c,other,mock({['/channels/'+other]:{...t,id:other,parent_id:other}})),/not a public thread/);
});
test('invalid token, permission errors and guild mismatch fail closed',async()=>{
 await assert.rejects(probeConnection(env,c,mock({[urls.bot]:{status:401,body:{reason:'secret'}}})),/rejected the bot token/);
 await assert.rejects(probeConnection(env,c,mock({[urls.bot]:{id:user,bot:true,username:'Lamina'},[urls.channel]:{id:channel,guild_id:other,type:0}})),/not a supported channel/);
});
test('auth gate rejects anonymous and non-admin before outbound requests',async()=>{
 const req=new Request('https://laminaapp.org/api/pilot/admin/discord-mvp/'+league);
 const options={authorizeScope:async()=>null,fetcher:()=>{throw Error('must not fetch');}};
 assert.equal((await handleDiscordMvp(req,env,null,async()=>null,options)).status,401);
 const session=async()=>({session:{id:'session'},user:{id:user,email:'a@example.test'}});
 assert.equal((await handleDiscordMvp(req,env,null,session,options)).status,403);
 const good=await handleDiscordMvp(req,env,null,session,{...options,authorizeScope:async()=>({id:league,state:'{}',siteAdmin:true,leagueAdmin:true})});
 assert.equal(good.status,200);assert.deepEqual(await good.json(),{leagueId:league,tokenConfigured:true,connection:null,canConfigure:true,readOnly:true});
});
test('connection is scoped, preserves state and uses persisted audit rather than change counts',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
  sql.exec("CREATE TABLE leagues(id TEXT PRIMARY KEY,name TEXT,status TEXT,state TEXT,updated_at TEXT);CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);CREATE TABLE site_admins(user_id TEXT,status TEXT,role TEXT);CREATE TABLE admin_logs(admin_id TEXT,action_type TEXT,message TEXT,metadata TEXT,league_id TEXT);");
  for(const l of [league,league2]){sql.prepare("INSERT INTO leagues VALUES(?,'league','active','{\"unrelated\":42}',NULL)").run(l);sql.prepare("INSERT INTO league_members VALUES(?,?,'active')").run(l,user);}
  sql.prepare("INSERT INTO site_admins VALUES(?,'active','admin')").run(user);
  const db={prepare(q){return{bind(...args){return{first:async()=>sql.prepare(q).get(...args)||null,run:async()=>{sql.prepare(q).run(...args);return{meta:{changes:0}};}};}};},async batch(stmts){sql.exec('BEGIN');try{for(const s of stmts)await s.run();sql.exec('COMMIT');return [];}catch(e){sql.exec('ROLLBACK');throw e;}}};
  const scope=l=>sql.prepare('SELECT * FROM leagues WHERE id=?').get(l);
  const before=scope(league),saved=await saveConnection(db,before,user,c);assert.equal(saved.channelId,channel);assert.equal(JSON.parse(scope(league).state).unrelated,42);
  assert.equal(await saveConnection(db,scope(league2),user,c),null);
  assert.equal(await saveConnection(db,before,user,{guildId:guild,channelId:other}),null);
  assert.equal(await saveConnection(db,scope(league2),user2,{guildId:guild,channelId:other}),null);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM admin_logs').get().n,1);
 }finally{sql.close();}
});

test('only one exact verified replay may select a fixture',()=>{
 const r={week:'Week 1',home:'A',away:'B',replayId:'gen9natdex-1234-'+ 'a'.repeat(31)+'pw'};
 assert.equal(findVerifiedFixture(['gen9natdex-1234'],[r]),r);
 assert.equal(findVerifiedFixture(['gen9natdex-1234','gen9natdex-9999'],[r]),null);
 assert.equal(findVerifiedFixture(['gen9natdex-1234'],[r,{...r,home:'C'}]),null);
 assert.equal(findVerifiedFixture(['gen9natdex-12345'],[r]),null);
});

test('Worker-compatible fetch does not follow redirects or leak transport exceptions',async()=>{
 let count=0;
 await assert.rejects(probeConnection(env,c,async(url,opts)=>{count++;assert.equal(opts.redirect,'manual');return new Response(null,{status:302,headers:{location:'https://example.test/never'}});}),/unexpected redirect \(HTTP 302\)/);
 assert.equal(count,1);
 await assert.rejects(probeConnection(env,c,async()=>{throw Error('transport included '+env.DISCORD_BOT_TOKEN);}),e=>/Worker transport failed/.test(e.message)&&!e.message.includes(env.DISCORD_BOT_TOKEN));
 await assert.rejects(probeConnection({...env,DISCORD_BOT_TOKEN:'Bot example-secret-configured'},c,async()=>{throw Error('must not contact');}),/only the raw bot token/);
 assert.equal(new Request('https://discord.com/api/v10/users/@me',{redirect:'manual'}).redirect,'manual');
});



test('existing-message thread captures original replay, explicit vote and agreement',async()=>{
 const vote='3 - zapdos\n2 - charizard Y\n1 - gastrodon';
 const replay='gen9championsnatdexdraft-2728308356';
 const parent={...m(30,user,'||https://replay.pokemonshowdown.com/'+replay+'||'),channel_id:channel};
 const wrapper={...m(30,user,''),type:21,channel_id:thread,referenced_message:parent};
 const rows=[m(102,user2,'agreed'),m(101,user,vote),wrapper];
 const trace=[];
 const e=await inspectThread(env,c,thread,mock({[urls.thread]:{...t,name:'Match'},[urls.messages]:rows},trace));
 assert.deepEqual(e.replayIds,[replay]);
 assert.deepEqual(e.votes.map(v=>v.picks),[['zapdos','charizard Y','gastrodon'],['zapdos','charizard Y','gastrodon']]);
 assert.equal(e.votes[1].agreement,true);
 assert.equal(e.starterUnavailable,false);
 assert.equal(e.visibleMessages,3);
 assert.deepEqual(trace,[urls.thread,urls.messages]);
 assert.ok(!JSON.stringify(e).includes('https://replay.'));
 assert.equal(findVerifiedFixture(e.replayIds,[{replayId:replay,week:'Week 10',home:'Fabel',away:'Hugepaiya'}]).week,'Week 10');
 // Missing referenced_message is fetched from the configured parent only.
 const missing={...wrapper};delete missing.referenced_message;
 const protectedSuffix='a'.repeat(31)+'pw';
 const fallback={...parent,content:'',embeds:[{url:'https://replay.pokemonshowdown.com/'+replay+'-'+protectedSuffix}]};
 const trace2=[];
 const f=await inspectThread(env,c,thread,mock({[urls.thread]:{...t,name:'Match'},[urls.messages]:[...rows.slice(0,2),missing],[urls.starter]:fallback},trace2));
 assert.deepEqual(f.replayIds,[replay]);
 assert.equal(f.starterUnavailable,false);
 assert.ok(!JSON.stringify(f).includes(protectedSuffix));
 assert.deepEqual(trace2,[urls.thread,urls.messages,urls.starter]);
});

test('native forum starter, conflicting links, unrelated references and failed parent lookup',async()=>{
 const url=id=>'https://replay.pokemonshowdown.com/gen9natdex-'+id;
 const native={...m(30,user,url(123)),channel_id:thread,type:0};
 const reply={...m(101,user,'3 Aaa 2 Bbb 1 Ccc'),type:19,channel_id:thread,referenced_message:{...m(30,user,url(999)),channel_id:other}};
 const trace=[];
 const direct=await inspectThread(env,c,thread,mock({[urls.thread]:t,[urls.messages]:[native,reply]},trace));
 assert.deepEqual(direct.replayIds,['gen9natdex-123']);
 assert.equal(direct.starterUnavailable,false);
 assert.deepEqual(trace,[urls.thread,urls.messages]);
 const forged={...m(30,user,''),type:21,channel_id:thread,referenced_message:{...m(30,user,url(999)),channel_id:other}};
 const rows=[forged,{...reply,referenced_message:null},m(102,user,url(456))];
 const denied=await inspectThread(env,c,thread,mock({[urls.thread]:t,[urls.messages]:rows,[urls.starter]:{status:403,body:{}}}));
 assert.deepEqual(denied.replayIds,['gen9natdex-456']);
 assert.equal(denied.starterUnavailable,true);
 const parent={...m(30,user,url(123)),channel_id:channel};
 const ambiguous=await inspectThread(env,c,thread,mock({[urls.thread]:t,[urls.messages]:rows,[urls.starter]:parent}));
 assert.deepEqual(new Set(ambiguous.replayIds),new Set(['gen9natdex-123','gen9natdex-456']));
 assert.equal(findVerifiedFixture(ambiguous.replayIds,[{replayId:'gen9natdex-123',week:'Week 1',home:'A',away:'B'}]),null);
 const orphan=await inspectThread(env,c,thread,mock({[urls.thread]:t,[urls.messages]:rows.slice(1),[urls.starter]:{status:404,body:{}}}));
 assert.equal(orphan.starterUnavailable,false);
 const mismatch=await inspectThread(env,c,thread,mock({[urls.thread]:t,[urls.messages]:rows,[urls.starter]:{...parent,channel_id:other}}));
 assert.equal(mismatch.starterUnavailable,true);
 assert.deepEqual(mismatch.replayIds,['gen9natdex-456']);
});

const f1={week:'Week 10',home:'A',away:'B'},f2={week:'Week 10',home:'C',away:'D'},f3={week:'Week 11',home:'E',away:'F'};
const fixtureData=()=>({seasonId:'season',replayEvidence:[{...f1,replayId:'gen9natdex-123'},{...f2,replayId:'gen9natdex-456-'+ 'a'.repeat(22)+'pw'}],matches:[
 {...f1,completed:true,votingOpen:true,releasedAt:null,candidates:['Greninja','Corviknight','Zapdos'],coachSlots:[{franchise:'A',label:'Coach A',eligible:true,ballotPresent:true},{franchise:'B',label:'Coach B',eligible:true,ballotPresent:false}],progress:{admins:0},reviewerLabel:'Reviewer'},
 {...f2,completed:true,votingOpen:false,releasedAt:null,coachSlots:[{franchise:'C',label:'Coach C',eligible:true,ballotPresent:false},{franchise:'D',label:'Coach D',eligible:true,ballotPresent:false}],progress:{admins:1}},
 {...f3,completed:true,votingOpen:true,coachSlots:[],progress:{admins:0}},
 {week:'Week 12',home:'G',away:'H',completed:false,coachSlots:[]}
]});
test('batch fixture context loads once, only exact verified open fixtures can be reviewed',async()=>{
 let loads=0;const verify=fixtureVerifier(async()=>{loads++;return fixtureData();});
 assert.match((await verify({replayIds:[],partial:false})).reason,/unique replay/);
 assert.equal(loads,0);
 const [a,b,closed]=await Promise.all([verify({replayIds:['gen9natdex-123']}),verify({replayIds:['gen9natdex-123']}),verify({replayIds:['gen9natdex-456']})]);
 assert.equal(loads,1);assert.equal(a.match.home,'A');assert.deepEqual(a,b);assert.match(closed.reason,/open MVP ballot/);
 assert.equal(a.match.coachSlots[0].ballotPresent,true);
 assert.match((await verify({replayIds:['gen9natdex-123'],starterUnavailable:true})).reason,/Original results post/);
});
test('missing-vote coverage includes closed and absent-thread completed fixtures without leaking replay passwords or picks',()=>{
 const data=fixtureData();data.matches[0].votes=[{picks:['secret pick']}];
 const report=missingVoteCoverage(data);
 assert.equal(report.rows.length,2);assert.equal(report.unverifiedCompleted,1);
 assert.deepEqual(report.rows[0].coaches.map(c=>c.ballotPresent),[true,false]);
 assert.equal(report.rows[0].adminPresent,false);assert.equal(report.rows[1].adminPresent,true);
 assert.equal(report.rows[1].replayId,'gen9natdex-456');assert.equal(report.rows[1].votingOpen,false);
 assert.ok(!JSON.stringify(report).includes('secret pick'));assert.ok(!JSON.stringify(report).includes('a'.repeat(22)));
 data.replayEvidence.push({...f2,replayId:'gen9natdex-123'});
 const ambiguous=missingVoteCoverage(data);assert.equal(ambiguous.rows.length,0);assert.equal(ambiguous.unverifiedCompleted,3);
});
test('bulk inspection is bounded and isolates failed or cross-channel threads',async()=>{
 assert.equal(validThreadBatch([thread,thread]),false);assert.equal(validThreadBatch([]),false);assert.equal(validThreadBatch(Array.from({length:6},(_,i)=>id(70+i))),false);
 const second=id(80),foreign=id(81);
 const rows=await inspectThreadBatch(env,{id:user},league,c,[thread,foreign,second],{
  fetcher:mock({[urls.thread]:t,[urls.messages]:[{...m(30,user,'https://replay.pokemonshowdown.com/gen9natdex-123'),channel_id:thread}],['/channels/'+foreign]:{...t,id:foreign,parent_id:other},['/channels/'+second]:{...t,id:second},['/channels/'+second+'/messages?limit=100']:{status:429,body:{}}}),
  lookup:async ids=>ids.map(id=>({id,status:'recorded'})),verify:fixtureVerifier(async()=>fixtureData())
 });
 assert.equal(rows.length,3);assert.equal(rows[0].fixture.match.home,'A');assert.match(rows[1].error,/not a public thread/);assert.match(rows[2].error,/rate limit/);
});
test('league admins can read coverage but not configure; players and wrong league rejected',async()=>{
 const get=async()=>({session:{id:'session'},user:{id:user,email:'a@example.test'}});
 const url='https://laminaapp.org/api/pilot/admin/discord-mvp/'+league;
 const post=p=>new Request(url,{method:'POST',headers:{origin:'https://laminaapp.org','content-type':'application/json'},body:JSON.stringify(p)});
 let reads=0;const options={authorizeScope:async()=>({id:league,state:'{}',siteAdmin:false,leagueAdmin:true}),fetcher:async()=>{throw Error('must not access Discord');},loadContext:async()=>{reads++;return fixtureData();}};
 const res=await handleDiscordMvp(new Request(url),env,null,get,options);assert.equal(res.status,200);assert.equal((await res.json()).canConfigure,false);
 const report=await handleDiscordMvp(post({action:'coverage'}),env,null,get,options);assert.equal(report.status,200);assert.equal((await report.json()).coverage.rows.length,2);assert.equal(reads,1);
 assert.equal((await handleDiscordMvp(post({action:'connect',confirm:true,...c}),env,null,get,options)).status,403);
 const player={...options,authorizeScope:async()=>({id:league,state:'{}',siteAdmin:false,leagueAdmin:false})};
 assert.equal((await handleDiscordMvp(post({action:'coverage'}),env,null,get,player)).status,403);
 const wrong={...options,authorizeScope:async()=>({id:league2,leagueAdmin:true,state:'{}'})};
 assert.equal((await handleDiscordMvp(post({action:'coverage'}),env,null,get,wrong)).status,403);
 const conn={...options,authorizeScope:async()=>({id:league,state:JSON.stringify({discordMvpConnection:c}),leagueAdmin:true})};
 assert.equal((await handleDiscordMvp(post({action:'inspect-batch',threadIds:[thread,thread]}),env,null,get,conn)).status,400);
 assert.equal(reads,1);
});

test('Discord aliases resolve only unique coaches and canonical brought Pokémon',async()=>{
 const {buildCoachHints,suggestCoach,suggestPokemon,proposeBallot}=await import('../worker/lamina-discord-matching.mjs');
 const hints=buildCoachHints([{id:'a',username:'Fabel'},{id:'b',username:'Hugepaiya'},{id:'c',username:'Shared'}],[{voterId:'a',alias:'fabel vv'},{voterId:'b',alias:'Hugepaiya PS'},{voterId:'a',alias:'Shared'}]);
 assert.deepEqual(hints.get('a'),['Fabel','fabel vv']);
 const match={coachSlots:[{franchise:'A',label:'Fabel',eligible:true,discordHints:hints.get('a')},{franchise:'B',label:'Hugepaiya',eligible:true,discordHints:hints.get('b')}],candidates:['Zapdos','Charizard-Mega-Y','Gastrodon','Darmanitan-Galar','Greninja']};
 const v={author:'Different Discord display name',authorNames:['fabel vv'],picks:['zapdos','charizard Y','gastrodon']};
 assert.deepEqual(proposeBallot(v,match),{franchise:'A',picks:['Zapdos','Charizard-Mega-Y','Gastrodon'],complete:true});
 assert.equal(suggestCoach({author:'Shared'},match.coachSlots),null);
 assert.equal(suggestCoach({author:'Fabel',authorNames:['Hugepaiya']},match.coachSlots),null);
 assert.equal(suggestPokemon('DarmG',match.candidates),'Darmanitan-Galar');
 assert.equal(suggestPokemon('Gren', ['Greninja','Greninja-Ash']),'');
 assert.equal(suggestPokemon('Charizard', ['Charizard-Mega-X','Charizard-Mega-Y']),'');
 assert.equal(suggestPokemon('SamG',match.candidates),'');
 assert.equal(suggestPokemon('Quaq',['Quaquaval','Quagsire']),'Quaquaval');
 assert.equal(suggestPokemon('Tapu Lele’s Psychic Terrain',['Tapu Lele','Tapu Fini']),'Tapu Lele');
 assert.equal(suggestPokemon('Tapu Lele’s Psychic Terrain',['Tapu Fini']),'');
 const repeated=proposeBallot({...v,picks:['Zapdos','zap','Gastrodon']},match);
 assert.equal(repeated.complete,false);assert.deepEqual(repeated.picks,['','','Gastrodon']);
});
test('inspection returns ballot suggestions without exposing the coach alias directory',async()=>{
 const data=fixtureData();data.matches[0].coachSlots[1].discordHints=['fabel vv'];
 const starter={...m(30,user,'https://replay.pokemonshowdown.com/gen9natdex-123'),channel_id:thread};
 const vote={...m(101,user2,'3 Gren 2 Corv 1 Zapdos'),author:{id:user2,username:'fabel vv',global_name:'Unrelated display'}};
 const rows=await inspectThreadBatch(env,{id:user},league,c,[thread],{
  fetcher:mock({[urls.thread]:{...t,name:'Match'},[urls.messages]:[starter,vote],[urls.starter]:{...starter,channel_id:channel}}),
  lookup:async ids=>ids.map(id=>({id,status:'recorded'})),verify:fixtureVerifier(async()=>data)
 });
 assert.equal(rows[0].evidence.votes[0].proposal.franchise,'B');
 assert.deepEqual(rows[0].evidence.votes[0].proposal.picks,['Greninja','Corviknight','Zapdos']);
 assert.equal(rows[0].evidence.votes[0].proposal.complete,true);assert.ok(!JSON.stringify(rows[0].fixture).includes('discordHints'));
});

test('uploaded replay filter is league and active-season scoped, including protected replay IDs',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
  sql.exec("CREATE TABLE league_seasons(id TEXT,league_id TEXT,status TEXT,created_at TEXT);CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT);");
  const season=sql.prepare("INSERT INTO league_seasons VALUES(?,?,?,?)"),replay=sql.prepare("INSERT INTO league_replays VALUES(?,?,?)");
  season.run('active',league,'active','2026-12-18');season.run('old',league,'archived','2026-10-18');season.run('other',league2,'active','2026-12-18');
  replay.run(league,'active','gen9natdex-123');replay.run(league,'active','gen9natdex-456-'+ 'a'.repeat(22)+'pw');replay.run(league,'old','gen9natdex-777');replay.run(league2,'other','gen9natdex-888');
  replay.run(league,'active','gen9natdex-999');replay.run(league,'active','gen9natdex-999-'+ 'b'.repeat(22)+'pw');
  const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)})})})};
  const actual=await storedReplays(db,league,['gen9natdex-123','gen9natdex-456','gen9natdex-777','gen9natdex-888','gen9natdex-999']);
  assert.deepEqual(actual.map(r=>r.status),['recorded','recorded','not_recorded','not_recorded','ambiguous']);assert.ok(!JSON.stringify(actual).includes('a'.repeat(22)));
 }finally{sql.close();}
});
test('bulk scope gate discards unuploaded votes before verifying fixtures, but preserves linked ambiguous evidence',async()=>{
 const otherReplay=id(85),mixed=id(86),noLink=id(87),unknown=id(88);
 const post=(threadId,links)=>[{...m(Number(threadId.slice(-3)),user,links),channel_id:threadId},m(103,user2,'3 Gren 2 Corv 1 Zapdos')];
 const url=n=>'https://replay.pokemonshowdown.com/gen9natdex-'+n;
 const routes={};
 for(const [tid,links] of [[thread,url(123)],[otherReplay,url(777)],[mixed,url(123)+' '+url(777)],[noLink,'No replay here'],[unknown,'']]){
  routes['/channels/'+tid]={...t,id:tid,name:'Thread '+tid};routes['/channels/'+tid+'/messages?limit=100']=tid===unknown?[{...m(88,user,''),channel_id:unknown}]:post(tid,links);
 }
 let verified=0;
 const rows=await inspectThreadBatch(env,{id:user},league,c,[thread,otherReplay,mixed,noLink,unknown],{fetcher:mock(routes),lookup:async ids=>ids.map(id=>({id,status:id==='gen9natdex-123'?'recorded':'not_recorded'})),verify:async evidence=>{verified++;return fixtureVerifier(async()=>fixtureData())(evidence);}});
 assert.equal(verified,1);
 assert.equal(rows[0].scope,'matched');assert.ok(rows[0].fixture.match);
 assert.deepEqual(rows[1],{threadId:otherReplay,scope:'excluded'});
 assert.equal(rows[2].scope,'matched');assert.deepEqual(rows[2].evidence.replayIds,['gen9natdex-123']);assert.equal(rows[2].evidence.multipleReplayLinks,true);assert.equal(rows[2].fixture.match,undefined);assert.ok(rows[2].evidence.votes.every(v=>!v.proposal));
 assert.deepEqual(rows[3],{threadId:noLink,scope:'excluded'});assert.deepEqual(rows[4],{threadId:unknown,scope:'unverified'});
 assert.ok(!JSON.stringify(rows).includes('gen9natdex-777'));
});
