import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
const desktopOrder=['home','season','rosters','stats','prep','my-team','admin'];
const mobileOrder=['my-team','season','rosters','stats','prep','admin'];
test('desktop exposes League overview directly and mobile keeps the dock, with League Admin gated by role',()=>{
 const desktop=html.match(/<div class="nav-inner">([\s\S]*?)<\/div>/)[1];
 const mobile=html.match(/<nav class="mobile-dock"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.deepEqual([...desktop.matchAll(/data-view="([^"]+)"/g)].map(x=>x[1]),desktopOrder);
 assert.deepEqual([...mobile.matchAll(/data-mobile-view="([^"]+)"/g)].map(x=>x[1]),mobileOrder);
 assert.equal([...html.matchAll(/data-view="home"/g)].length,1);
 assert.match(js,/\['League overview',nav\('home'\)/);
 assert.match(js,/\['rosters','free-agency','trades'\].includes\(view\)/);
 assert.match(js,/if\(s.view==='prep'&&!activeAssignment\(\)&&!canSiteAdmin\(\)\)s.view='stats'/);
});
test('League Admin is directly accessible but hidden by default; Site Admin and account remain in the menu',()=>{
 assert.match(html,/id="leagueAdminNav" data-view="admin" hidden/);
 assert.match(html,/data-mobile-view="admin" aria-label="League Admin" hidden/);
 assert.match(js,/\$\('leagueAdminNav'\)\.hidden=!league/);
 assert.match(js,/dockAdmin\.hidden=!league/);
 assert.match(html,/id="siteAdminNav" data-view="site-admin" hidden/);
 assert.match(js,/if\(which==='admin'&&!canLeagueAdmin\(\)\)/);
 assert.match(js,/if\(which==='site-admin'&&!canSiteAdmin\(\)\)/);
 assert.doesNotMatch(js,/\['account','Account & preferences'\]/);
 assert.match(js,/if\(view==='settings'\)\{root.replaceChildren\(\);renderSettings\(root\)/);
});
