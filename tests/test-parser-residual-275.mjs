import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={SBL:{}};
vm.runInNewContext(readFileSync(new URL('../public/parser-v2.15.js',import.meta.url),'utf8'),{window});
const head=['|player|p1|Alpha','|player|p2|Beta','|poke|p1|Skarmory','|poke|p1|Garchomp','|poke|p2|Pikachu','|poke|p2|Raichu','|start','|switch|p1a: Skarmory|Skarmory|100/100','|switch|p2a: Pikachu|Pikachu|100/100','|turn|1'];
function parse(lines){return window.SBL.replays.parseLog({log:[...head,...lines,'|win|Alpha'].join('\n')},'gen9-test');}
const mon=(r,name)=>Object.values(r.mons).find(m=>m.species===name);
function invariant(r){
 assert.equal(r.parserRelease,'2.15');
 const mons=Object.values(r.mons),sum=k=>mons.reduce((n,m)=>n+m[k],0);
 for(const m of mons){assert.ok(Math.abs(m.damageDealt-m.directDamage-m.indirectDamage)<1e-8);assert.equal(m.kills,m.killLog.length);assert.equal(m.deaths,m.deathLog.length);assert.equal(m.assists,m.assistLog.length);}
 assert.equal(sum('kills')+r.attribution.unattributedFaints,sum('deaths'));
 assert.ok(Math.abs(r.attribution.observedDamage-r.attribution.creditedDirect-r.attribution.creditedIndirect-r.attribution.unattributedDamage)<1e-8);
 assert.ok(Math.abs(sum('damageTaken')-r.attribution.observedDamage)<1e-8);
 assert.ok(Math.abs(sum('damageDealt')-r.attribution.creditedDirect-r.attribution.creditedIndirect)<1e-8);
}
test('actual repeated entries count separately from appearances and opening leads',()=>{
 const r=parse(['|switch|p1a: Garchomp|Garchomp|100/100','|turn|2','|switch|p1a: Skarmory|Skarmory|100/100','|turn|3','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').appearances,1);assert.equal(mon(r,'Skarmory').sentOut,2);assert.equal(mon(r,'Garchomp').sentOut,1);assert.equal(mon(r,'Raichu').sentOut,0);
 assert.equal(mon(r,'Skarmory').killLog[0].damage,100);assert.equal(mon(r,'Pikachu').deathLog[0].damage,100);invariant(r);
});
test('failed hazard placement does not replace the confirmed setter',()=>{
 const r=parse(['|move|p1a: Skarmory|Stealth Rock|p2a: Pikachu','|-sidestart|p2: Beta|move: Stealth Rock','|turn|2','|switch|p1a: Garchomp|Garchomp|100/100','|turn|3','|move|p1a: Garchomp|Stealth Rock|p2a: Pikachu','|-fail|p1a: Garchomp','|turn|4','|switch|p2a: Raichu|Raichu|10/100','|-damage|p2a: Raichu|0 fnt|[from] Stealth Rock','|faint|p2a: Raichu']);
 assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Skarmory').indirectDamage,10);assert.equal(mon(r,'Garchomp').kills,0);invariant(r);
});
test('removed hazards cannot retain an old source',()=>{
 const r=parse(['|move|p1a: Skarmory|Stealth Rock|p2a: Pikachu','|-sidestart|p2: Beta|move: Stealth Rock','|-sideend|p2: Beta|move: Stealth Rock','|turn|2','|switch|p2a: Raichu|Raichu|10/100','|-damage|p2a: Raichu|0 fnt|[from] Stealth Rock','|faint|p2a: Raichu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(r.attribution.unattributedFaints,1);invariant(r);
});
test('burn follows the explicit inflictor, not the later active attacker',()=>{
 const r=parse(['|move|p1a: Skarmory|Will-O-Wisp|p2a: Pikachu','|-status|p2a: Pikachu|brn','|turn|2','|switch|p1a: Garchomp|Garchomp|100/100','|-damage|p2a: Pikachu|90/100|[from] brn','|turn|3','|-damage|p2a: Pikachu|0 fnt|[from] brn','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Skarmory').indirectDamage,100);assert.equal(mon(r,'Garchomp').kills,0);invariant(r);
});
test('self-inflicted burn does not inherit an earlier attacking move',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|10/100','|-status|p2a: Pikachu|brn|[from] item: Flame Orb','|-damage|p2a: Pikachu|0 fnt|[from] brn','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(mon(r,'Skarmory').directDamage,90);assert.equal(r.attribution.unattributedDamage,10);invariant(r);
});
test('an earlier non-lethal hit does not earn an unattributed faint',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|10/100','|turn|2','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(mon(r,'Pikachu').deathLog[0].damage,null);invariant(r);
});
test('unknown HP does not manufacture damage and next observation resynchronizes',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|unknown','|-damage|p2a: Pikachu|50/100','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').damageDealt,50);assert.equal(r.attribution.invalidHpEvents,1);invariant(r);
});
test('both Pain Split HP changes are applied before the next hit',()=>{
 const r=parse(['|move|p1a: Skarmory|Pain Split|p2a: Pikachu','|-sethp|p1a: Skarmory|50/100|p2a: Pikachu|50/100|[from] move: Pain Split','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').damageDealt,50);invariant(r);
});
test('item reveals and repeated faint lines cannot inflate totals',()=>{
 const r=parse(['|-item|p2a: Pikachu|Air Balloon','|-item|p2a: Pikachu|Air Balloon','|-enditem|p2a: Pikachu|Air Balloon','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu','|faint|p2a: Pikachu']);
 assert.equal(r.misc.itemConsumed['Air Balloon'],1);assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Pikachu').deaths,1);invariant(r);
});

