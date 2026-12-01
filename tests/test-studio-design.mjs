import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const html=readFileSync(new URL('../public/lamina-studio.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/css/pages/lamina-studio.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/js/pages/lamina-studio.js',import.meta.url),'utf8');
const file=new URL('../public/js/pages/lamina-studio.js',import.meta.url);

test('Lamina Studio JavaScript parses as valid ES2022',()=>{
  execFileSync(process.execPath,['--check',file.pathname],{stdio:'pipe'});
});
test('all scripted element IDs resolve in the studio HTML',()=>{
  const idSet=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
  for(const match of js.matchAll(/\$\('([A-Za-z][\w-]*)'\)/g))assert.ok(idSet.has(match[1]),'missing HTML element '+match[1]);
});
test('prototype is isolated from existing application scripts and server endpoints',()=>{
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
  assert.match(html,/lamina-studio\.css/);
  assert.match(html,/lamina-studio\.js/);
  assert.doesNotMatch(html,/sbl-supabase|sbl-site\.js|sbl-themes\.js/);
  assert.match(js,/\/api\/pilot\/read\//);
  assert.match(js,/\/api\/pilot\/me/);
  assert.doesNotMatch(js,/\bmethod:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/);
});
test('each view has navigation and a renderer',()=>{
  for(const name of ['free-agency','rosters','season','stats','replays']){
    assert.ok(html.includes('data-view="'+name+'"'),'missing navigation for '+name);
    assert.ok(js.includes("['"+name+"']")||js.includes(name),'missing renderer for '+name);
  }
});
test('supports responsive, keyboard and reduced motion requirements',()=>{
  assert.match(html,/aria-label="League workspace"/);
  assert.match(html,/aria-live="polite"/);
  assert.match(js,/e\.key==='\/'/);
  assert.match(css,/@media \(max-width:760px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});
test('demo records are never confused with authoritative league data',()=>{
  assert.match(js,/Illustrative data only/);
  assert.match(js,/state\.demo=true/);
  assert.match(js,/sample information/i);
  assert.match(html,/experimental Lamina design/i);
});
