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
 for(const name of ['lamina-achievement-gallery','lamina-championships','lamina-spirit-ui','lamina-cosmetics-preview','lamina-admin-hub'])vm.runInContext(readFileSync(new URL('../public/js/services/'+name+'.js',import.meta.url),'utf8'),ctx);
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
 pick('profiles');assert.equal(cls(root,'coach-banner-art').length,10);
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
