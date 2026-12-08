/* Dedicated Lamina Grid renderer. A deterministic 2.5D canvas timeline:
   all typography, artwork, shutters, lights and shadows share one coordinate
   space. No DOM sprites/halos, external animation dependency or CSS fade intro. */
(function(){
'use strict';
const T=window.LaminaGridTokens,A=window.LaminaGridArtwork,L=window.LaminaGridLayout;
if(!T||!A||!L)return;
const {W,H,LEAN,INK,PAPER,HOLD,clamp,mix,progress,expoOut,glide,markers,palette,seam}=T;
function createHighlightMatchStage({container,data,quality='balanced',autoplay=true,onPick=()=>{},onReady=()=>{},onFailure=()=>{}}){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});if(!ctx)throw Error('Canvas unavailable');
 const scale=quality==='record'?2:quality==='live'?1:1.5;canvas.width=W*scale;canvas.height=H*scale;canvas.className='lg-canvas';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',(data.home?.name||'Home')+' versus '+(data.away?.name||'')+' highlight match');
 const hits=document.createElement('div');hits.className='lg-hit-layer';container.append(canvas,hits);
 const teams=[data.home,data.away].filter(Boolean).map((t,i)=>({...t,index:i,featured:(t.featured||[]).slice(0,6)})),colors=palette(teams[0]?.color,teams[1]?.color);
 let disposed=false,raf=0,start=0,readyFlag=false,holdLocked=!autoplay,time=0,positions=[],lastFrame=0,frameMs=0,frameCount=0,skipPending=false;
 const params=new URLSearchParams(location.search),debug=params.get('perf')==='1',showMarkers=params.get('markers')==='1';
 const stats={missing:[],formations:[],frameMs:0,frames:0,ready:false};
 function reset(){ctx.setTransform(scale,0,0,scale,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none';ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.fillStyle=INK;ctx.fillRect(0,0,W,H);}
 function rect(x,y,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);}
 function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
 function poly(points,fill){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}}
 function territory(i){const sx0=teams.length===1?W:seam(0),sx1=teams.length===1?W:seam(H);poly(i?[[sx0,0],[W,0],[W,H],[sx1,H]]:[[0,0],[sx0,0],[sx1,H],[0,H]]);}
 function font(size,weight=800){ctx.font=weight+' '+size+'px Manrope, Arial, sans-serif';ctx.textBaseline='alphabetic';}
 function text(s,x,y,size,color=PAPER,align='left',maxWidth=Infinity,skew=false,weight=800){s=String(s??'');ctx.save();font(size,weight);const w=ctx.measureText(s).width;if(w>maxWidth)font(Math.max(15,size*maxWidth/w),weight);ctx.fillStyle=color;ctx.textAlign=align;ctx.translate(x,y);if(skew)ctx.transform(1,0,-LEAN,1,0,0);ctx.fillText(s,0,0);ctx.restore();}
 function kicker(s,x,y,color='#b2bac6',align='left',size=20){ctx.save();font(size,700);ctx.fillStyle=color;ctx.textAlign=align;ctx.letterSpacing='3px';ctx.fillText(String(s).toUpperCase(),x,y);ctx.restore();}
 function maskText(s,x,y,size,p,align='left',color=PAPER,maxWidth=Infinity){ctx.save();ctx.beginPath();ctx.rect(0,y-size-8,W,(size+18)*p);ctx.clip();text(s,x,y+(1-p)*size,size,color,align,maxWidth,true);ctx.restore();}
 function slatPath(x,w=80){return [[x+LEAN*H/2,0],[x+w+LEAN*H/2,0],[x+w-LEAN*H/2,H],[x-LEAN*H/2,H]];}
 // A single measured size per wordmark; keep the full name inside its
 // diagonal territory, including the italic overhang and vertical ascenders.
 const wordmarks=new Map();
 function wordmarkLayout(team){
  if(wordmarks.has(team.index))return wordmarks.get(team.index);
  const i=team.index,words=team.name.toUpperCase().trim().split(/\s+/),left=i?1080:86,right=i?1834:910;
  let rows=[words.join(' ')];if(words.length>1){let best=null;for(let k=1;k<words.length;k++){const pair=[words.slice(0,k).join(' '),words.slice(k).join(' ')];font(100);const score=Math.max(...pair.map(v=>ctx.measureText(v).width));if(!best||score<best.score)best={rows:pair,score};}rows=best.rows;}
  const y=rows.length>1?288:370,leading=149;
  let size=rows.length>1?190:240;
  for(const [r,word] of rows.entries()){const yy=y+r*leading;font(size);const width=ctx.measureText(word).width;const room=i?right-Math.max(left,seam(yy-size*.78)+44):Math.min(right,seam(yy)-46)-left;size=Math.min(size,size*room/(width+size*LEAN*.85));}
  size=Math.max(22,size);const result={rows,x:i?right-16:left+12,y,leading,align:i?'right':'left',size};wordmarks.set(team.index,result);return result;
 }
 function slatWordmark(team,t,shot=false){
  const i=team.index,c=colors[i],m=wordmarkLayout(team);
  ctx.save();territory(i);ctx.clip();
  const p=shot?expoOut(progress(t,i?4.1:1,i?5:1.9)):expoOut(progress(t,8.7,9.8));
  const paint=offset=>{for(const [r,word] of m.rows.entries())text(word,m.x+offset,m.y+r*m.leading,m.size,c.word,m.align,Infinity,true);};
  if(p>=.9999)paint(0);else for(let k=0;k<24;k++){ctx.save();poly(slatPath(k*80,80));ctx.clip();paint((1-p)*(k%2?-1:1)*220);ctx.restore();}ctx.restore();
 }
 function backdrop(t,pan=0,zoom=1,words=true){
  // Separate depth layers: the wall shears relative to the floor in hero shots.
  for(const team of teams){const i=team.index,c=colors[i];ctx.save();territory(i);ctx.clip();rect(0,0,W,H,c.field);for(let k=-2;k<27;k++){const x=k*80-pan*.13+Math.sin(k*2.31)*4;const sweep=Math.max(0,1-Math.abs(x-(t%12/12*2520-300))/240);poly(slatPath(x,78),'rgba(208,220,239,'+(.012+(k%4)*.008+sweep*.075)+')');line(x+LEAN*H/2,0,x-LEAN*H/2,H,'rgba(223,235,248,'+(.035+sweep*.13)+')',1);}ctx.restore();}
  if(words)for(const team of teams)slatWordmark(team,t,t<6);
  // Glossy near-black floor plane. Its lines converge towards the horizon.
  const floor=ctx.createLinearGradient(0,570,0,H);floor.addColorStop(0,'rgba(7,9,13,.02)');floor.addColorStop(.5,'rgba(7,9,13,.78)');floor.addColorStop(1,INK);rect(0,570,W,510,floor);
  for(let x=-1800;x<=3800;x+=380)line(960+(x-960)*.18-pan*.035,545,x-pan*.3,H,'rgba(180,200,230,.075)',1.3);
  for(const y of [640,735,843,970])line(0,y,W,y,'rgba(180,200,230,.05)',1.2);
  line(0,576,W,576,'rgba(180,200,230,.12)');
 }
 function seamLine(t,full=true){const p=full?1:expoOut(progress(t,.5,.85));if(p<=0)return;const y=H*p;line(seam(0),0,seam(y),y,'#cfd8e8',3);if(p<1){rect(seam(y)-58,y-1,116,3,PAPER);}}
 function stageSlate(t){const p=expoOut(progress(t,0,.5));ctx.save();ctx.beginPath();ctx.rect(80,34,720,38*p);ctx.clip();kicker(data.kicker||'MATCHUP PREVIEW',80,62+(1-p)*26);ctx.restore();maskText('HIGHLIGHT MATCH',80,111,40,p,'left',PAPER,650);rect(80,129,64*p,4,colors[0].accent);text('LAMINA',1840,66,27,PAPER,'right',220,true);kicker('BROADCAST',1840,95,'#8491a4','right',13);}
 function plate(x,y,w,h,fill,edge){poly([[x+LEAN*h,y],[x+w,y],[x+w-LEAN*h,y+h],[x,y+h]],fill);line(x+LEAN*h,y,x+w,y,edge,3);}
 function slot(p,c,reveal){if(reveal<=0)return;const x=p.cx,y=p.feet+5,w=Math.max(94,p.w*.86),h=32;ctx.save();ctx.globalAlpha=reveal*.64;ctx.strokeStyle=c;ctx.lineWidth=2;poly([[x-w*.37,y-h*.5],[x+w*.37,y-h*.5],[x+w*.5,y+h*.5],[x-w*.5,y+h*.5]]);ctx.stroke();for(const sign of [-1,1])line(x+sign*w*.44,y+h*.5,x+sign*w*.55,y+h*.5,c,3);ctx.restore();if(p.front)text(p.item.species.toUpperCase(),x,y+h*.5+17,19,'#bac2ce','center',Math.max(85,p.w*.96),false,700);}
 function ellipse(x,y,rx,ry,alpha){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='#030508';ctx.beginPath();ctx.ellipse(x,y,Math.max(1,rx),Math.max(1,ry),0,0,Math.PI*2);ctx.fill();ctx.restore();}
 function ground(p,lit){const a=p.item.art,b=L.box(p),floor=p.feet;ellipse(p.cx+5,floor+3,p.w*(a.hover?.25:.36),Math.min(13,p.w*.07),a.hover?.35:.68);
 if(a.missing||!lit)return;
 ctx.save();ctx.globalAlpha=.18;ctx.translate(b.x+b.w*.1,floor);ctx.transform(1,0,-.6,.22,0,0);ctx.drawImage(a.silhouette,0,-b.h,b.w,b.h);ctx.restore();
 ctx.save();ctx.beginPath();ctx.rect(b.x-20,floor,b.w+40,Math.min(116,H-floor));ctx.clip();ctx.globalAlpha=.17;ctx.drawImage(a.reflection,b.x,floor+3,b.w,Math.min(120,b.h*.38));ctx.restore();}
 function image(p,lit=1,breath=0){const a=p.item.art,b=L.box(p),h=b.h*(1+breath),y=b.y+b.h-h;ctx.save();if(a.missing){ctx.fillStyle='#303744';poly([[b.x+b.w*.15,y+h],[b.x+b.w*.32,y+h*.23],[b.x+b.w*.5,y],[b.x+b.w*.68,y+h*.23],[b.x+b.w*.85,y+h]],'#303744');text('ART UNAVAILABLE',p.cx,y+h*.65,15,PAPER,'center',b.w*.88);ctx.restore();return;}
 if(lit<1){ctx.globalAlpha=1;ctx.drawImage(a.silhouette,b.x,y,b.w,h);ctx.globalAlpha=lit;}
 if(lit>0)ctx.drawImage(p.front?a.image:a.rear,b.x,y,b.w,h);
 ctx.restore();}
 function statPlate(team,p){if(p<=0)return;const i=team.index,c=colors[i],left=i?1080:65,w=775,y=866,edge=left+w,align=i?'right':'left',tx=i?1818:110;ctx.save();ctx.beginPath();ctx.rect(i?edge-w*p:left,y-2,w*p,160);ctx.clip();plate(left,y,w,158,'#10151eea',c.accent);text(team.name,tx,y+38,45,PAPER,align,690,true);kicker(team.manager||'COACH NOT RECORDED',tx,y+61,'#929dab',align,18);
 const cols=i?[1690,1375]:[245,555],labels=['RECORD','DIFFERENTIAL'],values=[team.record??'N/A',team.differential??'N/A'];
 for(let k=0;k<2;k++){kicker(labels[k],cols[k],y+88,'#a5aebc','center',17);ctx.save();ctx.beginPath();ctx.rect(cols[k]-136,y+91,272,75);ctx.clip();const v=String(values[k]).replace(/^-/, '−');text(v,cols[k],y+153+(1-p)*76,83,PAPER,'center',260,true);ctx.restore();}ctx.restore();}
 function lights(t,hold=false){if(teams.length<2)return;for(let i=0;i<5;i++){const x=900+i*30,on=hold?.25:t>=6.5+i*.5&&t<9?1:0;ctx.fillStyle='#111722';ctx.beginPath();ctx.arc(x,474,11,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#8491a455';ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle=on===1?'#ed5149':on?'#662e30':'#2d3036';ctx.beginPath();ctx.arc(x,474,7.3,0,Math.PI*2);ctx.fill();}}
 function vs(t){if(teams.length<2)return;const p=expoOut(progress(t,10,10.5));if(p<=0)return;poly([[seam(493)-56*p,493],[seam(493)+56*p,493],[seam(611)+56*p,611],[seam(611)-56*p,611]],INK);ctx.save();poly([[seam(482)-75*p,482],[seam(482)+75*p,482],[seam(615)+75*p,615],[seam(615)-75*p,615]]);ctx.clip();text('VS',960,590,128,PAPER,'center',150,true);ctx.restore();}
 function wide(t,ambient=0){const pull=glide(progress(t,6,9)),zoom=t<9?mix(1.13,1,pull):1;ctx.save();ctx.translate(960,590);ctx.scale(zoom,zoom);ctx.translate(-960,-590);backdrop(t+ambient,0,zoom);seamLine(t);const lit=t>=HOLD?1:expoOut(progress(t,9,9.067));for(const [i,group] of positions.entries()){const c=colors[i].accent;for(const p of group){const r=expoOut(progress(t,6.1+p.i*.1,6.7+p.i*.1));slot(p,c,r);ground(p,lit);}for(const p of [...group].sort((a,b)=>Number(a.front)-Number(b.front)))image(p,lit,t>=HOLD&&!holdLocked?Math.sin(ambient*1.85+p.i*.8)*.009:0);}ctx.restore();stageSlate(t);lights(t,t>=HOLD);for(const team of teams)statPlate(team,expoOut(progress(t,9,10)));vs(t);}
 function hero(team,t,local,slate=true){if(!team){wide(HOLD);return;}const i=team.index,c=colors[i],p=team.featured[0],a=p?.art;const pan=(i?1:-1)*520*(1-.06*glide(progress(local,0,2.4)));rect(0,0,W,H,c.field);for(let k=-2;k<27;k++){const x=k*80-pan*.25;poly(slatPath(x,78),'rgba(220,232,248,'+(.016+(k%4)*.011)+')');line(x+LEAN*H/2,0,x-LEAN*H/2,H,'rgba(220,232,248,.09)',1);}const floor=ctx.createLinearGradient(0,510,0,H);floor.addColorStop(0,'rgba(7,9,13,0)');floor.addColorStop(1,INK);rect(0,510,W,570,floor);ctx.save();
 // Distinct close-up editorial crop: giant type behind the model, hard
 // diagonal bay with a foreground edge. The source resolution caps enlargement.
 const x=i?1840:80,align=i?'right':'left',portraitX=i?590:1330;
 text(team.name.toUpperCase(),x,290,218,c.word,align,Math.min(1650,W-180),true);
 const bay=i?120:990,bayW=790;poly([[bay+LEAN*650,130],[bay+bayW,130],[bay+bayW-LEAN*650,900],[bay,900]],'#0c111a46');line(bay+LEAN*650,130,bay,900,c.accent,2);line(bay+bayW,130,bay+bayW-LEAN*650,900,'#c6d6ec26',2);
 // Giant photographic silhouette is a deliberate background crop, not a halo.
 if(a&&!a.missing){ctx.save();poly([[bay+LEAN*650,130],[bay+bayW,130],[bay+bayW-LEAN*650,900],[bay,900]]);ctx.clip();ctx.globalAlpha=.21;const sw=bayW*1.8,sh=sw*a.h/a.w;ctx.drawImage(a.silhouette,portraitX-sw*.5,640-sh*.62,sw,sh);ctx.restore();}
 text('01',i?850:1120,525,330,'#dce9ff0b','center',430,true);
 if(a&&!a.missing){const target=Math.min(1120,a.sourceHeight*1.25),d=L.size(a,target,1050);if(d.h>a.sourceHeight*1.25){const k=a.sourceHeight*1.25/d.h;d.h*=k;d.w*=k;}const cx=portraitX+(i?-1:1)*32*glide(progress(local,0,2.4)),y=936-d.h,w=d.w,xx=cx-d.w*.5;
  const groundY=936;ellipse(cx,groundY+1,w*.34,Math.min(20,w*.05),.58);ctx.save();ctx.globalAlpha=.13;ctx.translate(xx+w*.1,groundY);ctx.transform(1,0,-.55,.18,0,0);ctx.drawImage(a.silhouette,0,-d.h,w,d.h);ctx.restore();ctx.save();ctx.globalAlpha=.15;ctx.drawImage(a.reflection,xx,groundY+4,w,Math.min(100,d.h*.22));ctx.restore();
  // Slats slice the *artwork*, with alternate geometric clipping and travel.
  for(let k=0;k<12;k++){const q=expoOut(progress(local,.16+Math.abs(k-5.5)*.04,.86+Math.abs(k-5.5)*.04));if(q<=0)continue;ctx.save();const sx=xx+k*w/12,leftEdge=k===0?sx-LEAN*d.h-2:sx,rightEdge=k===11?sx+w/12+LEAN*d.h+2:sx+w/12;poly([[leftEdge+LEAN*d.h*.5,y],[rightEdge+LEAN*d.h*.5+1,y],[rightEdge-LEAN*d.h*.5+1,y+d.h],[leftEdge-LEAN*d.h*.5,y+d.h]]);ctx.clip();ctx.drawImage(a.image,xx+(1-q)*(k%2?180:-180),y+(1-q)*100,w,d.h);ctx.restore();}
 }else{plate(i?1050:260,410,480,250,'#1b222c',c.accent);text('ACE ART UNAVAILABLE',i?1290:500,550,24,PAPER,'center',430);}
 ctx.restore();const tx=i?1840:80;const q=expoOut(progress(local,.45,1.05));ctx.save();ctx.beginPath();ctx.rect(i?W-760:0,480,760,420);ctx.clip();plate(i?1110:65,506,740,272,'#080c13ed',c.accent);kicker('01 / '+String(team.featured.length).padStart(2,'0')+' · ACE',tx,557,c.accent,align);maskText(p?.species||'FEATURED PLAYER',tx,656,70,q,align,PAPER,670);maskText(team.name,tx,717,40,q,align,PAPER,670);kicker(team.manager||'COACH NOT RECORDED',tx,754,'#a0a9b7',align,16);ctx.restore();if(slate)stageSlate(t);}
 function shutter(t,a,b,closing=false){const p=glide(progress(t,a,b));for(let k=-2;k<27;k++){const q=p===0?0:p===1?1:clamp(p*1.32-(k+2)*.011,0,1);const travel=(closing?1-q:q)*(k%2?1:-1)*1250;ctx.save();ctx.translate(-LEAN*travel,travel);poly(slatPath(k*80,82),INK);ctx.restore();}}
 function draw(t,ambient=0){reset();time=clamp(t,0,HOLD);if(!readyFlag){text('LAMINA / GRID',960,505,60,PAPER,'center',900,true);kicker('PREPARING MATCH ARTWORK',960,552,'#a1aab8','center');return;}
 if(time<.85){stageSlate(time);seamLine(time,false);}
 else if(time<3.4){hero(teams[0],time,time-.85);if(time<1.55)shutter(time,.85,1.55);}
 else if(time<3.9){const p=glide(progress(time,3.4,3.9));ctx.save();ctx.translate(-W*p,0);hero(teams[0],time,time-.85,false);ctx.restore();ctx.save();ctx.translate(W*(1-p),0);hero(teams[1]||teams[0],time,time-3.4,false);ctx.restore();const x=W*(1-p);poly([[x-LEAN*H*.5-20,0],[x-LEAN*H*.5+20,0],[x+LEAN*H*.5+20,H],[x+LEAN*H*.5-20,H]],INK);line(x-LEAN*H*.5,0,x+LEAN*H*.5,H,'#ced8e7',3);stageSlate(time);}
 else if(time<6&&teams.length>1){hero(teams[1],time,time-3.4);if(time>=5.55)shutter(time,5.55,6,true);}
 else if(time<9){wide(time);if(time<6.7)shutter(time,6,6.7);}
 else wide(time,ambient);
 if(debug){rect(20,20,230,32,'#07090ddd');text(frameMs.toFixed(1)+' ms · '+stats.missing.length+' missing',32,43,16,PAPER);}
 if(showMarkers){for(const m of markers)line(80+m.t/HOLD*1760,1050,80+m.t/HOLD*1760,1061,'#b6bcc8');rect(80+time/HOLD*1760,1046,3,20,PAPER);}
 updateHits();
 }
 const hitButtons=[];
 function makeHits(){hits.replaceChildren();hitButtons.length=0;for(const group of positions)for(const p of group){const b=L.box(p),button=document.createElement('button');button.type='button';button.className='lg-hit';button.dataset.bdPlayer=p.item.key;button.setAttribute('aria-label','Player spotlight: '+p.item.species);button.title=p.item.species;button.style.left=b.x/W*100+'%';button.style.top=b.y/H*100+'%';button.style.width=b.w/W*100+'%';button.style.height=b.h/H*100+'%';button.style.zIndex=p.front?'2':'1';button.addEventListener('click',()=>onPick(p.item.key));hits.append(button);hitButtons.push(button);}}
 function updateHits(){const on=readyFlag&&time>=HOLD;hits.hidden=!on;}
 function cancel(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function tick(now){if(disposed)return;frameMs=lastFrame?now-lastFrame:0;lastFrame=now;stats.frameMs=frameMs;stats.frames=++frameCount;const elapsed=(now-start)/1000;draw(Math.min(HOLD,elapsed),elapsed>HOLD&&!holdLocked?elapsed-HOLD:0);if(elapsed<HOLD||!holdLocked)raf=requestAnimationFrame(tick);}
 function play(){if(disposed||!readyFlag)return;cancel();skipPending=false;holdLocked=false;time=0;lastFrame=0;start=performance.now();draw(0);raf=requestAnimationFrame(tick);}
 function seek(t){if(disposed||!readyFlag)return;cancel();holdLocked=true;draw(clamp(t,0,HOLD));}
 function skipToHold(){if(disposed)return;if(!readyFlag){skipPending=true;return;}seek(HOLD);}
 function setHoldMode(mode){holdLocked=mode==='locked';if(!readyFlag||disposed)return;if(holdLocked&&time>=HOLD)seek(HOLD);else if(!holdLocked&&time>=HOLD){cancel();start=performance.now()-HOLD*1000;lastFrame=0;raf=requestAnimationFrame(tick);}}
 function dispose(){disposed=true;cancel();hits.remove();} // outgoing canvas retains its last frame until its shell is removed
 draw(0);
 const ready=(async()=>{try{await Promise.all([document.fonts?.load?.('800 72px Manrope'),document.fonts?.load?.('700 20px Manrope'),...teams.flatMap(team=>team.featured.map(async p=>{p.art=await A.acquire(p.urls,p.species);if(p.art.missing)stats.missing.push(p.species);}))]);if(disposed)return false;wordmarks.clear();positions=teams.map((team,i)=>L.formation(team.featured,i,teams.length===1));stats.formations=positions.map(L.metrics);stats.wordmarks=teams.map(team=>wordmarkLayout(team));stats.renderSize=[canvas.width,canvas.height];readyFlag=true;stats.ready=true;makeHits();draw(autoplay?0:HOLD);onReady(api);if(autoplay&&!skipPending)play();else seek(HOLD);return true;}catch(e){if(!disposed)onFailure(e);return false;}})();
 const api={ready,play,seek,skipToHold,setHoldMode,dispose,markers,metrics:stats,get time(){return time;},get holdMode(){return holdLocked?'locked':'ambient';},canvas};
 return api;
}
window.LaminaHighlightMatch={createHighlightMatchStage,markers};
})();