(()=>{'use strict';
const $=id=>document.getElementById(id);
let generation=0;
async function loadReplay(value){
 const u=new URL(value.trim());if(u.origin!=='https://replay.pokemonshowdown.com'||u.username||u.password||!/^\/[a-z0-9-]+\/?$/i.test(u.pathname))throw Error('Enter a valid Showdown replay link.');
 const id=u.pathname.replace(/^\/|\/$/g,'');
 const response=await fetch('/api/pilot/analysis-replay',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Replay unavailable.');
 if(typeof data.log!=='string')throw Error('Replay log missing.');
 // Escape all closing tags before placing protocol text in an isolated document.
 const log=data.log.replace(/\//g,'\\/');
 $('replay').srcdoc='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>body{margin:0;background:#eef2f6}.wrapper{position:relative;margin:0 auto;max-width:100%;overflow:hidden}.battle-log{display:none!important}.replay-controls,.replay-controls-2{position:relative!important;left:auto!important;top:auto!important;width:auto!important;max-width:100%;clear:both}.battle{max-width:100%}</style><div class="wrapper replay-wrapper"><div class="battle"></div><div class="battle-log"></div><div class="replay-controls"></div><div class="replay-controls-2"></div></div><script type="text/plain" class="battle-log-data">'+log+'</script><script src="https://play.pokemonshowdown.com/js/replay-embed.js"></script>';
 $('empty').hidden=true;
}
$('load').addEventListener('submit',async e=>{e.preventDefault();const current=++generation;const button=e.currentTarget.querySelector('button');button.disabled=true;$('status').textContent='Loading replay…';try{await loadReplay($('url').value);if(current===generation)$('status').textContent='Replay data loaded. Wait for the battle player to initialise.';}catch(e){if(current===generation)$('status').textContent=e.message;}finally{button.disabled=false;}});
function show(){ $('kind').textContent=$('type').value.toUpperCase();$('headline').textContent=$('titleInput').value||$('type').value;$('detail').textContent=$('detailInput').value;$('match').textContent=$('matchInput').value||'Replay analysis';$('caption').textContent=$('captionInput').value||'Lamina match breakdown';const id=$('pokemon').value.trim().toLowerCase();$('sprite').hidden=!/^[a-z0-9-]+$/.test(id);if(!$('sprite').hidden)$('sprite').src='https://play.pokemonshowdown.com/sprites/gen5/'+id+'.png';}
$('sprite').addEventListener('error',()=>{$('sprite').hidden=true;});
function clear(){ $('kind').textContent='MATCH ANALYSIS';$('headline').textContent='The tactical breakdown';$('detail').textContent='';$('sprite').hidden=true;$('caption').textContent='Lamina match breakdown';}
$('show').onclick=show;$('clear').onclick=clear;const toggle=()=>{$('controls').hidden=!$('controls').hidden;$('restore').hidden=!$('controls').hidden;};$('restore').onclick=toggle;$('hide').onclick=toggle;$('fullscreen').onclick=()=>{$('stage').requestFullscreen().catch(()=>{$('status').textContent='Fullscreen unavailable in this browser.';});};
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key.toLowerCase()==='h')toggle();if(e.key.toLowerCase()==='g')show();if(e.key.toLowerCase()==='c')clear();});
})();