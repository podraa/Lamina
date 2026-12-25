// Walkable original championship hall. No account writes, rewards or trial state.
import {W,H,DIRECTIONS,ROUTES} from './victors-sorrow-engine.js';
export const LORE=Object.freeze({
 truth:{name:'Truth',legend:'Reshiram · Accept what is',rules:'Survey each trial and choose three companions before entering. Your party is locked; a wrong committed action resets the trial.',color:'#f18278',fill:'#f3ebe1',shadow:'#813b43'},
 ideals:{name:'Ideals',legend:'Zekrom · Shape what could be',rules:'Bring three active companions. Exchange up to two during each trial, and station companions to hold mechanisms. Experiment freely.',color:'#ffe42b',fill:'#252632',shadow:'#6c5a18'},
 corruption:{name:'Corruption',legend:'Kyurem · Bend what stands in your way',rules:'Bring all six companions. Experiment freely, but linked mechanisms change together and every alteration has consequences.',color:'#cde6f3',fill:'#78818e',shadow:'#425e76'}
});
export const PORTALS=Object.freeze([{key:'truth',x:2,y:1},{key:'ideals',x:6,y:1},{key:'corruption',x:10,y:1}]);
const TROPHY={key:'trophy',x:6,y:7},RELIC={key:'relic',x:6,y:4},objects=[TROPHY,RELIC,...PORTALS];
const valid=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<W&&y>=0&&y<H;
const direction=(dx,dy)=>DIRECTIONS.some(d=>d[0]===dx&&d[1]===dy);
export function prologueTile(x,y){
 if(!valid(x,y))return '#';
 const object=objects.find(o=>o.x===x&&o.y===y);if(object)return object.key;
 if(x===0||x===W-1||y<=1||y===H-1)return '#';
 if((x===1||x===11)&&(y===4||y===7))return '#';
 return '.';
}
export const createPrologue=(revisit=false)=>({x:6,y:revisit?3:9,facing:[0,-1],memories:revisit?3:0,chosen:null,title:revisit?'The doors await':'The silence after victory',message:revisit?'The Keeper’s memories have been restored. Approach any door to learn its rules, then enter when ready.':'The celebration is over. Six companions stand beside you. Something moves in the reflection of your trophy. Approach it and Interact.'});
export const prologueTarget=s=>prologueTile(s.x+s.facing[0],s.y+s.facing[1]);
export function prologuePrompt(s){
 const t=prologueTarget(s);
 if(t==='trophy')return {label:'Inspect trophy',title:'The championship trophy',body:'A lonely figure moves in the reflection.'};
 if(t==='relic')return {label:'Inspect relic',title:'The shattered relic',body:s.memories&1?'Three fragments of a broken promise remain.':'The trophy’s reflection may explain this relic.'};
 if(Object.hasOwn(LORE,t))return {label:s.memories===3?'Enter Path of '+LORE[t].name:'Inspect sealed door',title:LORE[t].legend,body:LORE[t].rules};
 return {label:'Interact',title:'',body:''};
}
export function prologueTransition(state,action){
 if(state.chosen)return state;
 const s={...state,facing:[...state.facing]};
 if(action.type==='move'||action.type==='face'){
  const {dx,dy}=action;if(!direction(dx,dy))return state;s.facing=[dx,dy];if(action.type==='move'&&prologueTile(s.x+dx,s.y+dy)==='.'){s.x+=dx;s.y+=dy;}return s;
 }
 if(action.type!=='interact')return state;
 const t=prologueTarget(s);
 if(t==='trophy'){
  s.memories|=1;s.title='The Keeper’s reflection';s.message='In the trophy you see a victor standing alone. The Keeper once wished for Victini’s promise of victory to mean that nothing precious could ever be lost. But companions parted, and memories faded. A shattered relic glows across the hall.';return s;
 }
 if(t==='relic'){
  if(!(s.memories&1)){s.title='A silent relic';s.message='The fragments are dark. Inspect the championship trophy first.';return s;}
  s.memories|=2;s.title='The three fragments';s.message='Reshiram held the truth of what was lost. Zekrom held the ideals of a future worth pursuing. Kyurem held the emptiness left by the Keeper’s desire to preserve the past. Three doors awaken. Four trials await beyond them; each path reaches the same sorrow.';return s;
 }
 if(Object.hasOwn(LORE,t)){
  if(s.memories!==3){s.title='The gate is sealed';s.message='Discover the trophy’s reflection and the shattered relic before entering.';return s;}
  s.chosen=t;s.x+=s.facing[0];s.y+=s.facing[1];s.title=LORE[t].legend;s.message='You step through the gateway.';return s;
 }
 return state;
}
// Tap-to-walk only approaches an object; entering a path is always deliberate.
export function prologuePath(s,x,y){
 if(!valid(x,y)||s.chosen)return null;
 const t=prologueTile(x,y);if(t==='#')return null;
 const queue=[{x:s.x,y:s.y,path:[]}],seen=new Set([s.y*W+s.x]);
 for(const v of queue){
  const dx=x-v.x,dy=y-v.y;
  if(t==='.'&&dx===0&&dy===0)return {path:v.path,face:null};
  if(t!=='.'&&direction(dx,dy))return {path:v.path,face:[dx,dy]};
  for(const [a,b] of DIRECTIONS){const xx=v.x+a,yy=v.y+b,k=yy*W+xx;if(prologueTile(xx,yy)==='.'&&!seen.has(k)){seen.add(k);queue.push({x:xx,y:yy,path:[...v.path,[a,b]]});}}
 }
 return null;
}
const T=32;
const rect=(c,x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h);};
function poly(c,pts,fill){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();}
function text(c,label,x,y,color,size=10){c.font='bold '+size+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(label,x,y);}
function arch(c,x,y,w,h,fill){c.fillStyle=fill;c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y+w/2);c.arc(x+w/2,y+w/2,w/2,Math.PI,0);c.lineTo(x+w,y+h);c.closePath();c.fill();}
export function paintPrologue(canvas,s){
 const c=canvas.getContext('2d');c.clearRect(0,0,W*T,H*T);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const ox=x*T,oy=y*T,t=prologueTile(x,y),seed=(x*17+y*13)%3;
  if(t==='#'){
   rect(c,ox,oy,T,T,'#181c28');rect(c,ox+1,oy+1,30,25,['#424354','#464959','#4f4f5d'][seed]);rect(c,ox+2,oy+2,28,3,'#8a8495');rect(c,ox+2,oy+26,28,4,'#232330');
   if(x===1||x===11){rect(c,ox+10,oy+6,12,18,'#8a7a70');rect(c,ox+8,oy+8,16,2,'#d6b284');}
   continue;
  }
  const rug=x>=5&&x<=7;
  rect(c,ox,oy,T,T,rug?['#46323e','#503946','#493642'][seed]:['#343747','#3a3e4c','#3c4050'][seed]);
  rect(c,ox,oy+31,T,1,'#232536');rect(c,ox+31,oy,1,T,'#232536');
  if(rug&&(x===5||x===7)){rect(c,ox+(x===5?2:28),oy+1,2,30,'#c2a277');}
  if(rug&&x===6&&y%2===0)poly(c,[[ox+16,oy+6],[ox+26,oy+16],[ox+16,oy+26],[ox+6,oy+16]],'#9a77843f');
 }
 // Three full-height, differently shaped and coloured monumental portals.
 for(const door of PORTALS){
  const p=LORE[door.key],cx=door.x*T+16,open=s.memories===3;
  rect(c,cx-36,4,72,54,'#191c29');arch(c,cx-31,4,62,54,p.shadow);arch(c,cx-27,7,54,49,p.fill);arch(c,cx-21,13,42,43,open?'#11141e':'#30313d');
  rect(c,cx-30,50,60,5,p.color);rect(c,cx-35,56,70,4,'#6e605d');
  if(door.key==='truth')poly(c,[[cx,20],[cx+7,33],[cx+1,42],[cx-8,36],[cx-4,28],[cx-3,34]],p.color);
  else if(door.key==='ideals')poly(c,[[cx+3,18],[cx-10,33],[cx-1,33],[cx-5,44],[cx+12,28],[cx+2,28]],p.color);
  else{poly(c,[[cx,19],[cx+11,30],[cx,44],[cx-11,30]],p.color);poly(c,[[cx,23],[cx+6,30],[cx,39],[cx-6,30]],'#526576');}
  if(!open){for(let k=-17;k<=17;k+=8)rect(c,cx+k,15,3,38,'#746c77a0');}
  else{rect(c,cx-20,55,40,3,p.color);rect(c,cx-16,59,32,2,p.color+'66');}
  rect(c,cx-31,65,62,14,'#242531e8');text(c,p.name.toUpperCase(),cx,72,p.color,9);
 }
 // The trophy and the memory fragment are physical, non-walkable objects.
 const bx=TROPHY.x*T,by=TROPHY.y*T,rx=RELIC.x*T,ry=RELIC.y*T;
 rect(c,bx+3,by+23,26,6,'#151823');rect(c,bx+6,by+20,20,6,'#c8a96d');
 poly(c,[[bx+9,by+6],[bx+23,by+6],[bx+21,by+16],[bx+16,by+20],[bx+11,by+16]],'#e6c278');
 rect(c,bx+6,by+7,4,8,'#b68c44');rect(c,bx+22,by+7,4,8,'#b68c44');rect(c,bx+15,by+16,3,6,'#ffde93');rect(c,bx+11,by+5,10,2,'#fff0be');
 rect(c,bx+1,by+30,30,12,'#191923e8');text(c,s.memories&1?'Read':'Trophy',bx+16,by+36,'#f6e0ae',9);
 rect(c,rx+3,ry+20,26,8,'#1b1725');rect(c,rx+5,ry+17,22,6,'#a59d91');
 for(const [i,color] of [[0,'#ff8d81'],[1,'#ffe464'],[2,'#c5e7ff']]){
  const px=rx+7+i*9,py=ry+8+(i%2)*2;poly(c,[[px,py-6],[px+4,py],[px+1,py+8],[px-4,py+2]],s.memories&1?color:'#676676');
 }
 rect(c,rx+2,ry+29,28,12,'#191923e8');text(c,s.memories&2?'Read':'Relic',rx+16,ry+35,'#efe6d4',9);
 // Draw the same traveller silhouette used in the trials.
 const x=s.x*T,y=s.y*T;rect(c,x+7,y+26,20,4,'#0006');rect(c,x+10,y+5,13,9,'#dfcdb4');rect(c,x+8,y+4,17,5,'#e9e3cf');rect(c,x+8,y+13,17,12,'#9b7293');rect(c,x+10,y+25,5,4,'#e5ded4');rect(c,x+19,y+25,5,4,'#e5ded4');
 const [dx,dy]=s.facing;rect(c,x+15+dx*13,y+15+dy*13,4,4,'#fff4bd');
 const target=prologueTarget(s);if(target!=='.'&&target!=='#'&&!s.chosen){c.strokeStyle='#ffe6ae';c.lineWidth=1.5;c.strokeRect(x+dx*T+2,y+dy*T+2,T-4,T-4);}
}
