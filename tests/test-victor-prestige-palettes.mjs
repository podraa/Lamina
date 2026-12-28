import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../public/js/services/lamina-victor-rewards.js';

const {PATHS,REWARDS,themePalette,workspaceRewardPalette}=globalThis.LaminaVictorRewards;
const luminance=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);

test('Earned editions use cohesive, accessible material palettes and stable reward IDs',()=>{
 for(const key of PATHS){
  const p=workspaceRewardPalette(key);
  assert.equal(themePalette('victor-theme-'+key).name,REWARDS[key].theme);
  assert.deepEqual([p.bg,p.panel,p.text,p.accent],REWARDS[key].palette);
  for(const surface of [p.bg,p.panel,p.panelAlt]){
   for(const text of [p.text,p.textDim,p.accent])assert.ok(contrast(text,surface)>=4.5,key+' '+text+' on '+surface);
  }
  assert.ok(contrast(p.accent,p.accentText)>=4.5,key+' button contrast');
 }
 assert.equal(themePalette('victor-theme-mastery'),null);
 assert.equal(workspaceRewardPalette('missing'),null);
 assert.equal(workspaceRewardPalette('ideals').accent,'#8ebfff');
});
test('The three edition styles use the approved abstract artwork, with no stripes or illustrated bolts',async()=>{
 const css=await readFile(new URL('../public/css/pages/lamina-victor-editions.css',import.meta.url),'utf8');
 for(const [key,pos] of [['truth','0%'],['ideals','33.3333%'],['corruption','66.6667%']]){
  assert.ok(css.includes('[data-victor-edition="'+key+'"]'));
  assert.ok(css.includes('[data-victor-admin-preview="'+key+'"]'));
  assert.ok(css.includes('[data-victor-swatch="'+key+'"]'));
  const block=css.match(new RegExp('\\[data-victor-swatch="'+key+'"\\]\\{([^}]+)\\}'))?.[1];
  assert.ok(block?.includes('--ve-art-pos:'+pos),key+' atlas row');
  assert.ok(block?.includes('--ve-metal:'+workspaceRewardPalette(key).accent),key+' theme accent');
 }
 assert.match(css,/url\("\/images\/victor\/banner-atlas-v1\.webp"\)/);
 assert.doesNotMatch(css,/repeating-linear-gradient|#f4ff00|#f4f43b|clip-path:/i);
});
