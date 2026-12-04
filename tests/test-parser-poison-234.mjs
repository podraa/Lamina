import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLog} from '../worker/generated-parsers/parser-2.8.mjs';
const header=['|player|p1|Alpha','|player|p2|Beta','|poke|p1|Gengar','|poke|p1|Pikachu','|poke|p2|Eevee','|poke|p2|Ditto','|switch|p1a: Gengar|Gengar|100/100','|switch|p2a: Eevee|Eevee|100/100','|turn|1'];
const parse=lines=>parseLog({log:[...header,...lines,'|win|Alpha'].join('\n')},'test-poison');
const mon=(r,name)=>Object.values(r.mons).find(m=>m.species===name);
const switcher='|switch|p1a: Pikachu|Pikachu|100/100';
test('Toxic poison damage and final KO follow original inflictor after both switch',()=>{
 const r=parse(['|move|p1a: Gengar|Toxic|p2a: Eevee','|-status|p2a: Eevee|tox','|-damage|p2a: Eevee|75/100 tox|[from] psn','|turn|2',switcher,'|switch|p2a: Ditto|Ditto|100/100','|turn|3','|switch|p2a: Eevee|Eevee|75/100 tox','|-damage|p2a: Eevee|0 fnt|[from] psn','|faint|p2a: Eevee']);
 assert.equal(mon(r,'Gengar').kills,1);assert.equal(mon(r,'Gengar').indirectDamage,100);assert.equal(mon(r,'Pikachu').kills,0);assert.equal(mon(r,'Eevee').deathLog[0].killer,'Gengar');
});
test('Toxic Spikes established, setter switches, hazard removed after infection: poison remains credited',()=>{
 const r=parse(['|move|p1a: Gengar|Toxic Spikes|p2a: Eevee','|-sidestart|p2: Beta|move: Toxic Spikes','|turn|2',switcher,'|switch|p2a: Ditto|Ditto|100/100','|-status|p2a: Ditto|psn|[from] move: Toxic Spikes','|-sideend|p2: Beta|move: Toxic Spikes','|-damage|p2a: Ditto|0 fnt|[from] psn','|faint|p2a: Ditto']);
 assert.equal(mon(r,'Gengar').kills,1);assert.equal(mon(r,'Gengar').indirectDamage,100);assert.equal(mon(r,'Pikachu').kills,0);
});
test('failed Toxic Spikes attempt does not overwrite successful setter',()=>{
 const r=parse(['|move|p1a: Gengar|Toxic Spikes|p2a: Eevee','|-sidestart|p2: Beta|move: Toxic Spikes','|turn|2',switcher,'|move|p1a: Pikachu|Toxic Spikes|p2a: Eevee','|-fail|p1a: Pikachu','|switch|p2a: Ditto|Ditto|100/100','|-status|p2a: Ditto|psn|[from] move: Toxic Spikes','|-damage|p2a: Ditto|0 fnt|[from] psn','|faint|p2a: Ditto']);
 assert.equal(mon(r,'Gengar').kills,1);assert.equal(mon(r,'Pikachu').kills,0);
});
test('self poison after cure cannot reuse the original source or the active opponent',()=>{
 const r=parse(['|move|p1a: Gengar|Toxic|p2a: Eevee','|-status|p2a: Eevee|tox','|-curestatus|p2a: Eevee|tox','|turn|2',switcher,'|move|p1a: Pikachu|Tackle|p2a: Eevee','|-damage|p2a: Eevee|80/100','|-status|p2a: Eevee|tox|[from] item: Toxic Orb','|-damage|p2a: Eevee|0 fnt|[from] psn','|faint|p2a: Eevee']);
 assert.equal(mon(r,'Gengar').kills,0);assert.equal(mon(r,'Pikachu').kills,0);assert.equal(mon(r,'Pikachu').directDamage,20);assert.equal(mon(r,'Eevee').deathLog[0].killer,null);
});
test('direct final blow against poisoned target belongs to attacker',()=>{
 const r=parse(['|move|p1a: Gengar|Toxic|p2a: Eevee','|-status|p2a: Eevee|tox','|-damage|p2a: Eevee|75/100 tox|[from] psn','|turn|2',switcher,'|move|p1a: Pikachu|Tackle|p2a: Eevee','|-damage|p2a: Eevee|0 fnt','|faint|p2a: Eevee']);
 assert.equal(mon(r,'Gengar').kills,0);assert.equal(mon(r,'Gengar').indirectDamage,25);assert.equal(mon(r,'Pikachu').kills,1);assert.equal(mon(r,'Pikachu').directDamage,75);
});
test('poison ability explicit source takes precedence over previous move',()=>{
 const r=parse(['|move|p2a: Eevee|Tackle|p1a: Gengar','|-status|p2a: Eevee|psn|[from] ability: Poison Point|[of] p1a: Gengar','|turn|2',switcher,'|-damage|p2a: Eevee|0 fnt|[from] psn','|faint|p2a: Eevee']);
 assert.equal(mon(r,'Gengar').kills,1);assert.equal(mon(r,'Pikachu').kills,0);
});