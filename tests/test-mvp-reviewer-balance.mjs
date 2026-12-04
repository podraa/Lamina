import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceReviewers,eligible} from '../worker/lamina-mvp-policy.mjs';
test('81 games are balanced across independent admins',()=>{
 const teams=Array.from({length:18},(_,i)=>'Team '+i),matches=[];
 for(let week=0;week<9;week++)for(let i=0;i<9;i++)matches.push({week:String(week+1),home:teams[i],away:teams[9+(i+week)%9]});
 const admins=[{adminId:'a',franchises:['Team 0']},{adminId:'b',franchises:['Team 9']},{adminId:'c',franchises:['Team 1']},{adminId:'d',franchises:[]}];
 const plan=balanceReviewers(matches,admins);
 assert.equal(plan.additions.length,81);assert.equal(plan.unavailable.length,0);
 const counts=plan.workloads.map(x=>x.count);assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
 assert.ok(plan.additions.every(x=>eligible(admins.find(a=>a.adminId===x.adminId),x)));
 const again=balanceReviewers(matches,admins,plan.additions.slice(0,12));
 assert.equal(again.additions.length,69);assert.equal(again.assigned,81);
});
test('no independent admin means no assignment; imported conflicting ballots fail closed',()=>{
 const m={week:'1',home:'A',away:'B'},admins=[{adminId:'a',franchises:['A']}];
 assert.equal(balanceReviewers([m],admins).unavailable.length,1);
 assert.throws(()=>balanceReviewers([m],admins,[],[{...m,adminId:'a'}]),/reconciliation/);
});

test('games between two playing admins require a third eligible reviewer',()=>{
 const match={week:'1',home:'A',away:'B'},a={adminId:'a',franchises:['A']},b={adminId:'b',franchises:['B']},c={adminId:'c',franchises:[]};
 assert.equal(balanceReviewers([match],[a,b]).unavailable.length,1);
 assert.equal(balanceReviewers([match],[a,b,c]).additions[0].adminId,'c');
 assert.equal(balanceReviewers([match],[a,b,{...c,selected:false}]).unavailable.length,1);
});
