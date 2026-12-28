import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('Approved abstract banner atlas is shared, cropped and drawn for all four reward IDs',async()=>{
 const source=await readFile(new URL('../public/js/services/lamina-victor-rewards.js',import.meta.url),'utf8');
 const asset=await readFile(new URL('../public/images/victor/banner-atlas-v1.webp',import.meta.url));
 assert.equal(asset.toString('ascii',0,4),'RIFF');assert.equal(asset.toString('ascii',8,12),'WEBP');
 const images=[];
 class Image {
  constructor(){this.listeners=[];this.complete=false;images.push(this);}
  addEventListener(type,fn){assert.equal(type,'load');this.listeners.push(fn);}
  load(){this.naturalWidth=1120;this.naturalHeight=1120;this.complete=true;this.listeners.splice(0).forEach(fn=>fn());}
 }
 const box={Image};runInNewContext(source,box);
 const mod=box.LaminaVictorRewards;
 const make=()=>{const calls=[],ctx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},drawImage(...args){calls.push(args);}};return {calls,width:840,height:240,getContext:()=>ctx};};
 const canvases=mod.KEYS.map(key=>{const c=make();mod.paintRewardBanner(c,key);assert.equal(c.calls.length,0);return c;});
 assert.equal(images.length,1);assert.equal(images[0].src,'/images/victor/banner-atlas-v1.webp');
 images[0].load();
 canvases.forEach((c,i)=>{
  assert.equal(c.calls.length,1);
  const [img,x,y,sw,sh,dx,dy,dw,dh]=c.calls[0];
  assert.equal(img,images[0]);assert.ok(y>=i*280 && y+sh<=(i+1)*280);assert.ok(x>=0 && x+sw<=1120);
  assert.equal(sw/sh,840/240);assert.deepEqual([dx,dy,dw,dh],[0,0,840,240]);
  assert.equal(mod.bannerKey('victor-banner-'+mod.KEYS[i]),mod.KEYS[i]);
 });
 const later=make();mod.paintRewardBanner(later,'ideals');assert.equal(later.calls.length,1);assert.equal(images.length,1);
 const invalid=make();mod.paintRewardBanner(invalid,'toString');assert.equal(invalid.calls.length,0);
});
