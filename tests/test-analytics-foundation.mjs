import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('public/js/pages/lamina-workspace.js'),html=read('public/lamina-workspace.html');
test('Analytics entry preserves distinct stats and prep routes, with Draft in admin',()=>{
 assert.match(html,/data-view="stats">Stats<\/button>/);
 assert.doesNotMatch(html,/data-view="draft"/);
 assert.match(html,/data-view="prep" hidden>Prep/);
 assert.match(js,/if\(which==='prep'&&!activeAssignment\(\)&&!canSiteAdmin\(\)\)/);
 const normalize=js.slice(js.indexOf('function normalizeView('),js.indexOf('function setView('));
 const context={sectionTitles:{stats:'Stats',prep:'Match Prep',admin:'Admin'}};
 vm.runInNewContext(normalize,context);
 for(const route of ['stats','prep'])assert.equal(context.normalizeView(route),route);
 assert.equal(context.normalizeView('draft'),'admin');
 assert.match(js,/if\(which==='admin'&&!canLeagueAdmin\(\)\)/);
 assert.match(js,/else if\(tab==='draft'\)renderAdminDraft\(body\)/);
 assert.match(js,/s\.renderId===generation&&canLeagueAdmin\(\)&&s\.view==='admin'/);
});
test('profile requires one franchise before taking an aggregate',()=>{
 const source=read('public/js/services/lamina-stats-ui.js');
 const p=source.slice(source.indexOf('function profile(m,selectedGames=games)'),source.indexOf('const hero=',source.indexOf('function profile(m,selectedGames=games)')));
 assert.match(p,/requested\.length!==1/);
 assert.match(p,/Choose a franchise/);
 assert.ok(p.indexOf('m={...m,teams:requested}')<p.indexOf('const row=aggregate'));
 assert.match(source,/Recorded season sample/);
});
