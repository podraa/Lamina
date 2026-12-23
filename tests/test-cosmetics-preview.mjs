import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.style={setProperty(){}};this.className='';this.isConnected=true;this._text='';this.classList={add:(...names)=>{this.className+=' '+names.join(' ');}};}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;this._text='';}
 setAttribute(k,v){this.attributes[k]=v;}
 addEventListener(k,fn){this.listeners[k]=fn;}
 dispatch(k){this.listeners[k]?.();}
}
const find=(root,predicate)=>[...(predicate(root)?[root]:[]),...root.children.flatMap(c=>find(c,predicate))];
const cls=(root,c)=>find(root,n=>n.className.split(' ').includes(c));
function load(){
 const previews=[],ctx=vm.createContext({document:{createElement:t=>new Element(t)},console});ctx.window=ctx;
 for(const name of ['lamina-achievement-gallery','lamina-cosmetic-copy','lamina-championships','lamina-spirit-ui','lamina-cosmetics-preview','lamina-admin-hub'])vm.runInContext(readFileSync(new URL('../public/js/services/'+name+'.js',import.meta.url),'utf8'),ctx);
 const root=new Element('main');let allowed=true;
 const options={allowed:()=>allowed,legacyBanner:()=>new Element('div'),previewAchievement:t=>previews.push(t),renderLayout:host=>host.append(new Element('layout'))};
 return {ctx,root,options,previews,deny:()=>allowed=false};
}
test('all 16 real trophy designs, sample champion borders, and future seasons are previewable',()=>{
 const {ctx,root,options}=load();ctx.LaminaCosmeticsPreview.render(root,options);
 const gallery=cls(root,'championship-rail')[0];assert.equal(cls(gallery,'championship-trophy').length,16);
 assert.equal(new Set(cls(gallery,'championship-art').map(n=>n.dataset.design)).size,16);
 assert.equal(cls(root,'champion-honour-border').length,2);
 const number=find(root,n=>n.tagName==='input'&&n.type==='number')[0];number.value='17';number.dispatch('input');
 assert.ok(find(root,n=>n.dataset.season==='Season 17').length);
});
test('preview categories reuse live cosmetics and remain local to the preview',()=>{
 const {ctx,root,options,previews,deny}=load();ctx.LaminaCosmeticsPreview.render(root,options);
 const pick=id=>find(root,n=>n.dataset.previewCategory===id)[0].dispatch('click');
 pick('profiles');assert.equal(cls(root,'coach-banner-art').length,29);
 assert.equal(cls(root,'coach-banner-champion').length,19);
 assert.equal(cls(root,'coach-banner-guardian').length,3);
 const live=ctx.LaminaSpiritUI.profileBanner({}, {banner:'covenant-acuity',accent:'slate'});
 assert.equal(live.dataset.banner,'arena');assert.equal(cls(live,'coach-banner-guardian').length,0);
 pick('themes');assert.equal(cls(root,'spirit-theme-sample').length,3);
 pick('rewards');assert.equal(cls(root,'profile-pin').length,5);assert.equal(cls(root,'social-artifact').length,9);
 find(root,n=>n.tagName==='button'&&n.textContent==='Preview unlock')[0].dispatch('click');assert.deepEqual(previews,['poke']);
 pick('layout');assert.equal(find(root,n=>n.tagName==='layout').length,1);
 deny();pick('profiles');assert.equal(find(root,n=>n.tagName==='layout').length,1);
 const blocked=new Element('main');ctx.LaminaCosmeticsPreview.render(blocked,options);assert.equal(blocked.children.length,0);
});
test('future cosmetics can register new categories and old admin route remains stable',()=>{
 const {ctx,root,options}=load();
 ctx.LaminaCosmeticsPreview.register('future','Future reward',host=>host.append(new Element('future')));
 ctx.LaminaCosmeticsPreview.render(root,options);find(root,n=>n.dataset.previewCategory==='future')[0].dispatch('click');
 assert.equal(find(root,n=>n.tagName==='future').length,1);
 assert.equal(ctx.LaminaAdminHub.items().find(x=>x[0]==='design-preview')[1],'Cosmetics preview');
});

