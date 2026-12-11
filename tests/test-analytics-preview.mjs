import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import preview from '../preview/analytics-worker.mjs';
const config=JSON.parse(readFileSync(new URL('../wrangler.analytics-preview.jsonc',import.meta.url),'utf8'));
const host='https://preview.example.test',league='11111111-1111-4111-8111-111111111111';
const request=(path,method='GET')=>preview.fetch(new Request(host+path,{method}),{ASSETS:{fetch:async()=>new Response('<div class="app-shell">Demo</div>')}});
test('preview cannot bind production data, production routes, cron or services',()=>{
 assert.equal(config.name,'lamina-analytics-preview');assert.equal(config.assets.run_worker_first,true);
 for(const name of ['d1_databases','routes','triggers','services','kv_namespaces','r2_buckets','vars'])assert.equal(config[name],undefined);
});
test('actual preview fixture data is read-only and scoped',async()=>{
 const me=await (await request('/api/pilot/me')).json();assert.equal(me.accountId,'preview-demo-only');
 const stats=await (await request('/api/pilot/replay-facts/'+league+'?detail=1')).json();
 assert.equal(stats.source,'synthetic-preview');assert.equal(stats.detail.games.length,4);assert.equal(stats.scoutingGames.length,4);
 const rosters=await (await request('/api/pilot/read/rosters/'+league)).json();
 assert.equal(rosters.teams.length,2);
 assert.equal((await request('/api/pilot/replay-facts/real-league')).status,404);
 for(const method of ['POST','PUT','DELETE'])assert.equal((await request('/api/pilot/personal/notes/'+league,method)).status,405);
 assert.equal((await request('/api/pilot/admin/site')).status,404);
 assert.match(await (await request('/lamina-workspace.html')).text(),/DEVELOPMENT PREVIEW/);
});
