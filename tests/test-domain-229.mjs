import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{WORKSPACE_RELEASE} from '../worker/index.mjs';
import {legacyDomainRedirect,productionDomainActive,productionOrigin,previousOrigin} from '../worker/lamina-domain.mjs';
const live={AUTH_BASE_URL:productionOrigin,AUTH_PILOT_ENABLED:'true',LAMINA_REGISTRATION_ENABLED:'true',LAMINA_MULTI_ACCOUNT_ENABLED:'true'};
const old={...live,AUTH_BASE_URL:previousOrigin};
test('canonical domain cutover is explicit, reversible and never inferred from request host',()=>{
 assert.equal(productionDomainActive(live),true);
 for(const AUTH_BASE_URL of [undefined,previousOrigin,productionOrigin+'/bad',productionOrigin+'?x=1','https://laminaapp.org.evil.test','https://user@laminaapp.org']){
  assert.equal(productionDomainActive({AUTH_BASE_URL}),false);
 }
 assert.equal(legacyDomainRedirect(new Request(previousOrigin+'/'),old),null);
 assert.equal(legacyDomainRedirect(new Request(productionOrigin+'/'),live),null);
 assert.equal(legacyDomainRedirect(new Request('https://unrelated.example/'),live),null);
});
test('legacy navigation retains paths and queries, never redirects to an untrusted host',async()=>{
 for(const method of ['GET','HEAD']){
  const r=await worker.fetch(new Request(previousOrigin+'/lamina-workspace.html?league=abc',{method}),live,{});
  assert.equal(r.status,302);assert.equal(r.headers.get('location'),productionOrigin+'/lamina-workspace.html?league=abc');
  assert.equal(r.headers.get('cache-control'),'no-store');
 }
 const r=legacyDomainRedirect(new Request(previousOrigin+'//evil.test/x'),live);
 assert.equal(new URL(r.headers.get('location')).origin,productionOrigin);
});
test('legacy auth email links move to new origin with safe callback and token intact',()=>{
 for(const [path,callback] of [['/api/auth/verify-email?token=opaque&callbackURL=https://evil.test',productionOrigin+'/auth-pilot.html?mode=verified'],['/api/auth/reset-password/opaque?callbackURL=https://evil.test&redirectTo=https://evil.test',productionOrigin+'/auth-pilot.html']]){
  const r=legacyDomainRedirect(new Request(previousOrigin+path),live);
  const u=new URL(r.headers.get('location'));
  assert.equal(u.origin,productionOrigin);assert.equal(u.searchParams.get('callbackURL'),callback);
  if(u.pathname.endsWith('verify-email'))assert.equal(u.searchParams.get('token'),'opaque');
  else{assert.ok(u.pathname.endsWith('/opaque'));assert.equal(u.searchParams.get('redirectTo'),callback);}
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
 }
});
test('old API writes and reads do not cross origins; health remains accessible for troubleshooting',async()=>{
 assert.equal(legacyDomainRedirect(new Request(previousOrigin+'/api/auth/sign-in/email',{method:'POST'}),live),null);
 assert.equal(legacyDomainRedirect(new Request(previousOrigin+'/api/pilot/me'),live),null);
 for(const origin of [previousOrigin,productionOrigin]){
  const r=await worker.fetch(new Request(origin+'/api/health'),live,{});
  const h=await r.json();assert.match(WORKSPACE_RELEASE,/^CP4\.\d+$/);assert.equal(h.workspaceRelease,WORKSPACE_RELEASE);assert.equal(h.productionDomainActive,true);assert.equal(h.registrationEnabled,true);assert.equal(h.multiAccountEnabled,true);
 }
 const r=await worker.fetch(new Request(previousOrigin+'/api/health'),old,{});assert.equal((await r.json()).productionDomainActive,false);
});
test('deployment preserves existing worker URL and pins custom domain; bookmark paths run through Worker',()=>{
 const c=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
 assert.equal(c.workers_dev,true);assert.equal(c.keep_vars,true);assert.ok(c.routes.some(r=>r.pattern==='laminaapp.org'&&r.custom_domain===true));
 for(const path of ['/','/auth-pilot','/auth-pilot.html','/lamina-workspace','/lamina-workspace.html','/draft.html','/reset-password.html'])assert.ok(c.assets.run_worker_first.includes(path),path);
});

test('legacy route guard redirects only migrated pages when explicitly enabled; Draft and tracker are preserved',async()=>{
 const env={...live,LAMINA_LANDING_ENABLED:'true',LAMINA_LEGACY_ROUTE_GUARD:'true'},league='11111111-1111-1111-1111-111111111111';
 const r=await worker.fetch(new Request(productionOrigin+'/match-prep.html?league='+league+'&next=https://evil.test'),env,{});assert.equal(r.status,302);
 const u=new URL(r.headers.get('location'));assert.equal(u.origin,productionOrigin);assert.equal(u.pathname,'/lamina-workspace.html');assert.equal(u.searchParams.get('view'),'prep');assert.equal(u.searchParams.get('league'),league);assert.equal(u.searchParams.has('next'),false);
 const asset={fetch:()=>new Response('preserved')};for(const path of ['/draft.html','/tracker.html','/replays.html'])assert.equal(await (await worker.fetch(new Request(productionOrigin+path),{...env,ASSETS:asset},{})).text(),'preserved');
 assert.equal(await (await worker.fetch(new Request(productionOrigin+'/match-prep.html'),{...env,LAMINA_LEGACY_ROUTE_GUARD:'false',ASSETS:asset},{})).text(),'preserved');
});
