import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
test('analysis desk controls and four panels resolve',()=>{
 const html=readFileSync('public/analysis-desk.html','utf8');
 const js=readFileSync('public/js/services/lamina-analysis-desk.js','utf8');
 new Script(js);
 for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);
 for(const tab of ['overview','turn','team','notes']){assert.ok(html.includes('data-tab="'+tab+'"'));assert.ok(html.includes('data-panel="'+tab+'"'));}
 assert.match(js,/e.source!==\$\('replay'\).contentWindow/);
});