test('site administrator can rename a numbered trophy without changing other league settings or awards',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {saveTrophyName,trophyNames,trophyNameFor}=await import('../worker/lamina-championship-names.mjs');
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE league_settings(league_id TEXT PRIMARY KEY,framework TEXT,updated_at TEXT);
 INSERT INTO site_admins VALUES ('admin','super_admin','active');
 INSERT INTO league_members VALUES ('a','admin','active'),('a','player','active');
 INSERT INTO league_settings VALUES ('a','{"anotherSetting":true}',CURRENT_TIMESTAMP);`);
 const db={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...args),run:async()=>sql.prepare(q).run(...args)})})};
 const save=(input,who='admin',league='a')=>saveTrophyName(db,league,who,input);
 assert.equal((await save({season:16,name:'Legacy of SBL'},'player')).status,403);
 assert.equal((await save({season:16,name:'Not here'},'admin','b')).status,403);
 assert.equal((await save({season:0,name:'Invalid'})).status,400);
 assert.equal((await save({season:16,name:'a'.repeat(61)})).status,400);
 assert.equal((await save({season:16,name:'Legacy of SBL'})).body.saved,true);
 await save({season:15,name:'The Final Crown'});
 assert.deepEqual(await trophyNames(db,'a'),{'15':'The Final Crown','16':'Legacy of SBL'});
 assert.equal(trophyNameFor(await trophyNames(db,'a'),'Season 16: Champions National Dex'),'Legacy of SBL');
 assert.deepEqual(await trophyNames(db,'b'),{});
 assert.equal(JSON.parse(sql.prepare("SELECT framework FROM league_settings WHERE league_id='a'").get().framework).anotherSetting,true);
 await save({season:16,name:''});
 assert.deepEqual(await trophyNames(db,'a'),{'15':'The Final Crown'});
 sql.close();
});
test('trophy name input previews locally, then saves only when the administrator clicks Save',async()=>{
 const {ctx,root,options}=load();const writes=[];
 options.loadTrophyNames=async()=>({'16':'Old name'});
 options.saveTrophyName=async(n,name)=>{writes.push({n,name});return {[n]:name};};
 ctx.LaminaCosmeticsPreview.render(root,options);await new Promise(r=>setImmediate(r));
 const input=find(root,n=>n.tagName==='input'&&n.type==='text')[0];assert.equal(input.value,'Old name');
 input.value='New name';input.dispatch('input');assert.deepEqual(writes,[]);
 assert.ok(root.textContent.includes('New name'));
 find(root,n=>n.tagName==='button'&&n.textContent==='Save trophy name')[0].dispatch('click');await new Promise(r=>setImmediate(r));
 assert.deepEqual(writes,[{n:16,name:'New name'}]);assert.ok(root.textContent.includes('Saved for this league and season.'));
});

test('cosmetic copy is allowlisted, site-admin-only, league-scoped and preserves existing settings',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {editableCosmeticCopy,loadCosmeticCopy,saveCosmeticCopy}=await import('../worker/lamina-cosmetic-copy.mjs');
 const {ctx}=load();
 assert.deepEqual(Object.fromEntries(ctx.LaminaCosmeticCopy.fields.map(f=>[f.id,f.maxLength])),editableCosmeticCopy);
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE site_admins(user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE league_settings(league_id TEXT PRIMARY KEY,framework TEXT,updated_at TEXT);
 INSERT INTO site_admins VALUES ('admin','super_admin','active');
 INSERT INTO league_members VALUES ('a','admin','active'),('a','player','active');
 INSERT INTO league_settings VALUES ('a','{"championshipTrophyNames":{"16":"Cup name"},"anotherSetting":true}',CURRENT_TIMESTAMP);`);
 const db={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...args),run:async()=>sql.prepare(q).run(...args)})})};
 const save=(input,who='admin',league='a')=>saveCosmeticCopy(db,league,who,input);
 assert.equal((await save({'title.acuity-title.name':'Pearl Sage'},'player')).status,403);
 assert.equal((await save({'title.acuity-title.name':'Pearl Sage'},'admin','b')).status,403);
 assert.equal((await save({'rollout.unlocked':true})).status,400);
 assert.equal((await save({'title.acuity-title.name':'x'.repeat(71)})).status,400);
 assert.equal((await save({'title.acuity-title.name':'Pearl Sage','theme.snowfall.name':'Alabaster'})).body.saved,true);
 await save({'crest.spirit.name':'Lake Crest'});
 assert.deepEqual(await loadCosmeticCopy(db,'a'),{'title.acuity-title.name':'Pearl Sage','theme.snowfall.name':'Alabaster','crest.spirit.name':'Lake Crest'});
 await save({'title.acuity-title.name':''});assert.equal((await loadCosmeticCopy(db,'a'))['title.acuity-title.name'],undefined);
 assert.deepEqual(await loadCosmeticCopy(db,'b'),{});
 const settings=JSON.parse(sql.prepare("SELECT framework FROM league_settings WHERE league_id='a'").get().framework);
 assert.equal(settings.championshipTrophyNames['16'],'Cup name');assert.equal(settings.anotherSetting,true);sql.close();
});
test('live cosmetic renderers use editable display copy without changing entitlement IDs',()=>{
 const {ctx}=load();const copy=ctx.LaminaCosmeticCopy,spirit=ctx.LaminaSpiritUI;
 copy.set({'title.acuity-title.name':'Pearl Sage','theme.threefold-spirit.name':'Lapis Edition','theme.threefold-spirit.description':'A new description','banner.covenant-acuity.name':'North Lake','crest.spirit.name':'Lake Crest','artifact.layers.name':'Ancient Layer','honour.champion.name':'Master Champion'});
 assert.equal(spirit.TITLES['acuity-title'],'Pearl Sage');
 assert.equal(spirit.PALETTES.find(t=>t.id==='threefold-spirit').name,'Lapis Edition');
 assert.equal(spirit.PALETTES.find(t=>t.id==='threefold-spirit').description,'A new description');
 assert.ok(spirit.profileBanner({profileRewards:{guardian:true}},{banner:'covenant-acuity',accent:'slate'}).textContent.includes('North Lake'));
 assert.equal(spirit.crest().alt,'Lake Crest');
 assert.ok(spirit.profileArtifact({mark:'layers',name:'The Hidden Layer'}).textContent.includes('Ancient Layer'));
 const mark=ctx.LaminaChampionships.mark([{season:'Season 16',trophyName:'Legacy'},{season:'Season 15'}]);
 assert.equal(cls(mark,'championship-medallion').length,0);
 assert.equal(cls(mark,'championship-art').length,2);
 assert.equal(new Set(cls(mark,'championship-art').map(n=>n.dataset.design)).size,2);
 assert.match(mark.title,/Master Champion.*Legacy/);
 copy.set({});assert.equal(spirit.TITLES['acuity-title'],'Sage of Acuity');assert.equal(spirit.crest().alt,'Spirit Crest');
});
test('manager saves explicitly edited fields and updates live preview labels, never grants a reward',async()=>{
 const {ctx,root,options}=load();const writes=[];
 options.loadCosmeticCopy=async()=>({});
 options.saveCosmeticCopy=async changes=>{writes.push(changes);return changes;};
 ctx.LaminaCosmeticsPreview.render(root,options);find(root,n=>n.dataset.previewCategory==='manage')[0].dispatch('click');await new Promise(r=>setImmediate(r));
 const title=find(root,n=>n.dataset.cosmeticField==='title.acuity-title.name')[0];assert.equal(title.value,'Sage of Acuity');
 title.value='Lunar Scholar';title.dispatch('input');assert.deepEqual(writes,[]);
 find(root,n=>n.tagName==='button'&&n.textContent==='Save changes')[0].dispatch('click');await new Promise(r=>setImmediate(r));
 assert.equal(writes.length,1);assert.equal(writes[0]['title.acuity-title.name'],'Lunar Scholar');assert.equal(ctx.LaminaSpiritUI.TITLES['acuity-title'],'Lunar Scholar');
});

