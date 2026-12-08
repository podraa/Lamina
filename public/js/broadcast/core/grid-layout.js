/* Ensemble poster: depth-ordered silhouettes, one ace, separate caption rail. */
(function(){
'use strict';
function size(art,target,maxWidth){const base=target/art.h,vis=.5*art.h+.5*Math.sqrt(art.mass*1.25);const scale=Math.min(maxWidth/art.w,base*1.3,Math.max(base*.75,target/vis));return {w:art.w*scale,h:art.h*scale};}
function overlap(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));}
function box(p){return {x:p.cx-p.w*p.anchor,y:p.feet-p.lift-p.h,w:p.w,h:p.h};}
function labelBox(p){return {x:p.labelX-p.labelWidth/2,y:p.labelY,w:p.labelWidth,h:p.front?44:35};}
// Union of covered rectangles, not a sum that double-counts overlapping layers.
function covered(b,others){const clips=others.map(q=>({x:Math.max(b.x,q.x),y:Math.max(b.y,q.y),r:Math.min(b.x+b.w,q.x+q.w),d:Math.min(b.y+b.h,q.y+q.h)})).filter(q=>q.r>q.x&&q.d>q.y);const xs=[...new Set(clips.flatMap(q=>[q.x,q.r]))].sort((a,b)=>a-b);let area=0;for(let i=1;i<xs.length;i++){const a=xs[i-1],z=xs[i],ys=clips.filter(q=>q.x<z&&q.r>a).map(q=>[q.y,q.d]).sort((a,b)=>a[0]-b[0]);let total=0,end=-Infinity;for(const [y,d] of ys){total+=Math.max(0,d-Math.max(y,end));end=Math.max(end,d);}area+=(z-a)*total;}return area;}
function occlusion(p,near){const b=box(p),face={x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.34},others=near.map(box);return {body:covered(b,others)/(b.w*b.h),head:covered(face,others)/(face.w*face.h)};}
function formation(items,side=0,single=false){
 const n=items.length;if(!n)return [];
 const left=single?460:70,right=single?1460:815,span=right-left,center=(left+right)/2;
 const reflect=x=>side?1920-x:x;
 function make(item,i,x,feet,target,maxWidth,maxHeight,depth,factor=1){
  const d=size(item.art,target,maxWidth),hover=item.art.hover?.09:0,cap=Math.min(1,maxHeight/(d.h*(1+hover)),maxWidth/d.w)*factor;
  d.w*=cap;d.h*=cap;const anchor=item.art.anchor,slotX=reflect(x);
  return {item,i,front:i===0,depth,cx:slotX+(anchor-.5)*d.w,slotX,feet,lift:d.h*hover,anchor,...d};
 }
 const ace=make(items[0],0,center,811,495,Math.min(span*.75,600),485,10);
 const out=[ace],count=n-1;
 // Paired wings first, raised inner silhouettes next, then a crown for six.
 const slots=count===1?[[.18,670,290,245,7]]:count===2?[[.18,680,300,260,7],[.82,680,300,260,6]]:count===3?[[.17,710,275,225,7],[.83,710,275,225,6],[.50,475,205,240,3]]:[[.15,731,255,220,7],[.85,731,255,220,6],[.31,560,280,230,5],[.69,560,280,230,4],[.50,437,170,195,3]];
 for(let k=0;k<count;k++){
  const [fraction,feet,target,maxW,depth]=slots[k];let best=null,bestScore=Infinity;
  for(const factor of [1,.92,.84,.75,.65,.55,.45])for(const dx of [0,-24,24,-48,48,-72,72,-96,96,-120,120])for(const dy of [0,-35,35,-70,70,-105,-140,-175]){
   const p=make(items[k+1],k+1,left+fraction*span+dx,feet+dy,target*.86,maxW*.94,target*.86,depth,factor),b=box(p);
   const l=side?1920-right:left,r=side?1920-left:right;
   if(b.x<l||b.x+b.w>r||b.y<265||b.y+b.h>804)continue;
   const o=occlusion(p,out);
   const score=4000*Math.max(0,o.head-.20)+4000*Math.max(0,o.body-.47)+100*Math.max(0,o.head-.035)+90*Math.max(0,o.body-.34)+o.body*8+(1-factor)*24+Math.abs(dx)*.035+Math.abs(dy)*.04;
   if(score<bestScore){best=p;bestScore=score;}
  }
  if(!best){const x=left+fraction*span;best=make(items[k+1],k+1,x,feet,100,100,100,depth);}
  out.push(best);
 }
 // All typography stays below the artwork. Order captions by physical wing.
 ace.labelX=reflect(center);ace.labelY=828;ace.labelWidth=span-20;
 const support=out.slice(1).sort((a,b)=>a.slotX-b.slotX),cols=Math.min(3,support.length);
 support.forEach((p,k)=>{const row=Math.floor(k/3),rowCount=Math.min(3,support.length-row*3),cell=span/rowCount;const l=side?1920-right:left;p.labelX=l+(k%3+.5)*cell;p.labelY=916+row*37;p.labelWidth=cell-12;});
 return out;
}
// Keep the chosen ace and all explicitly pinned slots. Choose automatic
// supports for shape variety, restrained palette compatibility and relevance.
function chooseEnsemble(ranked,pins=[],count=5){
 const pool=ranked.filter(p=>p?.art),n=Math.min(count,pool.length),slots=Array(n).fill(null),seen=new Set();
 for(let i=0;i<n;i++){const p=pool.find(p=>p.key===pins[i]);if(p&&!seen.has(p.key)){slots[i]=p;seen.add(p.key);}}
 if(n&&!slots[0]){slots[0]=pool.find(p=>!seen.has(p.key)&&!p.art.missing)||pool.find(p=>!seen.has(p.key));seen.add(slots[0].key);}
 const shape=p=>Math.log(Math.max(.12,p.art.w/p.art.h)),color=p=>p.art.appearance||[.5,.5,.5];
 const distance=(a,b)=>Math.hypot(...color(a).map((v,i)=>v-color(b)[i]));
 for(let i=1;i<n;i++)if(!slots[i]){
  let best=null,score=-Infinity;for(const [rank,p] of pool.entries()){
   if(seen.has(p.key))continue;
   const placed=slots.filter(Boolean),ace=slots[0],contrast=Math.min(...placed.map(q=>Math.min(1,Math.abs(shape(q)-shape(p)))));
   const palette=1-Math.min(1,Math.abs(distance(p,ace)-.33)/.8);
   // Broad silhouettes suit the outer wings; taller shapes fill the raised inner slots.
   const fit=i<=2?Math.min(1,p.art.w/p.art.h):Math.min(1,p.art.h/p.art.w);
   const value=1.2*contrast+.65*palette+.65*fit+.55/(1+rank*.25)+(p.predicted?.35:0)-(p.art.missing?100:0);
   if(value>score){score=value;best=p;}
  }if(best){slots[i]=best;seen.add(best.key);}
 }
 return slots.filter(Boolean);
}
function metrics(positions){
 let maxOverlap=0,faceOverlap=0,labelOverlap=0,artOverlap=0,minVisible=1,maxHeadOcclusion=0;
 for(const p of positions){
  const b=box(p),o=occlusion(p,positions.filter(q=>q.depth>p.depth));
  minVisible=Math.min(minVisible,1-o.body);maxHeadOcclusion=Math.max(maxHeadOcclusion,o.head);
  for(const q of positions){labelOverlap+=overlap(labelBox(p),box(q));if(p!==q){labelOverlap+=overlap(labelBox(p),labelBox(q));artOverlap+=overlap(b,box(q));if(!p.front&&q.front){maxOverlap=Math.max(maxOverlap,overlap(b,box(q))/(b.w*b.h));faceOverlap+=overlap({x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.34},box(q));}}}
 }
 return {maxOverlap,faceOverlap,labelOverlap,artOverlap,minVisible,maxHeadOcclusion};
}
window.LaminaGridLayout={formation,box,labelBox,metrics,size,chooseEnsemble};
})();