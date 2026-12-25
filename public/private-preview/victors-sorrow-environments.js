// Original environment artwork. Presentation only: the caller supplies the
// visible tile, never an unrevealed board or a solution. All shapes fit one cell.
const T=32;
const rect=(c,x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h);};
function poly(c,x,y,pts,fill){c.beginPath();pts.forEach(([a,b],i)=>i?c.lineTo(x+a,y+b):c.moveTo(x+a,y+b));c.closePath();c.fillStyle=fill;c.fill();}
function stroke(c,x,y,pts,color,width=1){c.beginPath();pts.forEach(([a,b],i)=>i?c.lineTo(x+a,y+b):c.moveTo(x+a,y+b));c.strokeStyle=color;c.lineWidth=width;c.stroke();}
function disc(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
const grain=(x,y)=>((x*73+y*37+x*y*13)%17)/16;
export const ENVIRONMENTS=Object.freeze({
 glass:{title:'The reflection chamber',floor:['#263e54','#2c455b','#314a5e'],edge:'#172e43',wall:'#132638',trim:'#a4c9dc'},
 vault:{title:'The counterweight vault',floor:['#493c3c','#504344','#554744'],edge:'#312b2f',wall:'#251f2a',trim:'#c09770'},
 water:{title:'The tidal chambers',floor:['#687e70','#708778','#788a77'],edge:'#365749',wall:'#123e50',trim:'#8fb6a0'},
 fractal:{title:'The folded lattice',floor:['#35304e','#403653','#3b3459'],edge:'#211b38',wall:'#160f29',trim:'#b9a5e4'},
 fusion:{title:'The convergence furnace',floor:['#423736','#483c3b','#393235'],edge:'#211e25',wall:'#271b21',trim:'#d08b51'}
});
export function environmentName(stage,chamber=0){return stage===4?'fusion':stage===3?'fractal':stage===2?'water':chamber===1?'vault':'glass';}
function glassFloor(c,x,y,d){
 const k=(d%2===0);stroke(c,x,y,[[2,30],[30,2]],'#5c839a33');stroke(c,x,y,[[0,11],[11,0]],'#b1d3de18');
 if(k){stroke(c,x,y,[[3,16],[16,3],[29,16],[16,29],[3,16]],'#95b9cc22');}
 rect(c,x+1,y+1,29,1,'#a5ccdf18');
}
function stoneFloor(c,x,y,d){
 const offset=d%3===1?12:20;
 rect(c,x+1,y+1,30,1,'#baceb33a');rect(c,x+1,y+16,30,1,'#284d4b88');
 rect(c,x+offset,y+1,1,15,'#25484b88');rect(c,x+32-offset,y+17,1,14,'#25484b88');
 for(let i=0;i<3;i++)rect(c,x+3+(d*3+i*9)%25,y+4+(d*7+i*5)%24,3,1,'#cbd6b832');
}
function vaultFloor(c,x,y,d){
 rect(c,x+2,y+2,28,28,'#9b76501b');stroke(c,x,y,[[2,10],[14,10],[14,2]],'#daa97424');
 rect(c,x+3,y+15,26,1,'#2c202c55');rect(c,x+((d%2)*12+8),y+16,1,14,'#35283388');
}
function fractalFloor(c,x,y,d){
 poly(c,x,y,[[2,2],[16,10],[30,2],[16,16]],'#a68add20');
 poly(c,x,y,[[2,30],[16,16],[30,30],[16,23]],'#100b2639');
 stroke(c,x,y,[[2,2],[16,16],[30,2]],'#9c89d135');stroke(c,x,y,[[2,30],[16,16],[30,30]],'#9c89d124');
 if(d%4===0)stroke(c,x,y,[[9,16],[16,9],[23,16],[16,23],[9,16]],'#c9b2ea30');
}
function forgeFloor(c,x,y,d){
 rect(c,x+2,y+2,28,28,'#b1a0920c');stroke(c,x,y,[[2,30],[2,2],[30,2]],'#a18e7a44');
 stroke(c,x,y,[[30,2],[30,30],[2,30]],'#14131a99');
 for(const [a,b] of [[5,5],[26,5],[5,26],[26,26]]){rect(c,x+a,y+b,2,2,'#a2896e');rect(c,x+a,y+b+2,2,1,'#14151a');}
 if(d%3===0)for(let k=8;k<=24;k+=4)rect(c,x+k,y+14,1,4,'#24202688');
}
function ripples(c,x,y,t,animate,deep=false){
 rect(c,x,y,T,T,deep?'#0b3345':'#215f75');
 for(let k=0;k<4;k++){
  const offset=animate?Math.sin(t/580+(x+y)/32+k*1.7)*2:0;
  const a=3+(k*6)%11+offset,b=5+k*7;
  rect(c,x+a,y+b,16,1,deep?'#2f75827a':'#8bd4dc99');
  rect(c,x+a+4,y+b+2,7,1,deep?'#1c5365':'#4699af');
 }
}
function moss(c,x,y,d){
 const a=3+d%6;
 rect(c,x+a,y+3,8,2,'#78946b');rect(c,x+a+3,y+5,8,2,'#67825f');
 rect(c,x+a+7,y+7,4,2,'#476b52');
}
function glassWall(c,x,y,d,t,animate,lit){
 rect(c,x,y,T,T,'#112133');rect(c,x+1,y+1,30,27,'#415b6d');rect(c,x+3,y+3,26,22,'#203c55');
 poly(c,x,y,[[4,3],[15,3],[4,19]],'#81adc66e');poly(c,x,y,[[28,4],[28,12],[12,25],[4,25]],'#8ecae545');
 rect(c,x+15,y+3,2,22,'#708fa4');rect(c,x+3,y+13,26,1,'#628194');
 rect(c,x+1,y+0,30,2,'#b2c6ce');rect(c,x+1,y+26,30,3,'#6f889e');rect(c,x+2,y+29,28,2,'#203246');
 if(lit&&d%5===0){rect(c,x+11,y+5,10,2,'#c4e8f7');rect(c,x+14,y+8,4,1,'#adcfdf');}
}
function vaultWall(c,x,y,d){
 rect(c,x,y,T,T,'#201e29');rect(c,x+1,y+1,30,25,'#6d5047');rect(c,x+2,y+2,28,3,'#ab8768');
 rect(c,x+2,y+14,28,1,'#352b30');rect(c,x+(d%2?10:22),y+5,1,9,'#392e32');rect(c,x+(d%2?22:10),y+15,1,11,'#392e32');
 rect(c,x+1,y+26,30,4,'#382d38');rect(c,x+2,y+30,28,1,'#96715566');
}
function waterWall(c,x,y,d,t,animate){
 ripples(c,x,y,t,animate,true);
 // Raised, solid stone barrier within the flooded channel (not a Surf tile).
 rect(c,x+1,y+1,30,14,'#294748');rect(c,x+2,y+2,28,3,'#afc3a8');
 rect(c,x+3,y+5,26,8,'#587065');rect(c,x+14,y+5,2,8,'#2f4c4a');
 rect(c,x+1,y+13,30,3,'#182e37');rect(c,x+4,y+16,24,2,'#0a2634b0');
 // Submerged buttresses, with moving water between the bridge piers.
 rect(c,x+3,y+17,4,8,'#456968');rect(c,x+25,y+17,4,8,'#456968');
 rect(c,x+3,y+25,4,2,'#132e3b');rect(c,x+25,y+25,4,2,'#132e3b');
 if(d%3===0)moss(c,x,y,d);
}
function fractalWall(c,x,y,d,t,animate,lit){
 rect(c,x,y,T,T,'#100d24');rect(c,x+1,y+1,30,1,'#655084');rect(c,x+1,y+30,30,1,'#493763');
 // Jagged crystal blocks over an opaque void; never a passage.
 const height=18+d%9;
 poly(c,x,y,[[3,27],[7,11],[15,1+d%5],[27,10],[29,25],[15,30]],'#493963');
 poly(c,x,y,[[7,11],[15,1+d%5],[15,height],[4,26]],'#8b72b0');
 poly(c,x,y,[[15,1+d%5],[27,10],[15,height]],'#b9a2d1');
 poly(c,x,y,[[15,height],[27,10],[29,25],[15,30]],'#302447');
 stroke(c,x,y,[[15,1+d%5],[15,height],[15,30]],'#d3c6f040');
 if(d%3===0){
  poly(c,x,y,[[2,27],[4,20],[8,15],[12,23],[10,30]],'#685597');
  poly(c,x,y,[[4,20],[8,15],[8,25],[2,27]],'#ab98d0');
 }else if(d%3===1){
  poly(c,x,y,[[20,26],[24,15],[29,12],[31,21],[28,30]],'#59457c');
  poly(c,x,y,[[24,15],[29,12],[28,24],[20,26]],'#9a81c4');
 }
 if(lit&&d%5===0){const a=animate?.35+.2*Math.sin(t/950+d):.45;rect(c,x+22,y+5,2,2,'rgba(211,194,255,'+a+')');}
}
function forgeWall(c,x,y,d,t,animate,lit){
 rect(c,x,y,T,T,'#231820');rect(c,x+1,y+1,30,27,'#4e3d3a');rect(c,x+2,y+2,28,3,'#866653');rect(c,x+3,y+5,26,20,'#2e282c');
 if(d%3===0){ // vent with internal orange glow
  rect(c,x+5,y+7,22,14,'#1c1921');const a=animate&&lit?.78+.2*Math.sin(t/400+d):.72;
  rect(c,x+6,y+9,20,10,'rgba(250,109,42,'+a+')');
  for(let k=7;k<27;k+=5)rect(c,x+k,y+7,3,14,'#392c2e');
  rect(c,x+5,y+21,22,1,'#c98048');
 }else{ // iron wall and riveted copper seam
  rect(c,x+4,y+6,24,18,'#56443f');stroke(c,x,y,[[4,23],[4,6],[28,6]],'#977558');
  rect(c,x+14,y+6,3,18,'#32282b');rect(c,x+15,y+6,1,18,'#ae7650');
  for(const p of [[6,8],[24,8],[6,20],[24,20]])rect(c,x+p[0],y+p[1],2,2,'#9b826e');
 }
 rect(c,x+1,y+26,30,4,'#221a21');rect(c,x+2,y+30,28,1,'#764127');
}
// Returns true for fully painted terrain. Unknown squares never depend on
// location, lighting, route, time, doors or any hidden board contents.
export function paintTerrain(c,name,t,x,y,{lit=false,animate=false,now=0}={}){
 const ox=x*T,oy=y*T,d=Math.round(grain(x,y)*16),p=ENVIRONMENTS[name]||ENVIRONMENTS.glass;
 if(t==='?'){rect(c,ox,oy,T,T,'#0d111b');rect(c,ox,oy+31,T,1,'#1b202b');rect(c,ox+31,oy,1,T,'#1b202b');return true;}
 if(t==='#'){
  ({glass:glassWall,vault:vaultWall,water:waterWall,fractal:fractalWall,fusion:forgeWall}[name]||glassWall)(c,ox,oy,d,now,animate,lit);
  return true;
 }
 rect(c,ox,oy,T,T,p.floor[d%3]);rect(c,ox,oy+31,T,1,p.edge);rect(c,ox+31,oy,1,T,p.edge);
 ({glass:glassFloor,vault:vaultFloor,water:stoneFloor,fractal:fractalFloor,fusion:forgeFloor}[name]||glassFloor)(c,ox,oy,d);
 if(t==='w'&&name==='water'){
  // Submerged but walkable stone; the lighter central paving differentiates
  // this from a deep Surf channel or an unreachable memory.
  ripples(c,ox,oy,now,animate);rect(c,ox+5,oy+5,22,22,'#709b8975');stroke(c,ox,oy,[[5,26],[5,5],[26,5]],'#d0dfb680');return true;
 }
 if(t==='.'&&name==='glass'&&lit&&d%6===0){
  const a=animate?.12+.12*Math.sin(now/740+d):.16;
  rect(c,ox+25,oy+4,2,2,'rgba(207,241,255,'+a+')');
 }
 return t==='.';
}
// Gate floor framing. Keep labels and puzzle logic in the game renderer.
export function paintGate(c,name,t,x,y,{delta=0,now=0,animate=false}={}){
 const ox=x*T,oy=y*T,p=ENVIRONMENTS[name];
 if(name==='water'){
  if(t==='~'){ripples(c,ox,oy,now,animate);rect(c,ox,oy,3,T,'#9db5a0');rect(c,ox+29,oy,3,T,'#9db5a0');}
  else{rect(c,ox+1,oy+1,30,30,t==='T'?'#263c44':'#718b77');rect(c,ox+2,oy+2,28,3,'#b4c5a2');rect(c,ox+2,oy+27,28,3,'#203e40');
   if(t==='T')for(let i=5;i<28;i+=6){rect(c,ox+i,oy+4,3,24,'#76968e');rect(c,ox+i,oy+4,1,24,'#b3ccba');}
   else for(let i=7;i<28;i+=6)rect(c,ox+3,oy+i,26,1,'#405e55');}
 }else if(name==='fractal'){
  rect(c,ox+1,oy+1,30,30,'#1a142d');
  poly(c,ox,oy,[[1,7],[7,1],[25,1],[31,7],[31,25],[25,31],[7,31],[1,25]],t==='j'?'#776189':t==='f'?'#6458a5':'#6e6091');
  poly(c,ox,oy,[[5,9],[9,5],[23,5],[27,9],[27,23],[23,27],[9,27],[5,23]],t==='j'?'#392a4c':t==='f'?'#1d1740':'#394c5d');
  if(t==='j'){stroke(c,ox,oy,[[5,5],[27,27]],'#bc9fc9',2);stroke(c,ox,oy,[[27,5],[5,27]],'#bc9fc9',2);}
  else if(t==='f'){stroke(c,ox,oy,[[3,17],[10,13],[16,20],[22,12],[29,16]],'#ccbdff',2);}
 }else if(name==='fusion'){
  const hot=delta>0,cold=delta<0,metal=hot?'#d18c53':cold?'#7dc8e4':'#b1a4a0';
  rect(c,ox+1,oy+1,30,30,'#211b20');rect(c,ox+2,oy+2,28,28,t==='z'?'#55515a':hot?'#694130':cold?'#244f63':'#5a514c');
  rect(c,ox+2,oy+2,28,3,t==='z'?'#9a9294':metal);rect(c,ox+2,oy+27,28,3,'#18171d');
  for(const a of [4,25]){rect(c,ox+a,oy+6,3,20,t==='z'?'#887f80':metal);}
  if(t==='z'){for(let i=8;i<26;i+=5)rect(c,ox+i,oy+4,2,24,'#9a8e8e');}
  else if(t==='c'){const a=animate?.5+.3*Math.sin(now/430+x+y):.7;rect(c,ox+8,oy+25,16,2,hot?'rgba(255,157,66,'+a+')':cold?'rgba(154,231,255,'+a+')':'#b4a697');}
 }else{rect(c,ox+2,oy+2,28,28,p.edge);rect(c,ox+3,oy+3,26,2,p.trim);}
}
export function paintPedestal(c,name,x,y,active){
 const ox=x*T,oy=y*T,p=ENVIRONMENTS[name];rect(c,ox+3,oy+8,26,21,p.edge);
 poly(c,ox,oy,[[3,8],[8,3],[24,3],[29,8],[29,24],[24,29],[8,29],[3,24]],p.trim);
 poly(c,ox,oy,[[6,9],[10,6],[22,6],[26,9],[26,23],[22,26],[10,26],[6,23]],active?'#4e665b':'#282737');
 // Off/on emitter ring is decorative around the existing memory glyph.
 const color=active?'#fff0b3':p.trim;for(const [a,b] of [[7,7],[25,7],[7,25],[25,25]])disc(c,ox+a,oy+b,1,color);
}
