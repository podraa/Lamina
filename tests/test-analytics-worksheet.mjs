import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
for(const path of ['matchups','matchup-intelligence','lamina-catalogue','lamina-worksheet'])vm.runInContext(readFileSync(new URL('../public/js/services/'+path+'.js',import.meta.url),'utf8'),context);
const {laminaWorksheet:W,matchups:M,laminaCatalogue:C}=context.window.SBL;
const plain=x=>JSON.parse(JSON.stringify(x));
test('utility comparison retains observed moves even outside catalogue and deduplicates evidence',()=>{
 const mon={name:'Mew',scout:{available:true,moves:[{name:'Knock Off',games:3},{name:'Stealth Rock',games:2}]},candidateMoves:[{name:'Knock Off'},{name:'Defog'},{name:'Psychic'}]};
 const rows=W.utilityRows([mon],{possible:true});
 assert.deepEqual(plain(rows.find(x=>x.title==='Item removal / exchange').rows),[{name:'Knock Off',games:3,observed:true,pokemon:'Mew'}]);
 assert.equal(rows.find(x=>x.title==='Entry hazards').rows[0].games,2);
 assert.equal(rows.find(x=>x.title==='Hazard removal').rows[0].observed,false);
 assert.equal(W.utilityRows([mon]).find(x=>x.title==='Hazard removal').rows.length,0);
});
test('type summary never collapses weakness and resistance into a score or guesses missing typing',()=>{
 const rows=W.typeSummary([{name:'Garchomp',types:['Dragon','Ground']},{name:'Corviknight',types:['Flying','Steel']},{name:'Unknown',types:[]}],M);
 const electric=rows.find(x=>x.type==='Electric'),ice=rows.find(x=>x.type==='Ice');
 assert.equal(electric.immune,1);assert.equal(electric.weak,1);assert.equal(electric.unknown,1);
 assert.equal(ice.weak,1);assert.equal(ice.neutral,1);assert.equal(ice.unknown,1);
 assert.deepEqual(plain(rows.find(x=>x.type==='Ground').stab),['Garchomp']);
});
test('standard speed benchmarks use correct flooring, level and unknown values',()=>{
 assert.deepEqual(plain(W.speedBenchmarks(151,100,C)),[338,401,441,601,661]);
 assert.deepEqual(plain(W.speedBenchmarks(102,50,C)),[122,154,169,231,253]);
 assert.deepEqual(plain(W.speedBenchmarks(undefined,100,C)),[null,null,null,null,null]);
});

test('offensive coverage distinguishes physical/special candidates, conditional attacks and unknown custom legality',()=>{
 const stats={hp:100,atk:100,def:100,spa:100,spd:100,spe:100},I=context.window.SBL.matchupIntelligence;
 const a={species:'Mew',types:['Psychic'],stats,observedMoves:['Earthquake'],candidateMoves:[{name:'Earthquake',type:'Ground',category:'physical',power:100},{name:'Flamethrower',type:'Fire',category:'special',power:90},{name:'Solar Beam',type:'Grass',category:'special',power:120}]};
 const b={name:'Magnezone',species:'Magnezone',types:['Electric','Steel'],stats};
 const all=W.offensiveCoverage(a,[b],I,M);
 assert.equal(all.moves.length,2);assert.equal(all.types.find(t=>t.type==='Ground').meaningful,1);
 assert.equal(W.offensiveCoverage(a,[b],I,M,{category:'special'}).moves[0].name,'Flamethrower');
 assert.equal(W.offensiveCoverage({...a,species:'Mew-Mega-Z'},[b],I,M).moves.length,1);
 assert.equal(W.offensiveCoverage(a,[b],I,M,{seenOnly:true}).moves[0].name,'Earthquake');
});