test('Toxic source survives both Pokémon switching and is not the current attacker',()=>{
 const r=parse(['|move|p1a: Skarmory|Toxic|p2a: Pikachu','|-status|p2a: Pikachu|tox','|turn|2','|switch|p1a: Garchomp|Garchomp|100/100','|switch|p2a: Raichu|Raichu|100/100','|turn|3','|switch|p2a: Pikachu|Pikachu|100/100 tox','|-damage|p2a: Pikachu|0 fnt|[from] psn','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Garchomp').kills,0);invariant(r);
});
test('bench cures clear the original status source',()=>{
 const r=parse(['|move|p1a: Skarmory|Toxic|p2a: Pikachu','|-status|p2a: Pikachu|tox','|turn|2','|switch|p2a: Raichu|Raichu|100/100','|-curestatus|p2: Pikachu|tox','|turn|3','|switch|p2a: Pikachu|Pikachu|100/100','|-damage|p2a: Pikachu|0 fnt|[from] psn','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(r.attribution.unattributedFaints,1);invariant(r);
});
test('side-condition swap does not credit hazard damage to the wrong side',()=>{
 const r=parse(['|move|p1a: Skarmory|Stealth Rock|p2a: Pikachu','|-sidestart|p2: Beta|move: Stealth Rock','|turn|2','|move|p2a: Pikachu|Court Change|p2a: Pikachu','|-swapsideconditions','|turn|3','|switch|p2a: Raichu|Raichu|10/100','|-damage|p2a: Raichu|0 fnt|[from] Stealth Rock','|faint|p2a: Raichu']);
 assert.equal(mon(r,'Skarmory').kills,0);invariant(r);
});
test('explicit spread damage is credited to both targets',()=>{
 const r=parse(['|switch|p2b: Raichu|Raichu|100/100','|move|p1a: Skarmory|Rock Slide|p2a: Pikachu|[spread] p2a,p2b','|-damage|p2a: Pikachu|50/100','|-damage|p2b: Raichu|0 fnt','|faint|p2b: Raichu']);
 assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Skarmory').directDamage,150);invariant(r);
});
test('final turn paralysis is scored once for the acting Pokémon',()=>{
 const r=parse(['|move|p2a: Pikachu|Thunder Wave|p1a: Skarmory','|-status|p1a: Skarmory|par','|turn|2','|cant|p1a: Skarmory|par','|cant|p1a: Skarmory|par']);
 assert.equal(r.luck.p1.fullParalysis,1);assert.ok(r.luck.p1.paralysisDodgeLuck<0);
 const l=Object.values(r.luckPokemon).find(x=>x.species==='Skarmory');
 assert.equal(l.fullParalysis,1);assert.equal(l.paralysisDodgeLuck,r.luck.p1.paralysisDodgeLuck);invariant(r);
});

test('protocol HP formats: escaped slashes, decimal, whitespace, and 48-pixel colour suffix',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu| 75\\/100 brn ','|-damage|p2a: Pikachu| 50.5 / 100 ','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(r.attribution.invalidHpEvents,0);assert.equal(mon(r,'Skarmory').directDamage,100);assert.equal(mon(r,'Skarmory').kills,1);invariant(r);
 const pixel=parse(['|switch|p2a: Raichu|Raichu|48/48','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Raichu','|-damage|p2a: Raichu|24/48g','|-damage|p2a: Raichu|9/48y','|-damage|p2a: Raichu|0 fnt','|faint|p2a: Raichu']);
 assert.equal(pixel.attribution.invalidHpEvents,0);assert.equal(mon(pixel,'Skarmory').directDamage,48);invariant(pixel);
});
test('invalid switch or heal HP never creates a fabricated damage baseline',()=>{
 const r=parse(['|switch|p2a: Raichu|Raichu|unknown','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Raichu','|-damage|p2a: Raichu|80/100','|-heal|p2a: Raichu|bad-private-name','|-damage|p2a: Raichu|50/100','|turn|3','|move|p1a: Skarmory|Brave Bird|p2a: Raichu','|-damage|p2a: Raichu|0 fnt','|faint|p2a: Raichu']);
 assert.equal(r.attribution.invalidHpEvents,2);assert.equal(mon(r,'Skarmory').directDamage,50);
 const warnings=r.parseWarnings.filter(w=>w.code==='invalid-hp');
 assert.equal(warnings[0].event,'switch');assert.equal(warnings[1].event,'-heal');assert.equal(warnings[1].slot,'p2a');assert.ok(!warnings[1].hpToken.includes('private'));invariant(r);
});
test('invalid denominator and out of range health remain warnings',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|1/0','|-damage|p2a: Pikachu|101/100','|-damage|p2a: Pikachu|50/100','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(r.attribution.invalidHpEvents,2);assert.equal(mon(r,'Skarmory').directDamage,50);invariant(r);
});

