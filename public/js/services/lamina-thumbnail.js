/* Original, deterministic broadcast artwork. No external assets, AI calls,
 * cross-origin canvas dependencies or fabricated team crests. */
(function(){
'use strict';
const W=1280,H=720;
const colour=(v,fallback)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
const label=(v,max=160)=>typeof v==='string'?v.trim().slice(0,max):'';
function model(a,b,league,week,settings={}){
 if(!a?.name||!b?.name||a.name===b.name)return null;
 const n=String(week??'').trim().replace(/^week\s*/i,'');
 return {home:label(a.name),away:label(b.name),homeColour:colour(a.colour,'#245c9d'),awayColour:colour(b.colour,'#a03948'),league:label(league,70)||'League',week:settings.showWeek!==false&&n?'WEEK '+n.toUpperCase():'',subtitle:label(settings.subtitle,60).toUpperCase()||'PRE-GAME',showSubtitle:settings.showSubtitle!==false};
}
function fitName(ctx,name,maxWidth,maxSize=77,minSize=30){
 const words=name.toUpperCase().split(/\s+/).filter(Boolean);
 let best=null;
 const candidates=[[words.join(' ')]];
 for(let i=1;i<words.length;i++)candidates.push([words.slice(0,i).join(' '),words.slice(i).join(' ')]);
 for(const lines of candidates){
  let size=maxSize;
  while(size>minSize){ctx.font='italic 900 '+size+'px Arial, sans-serif';if(lines.every(x=>ctx.measureText(x).width<=maxWidth))break;size--;}
  ctx.font='italic 900 '+size+'px Arial, sans-serif';
  const width=Math.max(...lines.map(x=>ctx.measureText(x).width)),score=size-(lines.length-1)*5;
  if(!best||score>best.score)best={lines,size,width,score};
 }
 return best||{lines:[''],size:minSize,width:0};
}
function paint(canvas,m){
 if(!m)return false;
 canvas.width=W;canvas.height=H;
 const g=canvas.getContext('2d');if(!g)return false;
 const poly=(points,fill,stroke=null,width=1)=>{g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}};
 const ellipse=(x,y,rx,ry,fill,stroke=null,width=1)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}};
 const line=(x,y,x2,y2,color,width=1)=>{g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=color;g.lineWidth=width;g.stroke();};
 const text=(v,x,y,size,weight='700',color='#fff',italic=false,maxWidth=undefined)=>{g.font=(italic?'italic ':'')+weight+' '+size+'px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;if(maxWidth===undefined)g.fillText(v,x,y);else g.fillText(v,x,y,maxWidth);};
 const glow=(x,y,r,c)=>{const grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,c+'90');grad.addColorStop(0.42,c+'36');grad.addColorStop(1,c+'00');g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);};
 const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#080e19');bg.addColorStop(.55,'#182337');bg.addColorStop(1,'#080e17');g.fillStyle=bg;g.fillRect(0,0,W,H);
 glow(25,300,670,m.homeColour);glow(W-25,300,670,m.awayColour);
 // Soft stadium tiers and restrained perspective lighting.
 for(let i=0;i<3;i++){g.beginPath();g.moveTo(-80,259+i*96);g.quadraticCurveTo(W/2,503+i*78,W+80,259+i*96);g.strokeStyle=['#111a29','#273343','#111a29'][i];g.lineWidth=52;g.stroke();g.lineWidth=2;g.strokeStyle='#ffffff18';g.stroke();}
 let seed=5197;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<1650;i++){const x=rand()*W,y=275+Math.sin(x/W*Math.PI)*104+rand()*151;const r=.5+rand()*1.8;g.globalAlpha=.1+rand()*.22;ellipse(x,y,r,r,rand()>.7?'#b9ccdf':'#64758e');}g.globalAlpha=1;
 const floor=g.createLinearGradient(0,500,0,H);floor.addColorStop(0,'#16212c');floor.addColorStop(1,'#090e16');poly([[0,540],[640,506],[1280,540],[1280,H],[0,H]],floor);
 ellipse(640,655,230,54,null,'#b9c8d029',3);ellipse(640,655,46,12,null,'#b9c8d02b',3);line(410,655,870,655,'#b9c8d029',3);
 for(const [x,y,c] of [[75,95,m.homeColour],[1205,95,m.awayColour]]){glow(x,y,168,c);g.save();g.shadowBlur=23;g.shadowColor='#d5edff';for(let row=0;row<2;row++)for(let col=0;col<6;col++)ellipse(x-42+col*16,y-8+row*16,5.5,5.5,'#eaf4ff');g.restore();}
 // Edge flags and central wordmark; never fake a franchise logo.
 poly([[0,0],[108,0],[0,267]],m.homeColour+'65');poly([[W,0],[W-108,0],[W,267]],m.awayColour+'65');
 poly([[0,H],[95,H],[0,560]],m.homeColour+'55');poly([[W,H],[W-95,H],[W,560]],m.awayColour+'55');
 g.save();g.shadowColor='#000';g.shadowBlur=14;text('LAMINA',640,112,59,'900','#f5f7ff',true);g.restore();
 line(430,153,515,153,'#c3ae77',2);line(765,153,850,153,'#c3ae77',2);text(m.league.toUpperCase(),640,154,19,'700','#d9e0ef',false,235);
 if(m.week)text(m.week,640,205,23,'800','#c6cedf');
 // Angled metallic-bordered team plates. Their text is real Canvas type.
 const panel=(left,c,name)=>{
 const points=left?[[40,289],[614,289],[564,465],[16,465]]:[[666,289],[1264,289],[1240,465],[616,465]];
 const x=left?302:978;
 const grad=g.createLinearGradient(left?0:1280,289,640,465);grad.addColorStop(0,c);grad.addColorStop(.45,c+'d9');grad.addColorStop(1,'#101522');
 g.save();g.shadowColor='#000a';g.shadowBlur=30;poly(points,grad,'#d1bd896e',2);g.restore();
 const shine=g.createLinearGradient(0,289,0,465);shine.addColorStop(0,'#ffffff21');shine.addColorStop(.17,'#ffffff00');shine.addColorStop(.65,'#00000000');shine.addColorStop(1,'#00000066');poly(points,shine);
 line(left?46:672,291,left?609:1258,291,c,3);
 line(left?21:622,463,left?559:1236,463,c,3);
 const fit=fitName(g,name,490);
 g.save();g.shadowColor='#000b';g.shadowBlur=8;const step=fit.size*1.02;for(let i=0;i<fit.lines.length;i++)text(fit.lines[i],x,377+(i-(fit.lines.length-1)/2)*step,fit.size,'900','#f9fbff',true,490);g.restore();
 };
 panel(true,m.homeColour,m.home);panel(false,m.awayColour,m.away);
 const vs=g.createLinearGradient(0,334,0,420);vs.addColorStop(0,'#f7f7f4');vs.addColorStop(1,'#b8becb');poly([[599,334],[692,334],[669,420],[576,420]],vs,'#c2af80',2);text('VS',634,377,40,'900','#101827',true);
 if(m.showSubtitle){line(450,559,535,559,'#b9c5dc55',1);line(745,559,830,559,'#b9c5dc55',1);text(m.subtitle,640,559,22,'800','#edf1f7',false,200);}
 // Subtle vignette keeps the eye on the two team names.
 const vignette=g.createRadialGradient(640,355,300,640,355,780);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#0000006b');g.fillStyle=vignette;g.fillRect(0,0,W,H);
 return true;
}
function filename(m){return ('lamina-'+m.home+'-vs-'+m.away+(m.week?'-'+m.week:'')).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-+$/,'').slice(0,120)+'.png';}
window.LaminaThumbnail={model,fitName,paint,filename,width:W,height:H};
})();
