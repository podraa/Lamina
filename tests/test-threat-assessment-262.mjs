import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={},context=vm.createContext({window});
for(const path of ['matchups.js','matchup-intelligence.js'])vm.runInContext(readFileSync(new URL('../public/js/services/'+path,import.meta.url),'utf8'),context);
const I=window.SBL.matchupIntelligence;
const mon=(name,stats,types=['Normal'],moves=[])=>({name,species:name,stats:{hp:100,atk:100,def:100,spa:100,spd:100,spe:100,...stats},types,candidateMoves:moves,observedMoves:[]});
const move=(name,type='Normal',power=100)=>({name,type,power,category:'Physical'});
const team=(stats,moves=[])=>Array.from({length:6},(_,i)=>mon('Ally'+i,stats,['Normal'],moves));
const pairs=(all,damage)=>all.map((ally,i)=>({ally,estimatedPercent:Array.isArray(damage)?damage[i]:damage}));
test('one or two severe matchups do not produce a high team-wide threat',()=>{
 const enemy=mon('Threat',{spe:150});
 const all=team({spe:60},[move('Tackle','Normal',40)]);
 const a=I.threatAssessment(enemy,pairs(all,[100,100,15,15,15,15]));
 assert.notEqual(a.level,'high');assert.equal(a.metrics.threatened,2);assert.equal(a.components.damage,43);
});
test('broad fast pressure with weak counterplay is high, but slow strong-hit options reduce threat',()=>{
 const fast=mon('Fast',{spe:150,def:200});
 const weak=team({spe:70,atk:50},[move('Tackle','Normal',40)]);
 const a=I.threatAssessment(fast,pairs(weak,85));
 assert.equal(a.level,'high');assert.equal(a.metrics.answers,0);
 const slow=mon('Slow',{spe:20,def:40});
 const strong=team({spe:150,atk:200},[move('Double-Edge','Normal',120)]);
 const b=I.threatAssessment(slow,pairs(strong,85));
 assert.equal(b.metrics.revenge,6);assert.equal(b.metrics.answers,6);assert.notEqual(b.level,'high');assert.equal(b.metrics.outspeeds,0);
});
test('defensive and utility roles do not inflate immediate offensive threat',()=>{
 const wall=mon('Wall',{spe:20,def:250},['Normal'],[move('Stealth Rock','Rock',0),move('Swords Dance','Normal',0)]);
 const all=team({spe:120,atk:60},[move('Tackle','Normal',40)]);
 const a=I.threatAssessment(wall,pairs(all,15));
 assert.equal(a.level,'low');assert.ok(a.roles.some(r=>r.kind==='Defensive'));assert.ok(a.roles.some(r=>r.kind==='Utility'&&!r.observed.length));assert.ok(a.roles.some(r=>r.kind==='Setup'));
 wall.observedMoves=['Stealth Rock'];const b=I.threatAssessment(wall,pairs(all,15));assert.equal(a.score,b.score);assert.ok(b.roles.find(r=>r.kind==='Utility').observed.includes('Stealth Rock'));
});
test('incomplete outgoing, incoming or speed evidence remains unassessed; ties are not advantages',()=>{
 const enemy=mon('Enemy',{spe:100});const all=team({spe:100},[move('Tackle','Normal',40)]);
 assert.equal(I.threatAssessment(enemy,pairs(all,[85,85,85,85,85,null])).score,null);
 assert.equal(I.threatAssessment(enemy,pairs(team({spe:100}),85)).score,null);
 assert.equal(I.threatAssessment(enemy,pairs(team({spe:undefined},[move('Tackle','Normal',40)]),85)).score,null);
 const a=I.threatAssessment(enemy,pairs(all,50));assert.equal(a.metrics.outspeeds,0);assert.equal(a.metrics.revenge,0);
});
test('custom form role candidates require observation and confidence is separate',()=>{
 const enemy=mon('Custom Mega-Z',{spe:120},['Normal'],[move('Stealth Rock','Rock',0)]);
 const all=team({spe:80},[move('Tackle','Normal',40)]);
 assert.ok(!I.threatAssessment(enemy,pairs(all,20)).roles.some(r=>r.kind==='Utility'));
 enemy.observedMoves=['Stealth Rock'];assert.ok(I.threatAssessment(enemy,pairs(all,20)).roles.some(r=>r.kind==='Utility'));
});
test('live board uses new assessment, not legacy damage-only score',()=>{
 const s=readFileSync(new URL('../public/js/pages/lamina-prep.js',import.meta.url),'utf8');const b=s.slice(s.indexOf('function threatPaint'),s.indexOf('function matrix(headers'));
 assert.match(b,/b\.assessment\.score/);assert.match(b,/b\.dataset\.pressure=a\.level/);assert.match(b,/a\.components/);assert.match(b,/a\.roles/);assert.doesNotMatch(b,/x\.score>=70/);
});
