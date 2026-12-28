import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/js/services/lamina-account-wardrobe.js';
const {plan,effectiveTitle,effectiveCrest,normalizeProfile}=globalThis.LaminaAccountWardrobe;
const profile={headline:'Champion',bio:'Keep this safe',accent:'blue',banner:'arena',frame:'guardian'};
const prefs={victorRewards:{owned:['truth','ideals'],equipped:{crest:'truth',banner:'truth',title:'truth'}},spirit:{unlocked:true,crest:true,title:'verity-title',titles:['verity-title']},lakeGuardian:true,lakeGuardianUnlocked:true};
test('Banner selections directly change the league profile without resetting other settings',()=>{
 assert.deepEqual(plan(prefs,profile,'banner','victor-banner-ideals'),[{publicProfile:{...profile,banner:'victor-banner-ideals'}}]);
 assert.deepEqual(plan(prefs,profile,'banner','arena'),[]);
 assert.throws(()=>plan(prefs,profile,'banner','victor-banner-corruption'),/not owned/);
 assert.deepEqual(normalizeProfile({headline:'Hi'}),{headline:'Hi',bio:'',accent:'slate',banner:'auto',frame:'standard'});
});
test('Selecting a Covenant title or crest removes the overriding Victor slot only',()=>{
 assert.equal(effectiveTitle(prefs),'victor:truth');
 assert.equal(effectiveCrest(prefs),'victor:truth');
 assert.deepEqual(plan(prefs,profile,'title','spirit:verity-title'),[{victorAppearance:{crest:'truth',banner:'truth',title:null}}]);
 assert.deepEqual(plan(prefs,profile,'crest','spirit'),[{victorAppearance:{crest:null,banner:'truth',title:'truth'}}]);
 assert.deepEqual(plan(prefs,profile,'title','victor:ideals'),[{victorAppearance:{crest:'truth',banner:'truth',title:'ideals'}}]);
 assert.throws(()=>plan(prefs,profile,'title','spirit:guardian-title'),/not owned/);
});
test('Unequipping avoids hidden lower-priority cosmetics reappearing',()=>{
 assert.deepEqual(plan(prefs,profile,'title','none'),[{spiritTitle:null},{lakeGuardian:false},{victorAppearance:{crest:'truth',banner:'truth',title:null}}]);
 assert.deepEqual(plan(prefs,profile,'crest','none'),[{spiritCrest:false},{victorAppearance:{crest:null,banner:'truth',title:'truth'}}]);
 assert.equal(effectiveTitle({lakeGuardian:true}),'legacy');
 assert.equal(effectiveCrest({spirit:{crest:true}}),'spirit');
 assert.deepEqual(plan({},profile,'title','none'),[]);
});
test('Full set selection switches the current profile to automatic appearance while retaining its text and frame',()=>{
 assert.deepEqual(plan(prefs,profile,'set','ideals'),[{victorEquipSet:'ideals'},{publicProfile:{...profile,banner:'auto'}}]);
 assert.throws(()=>plan(prefs,profile,'set','mastery'),/not owned/);
 assert.deepEqual(plan(prefs,{...profile,banner:'auto'},'set','truth'),[{victorEquipSet:'truth'}]);
});
