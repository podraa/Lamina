import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {loadAccountAppearance,savePreferences,handlePreferences} from '../worker/lamina-preferences.mjs';
function fixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE legacy_auth_users(id TEXT PRIMARY KEY,email TEXT);
 CREATE TABLE match_prep_layouts(user_id TEXT PRIMARY KEY,layout TEXT,updated_at TEXT);
 CREATE TABLE lamina_discovery_claims(user_id TEXT,discovery_id TEXT,claimed_at TEXT,PRIMARY KEY(user_id,discovery_id));
 INSERT INTO legacy_auth_users VALUES('a','a@example.test'),('b','b@example.test');
 INSERT INTO match_prep_layouts VALUES('a','{"widgets":[{"id":"overview"}],"laminaPreferences":{"theme":"snowfall","leagues":{"private":{"watchlist":["Pikachu"]}},"themeFavorites":["snowfall","victor-theme-ideals"]}}','1');
 INSERT INTO match_prep_layouts VALUES('b','{"laminaPreferences":{"theme":"victor-theme-truth"}}','1');`);
 const db={prepare(sql){return {bind(...args){return {async first(){return raw.prepare(sql).get(...args)||null;},async all(){return {results:raw.prepare(sql).all(...args)};}};}}}};
 const load=(id='a')=>loadAccountAppearance(db,id,id+'@example.test');
 const save=(p,id='a')=>savePreferences(db,id,id+'@example.test','account',p);
 const claim=(id,claim)=>raw.prepare('INSERT INTO lamina_discovery_claims VALUES(?,?,?)').run(id,claim,'2026-01-01');
 const env={AUTH_DB:db,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'a@example.test'};
 const session=async()=>({session:{id:'session'},user:{id:'a',email:'a@example.test'}});
 const call=(method='GET',body,expected='a')=>handlePreferences(new Request('https://lamina.example.test/api/pilot/personal/preferences/account',{method,headers:{'x-lamina-expected-account':expected,origin:'https://lamina.example.test','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,{},session);
 return {raw,db,load,save,claim,call};
}
test('account appearance reads and writes without league membership, preserving all private league preferences',async()=>{
 const {raw,load,save}=fixture();
 const before=await load();assert.equal(before.status,200);assert.equal(before.body.theme,'snowfall');assert.deepEqual(before.body.themeFavorites,['snowfall']);
 assert.equal('leagues' in before.body,false);assert.equal('watchlist' in before.body,false);assert.equal('widgets' in before.body,false);
 assert.equal((await save({theme:'slate'})).status,200);
 assert.equal((await save({spriteStyle:'2d'})).status,200);assert.equal((await save({animatedSprites:false})).status,200);
 const after=await load();assert.equal(after.body.theme,'slate');assert.equal(after.body.spriteStyle,'2d');assert.equal(after.body.animatedSprites,false);
 const row=JSON.parse(raw.prepare("SELECT layout FROM match_prep_layouts WHERE user_id='a'").get().layout);
 assert.deepEqual(row.widgets,[{id:'overview'}]);assert.deepEqual(row.laminaPreferences.leagues.private.watchlist,['Pikachu']);
 assert.equal(JSON.parse(raw.prepare("SELECT layout FROM match_prep_layouts WHERE user_id='b'").get().layout).laminaPreferences.theme,'victor-theme-truth');
});
test('account appearance enforces earned palette ownership and does not expose unearned saved values',async()=>{
 const {load,save,claim}=fixture();
 assert.equal((await load('b')).body.theme,null);
 assert.equal((await save({theme:'victor-theme-ideals'})).status,403);
 assert.equal((await save({theme:'threefold-spirit'})).status,403);
 assert.equal((await save({themeFavorites:['victor-theme-ideals']})).status,403);
 claim('a','victor-clear-ideals');claim('a','spirit-admin-cosmetics');
 assert.equal((await save({theme:'victor-theme-ideals'})).status,200);assert.equal((await load()).body.theme,'victor-theme-ideals');
 assert.equal((await save({theme:'threefold-spirit'})).status,200);assert.equal((await load()).body.theme,'threefold-spirit');
 assert.equal((await save({theme:'victor-theme-truth'})).status,403);
});
test('account endpoint authenticates the expected account and rejects league-scoped writes',async()=>{
 const {call,db}=fixture();
 assert.equal((await call()).status,200);assert.equal((await call('GET',undefined,'b')).status,409);
 assert.equal((await call('PUT',{theme:'slate'},'b')).status,409);
 for(const p of [{watchlist:['Pikachu']},{victorAdminUnlock:true},{spiritThemeChoice:'threefold-spirit'},{publicProfile:{headline:'test'}},{theme:'slate',spriteStyle:'2d'}]){
  const r=await call('PUT',p);assert.ok([400,403].includes(r.status));
 }
 assert.equal((await loadAccountAppearance(db,'a','b@example.test')).status,403);
 assert.equal((await call('PUT',{theme:'slate'})).status,200);
});
