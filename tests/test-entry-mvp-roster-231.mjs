import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public entry preserves account actions and uses the shared responsive presentation',()=>{
 const landing=read('public/lamina-landing.html'),account=read('public/auth-pilot.html');
 assert.match(landing,/public-preview/);assert.match(landing,/Interactive workspace preview/);assert.match(read('public/css/pages/lamina-public-entry.css'),/@media\(max-width:760px\)/);assert.match(landing,/mode=register/);assert.match(landing,/mode=recover/);assert.match(account,/account-aside/);assert.match(account,/id="registerForm"/);assert.match(account,/id="resetForm"/);assert.match(account,/id="joinForm"/);
 assert.match(landing,/src="\/lamina-demo\.html\?embed=1"/);assert.match(read('public/js/pages/lamina-entry-theme.js'),/resolve\('snowfall'\)/);assert.doesNotMatch(read('public/js/pages/lamina-entry-theme.js'),/matchMedia/);assert.match(read('public/js/pages/lamina-workspace.js'),/LaminaWorkspaceUI\.card/);
});
test('shared sprite picker, dedicated admin tabs, automatic trade exchange and replay player labels',()=>{
 const js=read('public/js/pages/lamina-workspace.js');
 assert.match(js,/function openMonPicker/);assert.match(js,/d\.showModal\(\)/);
 assert.match(js,/blocked:picks\.filter/);assert.match(js,/candidates:acquisitionChoices\(\)/);assert.match(js,/scheduledChoice\(\)\?projection/);assert.match(js,/projection:'1'/);assert.match(js,/editingTrade\.status==='effective'\?'requeueTradeId':'editTradeId'/);assert.match(js,/expectedEffectiveAt:choice\.effectiveAt/);assert.match(js,/token===projectionRequest/);assert.match(js,/candidates:outgoingChoices\(f\)/);assert.match(js,/info\.projectedBoard/);
 assert.match(js,/trade\?fields\[1-i\]\.remove:f\.add/);
 assert.match(js,/admin-mvp/);assert.match(js,/admin-rosters/);assert.match(js,/meta\.p1/);assert.match(js,/meta\.p2/);
 assert.match(js,/viewer\?\.participating/);
 execFileSync(process.execPath,['--check',new URL('../public/js/pages/lamina-workspace.js',import.meta.url).pathname]);
});
