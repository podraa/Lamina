/* Broadcast spotlight motion uses direct source links only. No media is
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
function sourceFor(name){
 const id=String(name||'').trim().toLowerCase().replace(/\s+/g,'-');
 const key=id==='mega-lopunny'?'lopunny-mega':id==='landorus-incarnate'?'landorus':id==='mega-garchomp-z'?'garchomp-mega-z':id==='mega-crabominable'?'crabominable-mega':id;return Object.hasOwn(sources,key)?sources[key]:null;
}
function enabled(){return new URLSearchParams(window.location.search).get('hdmotion')!=='0'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;}
let active=null;
function stop(){
 if(!active)return;const a=active;active=null;clearTimeout(a.timer);a.observer?.disconnect();a.mediaQuery?.removeEventListener?.('change',a.change);document.removeEventListener('visibilitychange',a.visibility);
 a.node.classList.remove('lm-hd-playing');a.node.dataset.hdMotion='still';if(a.image){a.image.removeAttribute('src');a.image.remove();}else{a.video.pause();a.video.removeAttribute('src');a.video.load();a.video.remove();}
}
// PokéAPI's Switch-era WebP animations use the same portrait box and native
// browser decoding. No JS frame decoding, preload of adjacent animations,
// rehosting, or additional simultaneously active animated portraits.
function attachWebp(node,source){
 const image=document.createElement('img');image.className='lm-hd-webp';image.alt='';image.decoding='async';image.setAttribute('aria-hidden','true');image.setAttribute('tabindex','-1');
 const a={node,image,timer:0,observer:null,mediaQuery:window.matchMedia?.('(prefers-reduced-motion: reduce)')};active=a;node.classList.add('lm-hd-portrait');node.dataset.hdMotion='loading';
 const current=()=>active===a;
 const fail=reason=>{if(current()){stop();node.dataset.hdMotion='unavailable';node.dataset.hdMotionReason=reason;}};
 const start=()=>{if(!current()||document.hidden)return;clearTimeout(a.timer);node.dataset.hdMotion='loading';a.timer=setTimeout(()=>fail('timeout'),12000);image.src=source.url;};
 image.addEventListener('load',()=>{if(!current()||document.hidden)return;if(image.naturalWidth!==source.width||image.naturalHeight!==source.height){fail('dimensions');return;}clearTimeout(a.timer);delete node.dataset.hdMotionReason;node.classList.add('lm-hd-playing');node.dataset.hdMotion='playing';});
 image.addEventListener('error',()=>{if(!document.hidden)fail('media-error');});
 a.change=()=>{if(a.mediaQuery?.matches)stop();};a.mediaQuery?.addEventListener?.('change',a.change);
 a.visibility=()=>{if(!current())return;if(document.hidden){clearTimeout(a.timer);node.classList.remove('lm-hd-playing');node.dataset.hdMotion='still';image.removeAttribute('src');}else start();};document.addEventListener('visibilitychange',a.visibility);
 a.observer=new MutationObserver(()=>{if(current()&&!node.isConnected)stop();});a.observer.observe(document.body,{childList:true,subtree:true});
 node.append(image);start();return true;
}
function attach(node,name,{motion=true}={}){
 // This service belongs exclusively to Broadcast Hub spotlight portraits.
 if(!node?.closest('.bd-desk .bd-spotlight-dialog .bd-spot-art'))return false;
 stop();node.dataset.hdMotion='still';if(!motion||!enabled()){node.dataset.hdMotion='disabled';return false;}
 if(!node.querySelector('img')){node.dataset.hdMotion='no-still';return false;}
 const source=sourceFor(name);if(!source){node.dataset.hdMotion='unsupported';return false;}
 if(source.kind==='webp')return attachWebp(node,source);
 const video=document.createElement('video');
 if(!video.canPlayType('video/webm; codecs="vp9"')){node.dataset.hdMotion='unsupported-codec';return false;}
 video.className='lm-hd-video';video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='auto';video.disablePictureInPicture=true;video.setAttribute('aria-hidden','true');video.setAttribute('tabindex','-1');
 const a={node,video,timer:0,observer:null,mediaQuery:window.matchMedia?.('(prefers-reduced-motion: reduce)')};active=a;node.classList.add('lm-hd-portrait');node.dataset.hdMotion='loading';
 const current=()=>active===a;
 const fail=(reason='playback')=>{if(current()){stop();node.dataset.hdMotion='unavailable';node.dataset.hdMotionReason=typeof reason==='string'?reason:'media-error';}};
 const playing=()=>{if(!current())return;if(video.videoWidth!==source.width||video.videoHeight!==source.height||Math.max(video.videoWidth,video.videoHeight)<512){fail('dimensions');return;}clearTimeout(a.timer);delete node.dataset.hdMotionReason;node.classList.add('lm-hd-playing');node.dataset.hdMotion='playing';};
 video.addEventListener('error',fail);video.addEventListener('playing',playing);
 a.change=()=>{if(a.mediaQuery?.matches)stop();};a.mediaQuery?.addEventListener?.('change',a.change);
 a.visibility=()=>{if(!current())return;if(document.hidden){video.pause();}else video.play().catch(fail);};document.addEventListener('visibilitychange',a.visibility);
 // One decoder only. Release its source when the portrait is detached,
 // including navigation away from Broadcast Hub.
 a.observer=new MutationObserver(()=>{if(current()&&!node.isConnected)stop();});a.observer.observe(document.body,{childList:true,subtree:true});
 node.append(video);a.timer=setTimeout(()=>fail('timeout'),8000);video.src=source.url;video.play().catch(fail);return true;
}
window.LaminaHdMotion={sourceFor,enabled,attach,stop};
})();
