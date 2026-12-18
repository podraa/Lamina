import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/js/services/lamina-stats-ui.js',import.meta.url),'utf8'),window={};vm.runInNewContext(source,{window});
const {battleSourceGroups,battleHealthGroups}=window.LaminaStatsUI;
test('source view excludes unassigned and redistribution rows but preserves recorded recipient totals',()=>{
 const a={direction:'healing',source:'Mew',sourceTeam:'A',sourceFormId:'mew',target:'Scizor',targetTeam:'A',targetFormId:'scizor',amount:42,category:'Move',effect:'Wish'};
 const rows=[a,{...a,sourceTeam:'B',amount:12},{...a,sourceFormId:null,amount:20},{...a,category:'HP redistribution',amount:10}];
 const flow={rows};
 assert.equal(battleSourceGroups(flow,'healing','A')[0].amount,42);
 assert.equal(battleSourceGroups(flow,'healing','B')[0].amount,12);
 assert.equal(battleHealthGroups(flow,'healing','A')[0].amount,74);
 assert.equal(battleSourceGroups(flow,'damage','A').length,0);
});
test('battle summary includes both sides, observed entry, recovery, and source and recipient controls',()=>{
 for(const term of ['analytics-match-hero','analytics-match-mon-metrics','Brought, did not enter','Utility evidence','HP flow','Observed luck','By recipient','By verified source','Unassigned sources'])assert.ok(source.includes(term),term);
});
