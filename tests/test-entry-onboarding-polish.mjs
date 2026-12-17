import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public entry uses shared palette and accessible onboarding controls',()=>{
 const landing=read('public/lamina-landing.html'),auth=read('public/auth-pilot.html'),css=read('public/css/pages/lamina-entry.css');
 for(const html of [landing,auth]){
  assert.match(html,/lamina-typography\.css/);
  assert.match(html,/sbl-themes\.js[^"]*" data-palette-only="true"/);
  assert.match(html,/lamina-entry-theme\.js/);
 }
 assert.match(css,/--ui-control-height:2\.75rem/);
 assert.match(auth,/id="joinStatus" role="status" aria-live="polite"/);
 assert.match(auth,/id="accountPassword"/);
 assert.match(landing,/mode=join/);
});
test('invitation survives same-tab account navigation and is stripped from the URL',()=>{
 const js=read('public/js/pages/auth-pilot.js');
 const prefix=js.slice(js.indexOf("const $="),js.indexOf("function show("));
 const data=new Map(),loc={href:'https://laminaapp.org/auth-pilot.html?mode=join&invite=example-private-code',search:'?mode=join&invite=example-private-code'};
 let rewritten='';
 const ctx={URL,URLSearchParams,document:{},location:loc,history:{replaceState(a,b,c){rewritten=c}},sessionStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
 vm.runInNewContext(prefix+'; globalThis.result={invite:invite(),join:wantsJoin()};',ctx);
 assert.equal(ctx.result.invite,'example-private-code');
 assert.equal(ctx.result.join,true);
 assert.equal(rewritten,'/auth-pilot.html?mode=join');
 loc.href='https://laminaapp.org/auth-pilot.html?mode=verified';loc.search='?mode=verified';
 const next={...ctx,location:loc};vm.runInNewContext(prefix+'; globalThis.result={invite:invite(),join:wantsJoin()};',next);
 assert.equal(next.result.invite,'example-private-code');
 assert.match(js,/if\(!selectedCode\|\|\$\('joinCode'\)\.value\.trim\(\)!==selectedCode\)/);
 assert.match(js,/await joinCall\(\{action:'join',code:selectedCode/);
});
