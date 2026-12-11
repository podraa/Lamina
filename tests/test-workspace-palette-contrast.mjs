import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const context=vm.createContext({window:{},document:{currentScript:{dataset:{paletteOnly:'true'}}}});
vm.runInContext(read('public/js/sbl-themes.js'),context);
const T=context.window.SBLTheme;
const rgb=h=>h.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
const lum=h=>rgb(h).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
test('all selectable workspace theme presets preserve surfaces and meet normal text contrast',()=>{
 const themes=T.list();assert.ok(themes.length>40);
 for(const t of themes){
  const {roles:r}=T.workspacePalette(t);
  assert.equal(r.bg,t.bg,t.id);assert.equal(r.surface,t.panel,t.id);assert.equal(r['surface-2'],t.panelAlt,t.id);
  for(const key of ['ink','muted','accent','accent-2'])for(const bg of ['bg','surface','surface-2'])assert.ok(ratio(r[key],r[bg])>=4.5,t.id+' '+key+' against '+bg+' '+ratio(r[key],r[bg]));
  assert.ok(ratio(r.accent,r['accent-ink'])>=4.5,t.id+' filled control');
  for(const key of ['green','amber','red'])for(const bg of ['bg','surface','surface-2',key+'-soft'])assert.ok(ratio(r[key],r[bg])>=4.5,t.id+' '+key+' against '+bg);
  for(const bg of ['surface','surface-2'])assert.ok(ratio(r['control-line'],r[bg])>=3,t.id+' control border');
 }
});
test('ordinary workspace has no decorative radial gradients and uses theme-aware status colors',()=>{
 const css=['lamina-workspace','lamina-presentation','lamina-layout','lamina-prep-pilot','lamina-stats-readable','lamina-mobile'].map(n=>read('public/css/pages/'+n+'.css')).join('\n');
 assert.doesNotMatch(css,/radial-gradient\(/);
 assert.match(css,/\.analytics-speed-cell\[data-outcome=you\]\{background:var\(--green-soft\)/);
 assert.match(css,/\.analytics-speed-cell\[data-outcome=opp\]\{background:var\(--red-soft\)/);
 assert.match(read('public/js/pages/lamina-workspace.js'),/window\.SBLTheme\.workspacePalette\(palette\)/);
});
