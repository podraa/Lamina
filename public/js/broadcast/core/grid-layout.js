/* Ensemble poster: depth-ordered silhouettes, one ace, separate caption rail. */
(function(){
'use strict';
function size(art,target,maxWidth){const base=target/art.h,vis=.5*art.h+.5*Math.sqrt(art.mass*1.25);const scale=Math.min(maxWidth/art.w,base*1.3,Math.max(base*.75,target/vis));return {w:art.w*scale,h:art.h*scale};}
// Match optical size (height plus visible alpha mass), not padded source boxes.
// One common target is constrained by the most difficult shape in the pair.
function opticalSize(art){return .60*art.h+.40*Math.sqrt(Math.max(1,art.mass||art.w*art.h*.65));}
function pairedAceSizes(arts,{width=610,height=535,target=480}={}){
 const valid=arts.filter(a=>a&&a.w>0&&a.h>0);
 const common=Math.min(target,...valid.map(a=>opticalSize(a)*Math.min(width/a.w,height/a.h)));
 return arts.map(a=>{const k=common/opticalSize(a);return {w:a.w*k,h:a.h*k,optical:common};});
}
function contain(art,b){const k=Math.min(b.w/art.w,b.h/art.h),w=art.w*k,h=art.h*k;return {x:b.x+(b.w-w)/2,y:b.y+b.h-h,w,h};}
function overlap(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));}
function box(p){return {x:p.cx-p.w*p.anchor,y:p.feet-p.lift-p.h,w:p.w,h:p.h};}
function labelBox(p){return p.front?{x:p.labelX-p.labelWidth/2,y:p.labelY,w:p.labelWidth,h:52}:null;}
// Union of covered rectangles, not a sum that double-counts overlapping layers.
function covered(b,others){const clips=others.map(q=>({x:Math.max(b.x,q.x),y:Math.max(b.y,q.y),r:Math.min(b.x+b.w,q.x+q.w),d:Math.min(b.y+b.h,q.y+q.h)})).filter(q=>q.r>q.x&&q.d>q.y);const xs=[...new Set(clips.flatMap(q=>[q.x,q.r]))].sort((a,b)=>a-b);let area=0;for(let i=1;i<xs.length;i++){const a=xs[i-1],z=xs[i],ys=clips.filter(q=>q.x<z&&q.r>a).map(q=>[q.y,q.d]).sort((a,b)=>a[0]-b[0]);let total=0,end=-Infinity;for(const [y,d] of ys){total+=Math.max(0,d-Math.max(y,end));end=Math.max(end,d);}area+=(z-a)*total;}return area;}
function occlusion(p,near){const b=box(p),face={x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.34},others=near.map(box);return {body:covered(b,others)/(b.w*b.h),head:covered(face,others)/(face.w*face.h)};}
// Final poster contract: exactly one hero and at most two atmospheric
// wings, within a single compact silhouette. No separate supporting row.
const MAX_SUPPORT=2;
function formation(items,side=0,single=false,aceSize=null){
 if(!items.length)return [];
 const left=single?460:70,right=single?1460:815,span=right-left,center=(left+right)/2;
 const reflect=x=>side?1920-x:x;
 function make(item,i,x,feet,target,maxWidth,maxHeight,depth,factor=1){
  const art=i===0?(item.stageArt||item.art):item.art,d=i===0&&aceSize?{...aceSize}:size(art,target,maxWidth),hover=art.hover?.09:0,cap=i===0&&aceSize?1:Math.min(1,maxHeight/(d.h*(1+hover)),maxWidth/d.w)*factor;
  d.w*=cap;d.h*=cap;const anchor=(i===0&&aceSize?.optical!=null)? .5:art.anchor,slotX=reflect(x);
  return {item,i,front:i===0,depth,cx:slotX+(anchor-.5)*d.w,slotX,feet,lift:d.h*hover,anchor,...d};
 }
 const ace=make(items[0],0,center,824,540,Math.min(span*.82,650),535,10);
 const out=[ace],ab=box(ace),l=side?1920-right:left,r=side?1920-left:right;
 // The wing should intersect the ace's footprint, not float beside it.
 // Prefer upper-shoulder framing and modest visible area. If an asset
 // cannot fit without breaking the composition, leave that wing empty.
 for(let k=0;k<Math.min(MAX_SUPPORT,items.length-1);k++){
  const item=items[k+1];if(item.art.missing)continue;
  const sign=k===0?-1:1,offset=Math.min(205,Math.max(115,ab.w*.36));
  let best=null,bestScore=Infinity;
  for(const factor of [1,.94,.87,.8,.72,.64])for(const dx of [0,-22,22,-44,44,-66,66])for(const dy of [0,-35,35,-70,70,-105]){
   const x=center+sign*(offset+dx),p=make(item,k+1,x,Math.min(686,ab.y+ab.h*.64)+dy,310,Math.min(span*.41,320),325,7-k,factor),b=box(p);
   const o=occlusion(p,out),heroOverlap=overlap(b,ab)/(b.w*b.h),area=b.w*b.h,heroArea=ab.w*ab.h;
   if(b.x<l||b.x+b.w>r||b.y<265||b.y+b.h>760||Math.abs(p.slotX-ace.slotX)>250||o.body>.76||heroOverlap<.10||area>heroArea*.95)continue;
   const score=45*Math.abs(heroOverlap-.40)+65*Math.max(0,o.body-.58)+35*Math.max(0,o.head-.42)+15*(1-factor)+Math.abs(dx)*.045+Math.abs(dy)*.045;
   if(score<bestScore){best=p;bestScore=score;}
  }
  if(best)out.push(best);
 }
 ace.labelX=reflect(center);ace.labelY=851;ace.labelWidth=span-20;
 return out;
}
// Keep the chosen ace and all explicitly pinned slots. Choose automatic
// supports for shape variety, restrained palette compatibility and relevance.
function chooseEnsemble(ranked,pins=[],count=MAX_SUPPORT+1){
 const pool=ranked.filter(p=>p?.art),n=Math.min(MAX_SUPPORT+1,count,pool.length),slots=Array(n).fill(null),seen=new Set();pins=pins.slice(0,n);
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
   const fit=1-Math.min(1,Math.abs(shape(p))*.65);
   const trial=slots.slice();trial[i]=p;const arranged=formation(trial.filter(Boolean));const fits=arranged.some(q=>q.item.key===p.key);const value=(fits?8:0)+.55*contrast+1.0*palette+1.15*fit+.70/(1+rank*.25)+(p.predicted?.35:0)-(p.art.missing?100:0);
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
  for(const q of positions){if(p.front)labelOverlap+=overlap(labelBox(p),box(q));if(p!==q){if(p.front&&q.front)labelOverlap+=overlap(labelBox(p),labelBox(q));artOverlap+=overlap(b,box(q));if(!p.front&&q.front){maxOverlap=Math.max(maxOverlap,overlap(b,box(q))/(b.w*b.h));faceOverlap+=overlap({x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.34},box(q));}}}
 }
 const ace=positions.find(p=>p.front),supports=positions.filter(p=>!p.front);return {maxOverlap,faceOverlap,labelOverlap,artOverlap,minVisible,maxHeadOcclusion,supportCount:supports.length,captionCount:ace?1:0,maxWingDistance:ace?Math.max(0,...supports.map(p=>Math.abs(p.slotX-ace.slotX))):0};
}
window.LaminaGridLayout={formation,box,labelBox,metrics,size,pairedAceSizes,opticalSize,contain,chooseEnsemble,MAX_SUPPORT};
})();