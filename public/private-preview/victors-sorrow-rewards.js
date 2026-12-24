// Original quest reward designs and deterministic completion replay. The
// gallery is private preview only; no production account grants are performed.
import {ROUTES,validParty,createRun,transition} from './victors-sorrow-engine.js';
import {createSanctuaryRun,sanctuaryTransition} from './victors-sorrow-sanctuary.js';
import {createFractalRun,createFusionRun,convergenceTransition} from './victors-sorrow-convergence.js';
export const PATHS=['truth','ideals','corruption'];
export const REWARDS=Object.freeze({
 truth:{name:'The Unbroken Reflection',crest:'Prism of Truth',banner:'A Clear Dawn',theme:'Whitefire',title:'Witness of Truth',relic:'The First Reflection',palette:['#f7f8fa','#e7ebef','#292d35','#ad2034'],description:'A white-hot prism and scarlet reflections; cool white surfaces with a crimson accent.'},
 ideals:{name:'The Living Promise',crest:'Compass of Ideals',banner:'Beyond the Horizon',theme:'Black Voltage',title:'Bearer of Ideals',relic:'The Living Promise',palette:['#0c0d0e','#1c1e21','#f7f8f9','#f4f43b'],description:'A black compass charged with electric-yellow arcs; near-black surfaces and a bright voltage accent.'},
 corruption:{name:'The Fractured Crown',crest:'Crown of the Hollow',banner:'Embers of the Hollow',theme:'Glacial Alloy',title:'Keeper of the Fracture',relic:'The Fractured Seal',palette:['#343b42','#56616b','#f7f9fb','#eff4f6'],description:'A fractured metallic halo with frost-white highlights; layered steel-grey surfaces.'},
 mastery:{name:'The Whole Reflection',crest:'Triune Relic',banner:'Where the Paths Meet',theme:null,title:'Victor Unbound',relic:'The Victor’s Sorrow',palette:['#20262c','#333b44','#f3f5f7','#d7dee3'],description:'The three paths joined in one keepsake. An exclusive crest, banner and title for collecting every path.'}
});
// Full workspace palette adapter, kept in the same manifest as the artwork.
// The caller must authorize the preview; these are never entitlement grants.
export function workspaceRewardPalette(key){
 const reward=REWARDS[key];if(!reward?.theme||!PATHS.includes(key))return null;
 const [bg,panel,text,accent]=reward.palette,extra={
  truth:{panelAlt:'#dce2e8',border:'#b8c1ca',textDim:'#525b65',accentText:'#ffffff',accent2:'#c72743'},
  ideals:{panelAlt:'#292d31',border:'#51565b',textDim:'#b8bec4',accentText:'#0c0d0e',accent2:'#ffff89'},
  corruption:{panelAlt:'#606c77',border:'#8d99a3',textDim:'#e2e8eb',accentText:'#343b42',accent2:'#cdd6de'}
 }[key];
 return {id:'victor-preview-'+key,name:reward.theme,group:'Site admin preview',description:reward.description,bg,panel,text,accent,...extra};
}
export const LEDGER_KEY='lamina.victors-sorrow.preview-clears.v1';
export function normalizeLedger(value){return Object.fromEntries(PATHS.map(r=>[r,Number.isSafeInteger(value?.[r])&&value[r]>0?Math.min(9999,value[r]):0]));}
export function recordPreviewClear(ledger,route){const counts=normalizeLedger(ledger);if(PATHS.includes(route))counts[route]=Math.min(9999,counts[route]+1);return counts;}
export const masteryEarned=ledger=>PATHS.every(r=>normalizeLedger(ledger)[r]>0);
export function newJourney(route){return {route,eligible:PATHS.includes(route),trials:[]};}
export function visitStage(journey,stage,current){if(journey&&(stage!==current||stage!==journey.trials.length+1))journey.eligible=false;return journey;}
export function appendTrial(journey,trace){if(!journey||!journey.eligible||trace?.stage!==journey.trials.length+1){if(journey)journey.eligible=false;return false;}journey.trials.push(trace);return true;}
const MOVEMENT=new Set(['move','face','use']),SIMPLE=new Set(['restart-room','anchor-cancel']);
function validAction(a){
 if(!a||typeof a!=='object')return false;
 if(MOVEMENT.has(a.type))return Number.isInteger(a.dx)&&Number.isInteger(a.dy)&&Math.abs(a.dx)+Math.abs(a.dy)===1;
 if(a.type==='select')return Number.isInteger(a.index)&&a.index>=0&&a.index<6;
 if(a.type==='swap')return [a.out,a.in].every(i=>Number.isInteger(i)&&i>=0&&i<6)&&a.out!==a.in;
 if(a.type==='anchor-confirm')return a.incoming===null||Number.isInteger(a.incoming)&&a.incoming>=0&&a.incoming<6;
 return SIMPLE.has(a.type);
}
// Server-compatible pure replay validation. Production must additionally
// bind this proof to an authenticated eligible account and an issued run;
// local preview counts are deliberately not accepted as account evidence.
export function verifyVictorClear(proof){
 if(!proof?.eligible||!PATHS.includes(proof.route)||!Array.isArray(proof.trials)||proof.trials.length!==4)return {ok:false,reason:'Four consecutive trials are required.'};
 const creators=[createRun,createSanctuaryRun,createFractalRun,createFusionRun],transitions=[transition,sanctuaryTransition,convergenceTransition,convergenceTransition];
 for(let i=0;i<4;i++){
  const trace=proof.trials[i];if(trace?.stage!==i+1||!validParty(proof.route,trace.party)||!Array.isArray(trace.actions)||trace.actions.length===0||trace.actions.length>8000)return {ok:false,reason:'Invalid trial record.'};
  let s=creators[i](proof.route,trace.party);for(const a of trace.actions){if(s.finished||s.failed||!validAction(a))return {ok:false,reason:'Invalid or excess action in trial '+(i+1)+'.'};s=transitions[i](s,a);if(s.failed)return {ok:false,reason:'A failed attempt cannot complete a trial.'};}
  if(!s.finished)return {ok:false,reason:'Trial '+(i+1)+' is not complete.'};
 }
 return {ok:true,route:proof.route};
}
const crimson='#e24756',voltage='#f4f43b',frost='#e1e8ed';
function path(ctx,points,fill,stroke,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}}
function line(ctx,points,color,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function circle(ctx,x,y,r,color,w=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();}
function emblem(ctx,key,cx,cy,r){
 const {palette:[bg,panel,ink,accent]}=REWARDS[key];ctx.save();ctx.translate(cx,cy);ctx.scale(r/68,r/68);
 const grad=ctx.createLinearGradient(-50,-58,53,64);grad.addColorStop(0,panel);grad.addColorStop(1,bg);
 if(key==='truth'){
  path(ctx,[[0,-66],[48,-31],[48,31],[0,66],[-48,31],[-48,-31]],grad,accent,3);
  path(ctx,[[0,-47],[31,0],[0,47],[-31,0]],'#f9fafb',accent,2);
  path(ctx,[[0,-47],[0,0],[-31,0]],'#c4cbd3');path(ctx,[[0,-47],[31,0],[0,0]],'#ffffff');
  path(ctx,[[0,0],[31,0],[0,47]],'#c72743');path(ctx,[[0,0],[0,47],[-31,0]],'#e4e8ec');
  line(ctx,[[0,-59],[0,59]],'#e24756',1);
  for(const side of [-1,1])line(ctx,[[side*36,-24],[side*42,0],[side*36,24]],accent,2);
 }else if(key==='ideals'){
  path(ctx,[[0,-66],[51,-43],[60,12],[34,47],[0,66],[-34,47],[-60,12],[-51,-43]],grad,accent,3);
  circle(ctx,0,0,39,'#b9b927',1.5);circle(ctx,0,0,32,'#555a38',1);
  path(ctx,[[0,-49],[11,-10],[43,1],[13,10],[0,49],[-13,10],[-43,1],[-11,-10]],'#f4f43b',accent,2);
  path(ctx,[[0,-49],[11,-10],[0,0]],'#ffffab');path(ctx,[[0,0],[13,10],[0,49]],'#b7b926');
  for(const side of [-1,1]){line(ctx,[[side*15,33],[side*36,18],[side*52,-9]],accent,3);line(ctx,[[side*15,43],[side*42,29]],'#ffff89',2);}
 }else if(key==='corruption'){
  path(ctx,[[0,-65],[38,-52],[58,-13],[47,38],[0,66],[-43,39],[-59,-9],[-39,-51]],grad,accent,2.5);
  for(let i=0;i<6;i++){const a=i*Math.PI/3-.65,b=a+.70;ctx.beginPath();ctx.arc(0,0,43,a,b);ctx.lineWidth=5;ctx.strokeStyle=i%2?'#a1adb7':'#eff4f6';ctx.stroke();}
  path(ctx,[[0,-39],[23,-10],[12,29],[0,41],[-21,15],[-14,-18]],'#bcc6ce',accent,1.5);
  path(ctx,[[0,-39],[7,-7],[-9,5],[-14,-18]],'#ffffff');path(ctx,[[7,-7],[23,-10],[12,29],[-4,15]],'#79858f');
  line(ctx,[[-16,-42],[-3,-18],[-9,5],[15,11],[4,40]],'#343b42',3);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.3;path(ctx,[[Math.cos(a)*49,Math.sin(a)*49],[Math.cos(a+.11)*58,Math.sin(a+.11)*58],[Math.cos(a+.22)*49,Math.sin(a+.22)*49]],accent);}
 }else{
  path(ctx,[[0,-67],[55,-34],[55,34],[0,67],[-55,34],[-55,-34]],grad,accent,3);
  [crimson,voltage,frost].forEach((c,i)=>{ctx.save();ctx.rotate(i*Math.PI*2/3);path(ctx,[[0,-51],[24,-12],[0,15],[-24,-12]],c,ink,1.2);ctx.restore();});
  path(ctx,[[0,-15],[13,7],[0,22],[-13,7]],'#f5f8fa',accent,2);circle(ctx,0,0,49,'#c8d1d7',1);
 }
 ctx.restore();
}
export function paintRewardCrest(canvas,key){const ctx=canvas.getContext('2d');if(!ctx||!REWARDS[key])return;ctx.clearRect(0,0,canvas.width,canvas.height);emblem(ctx,key,canvas.width/2,canvas.height/2,Math.min(canvas.width,canvas.height)*.46);}
export function paintRewardBanner(canvas,key){
 const ctx=canvas.getContext('2d');if(!ctx||!REWARDS[key])return;const w=canvas.width,h=canvas.height,{palette:[bg,panel,ink,accent]}=REWARDS[key];
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,bg);g.addColorStop(.5,panel);g.addColorStop(1,bg);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const glow=ctx.createRadialGradient(w/2,h*.52,8,w/2,h*.52,w*.45);glow.addColorStop(0,accent+'46');glow.addColorStop(1,bg+'00');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 if(key==='truth'){
  for(let side of [-1,1])for(let j=0;j<6;j++){const x=w/2+side*(130+j*44);path(ctx,[[x,h*.08],[x+side*46,h*.37],[x+side*31,h*.96],[x-side*14,h*.78]],j%2?accent+'12':ink+'0d',accent+'45',1);line(ctx,[[x+side*5,h*.12],[x+side*24,h*.48],[x-side*10,h*.91]],ink+'45',1);}
  for(let i=0;i<4;i++){line(ctx,[[0,h*.61+i*13],[w*.5,h*.54+i*6],[w,h*.61+i*13]],accent+(i===0?'b0':'42'),i===0?2.5:1);}for(const side of [-1,1])path(ctx,[[w/2+side*132,h*.84],[w/2+side*223,h*.25],[w/2+side*200,h*.76],[w/2+side*315,h*.1]],accent+'36',accent+'70',1);
 }else if(key==='ideals'){
  for(let j=0;j<7;j++){const y=h*.25+j*19;line(ctx,[[-25,y],[w*.16,y-22],[w*.23,y+15],[w*.34,y-37],[w*.43,y-12],[w*.55,y-44],[w*.63,y-5],[w*.76,y-42],[w+25,y-20]],accent+(j%3===0?'a0':'35'),j%3===0?2.5:1);}
  for(let j=0;j<7;j++){const x=w*.1+j*w*.13;line(ctx,[[x,h*.94],[x+110,h*.18]],accent+'29',1);}
 }else if(key==='corruption'){
  for(let j=0;j<18;j++){const side=j%2?-1:1,x=w/2+side*(142+(j*61)%310),y=20+(j*47)%(h-28),len=18+(j*13)%42;path(ctx,[[x,y-len],[x+side*len,y],[x-side*8,y+len]],j%3===0?accent+'7e':accent+'25',accent+'46',1);}
  for(let j=0;j<5;j++){const side=j%2?1:-1;line(ctx,[[w/2+side*120,0],[w/2+side*(175+j*30),h*.42],[w/2+side*(160+j*42),h*.8],[w/2+side*(240+j*35),h]],frost+'39',1.2);}
 }else{
  [crimson,voltage,frost].forEach((c,j)=>{for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(0,h*(.18+j*.27)+i*7);ctx.bezierCurveTo(w*.32,h*(.18+j*.27),w*.42,h*.54,w*.5,h*.5);ctx.bezierCurveTo(w*.65,h*.56,w*.76,h*(.82-j*.27),w,h*(.82-j*.27)+i*8);ctx.strokeStyle=c+'72';ctx.lineWidth=i===0?3:1;ctx.stroke();}});
 }
 // Fine, restrained engraving and an original central emblem.
 for(let i=0;i<110;i++){const x=(i*73+17)%w,y=(i*43+11)%h;ctx.fillStyle=accent+(i%7===0?'70':'21');ctx.fillRect(x,y,i%7===0?2:1,i%7===0?2:1);}
 circle(ctx,w/2,h/2,h*.42,accent+'58',1);circle(ctx,w/2,h/2,h*.44,accent+'25',1);
 emblem(ctx,key,w/2,h/2,h*.38);
 ctx.strokeStyle=accent+'75';ctx.lineWidth=1;ctx.strokeRect(8.5,8.5,w-17,h-17);ctx.strokeStyle=accent+'30';ctx.strokeRect(13.5,13.5,w-27,h-27);
}
