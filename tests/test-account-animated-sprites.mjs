import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('public/js/services/pokemon.js');
function fixture(){
 let reduced=false;const window={matchMedia:()=>({matches:reduced}),navigator:{connection:{saveData:false}}},document={documentElement:{dataset:{}},querySelectorAll:()=>[]},localStorage={getItem:()=>null,setItem:()=>{}};
 vm.runInNewContext(source,{window,document,localStorage});
 vm.runInNewContext(read('public/js/services/lamina-hd-motion.js'),{window,document});
 return {P:window.SBL.pokemon,document,reduce:v=>{reduced=v},saveData:v=>{window.navigator.connection.saveData=v}};
}
test('animation opt-in respects style, exact form, fallback and explicit presentation overrides',()=>{
 const {P,document,reduce,saveData}=fixture();
 const still=[...P.spriteUrlCandidates('Pikachu')];assert.ok(still[0].includes('/home/'));assert.ok(still.every(x=>!x.endsWith('.gif')));
 assert.equal(P.getAnimatedSprites(),false);
 P.setAnimatedSprites(true);assert.equal(document.documentElement.dataset.sblAnimatedSprites,'true');
 assert.equal(P.spriteUrlCandidates('Pikachu')[0],'https://play.pokemonshowdown.com/sprites/ani/pikachu.gif');
 assert.deepEqual([...P.spriteUrlCandidates('Pikachu').slice(1)],still);
 const exact=[...P.spriteUrlCandidates('Mega Charizard X')];assert.ok(exact[0].endsWith('/charizard-megax.gif'));assert.ok(exact.every(x=>!x.endsWith('/charizard.gif')&&!x.endsWith('/charizard.png')));
 assert.equal(P.animationCandidate('Garchomp-Mega-Z').kind,'webp');
 assert.ok(P.animationCandidate('Mega Garchomp Z').url.endsWith('/10309.webp'));
 assert.ok(P.animationCandidate('Mega Crabominable').url.endsWith('/10315.webp'));
 assert.equal(P.animationCandidate('Garchomp').kind,'gif');
 for(const [name,id] of [["Iron Treads",990],["Iron Bundle",991],["Iron Hands",992],["Iron Jugulis",993],["Iron Moth",994],["Iron Thorns",995],["Iron Valiant",1006],["Iron Leaves",1010],["Iron Boulder",1022],["Iron Crown",1023]]){const a=P.animationCandidate(name);assert.equal(a.kind,'webp');assert.ok(a.url.endsWith('/scarlet-violet/'+id+'.webp'));assert.equal(a.width,512);assert.ok(a.bytes>0);assert.ok(P.spriteUrlCandidates(name).every(x=>!x.endsWith('.webp')&&!x.endsWith('.gif')));}
 assert.equal(P.animationCandidate('Great Tusk').kind,'gif');
 assert.ok(P.animationCandidate('Mega Froslass').url.endsWith('/10285.webp'));
 assert.equal(P.animationCandidate('Mega Zygarde'),null);
 assert.ok(P.spriteUrlCandidates('Garchomp-Mega-Z').every(x=>!x.endsWith('.webp')&&!x.endsWith('.gif')));
 assert.ok(P.staticSpriteUrlCandidates('Pikachu').every(x=>x.endsWith('.png')));
 for(const style of ['2d','3d','hd','broadcast'])assert.ok(P.spriteUrlCandidates('Pikachu',style).every(x=>!x.endsWith('.gif')));
 P.setSpriteStyle('2d',false);for(const name of ['Pikachu','Mega Swampert','Mega Froslass','Garchomp-Mega-Z','Iron Hands','Iron Crown']){assert.equal(P.animationCandidate(name),null);assert.ok(P.spriteUrlCandidates(name).every(x=>!x.endsWith('.gif')&&!x.endsWith('.webp')));}assert.equal(P.getAnimatedSprites(),true);assert.equal(P.animationAllowed(),false);
 P.setSpriteStyle('3d',false);assert.ok(P.animationCandidate('Pikachu').url.endsWith('/pikachu.gif'));
 reduce(true);assert.ok(P.spriteUrlCandidates('Pikachu').every(x=>!x.endsWith('.gif')));reduce(false);
 saveData(true);assert.ok(P.spriteUrlCandidates('Pikachu').every(x=>!x.endsWith('.gif')));saveData(false);
 P.setSpriteStyle('2d',false);P.setAnimatedSprites(false);assert.ok(P.spriteUrlCandidates('Pikachu')[0].includes('/gen5/'));
 assert.equal(P.getSpriteStyle(),'2d');
});
test('account switch and layout keep motion opt-in and independent of Broadcast',()=>{
 const ui=read('public/js/pages/lamina-workspace.js'),css=read('public/css/pages/lamina-layout.css');
 assert.ok(ui.includes("motionToggle.setAttribute('role','switch')"));
 assert.ok(ui.includes("persistPreference({animatedSprites:next})"));
 assert.ok(ui.includes('const animated=p.animatedSprites!==false'));
 assert.ok(ui.includes("sprite.panel.append(choices,motionRow)"));
 assert.ok(ui.includes("paintWorkspaceSprite(n,n.dataset.spriteName)"));
 assert.ok(ui.includes("staticSpriteUrlCandidates?.(name,style)"));
 assert.doesNotMatch(ui,/LaminaBroadcastDesk\.render\(/);
 assert.ok(css.includes('max-width:100%;max-height:100%;min-width:0;min-height:0;object-fit:contain'));
});
