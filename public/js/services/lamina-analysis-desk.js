(()=>{'use strict';
const $=id=>document.getElementById(id);
let generation=0,frames=[],selected=0,players={},rosters={},channel='';
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
function parse(log){
 players={};rosters={};frames=[{turn:0,events:[],active:{}}];let f=frames[0],active={},tier='';
 for(const line of log.split('\n')){const [,cmd,a,b,c]=line.split('|');if(cmd==='player'&&b)players[a]=b;if(cmd==='tier')tier=a;if(cmd==='poke'&&b){(rosters[a]??=[]).push(b.split(',')[0]);}
 if(cmd==='turn'&&Number.isInteger(Number(a))){f={turn:Number(a),events:[],active:JSON.parse(JSON.stringify(active))};frames.push(f);}
 const slot=a?.match(/^p[12][a-z]:/)?.[0];
 if((cmd==='switch'||cmd==='drag'||cmd==='replace')&&slot&&b){active[slot]={name:b.split(',')[0],hp:c?.split(' ')[0]||''};f.events.push(b.split(',')[0]+' entered');}
 if((cmd==='-damage'||cmd==='-heal'||cmd==='-sethp')&&slot&&active[slot]&&b){active[slot].hp=b.split(' ')[0];f.events.push(a+' · '+(cmd==='-heal'?'recovered to ':'HP ')+b);}
 if(cmd==='move')f.events.push((active[slot]?.name||a)+' used '+b);
 if(cmd==='faint'){if(active[slot])active[slot].hp='0';f.events.push((active[slot]?.name||a)+' fainted');}
 f.active=JSON.parse(JSON.stringify(active));
 }
 $('match').textContent=Object.values(players).join(' vs ')||'Replay analysis';$('format').textContent=tier||'MATCH BREAKDOWN';$('summary').textContent=Object.values(players).join(' vs ')+' · '+frames.at(-1).turn+' turns';
 $('teams').replaceChildren(...Object.entries(rosters).map(([side,mons])=>{const box=node('div');box.append(node('h3',players[side]||side),...mons.map(m=>node('p',m)));return box;}));render(0);
}
function render(turn){
 const index=frames.findIndex(f=>f.turn===turn);if(index<0)return;selected=index;const f=frames[selected];if(!f)return;
 $('turnCount').textContent=f.turn+' / '+frames.at(-1).turn;$('seekReplay').max=frames.at(-1).turn;$('seekReplay').value=f.turn;$('playbackTurn').textContent='Turn '+f.turn+' / '+frames.at(-1).turn;
 $('lastAction').textContent=f.events.at(-1)||'No recorded action';
 $('turnEvents').replaceChildren(...f.events.map(e=>node('p',e)));
 $('activeMons').replaceChildren(...Object.values(f.active).map(m=>{const card=node('div',undefined,'mon-card'),img=node('img'),body=node('div');img.alt='';img.src='https://play.pokemonshowdown.com/sprites/gen5/'+m.name.toLowerCase().replace(/[^a-z0-9-]/g,'')+'.png';img.onerror=()=>img.hidden=true;body.append(node('strong',m.name),node('p',m.hp));const match=m.hp.match(/^(\d+)\/(\d+)$/);if(match&&Number(match[2])>0){const track=node('div',undefined,'hp-track'),bar=node('i');bar.style.width=Math.min(100,100*Number(match[1])/Number(match[2]))+'%';track.append(bar);body.append(track);}card.append(img,body);return card;}));
 $('timeline').replaceChildren(...frames.slice(Math.max(0,selected-3),Math.max(7,selected+4)).map(x=>{const b=node('button','T'+x.turn);b.setAttribute('aria-current',String(x===f));b.onclick=()=>{$('replay').contentWindow.postMessage({channel,seek:x.turn},'*');};return b;}));
 $('keyEvents').replaceChildren(...f.events.filter(e=>/fainted|used|entered/.test(e)).slice(-3).map(e=>node('span',e,'event-chip')));
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!==b.dataset.tab);});
addEventListener('message',e=>{if(e.source!==$('replay').contentWindow||e.data?.channel!==channel||!Number.isInteger(e.data.turn))return;render(e.data.turn);});

