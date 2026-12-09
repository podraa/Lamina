/* Lamina Grid: one shared 1920x1080 camera and timeline. Native ace media
   sits between background and foreground canvases, keeping the shutters,
   title plates and camera moves intact without cross-origin canvas taint. */
(function(){
'use strict';
const T=window.LaminaGridTokens,A=window.LaminaGridArtwork,L=window.LaminaGridLayout;
if(!T||!A||!L)return;
const {W,H,LEAN,INK,PAPER,HOLD,SCENE_END,PACE,clamp,mix,progress,expoOut,glide,markers,palette,seam}=T;
let stageSerial=0;
function createHighlightMatchStage({container,data,quality='live',autoplay=true,onPick=()=>{},onReady=()=>{},onFailure=()=>{}}){
 const canvas=document.createElement('canvas'),back=canvas.getContext('2d',{alpha:false,desynchronized:true}),foreground=document.createElement('canvas'),fg=foreground.getContext('2d');let ctx=back;if(!ctx||!fg)throw Error('Canvas unavailable');
 // Recording does not require two 4K backing buffers. Keep the 1920x1080
 const scale=quality==='ultra'?2:1;canvas.width=W*scale;canvas.height=H*scale;canvas.className='lg-canvas';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',(data.home?.name||'Home')+' versus '+(data.away?.name||'')+' highlight match');
 const hits=document.createElement('div');hits.className='lg-hit-layer';const motionLayer=document.createElement('div');motionLayer.className='lg-motion-layer';motionLayer.setAttribute('aria-hidden','true');foreground.className='lg-foreground';foreground.width=W*scale;foreground.height=H*scale;foreground.setAttribute('aria-hidden','true');container.append(canvas,motionLayer,foreground,hits);
 const teams=[data.home,data.away].filter(Boolean).map((t,i)=>({...t,index:i,featured:(t.featured||[]).map(p=>({...p}))})),colors=palette(teams[0]?.color,teams[1]?.color);
 let disposed=false,raf=0,start=0,readyFlag=false,holdLocked=!autoplay,time=0,positions=[],lastFrame=0,frameMs=0,frameCount=0,skipPending=false,suspended=false,resumeAfterSuspend=false,frozenElapsed=0;
 const params=new URLSearchParams(location.search),debug=params.get('perf')==='1',showMarkers=params.get('markers')==='1';
 const stats={missing:[],formations:[],frameMs:0,frames:0,ready:false,draws:0,holdRedraws:0,renderMs:0,targetFps:60,pixels:2*canvas.width*canvas.height};
 const efficient=quality!=='ultra';let lastDraw=-Infinity,slowFrames=0,healthyFrames=0,holdSignature=null;
 const motionSignature=()=>[...moving.values()].map(e=>e.node.dataset.hdMotion).join('|');
 function resetPacing(){lastDraw=-Infinity;slowFrames=0;healthyFrames=0;holdSignature=null;stats.targetFps=60;}
 function pace(cost,delta){if(!efficient)return;const slow=cost>13||delta>26;if(slow){slowFrames++;healthyFrames=0;}else{slowFrames=Math.max(0,slowFrames-1);healthyFrames++;}if(stats.targetFps===60&&slowFrames>=8){stats.targetFps=30;slowFrames=0;healthyFrames=0;}else if(stats.targetFps===30&&healthyFrames>=90){stats.targetFps=60;healthyFrames=0;}}
 function timedDraw(t,ambient=0){const before=performance.now();draw(t,ambient);stats.renderMs=performance.now()-before;return stats.renderMs;}
 // Preload both ace portraits before the 12-second timeline starts.
 const moving=new Map(),serial=++stageSerial,svgNS='http://www.w3.org/2000/svg',defsSvg=document.createElementNS(svgNS,'svg'),defs=document.createElementNS(svgNS,'defs');
 defsSvg.setAttribute('width','0');defsSvg.setAttribute('height','0');defsSvg.classList.add('lg-motion-defs');defsSvg.append(defs);motionLayer.append(defsSvg);
 let prepareEpoch=0,waitCancel=null,frameMotion=false,heroSizes=[],frameVisible=new Set();
 const motionAllowed=()=>!disposed&&!suspended&&!holdLocked&&window.LaminaHdMotion?.enabled()&&!container.closest('.bd-motion-off');
 function clearAceMotion(){prepareEpoch++;waitCancel?.();waitCancel=null;for(const entry of moving.values()){window.LaminaHdMotion?.stop(entry.node.dataset.slot);entry.node.remove();entry.clip.remove();}moving.clear();}
 function startAceMotion(){
  if(!motionAllowed())return;
  const api=window.LaminaHdMotion;
  for(const [i,team] of teams.entries()){
   const item=team.featured[0];if(!item||item.art?.missing||!api.sourceFor(item.species)||moving.has(item))continue;
   const node=document.createElement('div'),clip=document.createElementNS(svgNS,'clipPath'),path=document.createElementNS(svgNS,'path');
   clip.id='lg-ace-clip-'+serial+'-'+i;clip.setAttribute('clipPathUnits','objectBoundingBox');clip.append(path);defs.append(clip);
   node.className='lg-motion-ace';node.dataset.slot='highlight-'+i;node.dataset.species=item.species;node.dataset.onstage='false';
   const placeholder=document.createElement('img');placeholder.alt='';placeholder.hidden=true;node.append(placeholder);motionLayer.append(node);
   const entry={node,clip,path,source:api.sourceFor(item.species),geometry:null,media:null,layoutKey:'',transformKey:'',clipKey:'',lightKey:''};moving.set(item,entry);
   api.attach(node,item.species,{slot:node.dataset.slot});entry.media=node.querySelector('.lm-hd-webp,.lm-hd-video');
  }
 }
 function measureMotion(item,entry){
  const {source,node}=entry,media=node.querySelector('.lm-hd-webp,.lm-hd-video'),w=source.width,h=source.height;
  // Native sources can be cross-origin. Never risk the actual output canvas.
  // Sample alpha once on a scratch canvas where CORS permits, with a small
  // safety margin for the remaining animation frames. Otherwise use native
  // dimensions and the alpha density of the matched static form.
  const density=Math.max(.12,Math.min(.95,item.art.mass/(item.art.w*item.art.h)));
  const fallback={w,h,mass:w*h*density,anchor:.5,hover:item.art.hover,crop:{x:0,y:0,w,h},nativeW:w,nativeH:h,measured:false};
  try{const sample=document.createElement('canvas'),k=128/Math.max(w,h);sample.width=Math.max(1,Math.round(w*k));sample.height=Math.max(1,Math.round(h*k));
   const sc=sample.getContext('2d',{willReadFrequently:true});sc.drawImage(media,0,0,sample.width,sample.height);const raw=sc.getImageData(0,0,sample.width,sample.height),a=A.analyseAlpha(raw.data,sample.width,sample.height);
   if(!a||a.mass>sample.width*sample.height*.985)return fallback;
   const sx=w/sample.width,sy=h/sample.height,padX=w*.07,padY=h*.07,x=Math.max(0,a.x*sx-padX),y=Math.max(0,a.y*sy-padY),right=Math.min(w,(a.x+a.w)*sx+padX),bottom=Math.min(h,(a.y+a.h)*sy+padY);
   return {w:right-x,h:bottom-y,mass:a.mass*sx*sy,anchor:.5,hover:item.art.hover,crop:{x,y,w:right-x,h:bottom-y},nativeW:w,nativeH:h,measured:true};
  }catch{return fallback;}
 }
 async function prepareAceMotion(){
  if(!motionAllowed())return false;
  startAceMotion();const epoch=prepareEpoch;
  if([...moving.values()].some(e=>e.node.dataset.hdMotion==='loading'))await new Promise(resolve=>{
   let timer,observer;const finish=()=>{clearTimeout(timer);observer?.disconnect();if(waitCancel===finish)waitCancel=null;resolve();};
   waitCancel=finish;observer=new MutationObserver(()=>{if(![...moving.values()].some(e=>e.node.dataset.hdMotion==='loading'))finish();});
   observer.observe(motionLayer,{subtree:true,attributes:true,attributeFilter:['data-hd-motion']});timer=setTimeout(finish,6000);
  });
  if(disposed||epoch!==prepareEpoch||!motionAllowed())return false;
  // Commit one source choice per ace for the entire intro. No late pose swap.
  for(const [item,e] of moving){if(e.node.dataset.hdMotion!=='playing'){window.LaminaHdMotion?.stop(e.node.dataset.slot);e.node.remove();e.clip.remove();moving.delete(item);}else e.geometry=measureMotion(item,e);}
  return true;
 }
 function rebuildFormation(){
  const aces=teams.map(t=>t.featured[0]).filter(Boolean);
  for(const item of aces)item.stageArt=moving.get(item)?.geometry||item.art;
  const arts=aces.map(p=>p.stageArt),sizes=L.pairedAceSizes(arts,{width:610,height:490,target:470});
  heroSizes=L.pairedAceSizes(arts,{width:850,height:720,target:650});
  positions=teams.map((team,i)=>L.formation(team.featured,i,teams.length===1,sizes[i]));
  stats.selected=positions.map(group=>group.map(p=>p.item.species));stats.missing=positions.flat().filter(p=>p.item.art.missing).map(p=>p.item.species);stats.formations=positions.map(L.metrics);
  stats.aceSizes=sizes.map((d,i)=>({...d,hero:heroSizes[i],measured:!!moving.get(aces[i])?.geometry?.measured}));
  makeHits();
 }
 function front(draw){if(!frameMotion){draw();return;}const previous=ctx,matrix=ctx.getTransform();ctx=fg;ctx.save();ctx.setTransform(matrix);try{ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();draw();}finally{ctx.restore();ctx=previous;}}
 function placeAce(item,box,{lit=1,local=null}={}){
  const e=moving.get(item);if(!frameMotion||e?.node.dataset.hdMotion!=='playing')return false;
  if(!e.geometry)e.geometry=measureMotion(item,e);
  const g=e.geometry,b=L.contain(g,box),m=ctx.getTransform(),node=e.node,media=e.media;
  const x=(m.a*b.x+m.e)/scale,y=(m.d*b.y+m.f)/scale,w=b.w*m.a/scale,h=b.h*m.d/scale;
  if(!media||w<=0||h<=0)return false;
  // Reserve one fixed-size layer. Move and scale it with compositor transforms
  // rather than changing left/top/width/height and invalidating layout each frame.
  const layoutKey=[g.w,g.h,g.crop.x,g.crop.y,g.nativeW,g.nativeH].join(':');
  if(e.layoutKey!==layoutKey){e.layoutKey=layoutKey;node.style.left='0';node.style.top='0';node.style.width=g.w/W*100+'%';node.style.height=g.h/H*100+'%';media.style.left=-g.crop.x/g.crop.w*100+'%';media.style.top=-g.crop.y/g.crop.h*100+'%';media.style.width=g.nativeW/g.crop.w*100+'%';media.style.height=g.nativeH/g.crop.h*100+'%';}
  const transform='translate3d('+(x/g.w*100).toFixed(3)+'%,'+(y/g.h*100).toFixed(3)+'%,0) scale('+(w/g.w).toFixed(5)+','+(h/g.h).toFixed(5)+')';
  if(e.transformKey!==transform){e.transformKey=transform;node.style.transform=transform;}
  const light=lit<1?'brightness('+lit.toFixed(3)+')':'none';if(e.lightKey!==light){e.lightKey=light;node.style.filter=light;}
  if(local!==null&&local<1.1){const shear=LEAN*b.h/b.w/2;let d='';for(let k=0;k<12;k++){const q=expoOut(progress(local,.16+Math.abs(k-5.5)*.04,.86+Math.abs(k-5.5)*.04));if(q<=0)continue;
   const l=k===0?-shear-.05:k/12,r=k===11&&q>=1?1+shear+.05:(k+q)/12;d+='M '+(l+shear)+' 0 L '+(r+shear)+' 0 L '+(r-shear)+' 1 L '+(l-shear)+' 1 Z ';
  }if(e.clipKey!==d){e.clipKey=d;e.path.setAttribute('d',d);node.style.clipPath='url(#'+e.clip.id+')';}}else if(e.clipKey!=='none'){e.clipKey='none';node.style.clipPath='none';}
  frameVisible.add(item);return true;
 }
 function syncAceMotion(){
  if(!motionAllowed()&&moving.size)clearAceMotion();
  frameVisible=new Set();frameMotion=motionAllowed()&&[...moving.values()].some(e=>e.node.dataset.hdMotion==='playing');
 }
 function finishMotion(){for(const [item,e] of moving){const visible=String(frameVisible.has(item));if(e.node.dataset.onstage!==visible)e.node.dataset.onstage=visible;}}
 function reset(){ctx=back;fg.setTransform(1,0,0,1,0,0);fg.clearRect(0,0,foreground.width,foreground.height);ctx.setTransform(scale,0,0,scale,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none';ctx.fillStyle=INK;ctx.fillRect(0,0,W,H);}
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
 function ground(p,lit){const a=p.item.art,b=L.contain(a,L.box(p)),floor=p.feet;ellipse(p.cx+5,floor+3,p.w*(a.hover?.25:.36),Math.min(13,p.w*.07),a.hover?.35:.68);
 if(a.missing||!lit)return;
 ctx.save();ctx.globalAlpha=.18;ctx.translate(b.x+b.w*.1,floor);ctx.transform(1,0,-.6,.22,0,0);ctx.drawImage(a.silhouette,0,-b.h,b.w,b.h);ctx.restore();
 ctx.save();ctx.beginPath();ctx.rect(b.x-20,floor,b.w+40,Math.min(116,H-floor));ctx.clip();ctx.globalAlpha=.17;ctx.drawImage(a.reflection,b.x,floor+3,b.w,Math.min(120,b.h*.38));ctx.restore();}
 function image(p,lit=1,breath=0){const a=p.item.art,box=L.box(p);if(p.front&&placeAce(p.item,box,{lit}))return;const b=p.front?L.contain(a,box):box,h=b.h*(1+breath),y=b.y+b.h-h;ctx.save();if(a.missing){ctx.fillStyle='#303744';poly([[b.x+b.w*.15,y+h],[b.x+b.w*.32,y+h*.23],[b.x+b.w*.5,y],[b.x+b.w*.68,y+h*.23],[b.x+b.w*.85,y+h]],'#303744');text('ART UNAVAILABLE',p.cx,y+h*.65,15,PAPER,'center',b.w*.88);ctx.restore();return;}
 if(!p.front){ctx.globalAlpha=.60*lit;if(lit>0)ctx.drawImage(a.rear,b.x,y,b.w,h);}else{if(lit<1){ctx.globalAlpha=1;ctx.drawImage(a.silhouette,b.x,y,b.w,h);ctx.globalAlpha=lit;}if(lit>0)ctx.drawImage(a.image,b.x,y,b.w,h);}
 ctx.restore();}
 function posterBackdrop(t){rect(0,0,W,H,INK);for(const team of teams){const i=team.index,c=colors[i],start=teams.length===1?0:i?960:0,end=teams.length===1?W:i?W:960;ctx.save();ctx.beginPath();ctx.rect(start,0,end-start,H);ctx.clip();const g=ctx.createLinearGradient(i?W:0,160,i?860:1060,880);g.addColorStop(0,c.field);g.addColorStop(.55,'#10141c');g.addColorStop(1,INK);rect(start,0,end-start,H,g);const sweep=(t%12)/12*260;poly(i?[[W,110],[W-220-sweep,110],[W-660-sweep,800],[W,800]]:[[0,110],[220+sweep,110],[660+sweep,800],[0,800]],'#ffffff05');ctx.restore();}const fade=ctx.createLinearGradient(0,660,0,1080);fade.addColorStop(0,'#07090d00');fade.addColorStop(.52,'#07090d');fade.addColorStop(1,'#07090d');rect(0,660,W,420,fade);}
 function teamHeading(team,p){if(p<=0)return;const i=team.index,c=colors[i],center=teams.length===1?960:i?1477.5:442.5;ctx.save();ctx.globalAlpha=p;text(team.name,center,205,52,PAPER,'center',745,false,800);const meta=[team.manager,team.record??'N/A',String(team.differential??'N/A')+' diff'].filter(Boolean).join('  ·  ');text(meta,center,242,22,'#a3acb8','center',730,false,500);ctx.restore();}
 function lights(t){if(teams.length<2||t>=9)return;for(let i=0;i<5;i++){const x=912+i*24,on=t>=6.5+i*.5;ctx.fillStyle=on?'#ed5149':'#343943';ctx.beginPath();ctx.arc(x,464,5,0,Math.PI*2);ctx.fill();}}
 function vs(t){if(teams.length<2)return;const p=expoOut(progress(t,10,10.5));if(p<=0)return;ctx.save();ctx.globalAlpha=p;text('VS',960,535,48,'#d4d8df','center',100,false,700);ctx.restore();}
 function wide(t,ambient=0){const pull=glide(progress(t,6,9)),zoom=t<9?mix(1.16,1,pull):1;posterBackdrop(t+ambient);ctx.save();ctx.translate(960,520);ctx.scale(zoom,zoom);ctx.translate(-960,-520);const lit=t>=SCENE_END?1:expoOut(progress(t,9,9.067));for(const [i,group] of positions.entries()){const c=colors[i].accent;for(const p of [...group].sort((a,b)=>a.depth-b.depth)){if(p.front){ground(p,lit);}image(p,lit,t>=SCENE_END&&!holdLocked&&p.front?Math.sin(ambient*1.85+p.i*.8)*.006:0);}}ctx.restore();
 front(()=>{stageSlate(t);for(const team of teams)teamHeading(team,expoOut(progress(t,9,9.8)));
 const p=expoOut(progress(t,9.08,9.65));if(p>0){ctx.save();ctx.globalAlpha=p;for(const group of positions){const ace=group.find(player=>player.front);if(ace)aceLabel(ace,1);}ctx.restore();}lights(t);ignition(t);vs(t);});}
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
 if(a&&!a.missing){const size=heroSizes[i]||L.size(a,650,850),cx=portraitX+(i?-1:1)*32*glide(progress(local,0,2.4)),portraitBox={x:cx-size.w/2,y:936-size.h,w:size.w,h:size.h},d=L.contain(a,portraitBox),y=d.y,w=d.w,xx=d.x;
  const groundY=936;ellipse(cx,groundY+1,w*.34,Math.min(20,w*.05),.58);ctx.save();ctx.globalAlpha=.13;ctx.translate(xx+w*.1,groundY);ctx.transform(1,0,-.55,.18,0,0);ctx.drawImage(a.silhouette,0,-d.h,w,d.h);ctx.restore();ctx.save();ctx.globalAlpha=.15;ctx.drawImage(a.reflection,xx,groundY+4,w,Math.min(100,d.h*.22));ctx.restore();
  // Slats slice the *artwork*, with alternate geometric clipping and travel.
  if(!placeAce(p,portraitBox,{local}))for(let k=0;k<12;k++){const q=expoOut(progress(local,.16+Math.abs(k-5.5)*.04,.86+Math.abs(k-5.5)*.04));if(q<=0)continue;ctx.save();const sx=xx+k*w/12,leftEdge=k===0?sx-LEAN*d.h-2:sx,rightEdge=k===11?sx+w/12+LEAN*d.h+2:sx+w/12;poly([[leftEdge+LEAN*d.h*.5,y],[rightEdge+LEAN*d.h*.5+1,y],[rightEdge-LEAN*d.h*.5+1,y+d.h],[leftEdge-LEAN*d.h*.5,y+d.h]]);ctx.clip();ctx.drawImage(a.image,xx+(1-q)*(k%2?180:-180),y+(1-q)*100,w,d.h);ctx.restore();}
 }else{plate(i?1050:260,410,480,250,'#1b222c',c.accent);text('ACE ART UNAVAILABLE',i?1290:500,550,24,PAPER,'center',430);}
 ctx.restore();front(()=>{const tx=i?1840:80;const q=expoOut(progress(local,.45,1.05));ctx.save();ctx.beginPath();ctx.rect(i?W-760:0,480,760,420);ctx.clip();plate(i?1110:65,506,740,272,'#080c13ed',c.accent);kicker('01 / '+String(team.featured.length).padStart(2,'0')+' · ACE',tx,557,c.accent,align);maskText(p?.species||'FEATURED PLAYER',tx,656,70,q,align,PAPER,670);maskText(team.name,tx,717,40,q,align,PAPER,670);kicker(team.manager||'COACH NOT RECORDED',tx,754,'#a0a9b7',align,16);ctx.restore();stageSlate(t);});}
 function shutter(t,a,b,closing=false){const p=glide(progress(t,a,b));for(let k=-2;k<27;k++){const q=clamp(p*1.32-k*.012,0,1);const travel=(closing?1-q:q)*(k%2?1:-1)*1250;ctx.save();ctx.translate(-LEAN*travel,travel);poly(slatPath(k*80,82),INK);ctx.restore();}}
 function draw(t,ambient=0){stats.draws++;if(t>=HOLD)stats.holdRedraws++;reset();time=clamp(t,0,HOLD);syncAceMotion();const sceneTime=time/PACE;if(!readyFlag){text('LAMINA / GRID',960,505,60,PAPER,'center',900,true);kicker('PREPARING MATCH ARTWORK',960,552,'#a1aab8','center');return;}
 if(sceneTime<.85){stageSlate(sceneTime);seamLine(sceneTime,false);}
 else if(sceneTime<3.4){hero(teams[0],sceneTime,sceneTime-.85);if(sceneTime<1.55)front(()=>shutter(sceneTime,.85,1.55));}
 else if(sceneTime<3.9){const p=glide(progress(sceneTime,3.4,3.9));ctx.save();ctx.translate(-W*p,0);hero(teams[0],sceneTime,2.55);ctx.restore();ctx.save();ctx.translate(W*(1-p),0);hero(teams[1]||teams[0],sceneTime,sceneTime-3.4);ctx.restore();const x=W*(1-p);front(()=>{poly([[x-LEAN*H*.5-20,0],[x-LEAN*H*.5+20,0],[x+LEAN*H*.5+20,H],[x+LEAN*H*.5-20,H]],INK);line(x-LEAN*H*.5,0,x+LEAN*H*.5,H,'#ced8e7',3);});}
 else if(sceneTime<6&&teams.length>1){hero(teams[1],sceneTime,sceneTime-3.4);}
 else if(sceneTime<9){wide(sceneTime);if(sceneTime<6.6)front(()=>shutter(sceneTime,6,6.6));}
 else wide(sceneTime,ambient);
 if(debug){rect(20,20,230,32,'#07090ddd');text(frameMs.toFixed(1)+' ms · '+stats.missing.length+' missing',32,43,16,PAPER);}
 if(showMarkers){for(const m of markers)line(80+m.t/HOLD*1760,1050,80+m.t/HOLD*1760,1061,'#b6bcc8');rect(80+time/HOLD*1760,1046,3,20,PAPER);}
 finishMotion();updateHits();
 }
 const hitButtons=[];
 function makeHits(){hits.replaceChildren();hitButtons.length=0;for(const group of positions)for(const p of group){const b=L.box(p),button=document.createElement('button');button.type='button';button.className='lg-hit';button.dataset.bdPlayer=p.item.key;button.setAttribute('aria-label','Player spotlight: '+p.item.species);button.title=p.item.species;button.style.left=b.x/W*100+'%';button.style.top=b.y/H*100+'%';button.style.width=b.w/W*100+'%';button.style.height=b.h/H*100+'%';button.style.zIndex=String(p.depth);button.addEventListener('click',()=>onPick(p.item.key));button.tabIndex=p.front?-1:0;hits.append(button);hitButtons.push(button);if(!p.front)continue;const caption=button.cloneNode();caption.classList.add('lg-caption-hit');caption.tabIndex=0;const label=L.labelBox(p);caption.style.left=label.x/W*100+'%';caption.style.top=label.y/H*100+'%';caption.style.width=label.w/W*100+'%';caption.style.height=label.h/H*100+'%';caption.style.zIndex='12';caption.addEventListener('click',()=>onPick(p.item.key));hits.append(caption);}}
 function updateHits(){const hidden=!(readyFlag&&time>=HOLD);if(hits.hidden!==hidden)hits.hidden=hidden;}
 function cancel(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function tick(now){if(disposed||suspended)return;frameMs=lastFrame?now-lastFrame:0;lastFrame=now;stats.frameMs=frameMs;stats.frames=++frameCount;// RAF timestamps may precede performance.now() at an explicit hold unlock.
 const elapsed=Math.max(frozenElapsed,(now-start)/1000);frozenElapsed=elapsed;
 // Native sprites continue at their own cadence. Once the poster settles,
 // redraw only if playback/fallback state changes, not every display refresh.
 if(efficient&&elapsed>=HOLD&&!holdLocked){const sig=motionSignature()+'|'+String(motionAllowed());if(time<HOLD||holdSignature!==sig){timedDraw(HOLD);holdSignature=motionSignature()+'|'+String(motionAllowed());}lastDraw=now;}
 else if(now-lastDraw>=1000/stats.targetFps-1||time<HOLD&&elapsed>=HOLD){lastDraw=now;pace(timedDraw(Math.min(HOLD,elapsed),elapsed>HOLD&&!holdLocked?elapsed-HOLD:0),frameMs);}
 if(elapsed<HOLD||!holdLocked)raf=requestAnimationFrame(tick);else raf=0;}
 function begin(){if(disposed||holdLocked||suspended)return;cancel();resetPacing();frozenElapsed=0;time=0;lastFrame=0;start=performance.now();draw(0);raf=requestAnimationFrame(tick);}
 function play(){if(disposed||!readyFlag)return;cancel();suspended=false;resumeAfterSuspend=false;skipPending=false;holdLocked=false;if(!motionAllowed()||moving.size){begin();return;}draw(0);const epoch=prepareEpoch;prepareAceMotion().then(ok=>{if(ok&&epoch===prepareEpoch){rebuildFormation();begin();}else if(epoch===prepareEpoch&&!disposed&&!holdLocked)begin();});}
 function seek(t){if(disposed||!readyFlag)return;cancel();resetPacing();resumeAfterSuspend=false;frozenElapsed=clamp(t,0,HOLD);holdLocked=true;clearAceMotion();draw(clamp(t,0,HOLD));}
 function skipToHold(){if(disposed)return;if(!readyFlag){skipPending=true;return;}seek(HOLD);}
 function setHoldMode(mode){holdLocked=mode==='locked';if(!readyFlag||disposed)return;if(holdLocked&&time>=HOLD)seek(HOLD);else if(!holdLocked&&time>=HOLD){cancel();resetPacing();startAceMotion();frozenElapsed=HOLD;start=performance.now()-HOLD*1000;lastFrame=0;draw(HOLD);raf=requestAnimationFrame(tick);}}
 function suspend(){if(disposed||suspended)return;suspended=true;resumeAfterSuspend=!!raf;cancel();clearAceMotion();draw(time);stats.suspended=true;}
 function resume(){if(disposed||!suspended)return;resetPacing();suspended=false;stats.suspended=false;if(resumeAfterSuspend&&readyFlag){startAceMotion();start=performance.now()-frozenElapsed*1000;lastFrame=0;raf=requestAnimationFrame(tick);}resumeAfterSuspend=false;}
 function dispose(){disposed=true;cancel();clearAceMotion();if(readyFlag)draw(time);motionLayer.remove();foreground.remove();hits.remove();} // outgoing canvas retains its last frame until its shell is removed
 draw(0);
 const ready=(async()=>{try{await Promise.all([document.fonts?.load?.('800 72px Manrope'),document.fonts?.load?.('700 20px Manrope'),...teams.flatMap(team=>team.featured.map(async p=>{p.art=await A.acquire(p.urls,p.species);}))]);if(disposed)return false;for(const team of teams){team.featured=L.chooseEnsemble(team.featured,team.pins,3);for(const p of team.featured)if(p.front&&p.art.missing)stats.missing.push(p.species);}if(autoplay&&!skipPending)await prepareAceMotion();if(disposed)return false;rebuildFormation();readyFlag=true;stats.ready=true;draw(autoplay?0:HOLD);onReady(api);if(autoplay&&!skipPending&&!holdLocked)begin();else seek(HOLD);return true;}catch(e){if(!disposed)onFailure(e);return false;}})();
 const api={ready,play,seek,previewFrame:t=>{if(readyFlag&&!disposed)draw(t);},skipToHold,setHoldMode,suspend,resume,dispose,markers,metrics:stats,get time(){return time;},get holdMode(){return holdLocked?'locked':'ambient';},canvas};
 return api;
}
window.LaminaHighlightMatch={createHighlightMatchStage,markers};
})();