import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {getPlatformProxy} from 'wrangler';
import {catalogueProfiles,catalogueLearnset,catalogueMoveSearch} from '../worker/lamina-catalogue.mjs';
import {infrastructureAudit} from '../worker/lamina-infrastructure.mjs';
import {listPrepItems,writePrepItem,handlePrepItems} from '../worker/lamina-prep-items.mjs';
import {loadPreferences,savePreferences,handlePreferences} from '../worker/lamina-preferences.mjs';
test('D1 catalogue is exact-form and versioned; account preferences are scoped and preserve legacy layout',{timeout:30000},async()=>{
 const mf=await getPlatformProxy({configPath:'wrangler.jsonc',persist:false,remoteBindings:false});
 try{
 const db=mf.env.AUTH_DB,id=()=>crypto.randomUUID(),league=id(),other=id(),season=id(),season2=id(),a=id(),b=id(),f=id(),f2=id();
 const email='a@example.test',be='b@example.test';
 const sql=readFileSync(new URL('../d1/001_staging_schema.sql',import.meta.url),'utf8').split('\n').filter(l=>!l.trim().startsWith('--')).join('\n').split(';').map(x=>x.trim()).filter(Boolean);
 for(let i=0;i<sql.length;i+=40)await db.batch(sql.slice(i,i+40).map(x=>db.prepare(x)));
 const run=(s,...v)=>db.prepare(s).bind(...v).run();
 for(const [u,e] of [[a,email],[b,be]])await run('INSERT INTO legacy_auth_users(id,email) VALUES (?,?)',u,e);
 for(const [l,s,fr] of [[league,season,f],[other,season2,f2]]){
 await run('INSERT INTO leagues(id,name,created_by) VALUES (?,?,?)',l,'League '+l,a);
 await run('INSERT INTO league_seasons(id,league_id,season_key,name,data) VALUES (?,?,?,?,?)',s,l,'1','Season',JSON.stringify({settings:{rosters:{Alpha:[{name:'Pikachu'},{name:'Gengar'}]}}}));
 await run("INSERT INTO league_members(id,league_id,user_id,role,status) VALUES (?,?,?,'player','active')",id(),l,a);
 await run("INSERT INTO league_season_memberships(league_id,season_id,user_id,status) VALUES (?,?,?,'participating')",l,s,a);
 await run('INSERT INTO franchises(id,league_id,name) VALUES (?,?,?)',fr,l,'Alpha');
 await run('INSERT INTO franchise_assignments(id,league_id,franchise_id,user_id) VALUES (?,?,?,?)',id(),l,fr,a);
 }
 await run("INSERT INTO league_members(id,league_id,user_id,role,status,member_type) VALUES (?,?,?,'player','active','spectator')",id(),league,b);
 await run('INSERT INTO match_prep_layouts(user_id,layout) VALUES (?,?)',a,JSON.stringify({version:2,widgets:[{id:'speed',width:'full'}]}));
 const prep={seasonId:season,opponentId:f};
 await run('INSERT INTO match_prep_items(id,user_id,league_id,season_id,opponent_key,opponent_name,item_type,content) VALUES (?,?,?,?,?,?,?,?)',id(),a,league,season,'alpha','Alpha','finding','Imported scouting');
 const legacy=await listPrepItems(db,a,email,league,season,f);assert.equal(legacy.body.items[0].content,'Imported scouting');
 const added=await writePrepItem(db,a,email,league,{...prep,action:'add',type:'task',content:'Check speed tiers'});assert.equal(added.status,200,JSON.stringify(added.body));
 const item=added.body.item.id;
 assert.equal((await listPrepItems(db,b,be,league,season,f)).body.items.length,0);
 assert.equal((await writePrepItem(db,b,be,league,{...prep,action:'update',id:item,done:true})).status,409);
 assert.equal((await writePrepItem(db,a,email,league,{...prep,seasonId:season2,action:'update',id:item,done:true})).status,409);
 assert.equal((await writePrepItem(db,a,email,league,{...prep,action:'update',id:item,done:true})).body.item.done,true);
 assert.equal((await writePrepItem(db,a,email,league,{...prep,action:'delete',id:item,confirm:true})).body.deleted,true);
 assert.equal((await listPrepItems(db,a,email,league,season,f)).body.items.length,1);
 const badPrep=new Request('https://example.test/api/pilot/personal/prep-items/'+league,{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'});assert.equal((await handlePrepItems(badPrep,{AUTH_PILOT_ENABLED:'true'},null,async()=>null)).status,403);
 const save=(p,l=league)=>savePreferences(db,a,email,l,p);
 assert.equal((await save({theme:'slate'})).status,200);
 assert.equal((await save({spriteStyle:'2d'})).status,200);
 assert.equal((await save({animatedSprites:true})).status,200);
 assert.equal((await save({animatedSprites:'true'})).status,400);
 assert.equal((await save({watchlist:['Pikachu']})).status,200);
 assert.equal((await save({watchlist:['Eevee']},other)).status,200);
 assert.equal((await save({widgets:['speed','coverage']})).status,200);
 assert.equal((await save({prepLayout:[{id:'planner',width:'full',page:'analysis'},{id:'overview',width:'half',page:'overview'}]})).status,200);
 assert.deepEqual((await loadPreferences(db,a,email,league)).body.prepLayout,[{id:'planner',width:'full',page:'analysis'},{id:'overview',width:'half',page:'overview'}]);
 assert.equal((await save({signature:{name:'Mew',seasonId:season}})).status,400);
 assert.equal((await save({signature:{name:'Pikachu',seasonId:season}})).status,200);
 const one=(await loadPreferences(db,a,email,league)).body,two=(await loadPreferences(db,a,email,other)).body,spectator=(await loadPreferences(db,b,be,league)).body;
 assert.deepEqual(one.watchlist,['Pikachu']);assert.deepEqual(two.watchlist,['Eevee']);assert.equal(two.theme,'slate');assert.equal(one.spriteStyle,'2d');assert.equal(one.animatedSprites,true);assert.equal(two.animatedSprites,true);assert.equal(spectator.animatedSprites,null);assert.equal((await save({animatedSprites:false},other)).status,200);assert.equal((await loadPreferences(db,a,email,league)).body.animatedSprites,false);assert.deepEqual(one.widgets,['speed','coverage']);assert.equal(one.signaturePokemon,'Pikachu');
 assert.equal(spectator.signaturePokemon,null);assert.equal(spectator.watchlist,null);assert.equal(spectator.theme,null);assert.deepEqual(spectator.signatures,[{franchiseId:f,signaturePokemon:'Pikachu'}]);assert.equal(two.signatures.length,0);
 assert.equal((await loadPreferences(db,b,be,other)).status,404);
 assert.equal((await savePreferences(db,b,be,league,{signature:{name:'Pikachu',seasonId:season}})).status,403);
 const layout=JSON.parse((await db.prepare('SELECT layout FROM match_prep_layouts WHERE user_id=?').bind(a).first()).layout);assert.deepEqual(layout.widgets,[{id:'speed',width:'full'}]);
 await run('UPDATE league_seasons SET data=? WHERE id=?',JSON.stringify({settings:{rosters:{Alpha:['Gengar']}}}),season);
 assert.equal((await loadPreferences(db,a,email,league)).body.signaturePokemon,null);
 assert.equal((await save({signature:{name:'Pikachu',seasonId:season}})).status,400);
 assert.equal((await save({signature:{name:null,seasonId:season2}})).status,409);
 const bad=new Request('https://example.test/api/pilot/personal/preferences/'+league,{method:'PUT',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'});
 assert.equal((await handlePreferences(bad,{AUTH_PILOT_ENABLED:'true'},null,async()=>null)).status,403);
 const base={hp:78,atk:84,def:78,spa:109,spd:85,spe:100};
 await run("INSERT INTO pokemon_catalog_meta(singleton,active_version) VALUES (1,'v1')");
 for(const [species,name,version,types] of [['charizard','Charizard','v1',['Fire','Flying']],['charizardmegax','Charizard-Mega-X','v1',['Fire','Dragon']],['charizardmegay','Charizard-Mega-Y','v0',['Fire','Flying']]])await run('INSERT INTO pokemon_catalog(pokemon_id,name,source_version,types,base_stats,abilities) VALUES (?,?,?,?,?,?)',species,name,version,JSON.stringify(types),JSON.stringify(base),'{"0":"Blaze"}');
 const p=await catalogueProfiles(db,['Charizard','Mega Charizard X','Charizard-Mega-Y']);assert.equal(p.version,'v1');assert.equal(p.profiles.length,2);assert.deepEqual(p.missing,['charizardmegay']);assert.deepEqual(p.profiles.find(x=>x.id==='charizardmegax').types,['Fire','Dragon']);assert.equal(p.learnsetsAvailable,false);
 assert.equal((await catalogueProfiles(db,null)).profiles.length,2);
 assert.equal((await catalogueLearnset(db,'Charizard')).available,false);
 await run("INSERT INTO pokemon_moves(move_id,name,source_version,type,category,base_power) VALUES ('flamethrower','Flamethrower','v1','Fire','Special',90)");
 await run("INSERT INTO pokemon_learnsets(pokemon_id,move_id,source_version,sources) VALUES ('charizard','flamethrower','v1','[\"9M\"]')");
 assert.equal((await catalogueLearnset(db,'Charizard')).moves[0].power,90);
 assert.equal((await catalogueLearnset(db,'Charizard-Mega-X')).available,false);
 assert.deepEqual((await catalogueMoveSearch(db,'Flame')).matches,['charizard']);
 await run("UPDATE pokemon_catalog_meta SET learnset_count=2 WHERE singleton=1");
 const partial=await catalogueMoveSearch(db,'Surf');assert.equal(partial.complete,false);assert.deepEqual(partial.known,[]);assert.deepEqual(partial.matches,[]);
 const positive=await catalogueMoveSearch(db,'Flame');assert.equal(positive.complete,false);assert.deepEqual(positive.known,['charizard']);
 await run("UPDATE pokemon_catalog_meta SET learnset_count=1 WHERE singleton=1");
 const complete=await catalogueMoveSearch(db,'Surf');assert.equal(complete.complete,true);assert.deepEqual(complete.known,['charizard']);assert.deepEqual(complete.matches,[]);
 // Forms without evidence remain unknown even when the manifest is complete.
 assert.ok(!complete.known.includes('charizardmegax'));
 const audit=await infrastructureAudit(db);assert.equal(audit.backendCutoverComplete,false);assert.equal(audit.checks.find(x=>x.id==='catalogue').status,'blocked');assert.match(audit.checks.find(x=>x.id==='catalogue').detail,/missing roster forms/);
 }finally{await mf.dispose();}
});
test('shared mechanics cover exact type chart, groundedness, speed and conference detection',()=>{
 const ctx={window:{},Map,Set};for(const path of ['matchups','lamina-catalogue'])vm.runInNewContext(readFileSync(new URL('../public/js/services/'+path+'.js',import.meta.url),'utf8'),ctx);
 const m=ctx.window.SBL.matchups,c=ctx.window.SBL.laminaCatalogue;
 assert.equal(m.defense('Ground',['Fire','Flying']),0);assert.equal(m.defense('Ice',['Dragon','Flying']),4);assert.equal(m.defense('Ice',['Unknown']),null);assert.equal(m.defense('Fake',['Fire']),null);
 assert.equal(m.stickyWebAffected({types:['Flying']}),false);assert.equal(m.stickyWebAffected({types:['Electric'],ability:'Levitate'}),false);assert.equal(m.stickyWebAffected({types:['Electric'],item:'Heavy-Duty Boots'}),false);assert.equal(m.stickyWebAffected({types:['Electric']}),true);
 assert.deepEqual(JSON.parse(JSON.stringify(c.fixedPowerDamage({power:100,attack:200,defense:200,hp:300,stab:1,effectiveness:1}))),{min:73,max:86,minPercent:100*73/300,maxPercent:100*86/300});assert.equal(c.fixedPowerDamage({power:100,attack:200,defense:200,hp:300,effectiveness:0}).max,0);
 assert.equal(c.speed(100),236);assert.equal(c.speed(100,{ev:252,nature:1.1}),328);assert.equal(c.interconference('A','B'),true);assert.equal(c.interconference('A',' a '),false);assert.equal(c.interconference('A','Unassigned'),false);
});

test('shared catalogue client deduplicates requests and retries failed exact learnsets',async()=>{
 let calls=0,fail=true;
 const ctx={window:{},Map,Set,URLSearchParams,fetch:async url=>{
  calls++;
  if(url.includes('learnset=')&&fail){fail=false;return {ok:false};}
  return {ok:true,json:async()=>({version:'v1',profiles:[],available:true,moves:[{id:'flamethrower'}],known:['charizard'],matches:['charizard']})};
 }};
 for(const path of ['lamina-catalogue','lamina-fa-filters'])vm.runInNewContext(readFileSync(new URL('../public/js/services/'+path+'.js',import.meta.url),'utf8'),ctx);
 const C=ctx.window.SBL.laminaCatalogue,F=ctx.window.SBL.laminaFaFilters;
 await Promise.all([C.allProfiles(),F.load()]);assert.equal(calls,1);
 await assert.rejects(C.learnset('Charizard','v1'),/Catalogue unavailable/);
 const [a,b]=await Promise.all([C.learnset('Charizard','v1'),C.learnset('charizard','v1')]);
 assert.equal(a,b);assert.equal(calls,3);
 await assert.rejects(C.learnset('Charizard','v2'),/Catalogue version changed/);
 const found=await F.searchMoves('Flame',{version:'v1',learnsetsAvailable:true});
 assert.ok(found.matches.has('charizard'));
});