for(const [id,action] of [['playReplay','play'],['pauseReplay','pause'],['resetReplay','reset']])$(id).onclick=()=>{if(channel)$('replay').contentWindow.postMessage({channel,action},'*');};
$('seekReplay').onchange=()=>{if(channel)$('replay').contentWindow.postMessage({channel,seek:Number($('seekReplay').value)},'*');};
async function loadReplay(value){
 const u=new URL(value.trim());if(u.origin!=='https://replay.pokemonshowdown.com'||u.username||u.password||!/^\/[a-z0-9-]+\/?$/i.test(u.pathname))throw Error('Enter a valid Showdown replay link.');
 const id=u.pathname.replace(/^\/|\/$/g,'');
 const response=await fetch('/api/pilot/analysis-replay',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Replay unavailable.');
 if(typeof data.log!=='string')throw Error('Replay log missing.');
 // Escape all closing tags before placing protocol text in an isolated document.
 parse(data.log);channel=crypto.randomUUID();
 const log=data.log.replace(/\//g,'\\/');
 $('replay').srcdoc='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#101725!important}.wrapper{position:fixed!important;right:auto!important;bottom:auto!important;left:0!important;top:0!important;width:640px!important;max-width:none!important;height:440px!important;margin:0!important;transform-origin:top left!important;overflow:hidden}.battle-log{display:none!important}.replay-controls,.replay-controls-2{position:relative!important;left:auto!important;top:auto!important;width:auto!important;max-width:100%;clear:both}.battle{position:relative!important;left:0!important;top:0!important;width:640px!important;height:360px!important;max-width:none!important;margin:0!important}.replay-controls,.replay-controls-2{margin:4px 0!important;padding:0 4px!important;float:none!important}</style><div class="wrapper replay-wrapper"><div class="battle"></div><div class="battle-log"></div><div class="replay-controls"></div><div class="replay-controls-2"></div></div><script type="text/plain" class="battle-log-data">'+log+'</script><script src="https://play.pokemonshowdown.com/js/replay-embed.js"></script><script>(function(){function fit(){var w=document.querySelector(".wrapper");var scale=Math.min(innerWidth/640,innerHeight/440);w.style.setProperty("margin","0","important");w.style.setProperty("transform","scale("+scale+")","important");}addEventListener("resize",fit);addEventListener("load",fit);fit();var token="'+channel+'";var last=-1;function current(){var t=document.querySelector(".turn");var m=t&&t.textContent.match(/Turn\\s+(\\d+)/i);var n=m?Number(m[1]):0;if(n!==last){last=n;parent.postMessage({channel:token,turn:n},"*");}}new MutationObserver(current).observe(document.querySelector(".battle"),{subtree:true,childList:true,characterData:true});addEventListener("message",function(e){if(e.source!==parent||e.data?.channel!==token )return;if(["play","pause","reset"].includes(e.data.action)){var control=document.querySelector("[data-action="+e.data.action+"]");if(control)control.click();return;}if(!Number.isInteger(e.data.seek))return;var target=e.data.seek;var button=document.querySelector("[data-action=ffto]");if(button){var old=window.prompt;try{window.prompt=function(){return String(target)};button.click();}finally{window.prompt=old;}}});})();</script>';
 $('empty').hidden=true;
}
$('load').addEventListener('submit',async e=>{e.preventDefault();const current=++generation;const button=e.currentTarget.querySelector('button');button.disabled=true;$('status').textContent='Loading replay…';try{await loadReplay($('url').value);if(current===generation)$('status').textContent='Replay data loaded. Wait for the battle player to initialise.';}catch(e){if(current===generation)$('status').textContent=e.message;}finally{button.disabled=false;}});
function show(){ $('overviewNote').textContent=$('detailInput').value||$('titleInput').value; $('kind').textContent=$('type').value.toUpperCase();$('headline').textContent=$('titleInput').value||$('type').value;$('detail').textContent=$('detailInput').value;if($('matchInput').value)$('match').textContent=$('matchInput').value;$('caption').textContent=$('captionInput').value||'Lamina match breakdown';const id=$('pokemon').value.trim().toLowerCase();$('sprite').hidden=!/^[a-z0-9-]+$/.test(id);if(!$('sprite').hidden)$('sprite').src='https://play.pokemonshowdown.com/sprites/gen5/'+id+'.png';}
$('sprite').addEventListener('error',()=>{$('sprite').hidden=true;});
function clear(){ $('overviewNote').textContent='Add your own commentary below.'; $('kind').textContent='MATCH ANALYSIS';$('headline').textContent='The tactical breakdown';$('detail').textContent='';$('sprite').hidden=true;$('caption').textContent='Lamina match breakdown';}
$('replayOnly').onclick=()=>{const active=$('stage').classList.toggle('replay-only');$('replayOnly').textContent=active?'Show graphics':'Replay only';};$('show').onclick=show;$('clear').onclick=clear;const toggle=()=>{$('controls').hidden=!$('controls').hidden;$('restore').hidden=!$('controls').hidden;};$('restore').onclick=toggle;$('hide').onclick=toggle;$('fullscreen').onclick=()=>{$('stage').requestFullscreen().catch(()=>{$('status').textContent='Fullscreen unavailable in this browser.';});};
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.isContentEditable||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key.toLowerCase()==='h')toggle();if(e.key.toLowerCase()==='g')show();if(e.key.toLowerCase()==='c')clear();});
})();