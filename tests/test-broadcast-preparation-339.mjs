import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),js=read('public/js/services/lamina-broadcast-desk.js'),css=read('public/css/pages/lamina-broadcast-desk.css'),window={};vm.runInNewContext(js,{window});
const {briefingKey,briefingStore,restoreSelection,cleanBriefing,cardStore}=window.LaminaBroadcastDesk;
const teams=[{name:'A',roster:[{id:'mew'},{id:'ditto'}]},{name:'B',roster:[{id:'scizor-mega'}]},{name:'C',roster:[{id:'mew'}]}],first={week:'Week 1',home:'A',away:'B'},second={week:'2',home:'A',away:'C'},key=briefingKey(first),key2=briefingKey(second);
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
test('fixture preparations persist across render instances, independent of fixture order and existing player card keys',()=>{
 const s=briefingStore(storage,['admin','league','season']),state=s.get(key,teams);state.picks.set('A',new Set(['mew','ditto']));state.notes='Opening notes';state.chapter='story';state.metric='damage';assert.equal(s.save(key,state),true);assert.equal(s.select(key),true);
 const cards=cardStore(storage,['admin','league','season']);cards.save('A','mew',{nickname:'Mewster'});
 const fresh=briefingStore(storage,['admin','league','season']),restored=fresh.get(key,teams);assert.deepEqual([...restored.picks.get('A')],['mew','ditto']);assert.equal(restored.notes,'Opening notes');assert.equal(restored.chapter,'story');assert.equal(restored.metric,'damage');assert.equal(fresh.get(key2,teams).notes,'');
 assert.equal(restoreSelection(fresh.last(),[second,first],teams).fixture,'1');assert.equal(restoreSelection(fresh.last(),[second],teams),null);
 assert.equal(cards.get('A','mew').nickname,'Mewster');
 for(const scope of [['other','league','season'],['admin','other','season'],['admin','league','other']])assert.equal(briefingStore(storage,scope).get(key,teams).notes,'');
 assert.notEqual(briefingKey(null,'A','B'),key);assert.equal(restoreSelection(briefingKey(null,'A','B'),[first],teams).fixture,'custom');
});
test('stale picks and invalid chapter/metric are sanitized, storage failures keep a scoped in-memory fallback',()=>{
 const stale=cleanBriefing({picks:[['A',['mew','gone','mew']],['other',['mew']]],notes:'x',chapter:'invalid',metric:'invalid'},teams);assert.deepEqual([...stale.picks.get('A')],['mew']);assert.equal(stale.picks.has('other'),false);assert.equal(stale.chapter,'overview');assert.equal(stale.metric,'kills');
 const failed={getItem(){throw Error('denied')},setItem(){throw Error('denied')}},scope=['fallback','league','season'],s=briefingStore(failed,scope);const st=s.get(key,teams);st.notes='still here';assert.equal(s.save(key,st),false);assert.equal(briefingStore(failed,scope).get(key,teams).notes,'still here');
});
test('preparation updates save immediately, presentation leaves preparation untouched and evidence badge stays off air',()=>{
 assert.match(js,/function savePreparation\(\)\{\s*if\(!valid\(\)\|\|presentation\)return/);assert.match(js,/current\(\).notes=input.value;savePreparation\(\)/);assert.match(js,/picks.clear\(\);savePreparation\(\);sync\(\)/);assert.match(js,/restorePreparation\(\);savePreparation\(\);paint\(\)/);assert.match(js,/if\(!presentation&&\(m.replayOnlyBrings>0\|\|m.rosterTimingUnverified\)\)/);assert.match(css,/\.bd-presenting \.bd-replay-note\{display:none\}/);
});
test('highlight opening uses one consistent metric row and drops redundant team labels',()=>{const opening=js.slice(js.indexOf(' function matchupOpening'),js.indexOf(' function storyPanel'));assert.match(js,/\['opening','Highlight Match'\]/);assert.match(js,/chapter==='opening'\?'Highlight Match'/);assert.doesNotMatch(opening,/TEAM A|TEAM B|Games analysed/);assert.match(opening,/metric\(score,'Season record'/);assert.match(opening,/metric\(score,'Differential'/);assert.match(css,/\.bd-opening-side::before\{display:none\}/);});

test('recent lineup evidence precedes predicted six in the shared chapter order',()=>{assert.match(js,/\['overview','Team overview'\],\['history','Recent lineups'\],\['prediction','Predicted six'\],\['moves','Scouting Report'\],\['story','Storylines'\]/);});
