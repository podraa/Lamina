import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const html=readFileSync(new URL('../public/lamina-workspace.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/css/pages/lamina-workspace.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/js/pages/lamina-workspace.js',import.meta.url),'utf8');
const art=readFileSync(new URL('../public/assets/lamina-landscape.svg',import.meta.url),'utf8');

test('dual-theme workspace JavaScript parses',()=>{
  const path=new URL('../public/js/pages/lamina-workspace.js',import.meta.url);
  execFileSync(process.execPath,['--check',path.pathname],{stdio:'pipe'});
});
test('every scripting id resolves in markup or in the activity settings renderer',()=>{
  const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
  const activitySettings=js.slice(js.indexOf(' function renderActivitySharing(root)'),js.indexOf(' function renderSettings(root)'));
  for(const m of activitySettings.matchAll(/\.id='([^']+)'/g))ids.add(m[1]);
  for(const m of js.matchAll(/\$\('([a-zA-Z][\w-]*)'\)/g)){
    assert.ok(ids.has(m[1]),'Missing DOM element '+m[1]);
  }
});
test('player and spectator sections share the same navigation and data scope',()=>{
  for(const name of ['my-team','season','rosters','stats','prep','settings'])
    assert.ok(html.includes('data-view="'+name+'"'),'Missing section '+name);
  assert.match(js,/renderTeamsNavigation\(next,view\)/);
  assert.match(js,/\/api\/pilot\/me/);
  assert.match(js,/\/api\/pilot\/read\//);
  assert.match(js,/\/api\/pilot\/my-team\//);
  assert.match(js,/\/api\/pilot\/leagues\//);
  assert.match(js,/response\.league\?\.leagueId!==league/);
});
test('original scenic art and two named theme variables are provided',()=>{
  assert.match(art,/<svg\s/);
  assert.match(art,/linearGradient/);
  assert.doesNotMatch(art,/pokemon|pok[eé]ball|charizard|pikachu|trademark/i);
  assert.match(css,/body\[data-theme="trainer"\]/);
  assert.match(css,/body\[data-theme="clubhouse"\]/);
  assert.match(css,/lamina-landscape\.svg/);
  assert.match(html,/data-palette-only="true"/);
  assert.match(js,/window\.SBLTheme\.list/);
});
test('no direct Supabase or unsafe raw HTML; MVP controls require server write capability',()=>{
  assert.doesNotMatch(js+html,/sbl-supabase|@supabase|\.from\('sbl_mvp_ballots'|innerHTML\s*=|outerHTML\s*=/);
  // Fixed site-admin operations, owner-only setup/permissions and the scoped Pick’em endpoint have their own role and origin tests.
  const directPosts=js.match(/\bfetch\([^)]*,\s*\{\s*method\s*:\s*['"]POST/g)||[];
  assert.deepEqual([...directPosts].sort(),["fetch('/api/auth/sign-out',{method:'POST","fetch('/api/pilot/admin/parser-testing',{method:'POST","fetch('/api/pilot/admin/mvp-setup',{method:'POST","fetch('/api/pilot/admin/parsers',{method:'POST","fetch('/api/pilot/admin/replay-reconciliation',{method:'POST","fetch('/api/pilot/admin/recovery-inspection',{method:'POST","fetch(pickemPath,{method:'POST","fetch(endpoint,{method:'POST","fetch(endpoint,{method:'POST","fetch(endpoint,{method:'POST"].sort());
  assert.match(js,/function renderParserTestingHub\(root,data\)\{[\s\S]*?const endpoint='\/api\/pilot\/admin\/parser-testing';[\s\S]*?fetch\(endpoint,\{method:'POST',credentials:'same-origin',headers:\{'content-type':'application\/json'\},body:JSON\.stringify\(\{action:'archive-add'/);
  assert.match(js,/const endpoint='\/api\/pilot\/admin\/permissions\/'\+encodeURIComponent\(league\)/);
  assert.match(js,/const endpoint='\/api\/pilot\/admin\/setup\/'\+encodeURIComponent\(league\)/);
  assert.match(js,/const pickemPath='\/api\/pilot\/pickem\/'\+encodeURIComponent\(league\)/);
  assert.match(js,/x-lamina-confirm':'install-mvp-schema'/);
  assert.match(js,/MVP.*migration|vote submission still being migrated|MVP schema needs setup/i);
  assert.match(js,/data\.writeAvailable===true&&data\.readOnly===false/);
  assert.match(js,/const editable=write&&allowed&&m\.votingOpen/);
  assert.match(js,/submit\.disabled=!editable\|\|!ready/);
  assert.match(html,/noindex,nofollow/);
  assert.match(js,/No invented league records/);
  assert.match(js,/Back to my leagues/);
});
test('preferences and notes retain account/league-scoped local fallback',()=>{
  assert.match(js,/s\.profile\?\.accountId\+'\|'\+s\.leagueId/);
  assert.match(js,/localStorage/);
  assert.match(js,/lamina:watch:/);
  assert.match(js,/lamina:notes:/);
  assert.match(js,/lamina:account:/);
  assert.match(js,/accountKey\('theme'\)/);
  assert.match(js,/accountKey\('sprite'\)/);
  assert.doesNotMatch(js,/store\.(get|set)\('lamina:theme'/);
  assert.doesNotMatch(js,/store\.(get|set)\('lamina:last-league'/);
  const service=readFileSync(new URL('../public/js/services/lamina-preferences.js',import.meta.url),'utf8');
  assert.match(service,/\/api\/pilot\/personal\/preferences\//);
  assert.match(js,/SBL\.laminaPreferences\.create/);
  assert.match(js,/preferenceService\.save/);
  assert.match(js,/preferenceService\.load/);
  assert.ok(html.indexOf('/js/services/lamina-preferences.js')>=0&&html.indexOf('/js/services/lamina-preferences.js')<html.indexOf('/js/pages/lamina-workspace.js'));
  assert.doesNotMatch(js,/\/api\/pilot\/personal\/preferences\//);
});
test('accessible, responsive and motion-reduced UI safeguards',()=>{
  assert.match(html,/aria-live="polite"/);
  assert.match(html,/aria-label="Lamina navigation"/);
  assert.match(html,/aria-label="Active league"/);
  assert.match(html,/<label for="themeSelect" class="sr-only">Choose visual theme<\/label>/);
  assert.match(css,/@media\(max-width:780px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});

test('workspace uses a single horizontal navigation and grouped sections',()=>{assert.doesNotMatch(html,/<aside|class="quick-dock"|data-view="ladder"|data-view="mvp"/);assert.match(html,/class="page-navigation"/);assert.match(js,/function renderTeamPage/);assert.match(js,/function renderSeasonPage/);assert.match(js,/Advanced filters: moves, abilities and base stats/);});

test('main navigation is centred and account lives outside My Team',()=>{assert.match(css,/\.nav-inner\{[^}]*justify-content:center/);assert.doesNotMatch(js,/\['account','Account & preferences'\]/);assert.match(html,/data-view="settings"/);assert.match(js,/function renderTrades/);assert.match(js,/team-roster-card/);});

 test('site admin navigation separates testing, registry, accounts, infrastructure and MVP setup',()=>{const nav=readFileSync(new URL('../public/js/services/lamina-admin-hub.js',import.meta.url),'utf8');for(const tab of ['parser-testing','parser-registry','accounts','infrastructure','mvp-setup'])assert.ok(nav.includes("['"+tab+"',"));assert.match(js,/navigation:window\.LaminaAdminHub\.navigation/);assert.match(js,/Previous versions and rollback/);assert.match(css,/\.admin-test-selects/);assert.match(js,/loadingFiles\|\|loadingArchive/);});

 test('parser testing is exclusive to Site Admin; league replay reprocessing is retained',()=>{assert.doesNotMatch(js,/renderReplayValidation|Replay Parser Lab|action:'validate-replay'/);assert.match(js,/function renderParserTestingHub/);assert.match(js,/function renderReplayReprocess/);});