test('coverage audit explains exact current filters, missing observed moves and unavailable evidence',()=>{
 const I=context.window.SBL.matchupIntelligence,mon={name:'Mew',species:'Mew',profile:{id:'mew'},formId:'mew',moveEvidenceStatus:'available',types:['Psychic'],observedMoves:['Earthquake','Surf'],scout:{available:true,partial:true,entered:3,moveCovered:2},candidateMoves:[
 {name:'Earthquake',type:'Ground',category:'physical',power:100},
 {name:'Flamethrower',type:'Fire',category:'special',power:90},
 {name:'Solar Beam',type:'Grass',category:'special',power:120},
 {name:'Low Kick',type:'Fighting',category:'physical',power:0},
 {name:'Rest',type:'Psychic',category:'status',power:0},
 {name:'Unknown attack',type:'invalid',category:'physical',power:50}]};
 const audit=W.coverageAudit(mon,I,M,{catalogueVersion:'snapshot',seenOnly:true});
 assert.equal(audit.source,'available');assert.equal(audit.candidateCount,6);assert.equal(audit.includedCount,1);
 assert.deepEqual(plain(audit.observedMissingFromCatalogue),['Surf']);
 assert.deepEqual(plain(audit.excludedCounts),{observed_only_filter:2,conditional_move:1,nonpositive_or_variable_power:1,non_damaging_or_unknown_category:1});
 assert.deepEqual(plain(audit.unrecognizedTypeCandidates),[{name:'Unknown attack',type:'invalid'}]);
 const unfiltered=W.coverageAudit(mon,I,M,{catalogueVersion:'snapshot'});assert.equal(unfiltered.includedCount,3);assert.equal(unfiltered.displayedTypeCandidateCount,2);
 assert.equal(audit.includedCount,W.offensiveCoverage(mon,[],I,M,{seenOnly:true}).moves.length);
 const custom=W.coverageAudit({...mon,species:'Mew-Mega-Z'},I,M,{catalogueVersion:'snapshot'});
 assert.equal(custom.excludedCounts.custom_form_unverified,2);
 assert.equal(W.coverageAudit({...mon,profile:null},I,M).source,'exact_profile_missing');
 assert.equal(W.coverageAudit({...mon,moveEvidenceStatus:'unavailable'},I,M,{catalogueVersion:'snapshot'}).source,'exact_learnset_unavailable');
 assert.equal(W.coverageAudit({...mon,moveEvidenceStatus:'request_failed'},I,M,{catalogueVersion:'snapshot'}).source,'request_failed');
});
test('coverage audit is local, read only and site-admin gated',()=>{
 const prep=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8'),workspace=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 assert.ok(prep.includes('if(measure)coverage.panel.append(auditPanel)'));
 assert.ok(prep.includes('auditOutput.readOnly=true'));
 assert.ok(workspace.includes("canAudit:()=>canSiteAdmin()&&scope===currentScope()&&s.view==='prep'"));
 assert.ok(workspace.includes('new TextEncoder().encode(JSON.stringify(scopedPerformance)).length'));
});

