/* Visual-mass normalisation and depth-aware, fixed-coordinate formations. */
(function(){
'use strict';
const T=window.LaminaGridTokens;
function size(art,target,maxWidth){const base=target/art.h,vis=.5*art.h+.5*Math.sqrt(art.mass*1.25);const scale=Math.min(maxWidth/art.w,base*1.3,Math.max(base*.75,target/vis));return {w:art.w*scale,h:art.h*scale};}
function overlap(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));}
function box(p){return {x:p.cx-p.w*p.anchor,y:p.feet-p.lift-p.h,w:p.w,h:p.h};}
function validRear(p,front){const b=box(p),face={x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.4};return front.every(f=>{const q=box(f);return overlap(q,b)<=b.w*b.h*.18&&overlap(q,face)<1;});}
function formation(items,side=0,single=false){
 const N=items.length,frontCount=Math.ceil(N/2),backCount=N-frontCount;
 if(!N)return [];
 const left=single?180:58,right=single?1740:835,span=right-left,mirror=x=>side?1920-x:x;
 const gap=frontCount===1?0:10,frontBudget=span-gap*(frontCount-1);
 // Allocate width by artwork shape instead of forcing broad and narrow mons
 // into identical boxes. A wide Garchomp should not be smaller than Slowking.
 const dims=items.slice(0,frontCount).map((item,i)=>size(item.art,(N===1?520:N===2?440:420)*(i===0?1.14:1),span*.65));
 const fit=Math.min(1,frontBudget/dims.reduce((s,d)=>s+d.w,0));
 const frontH=dims.reduce((s,d)=>s+d.h*fit,0)/frontCount;
 const used=dims.reduce((s,d)=>s+d.w*fit,0)+gap*(frontCount-1);
 let cursor=left+(span-used)/2;
 const frontCentres=[];
 const out=items.map((item,i)=>{const front=i<frontCount,k=front?i:i-frontCount;
  let d,centre;
  if(front){d={w:dims[k].w*fit,h:dims[k].h*fit};const anchor=item.art.anchor;centre=cursor+d.w*anchor;frontCentres.push(centre);cursor+=d.w+gap;}
  else{const target=Math.min(350,Math.max(225,frontH*.91)),limit=Math.min(span/Math.max(1,backCount)*.9,frontBudget/frontCount*1.14);d=size(item.art,target,limit);centre=frontCount>1?mixCentre(frontCentres[k],frontCentres[Math.min(k+1,frontCount-1)]):left+span*.5;}
  const feet=front?803:560,maxVisualHeight=front&&backCount?440:feet-155,cap=Math.min(feet-155,maxVisualHeight)/(d.h*(item.art.hover?1.09:1));if(cap<1){d.w*=cap;d.h*=cap;}const lift=item.art.hover?d.h*.09:0;
  return {item,i,front,cx:mirror(centre),feet,lift,anchor:item.art.anchor,...d};
 });
 function mixCentre(a,b){return Number.isFinite(a)&&Number.isFinite(b)?(a+b)/2:left+span*.5;}
 for(const p of out){const l=single?70:side?1085:58,r=single?1850:side?1862:835;p.cx=Math.max(l+p.w*p.anchor,Math.min(r-p.w*(1-p.anchor),p.cx));}
 const fronts=out.filter(p=>p.front);
 if(side){let cursor=1920-(left+(span-used)/2);for(const p of fronts){p.cx=cursor-p.w*(1-p.anchor);cursor-=p.w+gap;}}

 for(const p of out.filter(p=>!p.front)){
  const orig={cx:p.cx,w:p.w,h:p.h,lift:p.lift};let found=false;
  for(const factor of [1,.96,.92,.88,.84,.78,.72]){for(const delta of [0,-35,35,-70,70,-105,105]){p.w=orig.w*factor;p.h=orig.h*factor;p.lift=orig.lift*factor;p.cx=orig.cx+delta;const b=box(p),l=single?70:side?1085:left,r=single?1850:side?1862:right;if(b.x<l||b.x+b.w>r)continue;if(validRear(p,fronts)){found=true;break;}}if(found)break;}
  // A very wide/awkward artwork can require a higher rear baseline. Preserve
  // front-row scale and all faces rather than forcing the image into a pile.
  if(!found){p.cx=orig.cx;p.w=orig.w*.78;p.h=orig.h*.78;p.lift=orig.lift*.78;p.feet=Math.min(p.feet,...fronts.map(q=>box(q).y))-12;if(p.feet-p.h-p.lift<155){const factor=Math.max(.2,(p.feet-155)/(p.h+p.lift));p.w*=factor;p.h*=factor;p.lift*=factor;}}
 }
 return out;
}
function metrics(positions){let maxOverlap=0,faceOverlap=0;for(const p of positions.filter(x=>!x.front)){const b=box(p),face={x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.4};for(const f of positions.filter(x=>x.front)){maxOverlap=Math.max(maxOverlap,overlap(b,box(f))/(b.w*b.h));faceOverlap+=overlap(face,box(f));}}return {maxOverlap,faceOverlap};}
window.LaminaGridLayout={formation,box,metrics,size};
})();