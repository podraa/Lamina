import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={SBL:{}};
vm.runInNewContext(readFileSync(new URL('../public/parser-v2.40.js',import.meta.url),'utf8'),{window});
const head=["|player|p1|Alpha","|player|p2|Beta","|poke|p1|Skarmory","|poke|p1|Garchomp","|poke|p2|Pikachu","|switch|p1a: Skarmory|Skarmory|100/100","|switch|p2a: Pikachu|Pikachu|100/100","|turn|1"];
const hit=(a,hp)=>['|move|p1a: '+a+'|Tackle|p2a: Pikachu','|-damage|p2a: Pikachu|'+hp+'/100'];
const heal=hp=>'|-heal|p2a: Pikachu|'+hp+'/100';
const swap='|switch|p1a: Garchomp|Garchomp|100/100';
const orb=hp=>'|-damage|p2a: Pikachu|'+hp+'|[from] item: Life Orb';
const faint='|faint|p2a: Pikachu';
const parse=lines=>window.SBL.replays.parseLog({log:[...head,...lines,'|win|Alpha'].join('\n')},'orb-test',{auditEvidence:true});
const mon=(r,n)=>Object.values(r.mons).find(m=>m.species===n);
function check(r,a,b){assert.equal(mon(r,'Skarmory').assists,a);if(mon(r,'Garchomp'))assert.equal(mon(r,'Garchomp').assists,b);assert.equal(mon(r,'Skarmory').kills,0);assert.equal(mon(r,'Pikachu').deathLog[0].killer,null);assert.equal(mon(r,'Pikachu').deathLog[0].cause,'item: Life Orb');assert.equal(r.attribution.unattributedFaints,1);}
test('full recovery preserves substantial lifetime damage and permits multiple assists',()=>{const r=parse([...hit('Skarmory',40),heal(100),swap,...hit('Garchomp',9),orb('0 fnt'),faint]);check(r,1,1);assert.equal(mon(r,'Skarmory').assistLog[0].lifeOrb.unrecoveredDamagePct,0);assert.equal(mon(r,'Skarmory').assistLog[0].lifeOrb.lifetimeDamagePct,60);});
test('partial healing proportionally reduces unresolved damage including prior recoil',()=>{const r=parse([...hit('Skarmory',80),orb('70/100'),heal(85),swap,...hit('Garchomp',5),orb('0 fnt'),faint]);check(r,1,1);assert.equal(mon(r,'Skarmory').assistLog[0].lifeOrb.unrecoveredDamagePct,10);});
test('decisive chip below ten percent restores HP above recoil, not merely equal to it',()=>{for(const [before,hp,expected] of [[12,9,1],[10,9,0]]){const r=parse([orb(before+'/100'),...hit('Skarmory',hp),orb('0 fnt'),faint]);check(r,expected,0);}});
test('trivial three percent chip with large recoil deficit is not decisive',()=>{const r=parse([orb('5/100'),...hit('Skarmory',2),orb('0 fnt'),faint]);check(r,0,0);});
test('no opposing damage, no assist',()=>{const r=parse([orb('10/100'),orb('0 fnt'),faint,faint]);check(r,0,0);assert.equal(mon(r,'Pikachu').deaths,1);});
test('fully healed minor damage cannot qualify and replacement does not inherit credit',()=>{const r=parse([...hit('Skarmory',80),heal(100),swap,orb('10/100'),orb('0 fnt'),faint]);check(r,0,0);});
test('fainted opponent remains eligible and ordinary KO uses revised threshold',()=>{const r=parse([...hit('Skarmory',70),'|move|p2a: Pikachu|Tackle|p1a: Skarmory','|-damage|p1a: Skarmory|0 fnt','|faint|p1a: Skarmory',swap,orb('10/100'),orb('0 fnt'),faint]);check(r,1,0);const normal=parse([...hit('Skarmory',70),swap,...hit('Garchomp',0),faint]);assert.equal(mon(normal,'Skarmory').assists,1);assert.equal(mon(normal,'Garchomp').kills,1);});
test('hazard setter receives Life Orb assist, not current opponent',()=>{const r=parse(['|move|p1a: Skarmory|Stealth Rock|p2a: Pikachu','|-sidestart|p2: Beta|move: Stealth Rock',swap,'|-damage|p2a: Pikachu|75/100|[from] Stealth Rock',orb('10/100'),orb('0 fnt'),faint]);check(r,1,0);});
test('unknown health clears remaining contribution but retains known lifetime',()=>{const r=parse([...hit('Skarmory',70),'|-heal|p2a: Pikachu|unknown',orb('0 fnt'),faint]);check(r,1,0);assert.equal(mon(r,'Skarmory').assistLog[0].lifeOrb.unrecoveredDamagePct,0);});
test('audit includes qualifying and nonqualifying sources',()=>{const r=parse([...hit('Skarmory',80),heal(100),swap,...hit('Garchomp',70),orb('10/100'),orb('0 fnt'),faint]);check(r,0,1);assert.equal(r.auditEvidence.lifeOrbAssists[0].candidates.length,2);});
test('nonfatal Life Orb recoil cannot cause a later ordinary faint to inherit assist policy',()=>{const r=parse([...hit('Skarmory',70),orb('60/100'),swap,...hit('Garchomp',0),faint]);assert.equal(mon(r,'Skarmory').assists,1);assert.equal(mon(r,'Garchomp').kills,1);});
test('exact 201 HP maximum uses 20 HP recoil, not rounded 10 percent',()=>{const raw=[...head.slice(0,-2),'|switch|p2a: Pikachu|Pikachu|201/201','|turn|1','|-damage|p2a: Pikachu|22/201|[from] item: Life Orb','|move|p1a: Skarmory|Tackle|p2a: Pikachu','|-damage|p2a: Pikachu|19/201',orb('0 fnt'),faint,'|win|Alpha'];const r=window.SBL.replays.parseLog({log:raw.join('\n')},'exact');check(r,1,0);assert.equal(mon(r,'Skarmory').assistLog[0].lifeOrb.recoilEstimated,false);});

test('ordinary assist requires both lifetime and unrecovered thresholds',()=>{
 for(const [hp,recovered,expected] of [[75,75,1],[76,76,0],[60,85,1],[60,86,0],[40,100,0]]){
 const r=parse([...hit('Skarmory',hp),...(recovered===hp?[]:[heal(recovered)]),swap,...hit('Garchomp',0),faint]);
 assert.equal(mon(r,'Skarmory').assists,expected,JSON.stringify({hp,recovered}));
 assert.equal(mon(r,'Garchomp').kills,1);
 }
});

test('item removal alone does not award a KO assist',()=>{
 const r=parse(['|move|p1a: Skarmory|Knock Off|p2a: Pikachu','|-damage|p2a: Pikachu|90/100','|-enditem|p2a: Pikachu|Leftovers|[from] move: Knock Off|[of] p1a: Skarmory',swap,...hit('Garchomp',0),faint]);
 assert.equal(mon(r,'Skarmory').assists,0);
 assert.equal(mon(r,'Garchomp').kills,1);
});
test('qualifying damage and item removal produce one assist',()=>{
 const r=parse(['|move|p1a: Skarmory|Knock Off|p2a: Pikachu','|-damage|p2a: Pikachu|65/100','|-enditem|p2a: Pikachu|Leftovers|[from] move: Knock Off|[of] p1a: Skarmory',swap,...hit('Garchomp',0),faint]);
 assert.equal(mon(r,'Skarmory').assists,1);
 assert.equal(mon(r,'Skarmory').assistLog[0].cause,'damage + item removal');
});