test('replacement coverage is opponent-first, retains all seen/possible super-effective attacks and distinguishes special damage',()=>{
 const I=context.window.SBL.matchupIntelligence;
 const mon={name:'Sinistcha',species:'Sinistcha',formId:'sinistcha',moveEvidenceStatus:'available',observedMoves:['Scald','Shadow Ball','Trick Room','Strength Sap'],candidateMoves:[
 {name:'Scald',type:'Water',category:'Special',power:80},{name:'Shadow Ball',type:'Ghost',category:'Special',power:80},{name:'Phantom Force',type:'Ghost',category:'Physical',power:90},
 {name:'Solar Beam',type:'Grass',category:'Special',power:120},{name:'Night Shade',type:'Ghost',category:'Special',power:0},{name:'Tera Blast',type:'Normal',category:'Special',power:80},
 {name:'Strength Sap',type:'Grass',category:'Status',power:0},{name:'Trick Room',type:'Psychic',category:'Status',power:0}]};
 const other={name:'Garchomp',species:'Garchomp',formId:'garchomp',moveEvidenceStatus:'available',observedMoves:[],candidateMoves:[{name:'Crunch',type:'Dark',category:'Physical',power:80}]};
 const out=W.matchupCoverage([mon,other],[{name:'Gengar',types:['Ghost','Poison']},{name:'Quagsire',types:['Water','Ground']},{name:'Unknown',types:[]}],I,M);
 const ghost=out.targets[0];assert.equal(ghost.status,'options');assert.equal(ghost.groups.length,2);
 assert.deepEqual(plain(ghost.groups[0].moves.map(x=>[x.name,x.evidence,x.multiplier])),[['Shadow Ball','seen',2],['Phantom Force','possible',2]]);
 assert.ok(ghost.groups[0].moves[1].conditions.length>0);
 assert.ok(out.sources[0].special.some(x=>x.name==='Night Shade'));assert.ok(out.sources[0].special.some(x=>x.name==='Tera Blast'));
 assert.equal(out.targets[1].groups[0].moves.find(x=>x.name==='Solar Beam').multiplier,4);
 assert.equal(out.targets[2].status,'unknown');
 assert.equal(W.matchupCoverage([other],[{name:'Snorlax',types:['Normal']}],I,M).targets[0].status,'none_in_catalogued_moves');
 assert.equal(W.matchupCoverage([{...other,moveEvidenceStatus:'request_failed'}],[{name:'Snorlax',types:['Normal']}],I,M).targets[0].status,'unknown');
 const custom=W.matchupCoverage([{...other,name:'Garchomp-Mega-Z',species:'Garchomp-Mega-Z'}],[{name:'Gengar',types:['Ghost','Poison']}],I,M);
 assert.equal(custom.targets[0].status,'unknown');assert.equal(custom.targets[0].groups.length,0);
});

test('unverified format Speed workbench gates effective outcomes and unknown solver inputs',()=>{
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');
 assert.ok(ui.includes("speedSandbox.type='checkbox'"));
 assert.ok(ui.includes("if(!speedSandbox.checked||!Number.isFinite(m.stats.spe)||m.stats.spe<=0)return null"));
 assert.ok(ui.includes("speedValue(a,0,0)===null?'Speed unavailable'"));
 assert.ok(ui.includes("edit.disabled=!speedSandbox.checked"));
});

test('preview evidence never falls back to season aggregates and typing does not imply safe switches',()=>{
 const mons=[{name:'Mew',formId:'mew',franchiseId:'a',observedMoves:['Psychic'],observations:[{name:'Psychic'}],types:['Psychic']},{name:'Unknown',formId:'unknown',franchiseId:'a',types:[]}];
 const scout={currentEpisode:(p,id,form)=>form==='mew'?{status:'derived',summary:{available:true,moves:[{name:'Shadow Ball'}],items:[],abilities:[]}}:{status:'unknown',summary:null}};
 const rows=W.worksheetEvidence({},mons,scout);
 assert.deepEqual(plain(rows[0].observedMoves),['Shadow Ball']);assert.equal(rows[1].scout.available,false);assert.equal(rows[1].observedMoves.length,0);
 const responses=W.defensiveOptions(rows,{types:['Ghost']},M);assert.equal(responses[0].incoming,2);assert.equal(responses[1].status,'unknown');
 assert.equal(W.defensiveOptions([{name:'Umbreon',types:['Dark']}],{types:['Ghost','Fighting']},M)[0].incoming,2);
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');
 assert.ok(ui.includes("if(replacement){\n   const preview="));assert.ok(ui.includes("result.prepOwnership?.version!==1"));assert.ok(ui.includes("W.matchupCoverage(source,targets,SBL.matchupIntelligence,M)"));assert.ok(ui.includes("prep-sheet-table"));assert.ok(ui.includes("workspace.panel.hidden=true;grid.hidden=true;title.panel.hidden=true"));assert.ok(ui.includes("startSheet();return;"));
});

