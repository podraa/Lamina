// Original, in-engine chapter transitions. No route changes the final destination.
const SCENES={
 1:{title:'What the glass remembered',next:'Water Under the Bridge',speaker:'The Keeper',lines:['I thought the crown would keep that day alive forever. But the reflection was only a memory.','When the glass clears, water begins to rise beneath it. The path into the drowned sanctuary opens. Something the Keeper could not bear to lose is still there.']},
 2:{title:'What the river carried',next:'Fractal Matters',speaker:'The Keeper',lines:['I tried to hold the day in place. Every gate I closed took something else from me.','The last tide reveals a stone mosaic. Its reflection breaks into impossible angles. Follow the pieces into the chamber where the Keeper tried to remake the past.']},
 3:{title:'One fire, three roads',next:'Trial by Fusion and Flames',speaker:'The Keeper',lines:['Truth remembers what was. Ideals imagine what could be. Corruption clings to what is missing. I needed all three to understand what I had become.','The fragments turn towards a single ember. Beyond the last door, one furnace awaits every traveller. Bring the three memories together, and let the Keeper make his final choice.']}
};
const ROUTE_LINES={
 truth:['“You did not ask the mirror to lie.”','“You let the water find its own level.”','“The truth survives even when the pieces do not fit perfectly.”'],
 ideals:['“You trusted your companions when the reflection gave you nothing.”','“You changed your course without losing sight of the shore.”','“The future can be different without erasing what came before.”'],
 corruption:['“You changed the reflection. Yet the memory beneath it remained.”','“You bent the tides. Now see what the water left behind.”','“Even the strongest will cannot control every consequence.”']
};
export function interlude(stage,route){const scene=SCENES[stage];return scene?{...scene,lines:[scene.lines[0],ROUTE_LINES[route]?.[stage-1]||'',scene.lines[1]]}:null;}
const palette=[['#081c26','#67bebd','#d6f0e3'],['#081b2c','#68c3ed','#b6e4f2'],['#21152e','#bc9def','#ffe4b4']];
export function paintInterlude(canvas,stage,elapsed=0,reduced=false){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,t=reduced?2:elapsed/1000,[dark,glow,light]=palette[stage-1]||palette[0],cx=w/2;
 c.fillStyle=dark;c.fillRect(0,0,w,h);
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,dark);sky.addColorStop(1,stage===3?'#402d39':'#183d48');c.fillStyle=sky;c.fillRect(0,0,w,h);
 // Receding passage columns frame the memory; the scene changes as the light advances.
 for(let i=0;i<6;i++){const k=i/6,x=24+i*29,y=18+i*15; c.fillStyle='rgba(3,10,17,.55)';c.fillRect(x,y,12-k*6,h-y);c.fillRect(w-x-12,y,12-k*6,h-y);c.strokeStyle=glow;c.globalAlpha=.14+k*.075;c.strokeRect(x,y,12-k*6,h-y);c.strokeRect(w-x-12,y,12-k*6,h-y);}
 c.globalAlpha=1;
 const shine=c.createRadialGradient(cx,h*.44,8,cx,h*.44,h*.48);shine.addColorStop(0,glow+'99');shine.addColorStop(1,glow+'00');c.fillStyle=shine;c.fillRect(0,0,w,h);
 // Chapter-specific moving scenery: reflecting glass, moving water, rotating fragments.
 if(stage===1){
  c.strokeStyle=light;c.lineWidth=2;c.strokeRect(cx-69,h*.17,138,h*.55);
  for(let i=0;i<9;i++){const x=cx-62+(i*43)%124,y=h*.2+(i*29)%114;c.fillStyle=glow+'44';c.beginPath();c.moveTo(x,y);c.lineTo(x+34,y+15);c.lineTo(x+5,y+49);c.closePath();c.fill();c.strokeStyle=light+'88';c.stroke();}
 }else if(stage===2){
  for(let i=0;i<10;i++){const y=h*.43+i*12;c.beginPath();for(let x=0;x<=w;x+=5){const yy=y+Math.sin(x*.035+t*1.6+i*.5)*4;if(x===0)c.moveTo(x,yy);else c.lineTo(x,yy);}c.strokeStyle=i%2?glow+'55':light+'77';c.stroke();}
 }else{
  for(let i=0;i<3;i++){const a=t*.35+i*2*Math.PI/3,x=cx+Math.cos(a)*62,y=h*.38+Math.sin(a)*42;c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(0,-21);c.lineTo(17,10);c.lineTo(-14,17);c.closePath();c.fillStyle=['#f9d5bc','#f5dc7e','#c6c9da'][i];c.shadowColor=c.fillStyle;c.shadowBlur=16;c.fill();c.restore();}
  c.shadowBlur=0;
 }
 // A small keeper and the traveller are silhouettes, not copied sprites.
 const floor=h*.82;
 c.fillStyle='#071016';c.fillRect(0,floor,w,h-floor);
 const kx=cx+38,ky=floor-14+Math.sin(t*1.3)*2;
 c.fillStyle='#253c45';c.beginPath();c.moveTo(kx,ky-55);c.lineTo(kx-16,ky);c.lineTo(kx+16,ky);c.closePath();c.fill();c.strokeStyle=light+'aa';c.stroke();
 c.fillStyle='#e0c5a1';c.fillRect(cx-39,floor-27,11,9);c.fillStyle='#50475b';c.fillRect(cx-41,floor-18,15,14);c.fillStyle='#151e29';c.fillRect(cx-41,floor-4,6,5);c.fillRect(cx-32,floor-4,6,5);
 for(let i=0;i<14;i++){const x=(i*59+Math.sin(t*.55+i)*18+w)%w,y=(h-i*23-t*(reduced?0:8)+h*100)%h;c.globalAlpha=.2+.55*(.5+.5*Math.sin(t+i));c.fillStyle=light;c.fillRect(x,y,2,2);}c.globalAlpha=1;
}
