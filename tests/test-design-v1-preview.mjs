import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const context=vm.createContext({window:{},document:{currentScript:{dataset:{paletteOnly:'true'}}}});
vm.runInContext(read('public/js/sbl-themes.js'),context);
const T=context.window.SBLTheme;
test('Design V1 foreground, control and surface roles pass across every preset',()=>{
 for(const theme of T.list()){
  const p=T.designPalette(theme),r=p.roles;
  for(const name of ['text','text-2','text-3','accent-text','positive','negative','warning'])for(const bg of ['bg','surface','surface-muted','surface-hover','surface-selected','accent-soft'])assert.ok(p.contrast(r[name],r[bg])>=4.5,theme.id+' '+name+' on '+bg);
  for(const bg of ['bg','surface','surface-muted'])assert.ok(p.contrast(r['line-strong'],r[bg])>=3,theme.id+' control border on '+bg);
  assert.ok(p.contrast(r['accent'],r['accent-fg'])>=4.5,theme.id+' primary');
  const ratio=p.contrast(r.surface,r.bg);assert.ok(ratio>=1.04&&ratio<=1.35,theme.id+' surface ratio '+ratio);
  for(const color of ['#ee8130','#6390f0','#7ac74c','#735797','#b7b7ce','#6f35fc']){const b=p.typeBadge(color);assert.ok(p.contrast(b.fill,b.text)>=4.5,theme.id+' type badge');}
 }
});
test('Design V1 preview stays scoped to an authorized admin view and contains no decorative gradients',()=>{
 const js=read('public/js/services/lamina-design-preview.js'),css=read('public/css/pages/lamina-design-preview.css'),workspace=read('public/js/pages/lamina-workspace.js');
 assert.match(workspace,/tab==='design-preview'&&canSiteAdmin\(\)/);
 assert.match(js,/if\(!allowed\(\)\)return/);
 assert.doesNotMatch(js,/\bfetch\(|localStorage|sessionStorage/);
 assert.doesNotMatch(css,/gradient\(/);
 for(const id of ['emerald','cobalt','navy','rose','ivory','snowfall'])assert.ok(js.includes("'"+id+"'"));
 assert.match(css,/\.dv-sprite img\{[^}]*background:none/);
 assert.match(workspace,/window\.SBLTheme\.workspacePalette\(palette\)/);
});
