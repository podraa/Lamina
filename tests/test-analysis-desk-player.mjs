import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {replayId} from '../worker/lamina-replay-import.mjs';
test('analysis replay uses official player and retains private replay IDs',()=>{
 const js=readFileSync('public/js/services/lamina-analysis-desk.js','utf8');
 new Script(js);
 assert.match(js,/replay-embed\.js/);
 assert.match(js,/srcdoc/);
 assert.doesNotMatch(js,/\+['"]\/embed/);
 const id='gen9draft-123456-'+ 'a'.repeat(31)+'pw';
 assert.equal(replayId(id),id);
 assert.equal(replayId('https://example.com/'+id),null);
 const html=readFileSync('public/analysis-desk.html','utf8');
 assert.match(html,/sandbox="allow-scripts/);
 assert.doesNotMatch(html,/allow-same-origin/);
});
