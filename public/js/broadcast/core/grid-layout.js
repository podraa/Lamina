/* Fixed-coordinate broadcast formations. Each row owns an artwork and
   label lane; artwork never shares space with another player's label. */
(function(){
'use strict';
function size(art,target,maxWidth){const base=target/art.h,vis=.5*art.h+.5*Math.sqrt(art.mass*1.25);const scale=Math.min(maxWidth/art.w,base*1.3,Math.max(base*.75,target/vis));return {w:art.w*scale,h:art.h*scale};}
function overlap(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));}
function box(p){return {x:p.cx-p.w*p.anchor,y:p.feet-p.lift-p.h,w:p.w,h:p.h};}
function labelBox(p){return {x:p.slotX-p.labelWidth/2,y:p.feet+13,w:p.labelWidth,h:30};}
function formation(items,side=0,single=false){
 const n=items.length;if(!n)return [];
 const frontCount=Math.ceil(n/2),backCount=n-frontCount;
 // A wider single-team stage uses the same vertical lanes.
 const left=single?180:70,right=single?1740:815,span=right-left;
 return items.map((item,i)=>{
  const front=i<frontCount,k=front?i:i-frontCount,count=front?frontCount:backCount;
  // Equal slots reserve predictable name widths, even for narrow artwork.
  const cell=span/count,centre=left+(k+.5)*cell,slotX=side?1920-centre:centre;
  const feet=front?802:470;
  const maxHeight=front?(backCount?270:510):246;
  const target=front?(backCount?270:440):218;
  const d=size(item.art,target,Math.min(cell-28,front?540:310));
  const hover=item.art.hover?.09:0,cap=Math.min(1,maxHeight/(d.h*(1+hover)));
  d.w*=cap;d.h*=cap;
  const anchor=item.art.anchor,cx=slotX+(anchor-.5)*d.w;
  return {item,i,front,cx,slotX,feet,lift:d.h*hover,anchor,labelWidth:Math.min(cell-12,front?500:350),...d};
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