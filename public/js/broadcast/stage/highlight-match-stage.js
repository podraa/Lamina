/* Dedicated Lamina Grid renderer. A deterministic 2.5D canvas timeline:
   all typography, artwork, shutters, lights and shadows share one coordinate
   space. No DOM sprites/halos, external animation dependency or CSS fade intro. */
(function(){
'use strict';
const T=window.LaminaGridTokens,A=window.LaminaGridArtwork,L=window.LaminaGridLayout;
if(!T||!A||!L)return;
const {W,H,LEAN,INK,PAPER,HOLD,SCENE_END,PACE,clamp,mix,progress,expoOut,glide,markers,palette,seam}=T;
function createHighlightMatchStage({container,data,quality='live',autoplay=true,onPick=()=>{},onReady=()=>{},onFailure=()=>{}}){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});if(!ctx)throw Error('Canvas unavailable');
 const scale=quality==='record'?2:1;canvas.width=W*scale;canvas.height=H*scale;canvas.className='lg-canvas';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',(data.home?.name||'Home')+' versus '+(data.away?.name||'')+' highlight match');
 const hits=document.createElement('div');hits.className='lg-hit-layer';const motionLayer=document.createElement('div');motionLayer.className='lg-motion-layer';motionLayer.setAttribute('aria-hidden','true');container.append(canvas,motionLayer,hits);
 const teams=[data.home,data.away].filter(Boolean).map((t,i)=>({...t,index:i,featured:(t.featured||[]).map(p=>({...p}))})),colors=palette(teams[0]?.color,teams[1]?.color);
 let disposed=false,raf=0,start=0,readyFlag=false,holdLocked=!autoplay,time=0,positions=[],lastFrame=0,frameMs=0,frameCount=0,skipPending=false,suspended=false,resumeAfterSuspend=false,frozenElapsed=0;
 const params=new URLSearchParams(location.search),debug=params.get('perf')==='1',showMarkers=params.get('markers')==='1';
 const stats={missing:[],formations:[],frameMs:0,frames:0,ready:false};
 // Keep the deterministic intro untouched. Only the final ambient poster
 // uses native animated ace portraits, within the existing formation boxes.
 const moving=new Map();
 function clearAceMotion(){for(const [p,node] of moving){window.LaminaHdMotion?.stop(node.dataset.slot);node.remove();}moving.clear();}
 function syncAceMotion(){
  const api=window.LaminaHdMotion;
  if(disposed||suspended||holdLocked||time<HOLD||!api?.enabled()||container.closest('.bd-motion-off')){clearAceMotion();return;}
  for(const [i,group] of positions.entries()){
   const p=group.find(x=>x.front);if(!p||p.item.art.missing||!api.sourceFor(p.item.species)||moving.has(p))continue;
   const b=L.box(p),node=document.createElement('div');node.className='lg-motion-ace';node.dataset.slot='highlight-'+i;node.dataset.species=p.item.species;node.style.left=b.x/W*100+'%';node.style.top=b.y/H*100+'%';node.style.width=b.w/W*100+'%';node.style.height=b.h/H*100+'%';
   const placeholder=document.createElement('img');placeholder.alt='';placeholder.hidden=true;node.append(placeholder);motionLayer.append(node);moving.set(p,node);
   api.attach(node,p.item.species,{slot:node.dataset.slot});
  }
  for(const node of moving.values())node.dataset.onstage=String(node.dataset.hdMotion==='playing');
 }
 function animated(p){return moving.get(p)?.dataset.onstage==='true';}
 function reset(){ctx.setTransform(scale,0,0,scale,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none';ctx.fillStyle=INK;ctx.fillRect(0,0,W,H);}
 function rect(x,y,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);}
 function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
 function poly(points,fill){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}}
 function territory(i){const sx0=teams.length===1?W:seam(0),sx1=teams.length===1?W:seam(H);poly(i?[[sx0,0],[W,0],[W,H],[sx1,H]]:[[0,0],[sx0,0],[sx1,H],[0,H]]);}
 function font(size,weight=800){ctx.font=weight+' '+size+'px Manrope, Arial, sans-serif';ctx.textBaseline='alphabetic';}
 function text(s,x,y,size,color=PAPER,align='left',maxWidth=Infinity,skew=false,weight=800){s=String(s??'');ctx.save();font(size,weight);const w=ctx.measureText(s).width;if(w>maxWidth)font(Math.max(15,size*maxWidth/w),weight);ctx.fillStyle=color;ctx.textAlign=align;ctx.translate(x,y);if(skew)ctx.transform(1,0,-LEAN,1,0,0);ctx.fillText(s,0,0);ctx.restore();}
 function kicker(s,x,y,color='#b2bac6',align='left',size=20){ctx.save();font(size,700);ctx.fillStyle=color;ctx.textAlign=align;ctx.letterSpacing='3px';ctx.fillText(String(s).toUpperCase(),x,y);ctx.restore();}
 function maskText(s,x,y,size,p,align='left',color=PAPER,maxWidth=Infinity){ctx.save();ctx.beginPath();ctx.rect(0,y-size-8,W,(size+18)*p);ctx.clip();text(s,x,y+(1-p)*size,size,color,align,maxWidth,true);ctx.restore();}
 function slatPath(x,w=80){return [[x+LEAN*H/2,0],[x+w+LEAN*H/2,0],[x+w-LEAN*H/2,H],[x-LEAN*H/2,H]];}
 function seamLine(t,full=true){const p=full?1:expoOut(progress(t,.5,.85));if(p<=0)return;const y=H*p;line(seam(0),0,seam(y),y,'#cfd8e8',3);if(p<1){rect(seam(y)-58,y-1,116,3,PAPER);}}
 function stageSlate(t){const p=expoOut(progress(t,0,.5));ctx.save();ctx.beginPath();ctx.rect(80,34,720,38*p);ctx.clip();kicker(data.kicker||'MATCHUP PREVIEW',80,62+(1-p)*26);ctx.restore();maskText('HIGHLIGHT MATCH',80,111,40,p,'left',PAPER,650);rect(80,129,64*p,4,colors[0].accent);text('LAMINA',1840,66,27,PAPER,'right',220,true);kicker('BROADCAST',1840,95,'#8491a4','right',13);}
 function plate(x,y,w,h,fill,edge){poly([[x+LEAN*h,y],[x+w,y],[x+w-LEAN*h,y+h],[x,y+h]],fill);line(x+LEAN*h,y,x+w,y,edge,3);}
 function aceLabel(p,reveal){if(!p.front||reveal<=0)return;const b=L.labelBox(p);ctx.save();ctx.globalAlpha=reveal;text(p.item.species,p.labelX,b.y+37,42,PAPER,'center',b.w-12,false,800);ctx.restore();}
 function ellipse(x,y,rx,ry,alpha){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='#030508';ctx.beginPath();ctx.ellipse(x,y,Math.max(1,rx),Math.max(1,ry),0,0,Math.PI*2);ctx.fill();ctx.restore();}
 function ground(p,lit){const a=p.item.art,b=L.box(p),floor=p.feet;ellipse(p.cx+5,floor+3,p.w*(a.hover?.25:.36),Math.min(13,p.w*.07),a.hover?.35:.68);
 if(a.missing||!lit)return;
 ctx.save();ctx.globalAlpha=.18;ctx.translate(b.x+b.w*.1,floor);ctx.transform(1,0,-.6,.22,0,0);ctx.drawImage(a.silhouette,0,-b.h,b.w,b.h);ctx.restore();
 ctx.save();ctx.beginPath();ctx.rect(b.x-20,floor,b.w+40,Math.min(116,H-floor));ctx.clip();ctx.globalAlpha=.17;ctx.drawImage(a.reflection,b.x,floor+3,b.w,Math.min(120,b.h*.38));ctx.restore();}
 function image(p,lit=1,breath=0){if(p.front&&animated(p))return;const a=p.item.art,b=L.box(p),h=b.h*(1+breath),y=b.y+b.h-h;ctx.save();if(a.missing){ctx.fillStyle='#303744';poly([[b.x+b.w*.15,y+h],[b.x+b.w*.32,y+h*.23],[b.x+b.w*.5,y],[b.x+b.w*.68,y+h*.23],[b.x+b.w*.85,y+h]],'#303744');text('ART UNAVAILABLE',p.cx,y+h*.65,15,PAPER,'center',b.w*.88);ctx.restore();return;}
 if(!p.front){ctx.globalAlpha=.60*lit;if(lit>0)ctx.drawImage(a.rear,b.x,y,b.w,h);}else{if(lit<1){ctx.globalAlpha=1;ctx.drawImage(a.silhouette,b.x,y,b.w,h);ctx.globalAlpha=lit;}if(lit>0)ctx.drawImage(a.image,b.x,y,b.w,h);}
 ctx.restore();}
 function posterBackdrop(t){rect(0,0,W,H,INK);for(const team of teams){const i=team.index,c=colors[i],start=teams.length===1?0:i?960:0,end=teams.length===1?W:i?W:960;ctx.save();ctx.beginPath();ctx.rect(start,0,end-start,H);ctx.clip();const g=ctx.createLinearGradient(i?W:0,160,i?860:1060,880);g.addColorStop(0,c.field);g.addColorStop(.55,'#10141c');g.addColorStop(1,INK);rect(start,0,end-start,H,g);const sweep=(t%12)/12*260;poly(i?[[W,110],[W-220-sweep,110],[W-660-sweep,800],[W,800]]:[[0,110],[220+sweep,110],[660+sweep,800],[0,800]],'#ffffff05');ctx.restore();}const fade=ctx.createLinearGradient(0,660,0,1080);fade.addColorStop(0,'#07090d00');fade.addColorStop(.52,'#07090d');fade.addColorStop(1,'#07090d');rect(0,660,W,420,fade);}
 function teamHeading(team,p){if(p<=0)return;const i=team.index,c=colors[i],center=teams.length===1?960:i?1477.5:442.5;ctx.save();ctx.globalAlpha=p;text(team.name,center,205,52,PAPER,'center',745,false,800);const meta=[team.manager,team.record??'N/A',String(team.differential??'N/A')+' diff'].filter(Boolean).join('  ·  ');text(meta,center,242,22,'#a3acb8','center',730,false,500);ctx.restore();}
 function lights(t){if(teams.length<2||t>=9)return;for(let i=0;i<5;i++){const x=912+i*24,on=t>=6.5+i*.5;ctx.fillStyle=on?'#ed5149':'#343943';ctx.beginPath();ctx.arc(x,464,5,0,Math.PI*2);ctx.fill();}}
 function vs(t){if(teams.length<2)return;const p=expoOut(progress(t,10,10.5));if(p<=0)return;ctx.save();ctx.globalAlpha=p;text('VS',960,535,48,'#d4d8df','center',100,false,700);ctx.restore();}
 function wide(t,ambient=0){const pull=glide(progress(t,6,9)),zoom=t<9?mix(1.16,1,pull):1;posterBackdrop(t+ambient);ctx.save();ctx.translate(960,520);ctx.scale(zoom,zoom);ctx.translate(-960,-520);const lit=t>=SCENE_END?1:expoOut(progress(t,9,9.067));for(const [i,group] of positions.entries()){const c=colors[i].accent;for(const p of [...group].sort((a,b)=>a.depth-b.depth)){if(p.front){ground(p,lit);}image(p,lit,t>=SCENE_END&&!holdLocked&&p.front?Math.sin(ambient*1.85+p.i*.8)*.006:0);}}ctx.restore();
 stageSlate(t);for(const team of teams)teamHeading(team,expoOut(progress(t,9,9.8)));
 const p=expoOut(progress(t,9.08,9.65));if(p>0){ctx.save();ctx.globalAlpha=p;for(const group of positions){const ace=group.find(player=>player.front);if(ace)aceLabel(ace,1);}ctx.restore();}lights(t);ignition(t);vs(t);}
 function ignition(t){const p=progress(t,8.96,9.48);if(p<=0||p>=1)return;const alpha=Math.sin(Math.PI*p)*.72;ctx.save();ctx.globalAlpha=alpha;for(let i=0;i<2;i++){const y=570+i*17,x=seam(y),d=35+780*expoOut(p);line(x,y,x-d,y,colors[0].accent,3);line(x,y,x+d,y,colors[1].accent,3);}ctx.restore();}
 function hero(team,t,local){if(!team){wide(SCENE_END);return;}const i=team.index,c=colors[i],p=team.featured[0],a=p?.art;const pan=(i?1:-1)*520*(1-.06*glide(progress(local,0,2.4)));rect(0,0,W,H,c.field);for(let k=-2;k<27;k++){const x=k*80-pan*.25;poly(slatPath(x,78),'rgba(220,232,248,'+(.016+(k%4)*.011)+')');line(x+LEAN*H/2,0,x-LEAN*H/2,H,'rgba(220,232,248,.09)',1);}const floor=ctx.createLinearGradient(0,510,0,H);floor.addColorStop(0,'rgba(7,9,13,0)');floor.addColorStop(1,INK);rect(0,510,W,570,floor);ctx.save();
 // Distinct close-up editorial crop: giant type behind the model, hard
 // diagonal bay with a foreground edge. The source resolution caps enlargement.
 const x=i?1840:80,align=i?'right':'left',portraitX=i?590:1330;
 text(team.name.toUpperCase(),x,343,218,c.word,align,1130,true);
 const bay=i?120:990,bayW=790;poly([[bay+LEAN*650,130],[bay+bayW,130],[bay+bayW-LEAN*650,900],[bay,900]],'#0c111a46');line(bay+LEAN*650,130,bay,900,c.accent,2);line(bay+bayW,130,bay+bayW-LEAN*650,900,'#c6d6ec26',2);
 // Giant photographic silhouette is a deliberate background crop, not a halo.
 if(a&&!a.missing){ctx.save();poly([[bay+LEAN*650,130],[bay+bayW,130],[bay+bayW-LEAN*650,900],[bay,900]]);ctx.clip();ctx.globalAlpha=.21;const sw=bayW*1.8,sh=sw*a.h/a.w;ctx.drawImage(a.silhouette,portraitX-sw*.5,640-sh*.62,sw,sh);ctx.restore();}
 text('01',i?850:1120,525,330,'#dce9ff0b','center',430,true);
 if(a&&!a.missing){const target=Math.min(1120,a.sourceHeight*1.25),d=L.size(a,target,1050);if(d.h>a.sourceHeight*1.25){const k=a.sourceHeight*1.25/d.h;d.h*=k;d.w*=k;}const cx=portraitX+(i?-1:1)*32*glide(progress(local,0,2.4)),y=936-d.h,w=d.w,xx=cx-d.w*.5;
  const groundY=936;ellipse(cx,groundY+1,w*.34,Math.min(20,w*.05),.58);ctx.save();ctx.globalAlpha=.13;ctx.translate(xx+w*.1,groundY);ctx.transform(1,0,-.55,.18,0,0);ctx.drawImage(a.silhouette,0,-d.h,w,d.h);ctx.restore();ctx.save();ctx.globalAlpha=.15;ctx.drawImage(a.reflection,xx,groundY+4,w,Math.min(100,d.h*.22));ctx.restore();
  // Slats slice the *artwork*, with alternate geometric clipping and travel.
  for(let k=0;k<12;k++){const q=expoOut(progress(local,.16+Math.abs(k-5.5)*.04,.86+Math.abs(k-5.5)*.04));if(q<=0)continue;ctx.save();const sx=xx+k*w/12,leftEdge=k===0?sx-LEAN*d.h-2:sx,rightEdge=k===11?sx+w/12+LEAN*d.h+2:sx+w/12;poly([[leftEdge+LEAN*d.h*.5,y],[rightEdge+LEAN*d.h*.5+1,y],[rightEdge-LEAN*d.h*.5+1,y+d.h],[leftEdge-LEAN*d.h*.5,y+d.h]]);ctx.clip();ctx.drawImage(a.image,xx+(1-q)*(k%2?180:-180),y+(1-q)*100,w,d.h);ctx.restore();}
 }else{plate(i?1050:260,410,480,250,'#1b222c',c.accent);text('ACE ART UNAVAILABLE',i?1290:500,550,24,PAPER,'center',430);}
 ctx.restore();const tx=i?1840:80;const q=expoOut(progress(local,.45,1.05));ctx.save();ctx.beginPath();ctx.rect(i?W-760:0,480,760,420);ctx.clip();plate(i?1110:65,506,740,272,'#080c13ed',c.accent);kicker('01 / '+String(team.featured.length).padStart(2,'0')+' · ACE',tx,557,c.accent,align);maskText(p?.species||'FEATURED PLAYER',tx,656,70,q,align,PAPER,670);maskText(team.name,tx,717,40,q,align,PAPER,670);kicker(team.manager||'COACH NOT RECORDED',tx,754,'#a0a9b7',align,16);ctx.restore();stageSlate(t);}
 function shutter(t,a,b,closing=false){const p=glide(progress(t,a,b));for(let k=-2;k<27;k++){const q=clamp(p*1.32-k*.012,0,1);const travel=(closing?1-q:q)*(k%2?1:-1)*1250;ctx.save();ctx.translate(-LEAN*travel,travel);poly(slatPath(k*80,82),INK);ctx.restore();}}
 function draw(t,ambient=0){reset();time=clamp(t,0,HOLD);syncAceMotion();const sceneTime=time/PACE;if(!readyFlag){text('LAMINA / GRID',960,505,60,PAPER,'center',900,true);kicker('PREPARING MATCH ARTWORK',960,552,'#a1aab8','center');return;}
 if(sceneTime<.85){stageSlate(sceneTime);seamLine(sceneTime,false);}
 else if(sceneTime<3.4){hero(teams[0],sceneTime,sceneTime-.85);if(sceneTime<1.55)shutter(sceneTime,.85,1.55);}
 else if(sceneTime<3.9){const p=glide(progress(sceneTime,3.4,3.9));ctx.save();ctx.translate(-W*p,0);hero(teams[0],sceneTime,2.55);ctx.restore();ctx.save();ctx.translate(W*(1-p),0);hero(teams[1]||teams[0],sceneTime,sceneTime-3.4);ctx.restore();const x=W*(1-p);poly([[x-LEAN*H*.5-20,0],[x-LEAN*H*.5+20,0],[x+LEAN*H*.5+20,H],[x+LEAN*H*.5-20,H]],INK);line(x-LEAN*H*.5,0,x+LEAN*H*.5,H,'#ced8e7',3);}
 else if(sceneTime<6&&teams.length>1){hero(teams[1],sceneTime,sceneTime-3.4);}
 else if(sceneTime<9){wide(sceneTime);if(sceneTime<6.6)shutter(sceneTime,6,6.6);}
 else wide(sceneTime,ambient);
 if(debug){rect(20,20,230,32,'#07090ddd');text(frameMs.toFixed(1)+' ms · '+stats.missing.length+' missing',32,43,16,PAPER);}
 if(showMarkers){for(const m of markers)line(80+m.t/HOLD*1760,1050,80+m.t/HOLD*1760,1061,'#b6bcc8');rect(80+time/HOLD*1760,1046,3,20,PAPER);}
 updateHits();
 }
 const hitButtons=[];
 function makeHits(){hits.replaceChildren();hitButtons.length=0;for(const group of positions)for(const p of group){const b=L.box(p),button=document.createElement('button');button.type='button';button.className='lg-hit';button.dataset.bdPlayer=p.item.key;button.setAttribute('aria-label','Player spotlight: '+p.item.species);button.title=p.item.species;button.style.left=b.x/W*100+'%';button.style.top=b.y/H*100+'%';button.style.width=b.w/W*100+'%';button.style.height=b.h/H*100+'%';button.style.zIndex=String(p.depth);button.addEventListener('click',()=>onPick(p.item.key));button.tabIndex=p.front?-1:0;hits.append(button);hitButtons.push(button);if(!p.front)continue;const caption=button.cloneNode();caption.classList.add('lg-caption-hit');caption.tabIndex=0;const label=L.labelBox(p);caption.style.left=label.x/W*100+'%';caption.style.top=label.y/H*100+'%';caption.style.width=label.w/W*100+'%';caption.style.height=label.h/H*100+'%';caption.style.zIndex='12';caption.addEventListener('click',()=>onPick(p.item.key));hits.append(caption);}}
 function updateHits(){const hidden=!(readyFlag&&time>=HOLD);if(hits.hidden!==hidden)hits.hidden=hidden;}
 function cancel(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function tick(now){if(disposed||suspended)return;frameMs=lastFrame?now-lastFrame:0;lastFrame=now;stats.frameMs=frameMs;stats.frames=++frameCount;// RAF timestamps may precede performance.now() at an explicit hold unlock.
 const elapsed=Math.max(frozenElapsed,(now-start)/1000);frozenElapsed=elapsed;draw(Math.min(HOLD,elapsed),elapsed>HOLD&&!holdLocked?elapsed-HOLD:0);if(elapsed<HOLD||!holdLocked)raf=requestAnimationFrame(tick);else raf=0;}
 function play(){if(disposed||!readyFlag)return;cancel();suspended=false;resumeAfterSuspend=false;frozenElapsed=0;skipPending=false;holdLocked=false;time=0;lastFrame=0;start=performance.now();draw(0);raf=requestAnimationFrame(tick);}
 function seek(t){if(disposed||!readyFlag)return;cancel();resumeAfterSuspend=false;frozenElapsed=clamp(t,0,HOLD);holdLocked=true;draw(clamp(t,0,HOLD));}
 function skipToHold(){if(disposed)return;if(!readyFlag){skipPending=true;return;}seek(HOLD);}
 function setHoldMode(mode){holdLocked=mode==='locked';if(!readyFlag||disposed)return;if(holdLocked&&time>=HOLD)seek(HOLD);else if(!holdLocked&&time>=HOLD){cancel();frozenElapsed=HOLD;start=performance.now()-HOLD*1000;lastFrame=0;draw(HOLD);raf=requestAnimationFrame(tick);}}
 function suspend(){if(disposed||suspended)return;suspended=true;resumeAfterSuspend=!!raf;cancel();clearAceMotion();draw(time);stats.suspended=true;}
 function resume(){if(disposed||!suspended)return;suspended=false;stats.suspended=false;if(resumeAfterSuspend&&readyFlag){start=performance.now()-frozenElapsed*1000;lastFrame=0;raf=requestAnimationFrame(tick);}resumeAfterSuspend=false;}
 function dispose(){disposed=true;cancel();clearAceMotion();if(readyFlag)draw(time);motionLayer.remove();hits.remove();} // outgoing canvas retains its last frame until its shell is removed
 draw(0);
 const ready=(async()=>{try{await Promise.all([document.fonts?.load?.('800 72px Manrope'),document.fonts?.load?.('700 20px Manrope'),...teams.flatMap(team=>team.featured.map(async p=>{p.art=await A.acquire(p.urls,p.species);}))]);if(disposed)return false;for(const team of teams){team.featured=L.chooseEnsemble(team.featured,team.pins,3);for(const p of team.featured)if(p.front&&p.art.missing)stats.missing.push(p.species);}positions=teams.map((team,i)=>L.formation(team.featured,i,teams.length===1));stats.selected=positions.map(group=>group.map(p=>p.item.species));stats.missing=positions.flat().filter(p=>p.item.art.missing).map(p=>p.item.species);stats.formations=positions.map(L.metrics);readyFlag=true;stats.ready=true;makeHits();draw(autoplay?0:HOLD);onReady(api);if(autoplay&&!skipPending)play();else seek(HOLD);return true;}catch(e){if(!disposed)onFailure(e);return false;}})();
 const api={ready,play,seek,skipToHold,setHoldMode,suspend,resume,dispose,markers,metrics:stats,get time(){return time;},get holdMode(){return holdLocked?'locked':'ambient';},canvas};
 return api;
}
window.LaminaHighlightMatch={createHighlightMatchStage,markers};
})();