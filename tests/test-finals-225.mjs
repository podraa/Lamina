import test from 'node:test';
import assert from 'node:assert/strict';
import {validateConfig,qualify,generate,score} from '../worker/lamina-finals-rules.mjs';
const c=(mainDraw,playIns,reseed=true)=>({mode:'overall',mainDraw,playIns,reseed});
const teams=n=>Array.from({length:n},(_,i)=>'Team '+(i+1));
test('top 8 and top 12 play-in formats progress to champion',()=>{for(const [n,p] of [[8,0],[8,4],[4,3]]){const t=teams(n+p);let b=generate(c(n,p),t,t,'2026-12-07');assert.equal(b.rounds.flatMap(r=>r.matches).length,n+p-1);if(p){for(const m of b.rounds[0].matches)b=score(b,m.id,0,1);assert.equal(b.rounds[1].matches[0].teamB,t.at(-1));}for(const r of b.rounds.filter(r=>r.key!=='playin'))for(const m of r.matches)b=score(b,m.id,1,0);assert.equal(b.champion,t[0]);}});
test('reject duplicate teams, invalid format, impossible date and downstream correction',()=>{const t=teams(4);assert.throws(()=>generate(c(4,0),['Team 1','Team 1','Team 2','Team 3'],t,'2026-12-07'));assert.throws(()=>validateConfig(c(4,4)));assert.throws(()=>generate(c(4,0),t,t,'2026-02-30'));let b=generate(c(4,0),t,t,'2026-12-07');for(const m of b.rounds[0].matches)b=score(b,m.id,1,0);b=score(b,b.rounds[1].matches[0].id,1,0);assert.throws(()=>score(b,b.rounds[0].matches[0].id,0,1),/later round/);});
test('qualification respects configured conference places',()=>{const group=(code,names,wins)=>({code,standings:names.map((team,i)=>({team,wins:wins-i,differential:0,damageDealt:0}))});const groups=[group('a',['A','B','C'],5),group('b',['D','E','F'],2)];assert.deepEqual(qualify(groups,c(4,0)).map(x=>x.team),['A','B','C','D']);assert.deepEqual(qualify(groups,{...c(4,0),mode:'conference',conferenceA:2,conferenceB:2}).map(x=>x.team),['A','B','D','E']);});

test('Finals navigation defaults hidden and the admin action preserves the bracket',async()=>{
 const {readFileSync}=await import('node:fs');
 const ui=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
 const api=readFileSync(new URL('../worker/lamina-finals.mjs',import.meta.url),'utf8');
 assert.ok(ui.includes("data.finals?.visible===true?[['finals','Finals']]:[]"));
 assert.ok(ui.includes("['finals','Finals Setup']"));
 assert.ok(ui.includes("save({action:'visibility',visible:info.visible!==true},toggle)"));
 assert.ok(api.includes('const visible=s.laminaFinalsVisible===true;'));
 assert.ok(api.includes("if(req.method==='POST'&&!canAdmin)"));
 assert.ok(api.includes("p?.seasonId!==season.id||p.revision!==revision"));
 assert.ok(api.includes("if(typeof p.visible!=='boolean')"));
 const branch=api.slice(api.indexOf("if(p.action==='visibility')"),api.indexOf("else if(legacy)"));
 assert.ok(branch.includes('s.laminaFinalsVisible=p.visible;'));
 assert.ok(!branch.includes('s.laminaFinals='));
});