test('Champions stat points use the published fixed-50 and Level Clause formulas',()=>{
 assert.equal(W.championsSpeed(102,{points:0}),122);
 assert.equal(W.championsSpeed(102,{points:32,nature:1.1}),169);
 assert.equal(W.championsSpeed(102,{points:32,nature:1.1,level:100,levelClause:true}),333);
 assert.equal(W.championsSpeed(102,{points:1,level:100,levelClause:true}),241);
 assert.equal(W.championsSpeed(102,{points:0,level:100,levelClause:true}),240);
 assert.equal(W.championsSpeed(102,{points:33}),null);assert.equal(W.championsSpeed(102,{level:100}),null);
});
test('limited Speed scenario chains Scarf and Tailwind before paralysis and treats Webs as one stage',()=>{
 const mon={types:['Normal'],abilities:[]};
 assert.equal(W.scenarioSpeed(101,mon,{scarf:true,tailwind:true},M),303);
 assert.equal(W.scenarioSpeed(101,mon,{scarf:true,tailwind:true,paralysis:true},M),151);
 assert.equal(W.scenarioSpeed(101,mon,{stage:1,webs:true,assumeWebs:true},M),101);
 assert.equal(W.scenarioSpeed(101,mon,{stage:-6,webs:true,assumeWebs:true},M),25);
 assert.equal(W.scenarioSpeed(101,{types:['Flying']},{webs:true},M),101);
 assert.equal(W.scenarioSpeed(101,{types:['Electric'],abilities:['Levitate']},{webs:true,assumeWebs:true},M),null);
 assert.equal(W.scenarioSpeed(101,{types:['Normal'],abilities:['Quick Feet']},{paralysis:true},M),null);
 assert.deepEqual(plain(W.minimumInvestment(sp=>100+sp,110,{max:32,step:1})),{amount:11,speed:111});
 assert.deepEqual(plain(W.minimumInvestment(sp=>100+sp,110,{max:32,step:1,trick:true})),{amount:0,speed:100});
 assert.equal(W.minimumInvestment(()=>null,100,{max:32,step:1}),null);
});

test('Champions fixed-power baseline follows the stat and damage arithmetic and rejects unsupported inputs',()=>{
 const a={types:['Fire'],stats:{atk:100,spa:100,hp:100,def:100,spd:100}},d={types:['Grass'],stats:{hp:100,def:100,spd:100}},q={attacker:a,defender:d,type:'Fire',category:'physical',power:80};
 const r=W.championsDamage(q,M);assert.equal(r.attack,152);assert.equal(r.defense,120);assert.equal(r.hp,175);
 assert.deepEqual(plain(r.rolls),[116,116,120,120,120,122,122,126,126,128,128,132,132,134,134,138]);
 assert.equal(W.championsDamage({...q,defender:{...d,types:['Ghost']},type:'Normal'},M).max,0);
 assert.equal(W.championsDamage({...q,attackStage:-2,defenseStage:2,critical:true},M).max,W.championsDamage({...q,critical:true},M).max);
 assert.ok(W.championsDamage({...q,attackStage:2},M).max>r.max);
 assert.ok(W.championsDamage({...q,burn:true},M).max<r.max);
 assert.equal(W.championsDamage({...q,attackStage:7},M),null);assert.equal(W.championsDamage({...q,power:0},M),null);
 assert.equal(W.championsDamage({...q,defender:{...d,types:[]}},M),null);
});
test('scoped ownership cache never freezes newly loaded move candidates',()=>{
 const cache=new Map();let calls=0;const scout={currentEpisode:()=>{calls++;return {status:'derived',summary:{available:true,moves:[{name:'Psychic'}]}};}};
 const mon={name:'Mew',franchiseId:'a',formId:'mew',candidateMoves:[]};
 W.worksheetEvidence({},[mon],scout,cache);const next=W.worksheetEvidence({},[{...mon,candidateMoves:[{name:'Psychic'}]}],scout,cache);
 assert.equal(calls,1);assert.equal(next[0].candidateMoves.length,1);
});

