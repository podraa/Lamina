import test from 'node:test';
import assert from 'node:assert/strict';
import {handleIdleSprite} from '../worker/lamina-idle-sprite.mjs';
const request=(path,method='GET')=>new Request('https://laminaapp.org'+path,{method});
test('idle gateway relays GIF bytes only from fixed upstream',async()=>{
 const bytes=new Uint8Array([71,73,70,56,57,97,0,0]);
 const response=await handleIdleSprite(request('/api/sprites/idle/lopunny-mega.gif'),async(url,options)=>{
  assert.equal(url,'https://play.pokemonshowdown.com/sprites/ani/lopunny-mega.gif');assert.equal(options.redirect,'error');assert.equal(options.headers.Accept,'image/gif');return new Response(bytes);
 });
 assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/gif');assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
});
test('gateway rejects arbitrary paths, methods, queries, non-GIF and oversized upstream content',async()=>{
 const noFetch=()=>{throw Error('unexpected upstream');};
 for(const path of ['/api/sprites/idle/http%3A%2F%2Fexample.com.gif','/api/sprites/idle/foo.png','/api/sprites/idle/foo.gif?url=evil'])assert.equal((await handleIdleSprite(request(path),noFetch)).status,404);
 assert.equal((await handleIdleSprite(request('/api/sprites/idle/foo.gif','POST'),noFetch)).status,405);
 assert.equal((await handleIdleSprite(request('/api/sprites/idle/foo.gif'),async()=>new Response('<html>not a GIF</html>'))).status,502);
 assert.equal((await handleIdleSprite(request('/api/sprites/idle/foo.gif'),async()=>new Response(new Uint8Array(4*1024*1024+1)))).status,502);
 assert.equal((await handleIdleSprite(request('/api/sprites/idle/foo.gif'),async()=>new Response(null,{status:404}))).status,404);
});
