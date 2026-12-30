import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
const order=['home','my-team','season','rosters','stats','prep','social','admin'];
test('desktop exposes all destinations; phone dock has five primary destinations and overflow menu',()=>{
 const desktop=html.match(/<div class="nav-inner">([\s\S]*?)<\/div>/)[1];
 const mobile=html.match(/<nav class="mobile-dock"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.deepEqual([...desktop.matchAll(/data-view="([^"]+)"/g)].map(x=>x[1]),order);
 assert.deepEqual([...mobile.matchAll(/data-mobile-view="([^"]+)"/g)].map(x=>x[1]),['my-team','season','rosters','stats','prep']);
 assert.match(js,/\['rosters','free-agency','trades'\].includes\(view\)/);
 assert.match(html,/data-view="social">Social/);
 assert.match(js,/if\(s.view==='prep'&&!activeAssignment\(\)&&!canSiteAdmin\(\)\)s.view='stats'/);
});
test('League Admin is directly accessible but hidden by default; Site Admin and account remain in the menu',()=>{
 assert.match(html,/id="leagueAdminNav" data-view="admin" hidden/);
 assert.doesNotMatch(html,/data-mobile-view="admin"/);
 assert.match(js,/\['League Admin',nav\('admin'\)/);
 assert.match(js,/\$\('leagueAdminNav'\)\.hidden=!league/);
 assert.match(js,/\['My leagues',\$\('myLeaguesNav'\)/);
 assert.match(html,/id="siteAdminNav" data-view="site-admin" hidden/);
 assert.match(js,/if\(which==='admin'&&!canLeagueAdmin\(\)\)/);
 assert.match(js,/if\(which==='site-admin'&&!canSiteAdmin\(\)\)/);
 assert.doesNotMatch(js,/\['account','Account & preferences'\]/);
 assert.match(js,/if\(view==='settings'\)\{root.replaceChildren\(\);renderSettings\(root\)/);
});


test('Social hub requests the registered personal preferences read endpoint, with a read-only compatibility path for cached clients',()=>{
 const worker=readFileSync(new URL('../worker/index.mjs',import.meta.url),'utf8');
 const social=js.match(/else if\(view==='social'\)\{([\s\S]*?)\n   \}/)?.[1];
 assert.ok(social,'Missing Social hub view');
 assert.ok(social.includes("preferenceService.loadSocial(league)"));
 assert.doesNotMatch(social,/\/api\/pilot\/(?:personal\/)?preferences\//);
 const dispatch=worker.match(/if \(url\.pathname\.startsWith\('\/api\/pilot\/personal\/preferences\/'\)[\s\S]*?\) \{\n[\s\S]*?return handlePreferences\(request,env,ctx,getPilotSession\);/);
 assert.ok(dispatch,'Social preferences handler is not registered');
 assert.ok(dispatch[0].includes("request.method==='GET' && url.searchParams.get('view')==='social'"));
 assert.ok(dispatch[0].includes('getPilotSession'));
 assert.match(html,/lamina-workspace\.js\?v=social-route-1/);
});

test('Social preferences service uses the registered read path and drops stale account or league responses',async()=>{
 const source=readFileSync(new URL('../public/js/services/lamina-preferences.js',import.meta.url),'utf8');
 const ctx={window:{},fetch:()=>{throw Error('unexpected fetch')}};
 vm.runInNewContext(source,ctx);
 let account='a',league='league-1',url,options,finish;
 const transport=(u,o)=>{url=u;options=o;return new Promise(resolve=>{finish=resolve;});};
 const service=ctx.window.SBL.laminaPreferences.create({account:()=>account,league:()=>league,transport});
 const load=service.loadSocial();await Promise.resolve();
 assert.equal(url,'/api/pilot/personal/preferences/league-1?view=social');
 assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');
 assert.equal(options.headers['x-lamina-expected-account'],'a');
 const data={leagueId:'league-1',readOnly:true,profiles:[]};
 finish({ok:true,json:async()=>data});assert.equal(await load,data);
 const stale=service.loadSocial();await Promise.resolve();account='b';
 finish({ok:true,json:async()=>data});assert.equal(await stale,null);
 const wrong=service.loadSocial('league-2');assert.equal(await wrong,null);
});


test('Activity sharing is accessible from account settings, not a persistent workspace notice',async()=>{
 assert.doesNotMatch(html,/id="presence(?:Notice|Sharing|Description)"/);
 assert.match(js,/\['privacy','Privacy'\]/);
 assert.match(js,/else renderAccountPrivacy\(view,root\)/);
 assert.match(js,/function renderAccountPrivacy\(root,accountRoot\)\{\s*renderActivitySharing\(root\)/);
 const start=js.indexOf('let presenceBusy=false'),end=js.indexOf(' function renderSettings(root)',start);
 assert.ok(start>=0&&end>start);
 const nodes=new Map(),prefs=new Map(),requests=[];
 function node(){return {children:[],attributes:{},append(...children){this.children.push(...children);},setAttribute(k,v){this.attributes[k]=v;},set id(v){nodes.set(v,this);}};}
 const ctx={s:{profile:{accountId:'a'},leagueId:'league',view:'settings'},store:{get:(k,v)=>prefs.get(k)??v,set:(k,v)=>prefs.set(k,v)},accountKey:k=>'a:'+k,$:id=>nodes.get(id),document:{visibilityState:'visible'},card:()=>({panel:node()}),el:()=>node(),btn:(text,click)=>Object.assign(node(),{textContent:text,click}),fetch:async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true};},setTimeout};
 vm.runInNewContext(js.slice(start,end),ctx);
 const root=node();ctx.renderActivitySharing(root);
 const control=nodes.get('presenceSharing'),description=nodes.get('presenceDescription');
 assert.equal(root.children.length,1);assert.equal(control.textContent,'Turn off');assert.equal(control.attributes['aria-pressed'],'true');assert.match(description.textContent,/retained for 90 days/);
 await ctx.togglePresence();
 assert.equal(control.textContent,'Turn on');assert.equal(control.attributes['aria-pressed'],'false');assert.equal(prefs.get('a:presence-sharing'),'off');assert.equal(requests.at(-1).action,'stop');assert.match(description.textContent,/No new usage samples/);
 await ctx.togglePresence();await Promise.resolve();
 assert.equal(control.textContent,'Turn off');assert.equal(requests.at(-1).action,'heartbeat');
 nodes.clear();const revisit=node();ctx.renderActivitySharing(revisit);assert.equal(nodes.get('presenceSharing').textContent,'Turn off');
});
