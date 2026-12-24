import {MOVES,SAMPLE_PARTY,ROUTES,W,H,DIRECTIONS,scouting,createRun,validParty,tile,rawTile,transition,exitOpen,SIGILS,visibleOrder,actionLabel,relayDistance,relayMask,findPath,championParties,normalParty} from './victors-sorrow-engine.js';
const $=id=>document.getElementById('vs-'+id);
const canvas=$('map'),ctx=canvas.getContext('2d'),T=32;
const colors=['#c18c71','#e7ad76','#eedb8e','#74a8c1','#92b696','#a9a0d4'];
const endings={truth:'The Keeper’s first memory returns: victory could never make loss impossible. You accepted the burden of choosing before you knew the outcome.',ideals:'The Keeper’s first memory returns: victory was not owed, but earned together. You changed course without abandoning your purpose.',corruption:'The Keeper’s first memory returns, distorted: every obstacle can be overcome, but every alteration leaves a consequence.'};
let route='truth',names=[...SAMPLE_PARTY],selection=[],s=null,attempts=0,walkToken=0,seasons=[],relaySelection=null;
const elem=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
function options(select,items){const current=select.value;select.replaceChildren(...items.map(([value,label])=>{const o=elem('option','',label);o.value=value;return o;}));if(items.some(([v])=>String(v)===current))select.value=current;}
function cancelWalk(){walkToken++;}
function setup(next=route,message='Choose your companions before entering the archive.',keep=false){
 cancelWalk();route=next;s=null;relaySelection=null;if(!keep){selection=route==='corruption'?[0,1,2,3,4,5]:[];attempts=0;}
 $('lobby').hidden=false;$('selection').hidden=false;$('play-controls').hidden=true;$('complete').hidden=true;$('message').textContent=message;render();
}
function begin(){
 if(!validParty(route,selection))return;
 cancelWalk();relaySelection=null;s=createRun(route,selection);s.attempts=attempts;
 $('lobby').hidden=true;$('selection').hidden=true;$('play-controls').hidden=false;$('complete').hidden=true;$('message').textContent=s.message;render();
}
function step(action){
 if(!s||s.finished)return;
 s=transition(s,action);
 if(s.failed){attempts=s.attempts;const message=s.message;setup(route,message,true);return;}
 if(s.message)$('message').textContent=s.message;
 if(!s.relayOpen)relaySelection=null;
 if(s.finished){$('ending').textContent=endings[route];$('complete').hidden=false;}
 render();
}
function direction(type,dir){cancelWalk();const [dx,dy]=DIRECTIONS[dir];step({type,dx,dy});}
function selectSlot(i){cancelWalk();if(s){if(s.party.includes(i))step({type:'select',index:i});else if(route==='ideals'&&s.swapsLeft>0){$('swap-in').value=String(i);$('message').textContent='Choose the active companion to replace, then confirm the exchange.';$('swap-out').focus();}}else if(route!=='corruption'){if(selection.includes(i))selection=selection.filter(n=>n!==i);else if(selection.length<ROUTES[route].partySize)selection.push(i);render();}}
const routeButtons=Object.entries(ROUTES).map(([key,r])=>{
 const b=elem('button','vs-route');b.type='button';b.dataset.route=key;
 b.append(elem('span','vs-route-symbol',key==='truth'?'☀':key==='ideals'?'◇':'✧'),elem('strong','',r.name),elem('small','',r.rule));b.addEventListener('click',()=>setup(key));return b;
});
$('routes').replaceChildren(...routeButtons);
const inputs=names.map((n,i)=>{const label=elem('label','vs-field',MOVES[i]);const input=elem('input');input.value=n;input.maxLength=80;input.required=true;label.append(input);return {label,input};});
$('label-inputs').replaceChildren(...inputs.map(o=>o.label));
$('label-form').addEventListener('submit',e=>{e.preventDefault();const next=normalParty(inputs.map(o=>o.input.value));if(!next){$('career-status').textContent='Enter six distinct companion names (1–80 characters).';return;}names=next;$('career').value='';$('career-status').textContent='Manual test labels; no account data changed.';render();});
$('career').addEventListener('change',()=>{const chosen=seasons.find(v=>v.id===$('career').value);if(chosen?.names.length===6){names=chosen.names; $('career-status').textContent='Six most-used exact forms recorded in '+chosen.name+'. Field moves assigned by slot for this preview.';}else{names=[...SAMPLE_PARTY];$('career-status').textContent=chosen?'Insufficient battle-use records: '+chosen.verified+' distinct forms found. Sample companions retained.':'Sample championship party. No account state is changed.';}inputs.forEach((o,i)=>o.input.value=names[i]);render();});
async function loadCareer(){
 const league=new URLSearchParams(location.search).get('league');if(!league)return;
 $('career-status').textContent='Checking your recorded championship seasons…';
 try{const r=await fetch('/api/pilot/career/'+encodeURIComponent(league),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('unavailable');seasons=championParties(await r.json());if(!seasons.length){$('career-status').textContent='No recorded championship season available for this account. Use sample or manual labels.';return;}options($('career'),[['','Sample party'],...seasons.map(v=>[v.id,v.name+(v.names.length===6?'':' · incomplete use records')])]);$('career-wrap').hidden=false;$('career-status').textContent='Select a championship season or use sample test labels.';}catch{$('career-status').textContent='Career records unavailable. Use sample or manual labels.';}
}
function render(){
 const view=s||createRun(route,route==='corruption'?[0,1,2,3,4,5]:[0,1,2]);
 routeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.route===route)));
 $('world-label').textContent=s?'Forgotten Archives':'Scouting view';
 $('world-title').textContent='Path of '+ROUTES[route].name;
 $('counter').textContent=(s?.seals.length||0)+' / 3 memories'+(route==='truth'&&attempts?' · '+attempts+' reset'+(attempts===1?'':'s'):'');
 $('party-rule').textContent=s?(route==='ideals'?s.swapsLeft+(s.swapsLeft===1?' exchange':' exchanges')+' remaining · available anywhere':route==='truth'?'Party locked. Every wrong committed action resets the whole trial.':'All six companions available.'):(route==='corruption'?'All six companions accompany you.':'Choose exactly three companions.');
 const picked=s?s.party:selection;
 $('party').replaceChildren(...names.map((n,i)=>{
  const b=elem('button','vs-mon');b.type='button';b.dataset.slot=String(i);b.setAttribute('aria-pressed',String(s?s.active===i:picked.includes(i)));b.disabled=!!s&&!picked.includes(i)&&(route!=='ideals'||s.swapsLeft===0)||!s&&route==='corruption';
  const emblem=elem('span','vs-gem g'+i);emblem.setAttribute('aria-hidden','true');
  const info=elem('span','vs-companion-info');info.append(elem('strong','',n),elem('small','',MOVES[i]));b.append(emblem,info);if(s){b.title=s.active===i?'Ready':picked.includes(i)?'Active':route==='ideals'&&s.swapsLeft>0?'Select reserve for exchange':'Reserve';if(!picked.includes(i))b.classList.add('reserve');}
  if(picked.includes(i))b.classList.add('is-picked');if(s?.active===i)b.classList.add('is-active');b.addEventListener('click',()=>selectSlot(i));return b;
 }));
 $('scout').textContent=scouting(route)+' '+selection.length+' / '+ROUTES[route].partySize+' selected.';
 $('enter').disabled=!validParty(route,selection);
 if(s){$('ability').textContent=names[s.active]+' · '+MOVES[s.active];$('use').textContent=actionLabel(s);$('use').disabled=s.relayOpen;$('swap-panel').hidden=route!=='ideals';$('swap').disabled=s.swapsLeft===0;$('swap-out').disabled=s.swapsLeft===0;$('swap-in').disabled=s.swapsLeft===0;if(!$('swap-panel').hidden){options($('swap-out'),s.party.map(i=>[i,names[i]+' · '+MOVES[i]]));options($('swap-in'),names.map((n,i)=>[i,n+' · '+MOVES[i]]).filter(([i])=>!s.party.includes(i)));}}
 const order=s?visibleOrder(s):[];$('mural').hidden=order.length===0;$('mural').textContent=order.length?'Illuminated mural: The Sun must immediately precede the Diamond. The Crescent cannot be last.':'';
 renderRelay();
 draw(view,!s);
}
const relayButtons=Array.from({length:9},(_,i)=>{const b=elem('button','vs-relay-node');b.type='button';b.dataset.relayNode=String(i);b.addEventListener('click',()=>{if(!s?.relayOpen)return;relaySelection=i;renderRelay();});return b;});
$('relay-grid').replaceChildren(...relayButtons);
function renderRelay(){
 const open=!!s?.relayOpen;$('relay').hidden=!open;$('map-frame').hidden=open;$('legend').hidden=open;if(!open)return;
 const mask=relaySelection===null?0:relayMask(route,relaySelection);
 $('relay-rule').textContent=route==='corruption'?'A pulse flips the selected node, its up/down/left/right neighbours, and the opposite node. Light every node.':'A pulse flips the selected node and its up/down/left/right neighbours. Light every node.';
 if(route==='truth')$('relay-rule').textContent+=' Only a shortest solution is accepted; inspect the preview before committing.';
 relayButtons.forEach((b,i)=>{const lit=!!(s.relay&(1<<i)),affected=!!(mask&(1<<i));b.classList.toggle('is-lit',lit);b.classList.toggle('is-affected',affected);b.classList.toggle('is-selected',i===relaySelection);b.setAttribute('aria-pressed',String(i===relaySelection));b.setAttribute('aria-label',`Row ${Math.floor(i/3)+1}, column ${i%3+1}, ${lit?'lit':'dark'}${affected?', will flip':''}`);b.replaceChildren(elem('span','vs-node-glyph',lit?'✦':'◇'),elem('small','vs-node-state',affected?(lit?'→ dark':'→ lit'):(lit?'Lit':'Dark')));});
 $('relay-preview').textContent=relaySelection===null?'Select a node to preview which lights will change. No action is committed yet.':'Outlined nodes will flip when you commit. You can select another node without penalty.';
 const litCount=s.relay.toString(2).replaceAll('0','').length;
 $('relay-count').textContent=route==='truth'?relayDistance(route,s.relay)+' optimal pulses remaining':litCount+' / 9 lit · '+s.relayPulses+' pulses';
 $('relay-pulse').disabled=relaySelection===null;
}
$('relay-close').addEventListener('click',()=>{cancelWalk();step({type:'relay-close'});});
$('relay-pulse').addEventListener('click',()=>{if(relaySelection===null)return;const index=relaySelection;relaySelection=null;step({type:'relay-pulse',index});});
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
function glyph(text,x,y,color,size=21){ctx.fillStyle=color;ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);}
function drawTile(s,x,y,scout){
 const t=tile(s,x,y),ox=x*T,oy=y*T,d=(x*17+y*7)%3;rect(ox,oy,T,T,['#263a43','#293e46','#2b4149'][d]);rect(ox,oy+T-1,T,1,'#1b2b34');rect(ox+T-1,oy,1,T,'#1b2b34');
 switch(t){
 case '#':rect(ox,oy,T,T,'#16242f');rect(ox+2,oy+2,T-4,T-8,'#344752');rect(ox+4,oy+4,T-8,3,'#4c626b');rect(ox+4,oy+T-9,T-8,4,'#253743');break;
 case 'G':rect(ox,oy,T,T,'#342a3c');for(let i=3;i<30;i+=7)rect(ox+i,oy+2,3,T-4,'#9f718d');break;
 case 'r':rect(ox+4,oy+6,24,22,'#817f7e');rect(ox+7,oy+3,18,5,'#aaa8a2');rect(ox+15,oy+8,3,10,'#42464f');rect(ox+9,oy+17,9,3,'#42464f');break;
 case 'v':for(let i=4;i<32;i+=8){rect(ox+i,oy+2,4,28,'#56856c');rect(ox+i-2,oy+7+(i%8),8,6,'#94b295');}break;
 case '~':rect(ox,oy,T,T,'#244f69');for(let i=0;i<3;i++)rect(ox+3+(i*8)%12,oy+6+i*8,15,2,'#78aeba');break;
 case '^':rect(ox,oy,T,T,'#101c29');rect(ox,oy,T,4,'#516b73');rect(ox,oy+28,T,4,'#516b73');break;
 case 'L':rect(ox+12,oy+12,8,16,'#917e63');rect(ox+7,oy+5,18,14,s.lit?'#e5c884':'#6b6764');rect(ox+12,oy+8,8,8,s.lit?'#fff2be':'#484c50');break;
 case 'b':rect(ox+3,oy+3,26,26,'#78624e');rect(ox+6,oy+6,20,20,'#b29571');rect(ox+8,oy+14,16,4,'#725641');glyph('↔',ox+16,oy+16,'#e8d8b7',14);break;
 case 'P':case 't':rect(ox+2,oy+13,28,6,'#5c6871');if(t==='P'){rect(ox+5,oy+5,22,22,'#92856b');rect(ox+9,oy+9,14,14,'#4f6568');}break;
 case 'S':rect(ox+4,oy+4,24,24,'#446f70');rect(ox+7,oy+7,18,18,'#6da9a1');glyph('◇',ox+16,oy+16,'#e5f5dc');break;
 case 'Q':rect(ox+3,oy+3,26,26,'#234955');for(let r=0;r<3;r++)for(let c=0;c<3;c++)rect(ox+7+c*7,oy+7+r*7,4,4,'#b2d9cd');break;
 case 'E':rect(ox+4,oy+3,24,27,exitOpen(s)?'#7aa69c':'#805a64');rect(ox+9,oy+8,14,22,'#1a2b33');glyph('↑',ox+16,oy+18,exitOpen(s)?'#c6e2c6':'#b3949a',17);break;
 case 'A':case 'B':case 'C':{const visible=s.route!=='truth'||s.lit;rect(ox+4,oy+4,24,24,'#594d60');glyph(visible?SIGILS[t].label:'◇',ox+16,oy+16,visible?SIGILS[t].color:'#b8a5c9');break;}
 }
}
function draw(view,scout){
 ctx.clearRect(0,0,canvas.width,canvas.height);for(let y=0;y<H;y++)for(let x=0;x<W;x++)drawTile(view,x,y,scout);
 if(!scout&&view.route==='truth'&&!view.lit){for(let y=0;y<H;y++)for(let x=0;x<W;x++){const dist=Math.abs(x-view.x)+Math.abs(y-view.y);if(dist>3)rect(x*T,y*T,T,T,dist>5?'rgba(8,13,23,.76)':'rgba(8,13,23,.42)');}}
 if(!scout){const x=view.x*T,y=view.y*T;rect(x+8,y+26,20,4,'rgba(0,0,0,.35)');rect(x+10,y+5,13,9,'#dfcdb4');rect(x+8,y+4,17,5,'#e9e3cf');rect(x+8,y+13,17,12,'#9b7293');rect(x+10,y+25,5,4,'#e5ded4');rect(x+19,y+25,5,4,'#e5ded4');rect(x+24,y+8,6,6,colors[view.active]);const [dx,dy]=view.facing;rect(x+15+dx*13,y+15+dy*13,4,4,'#fff4bd');}
}
async function walkTo(x,y){
 if(!s||s.finished||s.relayOpen)return;const path=findPath(s,x,y);if(!path){$('message').textContent='No accessible route from here with the selected companion.';return;}
 const token=++walkToken;for(const [dx,dy] of path.path){if(token!==walkToken||!s||s.finished)return;step({type:'move',dx,dy});await new Promise(r=>setTimeout(r,35));}
 if(path.face&&token===walkToken&&s&&!s.finished)step({type:'face',dx:path.face[0],dy:path.face[1]});
}
canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect();walkTo(Math.floor((e.clientX-r.left)*W/r.width),Math.floor((e.clientY-r.top)*H/r.height));});
$('enter').addEventListener('click',begin);$('again').addEventListener('click',()=>setup(route));$('exit').addEventListener('click',()=>setup(route));$('reset').addEventListener('click',()=>setup(route,'Trial restarted. Choose your companions again.',true));
$('use').addEventListener('click',()=>{if(s){cancelWalk();step({type:'use',dx:s.facing[0],dy:s.facing[1]});}});
$('swap').addEventListener('click',()=>{cancelWalk();step({type:'swap',out:Number($('swap-out').value),in:Number($('swap-in').value)});});
document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>direction('move',Number(b.dataset.dir))));
window.addEventListener('keydown',e=>{if(!s||s.finished||s.relayOpen||e.target.closest('input,select,textarea'))return;const k=e.key.toLowerCase(),dir={arrowup:0,w:0,arrowright:1,d:1,arrowdown:2,s:2,arrowleft:3,a:3}[k];if(dir!==undefined){e.preventDefault();direction('move',dir);}else if(k===' '&&!e.target.closest('button')){e.preventDefault();$('use').click();}else if(/^[1-6]$/.test(k)){e.preventDefault();selectSlot(Number(k)-1);}});
setup();loadCareer();