test('public showcases default to verified non-secret highlights, respect pinned order and explicit empty',async()=>{
 const {selectPublicShowcase}=await import('../worker/lamina-preferences.mjs');
 const definitions=[{id:'A04',name:'Ordinary'},{id:'A01',name:'Rare'},{id:'S22',name:'Hidden',secret:true},{id:'X07',name:'Covenant',secret:true},{id:'A02',name:'Unverified'}];
 const awards=[{achievementId:'A04',count:3},{achievementId:'A01',count:1},{achievementId:'S22',count:1},{achievementId:'X07',count:1}];
 assert.deepEqual(selectPublicShowcase(null,definitions,awards).map(x=>x.id),['A01','A04']);
 assert.deepEqual(selectPublicShowcase(['S22','A02','A04'],definitions,awards).map(x=>x.id),['S22','A04']);
 assert.deepEqual(selectPublicShowcase([],definitions,awards),[]);
});
test('league showcase aggregation uses verified live replay evidence and active coach membership',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {readLeagueShowcaseAwards}=await import('../worker/lamina-achievement-catalog.mjs');
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE league_members(league_id TEXT,user_id TEXT,status TEXT);
 CREATE TABLE league_seasons(id TEXT,league_id TEXT,data TEXT);
 CREATE TABLE league_replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE replays(league_id TEXT,season_id TEXT,replay_id TEXT,replay_data TEXT);
 CREATE TABLE battle_achievement_evaluations(league_id TEXT,season_id TEXT,source_id TEXT,source_data TEXT,fixture_week TEXT,fixture_home TEXT,fixture_away TEXT,awards TEXT);
 INSERT INTO league_members VALUES ('l','u','active'),('l','departed','inactive'),('other','other','active');`);
 const fixture=JSON.stringify({settings:{fixture:{rounds:[{week:1,matches:[{home:'A',away:'B'}]}]}}});
 sql.prepare('INSERT INTO league_seasons VALUES (?,?,?)').run('s','l',fixture);
 sql.prepare('INSERT INTO league_seasons VALUES (?,?,?)').run('other-s','other',fixture);
 const add=(id,league='l',season='s',coach='u',data='unchanged',stored=data)=>{
  sql.prepare('INSERT INTO battle_achievement_evaluations VALUES (?,?,?,?,?,?,?,?)').run(league,season,id,data,'1','A','B',JSON.stringify([{coachId:'account:'+coach,achievementId:'A01'},{coachId:'account:'+coach,achievementId:'UNKNOWN'}]));
  sql.prepare('INSERT INTO league_replays VALUES (?,?,?,?)').run(league,season,id,stored);
 };
 add('valid1');add('valid2');add('stale','l','s','u','old','changed');add('departed','l','s','departed');add('cross','other','other-s','other');
 const db={prepare:q=>({bind:(...args)=>({all:async()=>({results:sql.prepare(q).all(...args)})})})};
 const r=await readLeagueShowcaseAwards(db,'l');assert.equal(r.ready,true);assert.deepEqual([...r.byUser], [['u',[{achievementId:'A01',count:2}]]]);sql.close();
});

test('shared profile hero honors selected banner and frame, without implying admin completion',()=>{
 const {ctx}=load();const spirit=ctx.LaminaSpiritUI;
 const profile={name:'Coach',franchise:'Team',own:true,profile:{banner:'covenant-valor',accent:'blue',frame:'guardian',headline:'Explorer'},profileRewards:{guardian:true,adminIssued:true},spirit:{banner:true,crest:true,adminGranted:true},covenantHonor:'admin',championships:[{season:'Season 16'}],showcase:[],museum:[]};
 const hero=spirit.profileHero(profile);
 assert.equal(hero.dataset.accent,'blue');assert.equal(hero.dataset.frame,'guardian');assert.equal(cls(hero,'coach-banner-art')[0].dataset.banner,'covenant-valor');assert.equal(cls(hero,'coach-guardian-honor').length,0);assert.ok(!hero.textContent.includes('Administrator-issued'));
 assert.equal(spirit.crest(false,true).alt,spirit.crest(false,false).alt);
 profile.profile.banner='arena';assert.equal(cls(spirit.profileHero(profile),'coach-banner-art')[0].dataset.banner,'arena');
 profile.covenantHonor='earned';assert.equal(cls(spirit.profileHero(profile),'coach-guardian-honor').length,1);
});

test('champion banners display actual earned trophies and deny an unearned preview',()=>{
 const {ctx}=load(),spirit=ctx.LaminaSpiritUI;
 const p={championships:[{season:'Season 16'},{season:'Season 9'}]};
 assert.equal(spirit.championBanners.length,3);
 for(const [id] of spirit.championBanners){
  const banner=spirit.profileBanner(p,{banner:id,accent:'slate'});assert.equal(banner.dataset.banner,id);
  assert.equal(cls(banner,'championship-art').length,2);
  assert.equal(spirit.profileBanner({},{banner:id,accent:'slate'}).dataset.banner,'arena');
 }
 assert.equal(spirit.profileBanner(p,{banner:'auto'}).dataset.banner,'champion-season-16');
 assert.deepEqual(Array.from(spirit.seasonBanners(p.championships),item=>item[0]),['champion-season-16','champion-season-9']);
 const chosen=spirit.profileBanner(p,{banner:'champion-season-9'});
 assert.equal(chosen.dataset.trophyDesign,'8');assert.equal(cls(chosen,'championship-art').length,1);
 assert.equal(cls(chosen,'championship-art')[0].dataset.design,'8');
 assert.ok(chosen.textContent.includes('Tempest'));
 assert.equal(spirit.profileBanner(p,{banner:'champion-season-5'}).dataset.banner,'champion-season-16');
 assert.equal(spirit.profileBanner({},{banner:'champion-season-5'}).dataset.banner,'arena');
 const custom={season:'Season 9',trophyName:'My trophy'};
 assert.ok(spirit.profileBanner({championships:[custom]},{banner:'champion-season-9'}).textContent.includes('My trophy'));
 const named={season:'Winter League'};
 const id=ctx.LaminaChampionships.bannerId(named.season);assert.ok(ctx.LaminaChampionships.isSeasonBanner(id));
 assert.equal(spirit.profileBanner({championships:[named]},{banner:id}).dataset.banner,id);
 assert.equal(spirit.profileBanner(p,{banner:'arena'}).dataset.banner,'arena');
});