test('reported 100-unit green and yellow HP tokens preserve damage, healing and poison baselines',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|50/100g','|turn|2','|-heal|p2a: Pikachu|75/100g','|move|p1a: Skarmory|Toxic|p2a: Pikachu','|-status|p2a: Pikachu|tox','|-damage|p2a: Pikachu|50/100y tox|[from] psn','|turn|3','|-damage|p2a: Pikachu|10/100r tox|[from] psn','|-heal|p2a: Pikachu|20/100y tox','|turn|4','|-damage|p2a: Pikachu|0 fnt|[from] psn','|faint|p2a: Pikachu']);
 assert.equal(r.attribution.invalidHpEvents,0);
 assert.equal(mon(r,'Skarmory').directDamage,50);
 assert.equal(mon(r,'Skarmory').indirectDamage,85);
 assert.equal(mon(r,'Skarmory').kills,1);
 assert.equal(mon(r,'Pikachu').damageTaken,135);
 invariant(r);
});
test('colour suffixes cannot bypass numeric validation',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|101/100g','|-damage|p2a: Pikachu|0/0y','|-damage|p2a: Pikachu|50/100x','|-damage|p2a: Pikachu|50/100g','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(r.attribution.invalidHpEvents,3);assert.equal(mon(r,'Skarmory').directDamage,50);invariant(r);
});