test('replacement coverage distinguishes missing catalogue, failed request, unverified legality and excluded attacks',()=>{
 const I=context.window.SBL.matchupIntelligence,target={name:'Snorlax',types:['Normal']},base={name:'Mew',species:'Mew',formId:'mew',profile:{id:'mew'},moveEvidenceStatus:'available',observedMoves:[],candidateMoves:[]};
 const assess=mon=>W.matchupCoverage([mon],[target],I,M).targets[0];
 assert.equal(assess(base).status,'none_in_catalogued_moves');
 const missing=assess({...base,moveEvidenceStatus:'unavailable'});assert.equal(missing.exclusions.missingCatalogue,true);assert.equal(missing.status,'unknown');
 const failed=assess({...base,moveEvidenceStatus:'request_failed'});assert.equal(failed.exclusions.requestFailed,true);assert.equal(failed.exclusions.missingCatalogue,false);
 const custom=assess({...base,species:'Mew-Mega-Z',name:'Mew-Mega-Z'});assert.equal(custom.exclusions.unverifiedFormat,true);assert.equal(custom.status,'unknown');
 const special=assess({...base,candidateMoves:[{name:'Seismic Toss',type:'Fighting',category:'Physical',power:0}]});assert.equal(special.exclusions.notAssessed,true);assert.equal(special.status,'unknown');
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');assert.ok(ui.includes("unknown?'Weaknesses unknown':'No recorded weaknesses'"));assert.ok(ui.includes('Not verified for this format'));assert.ok(ui.includes("Damage calculation isn't supported for this format yet"));
});

test('active admin worksheet reuses scoped ownership response and records local timings',()=>{
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8'),workspace=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 assert.ok(workspace.includes("?scouting=1&prepIdentity=1"));
 assert.ok(ui.includes('reuse=scoped(data.performance)'));assert.ok(ui.includes('const result=reuse?data.performance:await ui.request'));
 assert.ok(ui.includes('Local prep diagnostics'));assert.ok(ui.includes('projectionBytes=new TextEncoder().encode(JSON.stringify(result)).length'));
});

test('scouting outage retains the worksheet and distinguishes unavailable evidence',()=>{
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');
 assert.ok(ui.includes('Scouting temporarily unavailable. Rosters, typing and catalogue options remain available.'));
 assert.ok(ui.includes('evidence=null;cache.clear();opened=true;sheet.hidden=false'));
 assert.ok(ui.includes("openSheet.textContent='Retry scouting'"));
 assert.ok(ui.includes('Array.isArray(evidence?.scoutingGames)'));
});

test('speed display preferences accept bars, numbers and old saved layouts',async()=>{
 const {cleanPrepSheetView}=await import('../worker/lamina-preferences.mjs');
 const base={layout:'speed',sort:'speed',possible:true,common:false,columns:[]};
 assert.deepEqual(cleanPrepSheetView(base),base);
 for(const speedDisplay of ['numbers','bars'])assert.deepEqual(cleanPrepSheetView({...base,speedDisplay}),{...base,speedDisplay});
 assert.equal(cleanPrepSheetView({...base,speedDisplay:'invalid'}),null);
 assert.equal(cleanPrepSheetView({...base,unexpected:true}),null);
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');
 assert.ok(ui.includes('speedLeaderboard(filter([...own,...opponents]))'));
 assert.ok(ui.includes('[...ours,...theirs].map(m=>bench(m)[speedBenchmark])'));
 assert.ok(ui.includes('bench(mon)[speedBenchmark]'));assert.ok(ui.includes("speedBenchmark=2"));
 assert.ok(!ui.includes('function speedBars('));
});

test('coach worksheet access and admin audit access remain separate',()=>{
 const ui=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8'),workspace=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 assert.ok(ui.includes('replacement=ui.canPrep?.()===true'));assert.ok(ui.includes('const permitted=()=>valid()&&run===token&&ui.canPrep?.()'));
 assert.ok(ui.includes('function openDiagnostics(){if(!ui.canAudit?.())return;'));assert.ok(workspace.includes("myParticipationStatus==='participating'"));
});
