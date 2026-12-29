import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../public/js/pages/lamina-demo.js',import.meta.url),'utf8');
const shared=readFileSync(new URL('../public/js/services/lamina-workspace-ui.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/lamina-demo.html',import.meta.url),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
class Element{
 constructor(tag='div',text=''){this.tagName=tag;this.parts=[];this.text=String(text);this.hidden=false;this.disabled=false;this.value='';this.style={};this.dataset={};this.attrs={};this.listeners={};this.classList={add:cls=>this.className=(this.className||'')+' '+cls};}
 set textContent(v){this.text=String(v);this.parts=[];}
 get textContent(){return this.text+this.parts.map(x=>x.textContent).join(' ');}
 append(...a){this.parts.push(...a);}
 replaceChildren(...a){this.parts=a;this.text='';}
 addEventListener(name,fn){this.listeners[name]=fn;}
 setAttribute(name,v){this.attrs[name]=v;}
 removeAttribute(name){delete this.attrs[name];}
 fire(name){this.listeners[name]?.();}
 click(){this.fire('click');}
}
async function ui(search='',response={status:404,ok:false}){
 const nodes=Object.fromEntries(ids.map(id=>[id,new Element()]));nodes.demoContent.hidden=true;nodes.demoStatus.hidden=false;nodes.demoStatSort.value='kills';
 const views=['my-team','season','teams','stats','prep'].map(id=>Object.assign(nodes[id],{id}));
 const buttons=views.map(v=>Object.assign(new Element('button'),{dataset:{view:v.id}}));
 const context={location:{search},URLSearchParams,Option:class extends Element{constructor(text,value){super('option',text);this.value=String(value);}},document:{body:new Element('body'),getElementById:id=>nodes[id],createElement:tag=>new Element(tag),querySelectorAll:sel=>sel==='.demo-nav button'?buttons:sel==='.demo-view'?views:[]},fetch:async(path,opts)=>{calls.push([path,opts.credentials]);return response;}};
 const calls=[];context.window=context;vm.createContext(context);vm.runInContext(shared,context);vm.runInContext(script,context);await new Promise(r=>setImmediate(r));return {nodes,buttons,calls};
}
const published={league:'Published League',season:'Season 1',publishedAt:'2026-01-01T00:00:00Z',groups:[{name:'Group',teams:[{team:'Alpha',rank:1,games:1,wins:1,losses:0,differential:3},{team:'Beta',rank:2,games:1,wins:0,losses:1,differential:-3}]}],rounds:[{week:'1',matches:[{home:'Alpha',away:'Beta',result:{homeScore:3,awayScore:0,winner:'Alpha'}}]},{week:'2',matches:[{home:'Beta',away:'Alpha',result:null}]}],rosters:[{team:'Alpha',pokemon:[{name:'Dragonite',points:12}]},{team:'Beta',pokemon:[{name:'Pikachu',points:null}]}],analytics:{replayCount:1,partial:false,pokemon:[{team:'Alpha',name:'Dragonite',brought:1,entered:1,kills:3,deaths:0,damageDealt:250,damageTaken:80,moves:[{name:'Extreme Speed',games:1,uses:3}],items:[{name:'Heavy-Duty Boots',games:1}]},{team:'Beta',name:'Pikachu',brought:1,entered:1,kills:1,deaths:1,damageDealt:100,damageTaken:100,moves:[{name:'Thunderbolt',games:1,uses:2}],items:[{name:'Light Ball',games:1}]}]}};
test('published demo follows a team across workspace, standings, stats and match prep',async()=>{
 const {nodes:n,buttons,calls}=await ui('',{status:200,ok:true,json:async()=>published});
 assert.deepEqual(calls,[['/api/public/demo','omit']]);assert.equal(n.demoContent.hidden,false);
 assert.equal(n['my-team'].hidden,false);assert.equal(n.season.hidden,true);
 assert.equal(n.demoTeam.value,'Alpha');assert.match(n.demoOwnRoster.textContent,/Dragonite/);
 assert.equal(n.demoWeek.value,'1');
 n.demoTeam.value='Beta';n.demoTeam.fire('change');
 assert.match(n.demoOwnRoster.textContent,/Pikachu/);assert.match(n.demoMetrics.textContent,/0–1/);
 buttons[4].click();assert.equal(n.prep.hidden,false);assert.equal(n.demoOpponent.value,'Alpha');
 assert.match(n.demoPrepRosters.textContent,/Dragonite/);assert.doesNotMatch(n.demoPrepRosters.textContent,/Pikachu/);assert.match(n.demoPrepDetail.textContent,/Extreme Speed/);assert.match(n.demoPrepDetail.textContent,/Heavy-Duty Boots/);assert.match(n.demoPrepDetail.textContent,/3 uses/);
 buttons[2].click();n.demoRosterSearch.value='dragonite';n.demoRosterSearch.fire('input');assert.match(n.demoRosters.textContent,/Dragonite/);assert.doesNotMatch(n.demoRosters.textContent,/Pikachu/);
 buttons[3].click();assert.match(n.demoStats.textContent,/Performance leaderboard/);assert.match(n.demoStats.textContent,/Dragonite/);assert.match(n.demoStats.textContent,/Pikachu/);assert.equal(n.stats.hidden,false);n.demoStatTeam.value='Beta';n.demoStatTeam.fire('change');assert.doesNotMatch(n.demoStats.textContent,/Dragonite/);assert.match(n.demoStatDetail.textContent,/Light Ball/);
 buttons[1].click();n.demoWeek.value='0';n.demoWeek.fire('change');assert.match(n.demoFixtures.textContent,/3 : 0/);assert.equal(n.season.hidden,false);
});
test('explicit sample mode works without contacting public or private endpoints',async()=>{
 const {nodes:n,calls}=await ui('?sample=1');
 assert.equal(calls.length,0);assert.equal(n.demoContent.hidden,false);assert.equal(n.leagueName.textContent,'Lamina Sample League');
 assert.match(n.demoNotice.textContent,/does not contain actual league data/);assert.match(n.demoPublished.textContent,/Fictional/);assert.match(n.demoStats.textContent,/Performance leaderboard/);assert.match(n.demoPrepDetail.textContent,/Observed moves/);
});
test('withdrawn real demo stays hidden and only offers a separate fictional sample',async()=>{
 const {nodes:n,calls}=await ui();
 assert.deepEqual(calls,[['/api/public/demo','omit']]);assert.equal(n.demoContent.hidden,true);assert.equal(n.demoSampleFallback.hidden,false);
 assert.match(n.demoStatus.textContent,/No league demo/);
});

test('embedded workspace falls back to explicitly labelled sample if no public snapshot exists',async()=>{
 const {nodes:n,calls}=await ui('?embed=1');
 assert.deepEqual(calls,[['/api/public/demo','omit']]);assert.equal(n.demoContent.hidden,false);
 assert.equal(n.leagueName.textContent,'Lamina Sample League');assert.match(n.demoNotice.textContent,/does not contain actual league data/);
});

test('legacy snapshots show explicitly separate, interactive example analytics instead of repurposed standings',async()=>{
 const {analytics,...basic}=published;const {nodes:n}=await ui('',{status:200,ok:true,json:async()=>basic});
 assert.match(n.demoStatsSource.textContent,/Fictional sample analytics/);assert.match(n.demoPrepSource.textContent,/not its results/);assert.equal(n.demoPrepSampleTeamField.hidden,false);assert.match(n.leagueName.textContent,/Published League/);
 n.demoStatSearch.value='Garchomp';n.demoStatSearch.fire('input');assert.match(n.demoStats.textContent,/Garchomp/);assert.doesNotMatch(n.demoStats.textContent,/Pikachu/);assert.match(n.demoStatDetail.textContent,/Scale Shot/);
 n.demoPrepOwn.value='Aurora';n.demoPrepOwn.fire('change');n.demoOpponent.value='Ember';n.demoOpponent.fire('change');assert.match(n.demoPrepRosters.textContent,/Volcarona/);assert.match(n.demoPrepDetail.textContent,/Quiver Dance/);
});