test('Future Sight tracks confirmed target slot across switching and a failed second cast',()=>{
 const r=parse(['|move|p1a: Skarmory|Future Sight|p2a: Pikachu','|-start|p1a: Skarmory|move: Future Sight','|turn|2','|switch|p1a: Garchomp|Garchomp|100/100','|switch|p2a: Raichu|Raichu|80/100','|move|p1a: Garchomp|Future Sight|p2a: Raichu','|-fail|p1a: Garchomp','|turn|3','|move|p1a: Garchomp|Protect|p1a: Garchomp','|-end|p2a: Raichu|move: Future Sight','|-damage|p2a: Raichu|0 fnt','|faint|p2a: Raichu']);
 const s=mon(r,'Skarmory');assert.equal(s.kills,1);assert.equal(s.directDamage,80);assert.equal(s.indirectDamage,0);assert.equal(s.moveDamage['Future Sight'].hits,1);assert.equal(mon(r,'Garchomp').kills,0);invariant(r);
});
test('failed or immune delayed attacks cannot claim later damage',()=>{
 const r=parse(['|move|p1a: Skarmory|Doom Desire|p2a: Pikachu','|-start|p1a: Skarmory|move: Doom Desire','|turn|2','|turn|3','|-end|p2a: Pikachu|move: Doom Desire','|-immune|p2a: Pikachu','|turn|4','|switch|p1a: Garchomp|Garchomp|100/100','|move|p1a: Garchomp|Earthquake|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(mon(r,'Garchomp').kills,1);invariant(r);
});
test('Destiny Bond uses explicit activation and lethal attacker, without inventing damage',()=>{
 const r=parse(['|move|p1a: Skarmory|Destiny Bond|p1a: Skarmory','|-singlemove|p1a: Skarmory|Destiny Bond','|move|p2a: Pikachu|Thunderbolt|p1a: Skarmory','|-damage|p1a: Skarmory|0 fnt','|faint|p1a: Skarmory','|-activate|p1a: Skarmory|move: Destiny Bond','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Skarmory').killLog[0].cause,'Destiny Bond');assert.equal(mon(r,'Skarmory').killLog[0].damage,null);assert.equal(mon(r,'Skarmory').damageDealt,0);assert.equal(mon(r,'Pikachu').kills,1);invariant(r);
});
test('Perish Song credits opposing singer, not self-faint, without synthetic damage',()=>{
 const r=parse(['|move|p1a: Skarmory|Perish Song|p1a: Skarmory','|-start|p1a: Skarmory|perish3|[silent]','|-start|p2a: Pikachu|perish3|[silent]','|-fieldactivate|move: Perish Song','|-start|p1a: Skarmory|perish3','|-start|p2a: Pikachu|perish3','|turn|2','|-start|p1a: Skarmory|perish2','|-start|p2a: Pikachu|perish2','|turn|3','|-start|p1a: Skarmory|perish1','|-start|p2a: Pikachu|perish1','|turn|4','|-start|p1a: Skarmory|perish0','|faint|p1a: Skarmory','|-start|p2a: Pikachu|perish0','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Skarmory').killLog[0].cause,'Perish Song');assert.equal(mon(r,'Skarmory').damageDealt,0);assert.equal(mon(r,'Pikachu').kills,0);assert.equal(r.attribution.unattributedFaints,1);invariant(r);
});
test('switching clears Perish Song provenance',()=>{
 const r=parse(['|move|p1a: Skarmory|Perish Song|p1a: Skarmory','|-start|p2a: Pikachu|perish3|[silent]','|-fieldactivate|move: Perish Song','|turn|2','|switch|p2a: Raichu|Raichu|100/100','|turn|3','|switch|p2a: Pikachu|Pikachu|100/100','|turn|4','|-start|p2a: Pikachu|perish0','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(r.attribution.unattributedFaints,1);invariant(r);
});

test('Destiny Bond activation after a non-direct faint cannot invent a KO',()=>{
 const r=parse(['|move|p1a: Skarmory|Destiny Bond|p1a: Skarmory','|move|p2a: Pikachu|Toxic|p1a: Skarmory','|-status|p1a: Skarmory|tox','|-damage|p1a: Skarmory|0 fnt|[from] psn','|faint|p1a: Skarmory','|-activate|p1a: Skarmory|move: Destiny Bond','|faint|p2a: Pikachu']);
 assert.equal(mon(r,'Skarmory').kills,0);assert.equal(mon(r,'Pikachu').kills,1);invariant(r);
});

test('diagnostic trace is opt-in and reconciles credited and uncredited events without changing stats',()=>{
 const raw={log:[...head,'|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|50/100g','|-damage|p1a: Skarmory|90/100|[from] Recoil','|turn|2','|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|0 fnt','|faint|p2a: Pikachu','|win|Alpha'].join('\n')};
 const base=window.SBL.replays.parseLog(raw,'test'),withAudit=window.SBL.replays.parseLog(raw,'test',{auditEvidence:true});
 assert.equal(base.auditEvidence,undefined);
 const trace=withAudit.auditEvidence;delete withAudit.auditEvidence;
 assert.equal(JSON.stringify(base),JSON.stringify(withAudit));
 assert.equal(trace.damageCount,3);assert.equal(trace.damage.length,3);
 assert.equal(trace.damage[0].source,'Skarmory');assert.equal(trace.damage[0].target,'Pikachu');
 assert.equal(trace.damage[1].kind,'uncredited');assert.equal(trace.damage[1].effect,'Recoil');
 assert.equal(trace.damage.reduce((a,x)=>a+x.amount,0),base.attribution.observedDamage);invariant(base);
});

test('initial Magma Storm hit is direct; activated trap chip is indirect',()=>{
 const r=parse(['|move|p1a: Skarmory|Magma Storm|p2a: Pikachu','|-damage|p2a: Pikachu|62/100','|-activate|p2a: Pikachu|move: Magma Storm|[of] p1a: Skarmory','|-damage|p2a: Pikachu|50/100|[from] move: Magma Storm','|turn|2','|move|p1a: Skarmory|Protect|p1a: Skarmory','|-damage|p2a: Pikachu|0 fnt|[from] move: Magma Storm','|faint|p2a: Pikachu']);
 const m=mon(r,'Skarmory');assert.equal(m.directDamage,38);assert.equal(m.indirectDamage,62);assert.equal(m.kills,1);assert.equal(m.moveDamage['Magma Storm'].hits,1);invariant(r);
});
test('Ceaseless Edge and Stone Axe credit confirmed hazard creation',()=>{
 for(const [move,hazard] of [['Ceaseless Edge','Spikes'],['Stone Axe','Stealth Rock']]){
 const r=parse(['|move|p1a: Skarmory|'+move+'|p2a: Pikachu','|-damage|p2a: Pikachu|70/100','|-sidestart|p2: Beta|move: '+hazard,'|turn|2','|switch|p1a: Garchomp|Garchomp|100/100','|switch|p2a: Raichu|Raichu|10/100','|-damage|p2a: Raichu|0 fnt|[from] '+hazard,'|faint|p2a: Raichu']);
 assert.equal(mon(r,'Skarmory').directDamage,30);assert.equal(mon(r,'Skarmory').indirectDamage,10);assert.equal(mon(r,'Skarmory').kills,1);assert.equal(mon(r,'Garchomp').kills,0);invariant(r);
 }
});
test('uncredited recoil faint retains explicit cause',()=>{
 const r=parse(['|move|p1a: Skarmory|Brave Bird|p2a: Pikachu','|-damage|p2a: Pikachu|50/100','|-damage|p1a: Skarmory|0 fnt|[from] item: Life Orb','|faint|p1a: Skarmory']);
 assert.equal(mon(r,'Skarmory').deathLog[0].cause,'item: Life Orb');assert.equal(mon(r,'Pikachu').kills,0);invariant(r);
});
