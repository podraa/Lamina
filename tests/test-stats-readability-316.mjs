import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ui=read('public/js/services/lamina-stats-ui.js'),css=read('public/css/pages/lamina-stats-readable.css'),html=read('public/lamina-workspace.html');
test('one shared readability layer applies to Stats and all shared analysis dialogs after responsive styles',()=>{assert.match(ui,/stat-dialog stat-analysis-drawer stat-readable/);assert.match(ui,/classList.add\('stat-page','stat-readable'\)/);assert.ok(html.indexOf('lamina-stats-readable.css?v=')>html.indexOf('lamina-mobile.css'));assert.match(css,/--stat-body:0\.9375rem/);assert.match(css,/--stat-caption:0\.8125rem/);assert.match(css,/stat-dialog-body\{padding:16px\}/);assert.match(css,/stat-profile-metrics\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);});
test('supporting explanations remain available, coverage remains visible and tables are keyboard reachable',()=>{assert.match(ui,/function readingNote\(/);for(const s of ['one full health bar','same self-heal counts in both totals','not necessarily damage on the listed turn','Missing records are not counted as zero','Adjusted luck is not yet available','Some battles or health changes are missing'])assert.ok(ui.includes(s),s);assert.match(ui,/wrap.tabIndex=0/);assert.match(ui,/th.scope='col'/);assert.match(ui,/stat-definition-list/);});
test('shared profile and fixture factories still available',()=>{const window={};vm.runInNewContext(ui,{window});assert.equal(typeof window.LaminaStatsUI.createAnalysis,'function');assert.equal(typeof window.LaminaStatsUI.aggregate,'function');assert.equal(typeof window.LaminaStatsUI.fixtureOdds,'function');});

test('health overview reconciles separate views, exact forms and effects, unknowns, self losses and redistribution',()=>{
 const window={};vm.runInNewContext(ui,{window});
 const row=(direction,category,effect,amount,sourceFormId,sourceTeam,targetFormId,targetTeam)=>({direction,category,effect,amount,events:1,source:'Charizard',sourceFormId,sourceTeam,target:'Blissey',targetFormId,targetTeam});
 const m=window.LaminaStatsUI.healthOverview([{hpFlow:{rows:[
 row('damage','Direct damage','Flamethrower',120,'charizard-mega-y','A','blissey','B'),
 row('damage','Residual damage','Poison',30,null,null,'blissey','B'),
 row('damage','Direct damage','Flamethrower',40,'charizard-mega-y','C','blissey','B'),
 row('damage','HP expenditure','Recoil',10,'charizard-mega-y','A','charizard-mega-y','A'),
 row('healing','Move healing','Wish',50,'charizard-mega-y','A','blissey','B'),
 row('healing','Item healing','Leftovers',25,null,null,null,null),
 row('healing','HP redistribution','Pain Split',30,null,null,'blissey','B'),
 row('damage','HP redistribution','Pain Split',30,null,null,'blissey','B')
 ]}},{}]);
 assert.equal(m.covered,1);assert.equal(m.selected,2);assert.equal(m.partial,true);
 assert.equal(m.damage.total,200);assert.equal(m.damage.categories[0].amount,160);
 assert.equal(m.damage.source.unranked,40);assert.equal(m.damage.source.rows.length,2);assert.equal(m.damage.source.rows[0].amount,120);
 assert.equal(m.damage.target.rows[0].amount,190);assert.equal(m.damage.effects[0].amount,160);
 assert.equal(m.recovery.total,75);assert.equal(m.recovery.target.rows[0].species,'Blissey');assert.equal(m.recovery.target.rows[0].amount,50);assert.equal(m.recovery.target.unranked,25);assert.equal(m.recovery.source.rows[0].amount,50);assert.equal(m.redistributed,60);
 for(const direction of [m.damage,m.recovery]){assert.equal(direction.categories.reduce((n,r)=>n+r.amount,0),direction.total);assert.equal(direction.effects.reduce((n,r)=>n+r.amount,0),direction.total);for(const role of [direction.source,direction.target])assert.equal(role.rows.reduce((n,r)=>n+r.amount,0)+role.unranked,direction.total);}
 const empty=window.LaminaStatsUI.healthOverview([{}]);assert.equal(empty.covered,0);assert.equal(empty.damage.source.rows.length,0);
});
