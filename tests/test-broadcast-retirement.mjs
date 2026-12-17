import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('retired Broadcast Desk is not loaded or dispatched in the workspace',()=>{
 const html=read('public/lamina-workspace.html'),js=read('public/js/pages/lamina-workspace.js'),worker=read('worker/index.mjs');
 assert.doesNotMatch(html,/\/js\/broadcast\/|lamina-(?:broadcast-desk|broadcast-sync|broadcast-slides|broadcast-motion|thumbnail|grid)\.(?:js|css)/);
 assert.doesNotMatch(js,/renderBroadcastDesk\(|LaminaBroadcastDesk\.render\(/);
 assert.doesNotMatch(worker,/import\('\.\/lamina-broadcast-(?:desk|state)\.mjs'\)/);
 const retired=worker.slice(worker.indexOf("if(url.pathname.startsWith('/api/pilot/admin/broadcast-desk/'))"),worker.indexOf('// Admin role recognition'));
 assert.match(retired,/status:410/);
 assert.match(html,/lamina-presentation\.css/);
 assert.match(html,/lamina-presentation-form-ids\.js/);
 assert.match(html,/lamina-visible-sprites\.js/);
 assert.match(read('public/analysis-desk.html'),/lamina-analysis-desk\.js/);
});
