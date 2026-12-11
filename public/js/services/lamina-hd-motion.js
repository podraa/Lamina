/* Broadcast spotlight and selected scouting motion uses direct source links only. No media is
 * copied, proxied or hosted by Lamina. General redistribution permission
 * remains unresolved. Motion Off and reduced motion always take precedence. */
(function(){
'use strict';
const sources=Object.freeze({
 clefable:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/6/63/latest/20240103110904/Clefable_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Clefable_HOME.webm',width:634,height:490}),
 'lopunny-mega':Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/5/58/latest/20240103103920/Mega-Lopunny_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Mega-Lopunny_HOME.webm',width:599,height:696}),
 glimmora:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/3/3f/latest/20240103103946/Glimmora_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Glimmora_HOME.webm',width:596,height:677}),
 corviknight:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/b/b3/latest/20240103111528/Corviknight_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Corviknight_HOME.webm',width:989,height:841}),
 genesect:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/a/a8/latest/20240103105805/Genesect_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Genesect_HOME.webm',width:546,height:733}),
 sylveon:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/1/12/latest/20240103105800/Sylveon_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Sylveon_HOME.webm',width:384,height:579}),
 'kommo-o':Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/7/7b/latest/20240103110832/Kommo-o_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Kommo-o_HOME.webm',width:721,height:856}),
 'tornadus-therian':Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/1/1d/latest/20240103110105/Tornadus_t%C3%B3tem_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Tornadus_t%C3%B3tem_HOME.webm',width:916,height:738}),
 cinccino:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/f/f0/latest/20240103105525/Cinccino_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Cinccino_HOME.webm',width:620,height:491}),
 spidops:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/b/b3/latest/20240103110208/Spidops_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Spidops_HOME.webm',width:709,height:604}),
 arctozolt:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/a/ad/latest/20240103102803/Arctozolt_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Arctozolt_HOME.webm',width:661,height:951}),
 skeledirge:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/4/48/latest/20240103111115/Skeledirge_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Skeledirge_HOME.webm',width:713,height:462}),
 komala:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/a/a3/latest/20240103111136/Komala_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Komala_HOME.webm',width:527,height:442}),
 leavanny:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/c/c9/latest/20240103104345/Leavanny_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Leavanny_HOME.webm',width:595,height:1055}),
 landorus:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/f/fe/latest/20240103103904/Landorus_avatar_HOME.webm',source:'https://www.wikidex.net/wiki/Archivo:Landorus_avatar_HOME.webm',width:587,height:751}),
 arcanine:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/3/30/latest/20240302160059/Arcanine_EP.webm',source:'https://www.wikidex.net/wiki/Archivo:Arcanine_EP.webm',width:1517,height:2082}),
 slowking:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/1/1b/latest/20240120161555/Slowking_EP.webm',source:'https://www.wikidex.net/wiki/Archivo:Slowking_EP.webm',width:1362,height:2150}),
 zarude:Object.freeze({url:'https://images.wikidexcdn.net/mwuploads/wikidex/6/6f/latest/20250930131019/Zarude_EP.webm',source:'https://www.wikidex.net/wiki/Archivo:Zarude_EP.webm',width:1152,height:1212}),
 'garchomp-mega-z':Object.freeze({kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/champions/10309.webp',source:'https://pokeapi.co/api/v2/pokemon/10309/',width:512,height:512,bytes:4094996,frames:125}),
 'crabominable-mega':Object.freeze({kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/champions/10315.webp',source:'https://pokeapi.co/api/v2/pokemon/10315/',width:512,height:512,bytes:2410442,frames:60}),
 'dugtrio':Object.freeze({kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/scarlet-violet/51.webp',source:'https://pokeapi.co/api/v2/pokemon/51/',width:512,height:512,bytes:1467578,frames:60}),
 'weezing':Object.freeze({kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/scarlet-violet/110.webp',source:'https://pokeapi.co/api/v2/pokemon/110/',width:512,height:512,bytes:4424462,frames:240}),
 'slowbro':Object.freeze({kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/champions/80.webp',source:'https://pokeapi.co/api/v2/pokemon/80/',width:512,height:512,bytes:1530776,frames:60})
});
// Exact PokeAPI Champions files checked 2026-12-11: RIFF size, VP8X animation flag,
 // 512 x 512 canvas. 10301, 10312, 10317, 10318, 10319 returned 404.
 // Header verification is not a full decode or visual review. No media rehosting.
 const championsBytes=Object.freeze({"10278":847268,"10279":1476816,"10280":1631450,"10281":2384666,"10282":2276782,"10283":1893524,"10284":3071068,"10285":7845284,"10286":5338246,"10287":1711226,"10288":1428686,"10289":1078012,"10290":1339434,"10291":4525622,"10292":2464270,"10293":2768376,"10294":2547158,"10295":2152406,"10296":1232916,"10297":5157670,"10298":3045732,"10299":3735690,"10300":1517964,"10302":1667212,"10303":1463318,"10304":738126,"10305":883542,"10306":5290470,"10307":1614950,"10308":735002,"10309":4094996,"10310":3071014,"10311":4345912,"10313":4085486,"10314":2609284,"10315":2410442,"10316":1108204,"10320":2034000,"10321":18109054,"10322":5975278,"10323":5975278,"10324":5975278,"10325":1703698,"10326":2609284});
 function championsSourceFor(id){
  if(!Object.hasOwn(championsBytes,id))return null;
  return {kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/champions/'+id+'.webp',source:'https://pokeapi.co/api/v2/pokemon/'+id+'/',width:512,height:512,bytes:championsBytes[id]};
 }
// Exact Iron Paradox assets absent from Showdown ani index on 2026-12-11.
// PokeAPI RIFF length, VP8X animation bit and 512x512 canvas checked; full decode is not implied.
const svParadox=Object.freeze({"irontreads":[990,5493962],"ironbundle":[991,2944058],"ironhands":[992,8843186],"ironjugulis":[993,8554458],"ironmoth":[994,11859394],"ironthorns":[995,11740638],"ironvaliant":[1006,3291738],"ironleaves":[1010,7369506],"ironboulder":[1022,13861538],"ironcrown":[1023,11707302]});
function svParadoxSourceFor(file){
 if(!Object.hasOwn(svParadox,file))return null;
 const [id,bytes]=svParadox[file];
 return {kind:'webp',url:'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ix/scarlet-violet/'+id+'.webp',source:'https://pokeapi.co/api/v2/pokemon/'+id+'/',width:512,height:512,bytes};
}
function sourceFor(name){
 const id=String(name||'').trim().toLowerCase().replace(/\s+/g,'-');
 const key=id==='mega-lopunny'?'lopunny-mega':id==='landorus-incarnate'?'landorus':id==='mega-garchomp-z'?'garchomp-mega-z':id==='mega-crabominable'?'crabominable-mega':id;return Object.hasOwn(sources,key)?sources[key]:null;
}
function enabled(){return new URLSearchParams(window.location.search).get('hdmotion')!=='0'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;}
// Three visible slots maximum: two featured portraits in the current scene and
// one player card. A small native preload pool reuses media elements without
// proxying or copying third-party assets. Never preload the whole roster.
const active=new Map(),warmPool=new Map(),WARM_LIMIT=3;
function releaseMedia(media){if(!media)return;if(media.tagName==='VIDEO'||typeof media.naturalWidth!=='number'){media.pause?.();media.removeAttribute('src');media.load?.();}else media.removeAttribute('src');media.remove();}
function clearWarm(){for(const entry of warmPool.values()){clearTimeout(entry.timer);releaseMedia(entry.media);}warmPool.clear();}
function createMedia(source){
 if(source.kind==='webp'){const image=document.createElement('img');image.className='lm-hd-webp';image.alt='';image.decoding='async';if(source.url.startsWith('https://raw.githubusercontent.com/'))image.crossOrigin='anonymous';return image;}
 const video=document.createElement('video');
 if(!video.canPlayType('video/webm; codecs="vp9"'))return null;
 video.className='lm-hd-video';video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='auto';video.disablePictureInPicture=true;return video;
}
function warm(names,{motion=true,recording=false}={}){
 if(!motion||!enabled()||document.hidden||window.navigator?.connection?.saveData||new URLSearchParams(window.location.search).get('hdwarm')==='0')return 0;
 // Animated WebP decoders cannot be paused, even for off-screen warmup.
 // While recording, retain at most one paused video preload and never start
 // a hidden animated image. Preparation can still prewarm both intro aces.
 const requested=[...new Set((names||[]).map(sourceFor).filter(Boolean).filter(source=>!recording||source.kind!=='webp').filter(source=>![...active.values()].some(a=>a.source===source)))].slice(0,recording?1:WARM_LIMIT);
 const wanted=new Set(requested.map(s=>s.url));
 for(const [url,entry] of warmPool){if(!wanted.has(url)){warmPool.delete(url);clearTimeout(entry.timer);releaseMedia(entry.media);}}
 let count=0;
 for(const source of requested){
  if(warmPool.has(source.url))continue;
  if(warmPool.size>=WARM_LIMIT)break;
  const media=createMedia(source);if(!media)continue;
  const entry={media,timer:0};warmPool.set(source.url,entry);
  const drop=()=>{if(warmPool.get(source.url)!==entry)return;warmPool.delete(source.url);clearTimeout(entry.timer);releaseMedia(media);};
  media.addEventListener('error',drop);entry.timer=setTimeout(drop,45000);media.src=source.url;count++;
 }
 return count;
}
function takeMedia(source){const entry=warmPool.get(source.url);if(!entry)return {media:createMedia(source),warmed:false};warmPool.delete(source.url);clearTimeout(entry.timer);return {media:entry.media,warmed:true};}
function stopSlot(slot){
 const a=active.get(slot);if(!a)return;active.delete(slot);clearTimeout(a.timer);a.observer?.disconnect();a.mediaQuery?.removeEventListener?.('change',a.change);document.removeEventListener('visibilitychange',a.visibility);
 a.node.classList.remove('lm-hd-playing');a.node.dataset.hdMotion='still';releaseMedia(a.media);
}
function stop(slot){if(slot){stopSlot(slot);return;}for(const k of [...active.keys()])stopSlot(k);clearWarm();}
function stopScene(){for(const k of [...active.keys()])if(k!=='spotlight')stopSlot(k);}
function recordingReady(){for(const [url,entry] of [...warmPool])if(entry.media.className==='lm-hd-webp'){warmPool.delete(url);clearTimeout(entry.timer);releaseMedia(entry.media);}}
function attach(node,name,{motion=true,slot='spotlight'}={}){
 const scout=slot==='scout-0'||slot==='scout-1',story=slot==='story-0'||slot==='story-1',highlight=slot==='highlight-0'||slot==='highlight-1';
 if(!node||(slot!=='spotlight'&&!scout&&!story&&!highlight))return false;
 const selector=scout?'.bd-desk .bd-scout-art':story?'.bd-desk .bs-slide [data-story-motion]':highlight?'.bd-desk .lg-motion-ace':'.bd-desk .bd-spotlight-dialog .bd-spot-art';
 if(!node.closest(selector))return false;
 // Scene slots are mutually exclusive: at most two scene portraits plus a card.
 if(slot!=='spotlight'){const family=slot.split('-')[0];for(const k of [...active.keys()])if(k!=='spotlight'&&!k.startsWith(family+'-'))stopSlot(k);}
 const source=sourceFor(name),prior=active.get(slot);
 if(prior?.node===node&&prior.source===source&&motion&&enabled())return true;
 stopSlot(slot);node.dataset.hdMotion='still';
 if(!motion||!enabled()){node.dataset.hdMotion='disabled';return false;}
 if(!node.querySelector('img')){node.dataset.hdMotion='no-still';return false;}
 if(!source){node.dataset.hdMotion='unsupported';return false;}
 const {media,warmed}=takeMedia(source);if(!media){node.dataset.hdMotion='unsupported-codec';return false;}
 const webp=source.kind==='webp';media.setAttribute('aria-hidden','true');media.setAttribute('tabindex','-1');
 const a={node,source,media,timer:0,observer:null,mediaQuery:window.matchMedia?.('(prefers-reduced-motion: reduce)')};active.set(slot,a);node.classList.add('lm-hd-portrait');node.dataset.hdMotion='loading';
 const current=()=>active.get(slot)===a;
 const fail=(reason='playback')=>{if(current()){stopSlot(slot);node.dataset.hdMotion='unavailable';node.dataset.hdMotionReason=typeof reason==='string'?reason:'media-error';}};
 const playing=()=>{if(!current()||document.hidden)return;const w=webp?media.naturalWidth:media.videoWidth,h=webp?media.naturalHeight:media.videoHeight;if(w!==source.width||h!==source.height||Math.max(w,h)<512){fail('dimensions');return;}clearTimeout(a.timer);delete node.dataset.hdMotionReason;node.classList.add('lm-hd-playing');node.dataset.hdMotion='playing';};
 function start(reuse=false){
  if(!current()||document.hidden)return;clearTimeout(a.timer);node.dataset.hdMotion='loading';
  a.timer=setTimeout(()=>fail('timeout'),webp?12000:8000);
  if(!reuse)media.src=source.url;
  if(webp){if(reuse&&media.complete&&media.naturalWidth)playing();}else media.play().catch(fail);
 }
 media.addEventListener('error',()=>{if(!document.hidden)fail('media-error');});media.addEventListener(webp?'load':'playing',playing);
 a.change=()=>{if(a.mediaQuery?.matches){stopSlot(slot);clearWarm();}};a.mediaQuery?.addEventListener?.('change',a.change);
 a.visibility=()=>{if(!current())return;if(document.hidden){clearTimeout(a.timer);if(webp){node.classList.remove('lm-hd-playing');node.dataset.hdMotion='still';media.removeAttribute('src');}else media.pause();}else start(!webp);};document.addEventListener('visibilitychange',a.visibility);
 a.observer=new MutationObserver(()=>{if(current()&&!node.isConnected)stopSlot(slot);});a.observer.observe(document.body,{childList:true,subtree:true});
 node.append(media);start(warmed);return true;
}
window.LaminaHdMotion={sourceFor,championsSourceFor,svParadoxSourceFor,enabled,attach,stop,stopScene,warm,clearWarm,recordingReady};
})();
