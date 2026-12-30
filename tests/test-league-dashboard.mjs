import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/lamina-leagues.html'),script=read('public/js/pages/lamina-leagues.js'),workspace=read('public/js/pages/lamina-workspace.js'),auth=read('public/js/pages/auth-pilot.js');
function element(tag='div'){return {tag,children:[],textContent:'',hidden:false,disabled:false,value:'',handlers:{},attributes:{},append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,v){this.handlers[k]=v;}};}
function record(name,id,role='player',status='active',memberType='player'){return {leagueId:id,leagueName:name,role,membershipStatus:status,memberType};}
async function mount({memberships=[],assignments=[],admin=false,status=200}={}){
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]),nodes=Object.fromEntries(ids.map(id=>[id,element()])),routes=[],requests=[],intent=new Map([['lamina:entry:join','1']]);
 for(const id of ['siteAdminLink','leagueActions','dashboardAccount','leagueDirectory','leagueRequests','leagueEmpty','dashboardRetry'])nodes[id].hidden=true;
 const ctx={location:{replace:url=>routes.push(url)},sessionStorage:{removeItem:key=>intent.delete(key)},document:{getElementById:id=>nodes[id],createElement:tag=>element(tag)},fetch:async(path,options)=>{
  requests.push([path,options]);
  if(path==='/api/pilot/me')return {ok:status===200,status,json:async()=>status===200?{identityMatchesLegacy:true,accountId:'account',memberships,franchiseAssignments:assignments}:{error:'Account unavailable'}};
  if(path==='/api/pilot/admin/access')return {ok:true,json:async()=>({siteAdmin:{isSiteAdmin:admin}})};
  if(path==='/api/auth/sign-out')return {ok:true,json:async()=>({})};
  throw Error('Unexpected '+path);
 }};
 vm.runInNewContext(script,ctx);await new Promise(resolve=>setImmediate(resolve));return {nodes,routes,requests,intent};
}
test('dashboard separates active memberships from requests, assignments and removed leagues',async()=>{
 const m=[record('League One','a','owner'),record('League Two','b','admin','active','spectator'),record('League Three','c','player','pending'),record('Former','d','player','removed')];
 const assignments=[{leagueId:'a',franchiseName:'First Team',assignmentStatus:'active'},{leagueId:'b',franchiseName:'Old Team',assignmentStatus:'vacated'}];
 const {nodes:n,intent,requests}=await mount({memberships:m,assignments,admin:true});
 assert.equal(n.activeLeagueGrid.children.length,2);assert.equal(n.activeLeagueGrid.children[0].href,'/lamina-workspace.html?league=a&view=home');
 assert.equal(n.activeLeagueGrid.children[0].children[1].textContent,'First Team');assert.equal(n.activeLeagueGrid.children[1].children[1].textContent,'Non-playing membership');
 assert.equal(n.leagueRequestList.children.length,1);assert.equal(n.leagueRequestList.children[0].children[1].textContent,'Awaiting commissioner approval');
 assert.equal(n.siteAdminLink.hidden,false);assert.equal(n.leagueEmpty.hidden,true);assert.equal(n.leagueActions.hidden,false);assert.equal(intent.size,0);
 assert.deepEqual(requests.map(x=>x[0]),['/api/pilot/me','/api/pilot/admin/access']);
 n.leagueSearch.value='first team';n.leagueSearch.handlers.input();assert.equal(n.activeLeagueGrid.children[0].hidden,false);assert.equal(n.activeLeagueGrid.children[1].hidden,true);
});
test('dashboard with no memberships retains join/create and optional platform admin navigation',async()=>{
 const {nodes:n}=await mount({admin:true});
 assert.equal(n.leagueEmpty.hidden,false);assert.equal(n.leagueDirectory.hidden,true);assert.equal(n.leagueActions.hidden,false);assert.equal(n.siteAdminLink.hidden,false);
 const ordinary=await mount();assert.equal(ordinary.nodes.siteAdminLink.hidden,true);
});
test('dashboard handles signed-out accounts and service outages separately; sign out is verified',async()=>{
 const signedOut=await mount({status:401});assert.deepEqual(signedOut.routes,['/auth-pilot.html']);
 const offline=await mount({status:503});assert.deepEqual(offline.routes,[]);assert.equal(offline.nodes.dashboardRetry.hidden,false);assert.equal(offline.nodes.leagueActions.hidden,true);
 const signedIn=await mount();await signedIn.nodes.dashboardSignOut.handlers.click();assert.deepEqual(signedIn.routes,['/']);assert.equal(signedIn.requests.at(-1)[1].method,'POST');
});
test('normal login opens directory; explicit league links and privileged no-membership access remain scoped',()=>{
 assert.match(auth,/else location.replace\('\/lamina-leagues.html'\)/);
 assert.match(workspace,/if\(!params.has\('league'\)&&!preferredView\)\{location.replace\(LEAGUE_DASHBOARD\);return;\}/);
 assert.match(workspace,/if\(params.has\('league'\)&&selected.leagueId!==requested\)throw Error/);
 assert.match(workspace,/if\(!canSiteAdmin\(\)\|\|preferredView!=='site-admin'\)/);
 assert.match(workspace,/location.assign\('\/lamina-workspace.html\?league='\+encodeURIComponent\(m.leagueId\)\+'&view=home'\)/);
 assert.match(workspace,/\['League Admin',nav\('admin'\)/);
 assert.match(html,/href="\/auth-pilot.html\?mode=join"/);
 assert.match(html,/href="\/auth-pilot.html\?mode=create"/);
});
