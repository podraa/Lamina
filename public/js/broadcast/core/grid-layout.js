/* Fixed-coordinate broadcast formations. The ace and supporting lineup own separate artwork and
   label lane; artwork never shares space with another player's label. */
(function(){
'use strict';
function size(art,target,maxWidth){const base=target/art.h,vis=.5*art.h+.5*Math.sqrt(art.mass*1.25);const scale=Math.min(maxWidth/art.w,base*1.3,Math.max(base*.75,target/vis));return {w:art.w*scale,h:art.h*scale};}
function overlap(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));}
function box(p){return {x:p.cx-p.w*p.anchor,y:p.feet-p.lift-p.h,w:p.w,h:p.h};}
function labelBox(p){return {x:p.slotX-p.labelWidth/2,y:p.feet+12,w:p.labelWidth,h:p.front?40:42};}
function formation(items,side=0,single=false){
 const n=items.length;if(!n)return [];
 const left=single?180:70,right=single?1740:815,span=right-left;
 return items.map((item,i)=>{
  // One editorial hero, with the rest of the featured lineup in a quiet strip.
  const front=i===0,count=front?1:n-1,cell=span/count;
  const centre=left+(front?.5:i-.5)*cell,slotX=side?1920-centre:centre;
  const feet=front?(n===1?790:688):942;
  const maxHeight=front?(n===1?490:420):142;
  const d=size(item.art,front?(n===1?490:420):137,Math.min(cell-24,front?650:220));
  const hover=item.art.hover?.09:0,cap=Math.min(1,maxHeight/(d.h*(1+hover)));
  d.w*=cap;d.h*=cap;
  const anchor=item.art.anchor,cx=slotX+(anchor-.5)*d.w;
  return {item,i,front,cx,slotX,feet,lift:d.h*hover,anchor,labelWidth:Math.min(cell-10,front?680:300),...d};
 });
}
function metrics(positions){
 let maxOverlap=0,faceOverlap=0,labelOverlap=0,artOverlap=0;
 for(const p of positions){
  const b=box(p),face={x:b.x+b.w*.25,y:b.y,w:b.w*.5,h:b.h*.4};
  for(const q of positions){
   labelOverlap+=overlap(labelBox(p),box(q));
   if(p!==q){
    labelOverlap+=overlap(labelBox(p),labelBox(q));
    artOverlap+=overlap(b,box(q));
    if(!p.front&&q.front){maxOverlap=Math.max(maxOverlap,overlap(b,box(q))/(b.w*b.h));faceOverlap+=overlap(face,box(q));}
   }
  }
 }
 return {maxOverlap,faceOverlap,labelOverlap,artOverlap};
}
window.LaminaGridLayout={formation,box,labelBox,metrics,size};
})();