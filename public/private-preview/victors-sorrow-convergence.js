// Original spatial and thermal trials. Pure, deterministic, offline state.
// The finale uses identical geometry, memories and ending for every route.
import {MOVES,ROUTES,W,H,DIRECTIONS,validParty} from './victors-sorrow-engine.js';
const centres=[2,5,8].flatMap(y=>[2,6,10].map(x=>[x,y]));
const regionNames=['NW','N','NE','W','Centre','E','SW','S','SE'];
const nodes=[1,3,4,5,7],fixed={0:6,2:12,6:3,8:9};
const phaseConfig=[
 {shapes:[3,3,3,3,3],angles:[0,2,3,2,0],targets:[0,2],goal:2},
 {shapes:[7,3,3,5,3],angles:[2,1,0,1,2],targets:[8],goal:1}
];
const heatDeltas=[-1,2,0,-2,-2,0,1,2,0,2,2,-2],paired={0:11,11:0,2:9,9:2};
const edges=[];
for(let r=0;r<3;r++)for(let c=0;c<2;c++){const a=r*3+c,b=a+1;edges.push({a,b,d:1,e:3,x:4+4*c,y:centres[a][1]});}
for(let r=0;r<2;r++)for(let c=0;c<3;c++){const a=r*3+c,b=a+3;edges.push({a,b,d:2,e:0,x:centres[a][0],y:r===0?3:7});}
const cores=[
 {name:'Ember of the Past',from:6,to:2,start:2,target:4},
 {name:'Ember of the Possible',from:0,to:8,start:4,target:1},
 {name:'Ember of the Empty',from:8,to:4,start:1,target:5}
];
const START=[2,9],LAMP=[1,8],EXIT=[5,6];
const at=(p,x,y)=>p[0]===x&&p[1]===y;
const shrine=n=>[centres[n][0]+1,centres[n][1]===2?1:centres[n][1]===8?9:6];
const dial=n=>[centres[n][0]+1,centres[n][1]===2?1:centres[n][1]===8?9:4];
const source=n=>[centres[n][0]-1,centres[n][1]===2?1:centres[n][1]===8?9:4];
const valid=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>0&&x<W-1&&y>0&&y<H-1;
const gateIndex=(x,y)=>edges.findIndex(e=>e.x===x&&e.y===y);
const roomAt=(x,y)=>!valid(x,y)||x===4||x===8||y===3||y===7?-1:(y<3?0:y<7?1:2)*3+(x<4?0:x<8?1:2);
const position=s=>{const n=roomAt(s.x,s.y);return n>=0?n:edges[gateIndex(s.x,s.y)]?.a??6;};
const other=(edge,n)=>edge.a===n?edge.b:edge.b===n?edge.a:-1;
const rot=(v,n)=>((v<<n)|(v>>(4-n)))&15;
const portMask=(s,n)=>Object.hasOwn(fixed,n)?fixed[n]:rot(phaseConfig[s.phase].shapes[nodes.indexOf(n)],s.angles[nodes.indexOf(n)]);
const fractalOpen=(s,i)=>{const e=edges[i];return Boolean(portMask(s,e.a)&(1<<e.d))&&Boolean(portMask(s,e.b)&(1<<e.e));};
const air=i=>i===6||i===8;
const pop=n=>n.toString(2).split('1').length-1;
const revealed=(s,n)=>Boolean(s.seen&(1<<n));
const visibleGate=(s,e)=>revealed(s,e.a)||revealed(s,e.b);
const phaseMemory=(s,i)=>Boolean(s.memories&(1<<(s.phase*2+i)));
const phaseDone=s=>s.phase===0?(s.memories&3)===3:Boolean(s.memories&4);
const activeCore=s=>cores[s.echoes];
const needed=i=>heatDeltas[i]>0?2:heatDeltas[i]<0?3:1;
const copy=s=>({...s,party:[...s.party],initialParty:[...s.initialParty],angles:[...s.angles],facing:[...s.facing]});
const finish=(s,message)=>({...s,message});
function create(stage,route,party){
 if(!validParty(route,party))throw Error('Invalid trial party');
 return {stage,version:1,route,party:[...party],initialParty:[...party],active:party[0],x:START[0],y:START[1],facing:[0,-1],lit:false,seen:1<<6,chamber:0,phase:0,angles:[...phaseConfig[0].angles],memories:0,echoes:0,carrying:false,heat:null,used:0,tempered:false,swapsLeft:ROUTES[route].swaps,attempts:0,finished:false,failed:false,message:stage===3?'An unlit survey lamp overlooks a folded lattice.':'A silent furnace stands at the centre of nine chambers. Illuminate the map before moving a core.'};
}
export const createFractalRun=(route,party)=>create(3,route,party);
export const createFusionRun=(route,party)=>create(4,route,party);
const reject=(s,msg)=>s.route==='truth'?{...create(s.stage,s.route,s.initialParty),attempts:s.attempts+1,failed:true,message:msg+' The whole trial has reset.'}:finish(s,msg);
export const convergenceScouting=(stage,route)=>stage===3?
 'Bring Flash to illuminate the lattice, Strength to rotate chambers and Fly to cross the marked fissures.'+(route==='ideals'?' Cut can turn a chamber counterclockwise; exchange a companion when needed.':route==='corruption'?' Each dial also turns its linked dial in the opposite direction.':' Survey both folds before committing.'):
 'Bring Flash for warming ducts, Surf for cooling ducts and Strength for neutral ducts. Carry one core at a time; a duct seals behind each crossing.'+(route==='ideals'?' Cut can replace Strength in neutral ducts and reverse one non-neutral duct per core.':route==='corruption'?' A paired duct seals whenever its partner is used.':' Every committed crossing must leave a viable route.');
export function convergenceSurvey(stage,route,current=null,fold=0){
 const s=current?copy(current):create(stage,route,route==='corruption'?[0,1,2,3,4,5]:stage===3?[1,2,5]:[1,2,3]);
 s.lit=true;s.seen=511;
 if(stage===3&&s.phase!==fold){s.phase=fold;s.chamber=fold;s.angles=[...phaseConfig[fold].angles];}
 return s;
}
export function convergenceTile(s,x,y){
 if(!valid(x,y))return '#';
 const n=roomAt(x,y),i=gateIndex(x,y);
 if(!s.lit){if(at(LAMP,x,y))return 'L';return n===6?'.':'?';}
 if(i>=0){const e=edges[i];if(!visibleGate(s,e))return '?';if(s.stage===3)return fractalOpen(s,i)?air(i)?'f':'g':'j';return s.carrying?(s.used&(1<<i)?'z':'c'):'g';}
 if(n<0)return '#';if(!revealed(s,n))return '?';
 if(at(LAMP,x,y))return 'L';
 if(at(EXIT,x,y))return s.echoes===3?'E':'#';
 if(s.stage===3){
  if(nodes.includes(n)&&at(dial(n),x,y))return 'd';
  const ix=phaseConfig[s.phase].targets.indexOf(n);if(ix>=0&&at(shrine(n),x,y))return phaseMemory(s,ix)?'Y':'O';
 }else{
  const c=activeCore(s);
  if(c&&!s.carrying&&n===c.from&&at(source(n),x,y))return 'k';
  if(c&&n===c.to&&at(shrine(n),x,y))return 'a';
  if(cores.slice(0,s.echoes).some(v=>v.to===n)&&at(shrine(n),x,y))return 'Y';
 }
 return '.';
}
export function convergenceGateInfo(s,x,y){
 const i=gateIndex(x,y);if(i<0)return null;const e=edges[i];
 if(s.stage===3)return {id:i,label:air(i)?'Fly':fractalOpen(s,i)?'↔':'×',open:fractalOpen(s,i),air:air(i)};
 const delta=heatDeltas[i];return {id:i,label:delta>0?'+'+delta:String(delta),delta,skill:needed(i),pair:s.route==='corruption'&&paired[i]!==undefined?paired[i]:null,used:Boolean(s.used&(1<<i))};
}
export function fractalDialInfo(s,x,y){const n=roomAt(x,y);if(n<0||!nodes.includes(n)||!at(dial(n),x,y))return null;const i=nodes.indexOf(n);return {label:String.fromCharCode(65+i),mask:portMask(s,n),linked:s.route==='corruption'?String.fromCharCode(65+(i+2)%5):null};}
export const fusionStatus=s=>({core:activeCore(s)?.name??'All cores restored',heat:s.heat,target:activeCore(s)?.target??null,initial:activeCore(s)?.start??null,carrying:s.carrying,tempered:s.tempered});
const roomReach=(s,n)=>{const seen=new Set([n]),q=[n],fly=s.route!=='truth'||s.party.includes(5);for(const v of q)for(let i=0;i<edges.length;i++){const w=other(edges[i],v);if(w>=0&&!seen.has(w)&&fractalOpen(s,i)&&(!air(i)||fly)){seen.add(w);q.push(w);}}return seen;};
function rotateDial(s,n,dir){const i=nodes.indexOf(n),angles=[...s.angles];angles[i]=(angles[i]+dir+4)%4;if(s.route==='corruption'){const j=(i+2)%5;angles[j]=(angles[j]+3)%4;}return {...s,angles};}
// Search the current fold only. Movements/inspection are free; all equally
// short exact solutions are accepted. The second fold is fully independent.
export function fractalPlan(s){
 if(!s.lit)return null;
 const cfg=phaseConfig[s.phase],q=[{state:s,n:position(s),path:[]}],seen=new Set();
 for(let j=0;j<q.length;j++){
  const {state:v,n,path}=q[j],reg=roomReach(v,n),key=v.angles.join('')+'|'+Math.min(...reg)+'|'+v.memories;
  if(seen.has(key))continue;seen.add(key);
  if(phaseDone(v)&&(v.phase===0||reg.has(4)))return path;
  cfg.targets.forEach((r,i)=>{if(reg.has(r)&&!phaseMemory(v,i))q.push({state:{...v,memories:v.memories|1<<(v.phase*2+i)},n:r,path:[...path,{type:'claim',at:shrine(r)}]});});
  for(const r of nodes)if(reg.has(r))for(const dir of v.route==='ideals'?[1,-1]:[1])q.push({state:rotateDial(v,r,dir),n:r,path:[...path,{type:'rotate',at:dial(r),skill:dir===1?1:4}]});
 }
 return null;
}
function heatNext(s,i,reverse=false){
 if(!s.carrying||s.used&(1<<i)||reverse&&(s.route!=='ideals'||s.tempered||!heatDeltas[i]))return null;
 const heat=s.heat+heatDeltas[i]*(reverse?-1:1);if(heat<0||heat>6)return null;
 return {...s,heat,used:s.used|1<<i|(s.route==='corruption'&&paired[i]!==undefined?1<<paired[i]:0),tempered:s.tempered||reverse};
}
// Exact bounded transport planning, with one-use ducts and optional Ideals
// reversal. Truth accepts any route that remains physically solvable.
export function fusionPlan(s){
 const c=activeCore(s);if(!s.carrying||!c)return null;
 const q=[{state:s,n:position(s),path:[]}],seen=new Set();
 for(let j=0;j<q.length;j++){
  const {state:v,n,path}=q[j],key=n+'|'+v.heat+'|'+v.used+'|'+Number(v.tempered);
  if(seen.has(key))continue;seen.add(key);
  if(n===c.to&&v.heat===c.target)return [...path,{type:'deposit',at:shrine(c.to)}];
  for(let i=0;i<edges.length;i++){const e=edges[i],w=other(e,n);if(w<0)continue;
   for(const reverse of v.route==='ideals'&&v.party.includes(4)?[false,true]:[false]){
    if(v.route==='truth'&&!v.party.includes(needed(i)))continue;
    const skill=reverse||v.route==='ideals'&&needed(i)===1&&!v.party.includes(1)&&v.party.includes(4)?4:needed(i);if(!v.party.includes(skill))continue;
    const next=heatNext(v,i,reverse);if(next)q.push({state:next,n:w,path:[...path,{type:'duct',at:[e.x,e.y],skill,edge:i,reverse}]});
   }
  }
 }
 return null;
}
export function convergenceChart(s){
 if(s.stage===3){
  return ['Match adjacent doorway arms to open a passage. Cw = Strength; '+(s.route==='ideals'?'Cut = counterclockwise.':'clockwise only.')+' Fly crosses the marked fissures.',...nodes.map((n,i)=>{const mask=portMask(s,n);return String.fromCharCode(65+i)+' · '+regionNames[n]+': '+['N','E','S','W'].filter((_,d)=>mask&(1<<d)).join(' / ')+(s.route==='corruption'?' · linked '+String.fromCharCode(65+(i+2)%5):'');}),s.phase===0?'Restore the two upper memories to unfold the deeper pattern.':'Restore the southeast memory, then reach the centre exit.'];
 }
 const c=activeCore(s);
 return [c?c.name+' · '+regionNames[c.from]+' → '+regionNames[c.to]+' · start '+c.start+', target '+c.target:'All three cores restored. Return to the centre.', 'Carry a core through unused ducts. Heat must always stay between 0 and 6. Empty-handed travel never consumes a duct.',...edges.map((e,i)=>regionNames[e.a]+' ↔ '+regionNames[e.b]+': '+(heatDeltas[i]>0?'+':'')+heatDeltas[i]+' ('+MOVES[needed(i)]+')'+(s.route==='corruption'&&paired[i]!==undefined?' · linked '+regionNames[edges[paired[i]].a]+'–'+regionNames[edges[paired[i]].b]:'')+(s.used&(1<<i)?' · sealed':'')),...(s.route==='ideals'?['Cut can replace Strength for neutral ducts and reverse one heating/cooling duct during each delivery.']:[])];
}
export function convergenceObjective(s){
 if(!s.lit)return 'Light the survey lamp with Flash.';
 if(s.stage===3)return s.phase===0?'Align the chamber doorways. The two upper memories unfold the next pattern.':s.echoes<3?'The lattice has folded. Align its new doorways and reach the southeast memory.':'Reach the centre exit. The fractured memories have become whole.';
 const c=activeCore(s);return !c?'All three cores agree. Walk to the centre and enter the convergence.':s.carrying?'Carry '+c.name+' to '+regionNames[c.to]+' at heat '+c.target+'. The ducts close behind you until the core is delivered.':'Find '+c.name+' in '+regionNames[c.from]+'. Plan its delivery before picking it up.';
}
function describe(s,x,y){
 const t=convergenceTile(s,x,y),i=gateIndex(x,y);
 if(t==='d'){const d=fractalDialInfo(s,x,y);return 'Dial '+d.label+' connects '+['north','east','south','west'].filter((_,i)=>d.mask&(1<<i)).join(', ')+(d.linked?'; turns '+d.linked+' in the opposite direction.':'.');}
 if(s.stage===4&&i>=0){const e=edges[i];return regionNames[e.a]+' ↔ '+regionNames[e.b]+' · '+(heatDeltas[i]>0?'+':'')+heatDeltas[i]+' heat · '+MOVES[needed(i)]+(s.used&(1<<i)?' · sealed for this delivery.':'.');}
 if(t==='f')return 'An aligned fissure. Fly crosses it; walking cannot.';
 return ({L:'Survey lamp. Flash illuminates the chambers.',j:'Doorways do not align.',g:'Open passage.',O:'A fragmented memory.',Y:'Memory restored.',k:'A core waiting to be carried.',a:'The destination socket. It accepts only the required heat.',z:'This duct is sealed until the next delivery.',E:'The centre passage is open.','?':'Unexplored space.','#':'Solid stone.'})[t]||'An open floor.';
}
export function convergenceActionLabel(s){const x=s.x+s.facing[0],y=s.y+s.facing[1],t=convergenceTile(s,x,y);return t==='d'?'Turn '+(s.route==='ideals'&&s.active===4?'counterclockwise':'clockwise'):t==='f'?'Fly across':t==='c'?'Cross duct':t==='k'?'Lift core':t==='a'?'Fuse core':t==='O'?'Restore memory':t==='E'?'Enter convergence':'Use '+MOVES[s.active];}
const walkable=(s,x,y)=>['.','g','Y','E'].includes(convergenceTile(s,x,y));
function arrive(s,x,y){s.x=x;s.y=y;const n=roomAt(x,y);if(s.lit){const before=s.seen,i=gateIndex(x,y);if(n>=0)s.seen|=1<<n;else if(i>=0)s.seen|=1<<edges[i].a|1<<edges[i].b;if(before!==s.seen)s.message='A newly reached chamber comes into view.';}if(convergenceTile(s,x,y)==='E'){s.finished=true;s.message='The centre opens. The memories converge.';}return s;}
function shiftFold(s){s.phase=1;s.chamber=1;s.angles=[...phaseConfig[1].angles];[s.x,s.y]=START;s.facing=[0,-1];s.seen=s.route==='truth'?511:1<<6;return finish(s,'Two memories align. The entire lattice folds into a new pattern; a deeper chamber is revealed.');}
export function convergenceTransition(old,a){
 if(!old||!a||old.finished||old.failed)return old;
 const s=copy(old);
 if(a.type==='select'){if(s.party.includes(a.index))s.active=a.index;return finish(s,s.party.includes(a.index)?MOVES[s.active]+' ready.':'That companion is not active.');}
 if(a.type==='swap'){if(s.route!=='ideals'||s.swapsLeft<1||!s.party.includes(a.out)||!Number.isInteger(a.in)||a.in<0||a.in>=6||s.party.includes(a.in))return finish(s,'No valid companion exchange.');s.party=s.party.map(i=>i===a.out?a.in:i);s.active=a.in;s.swapsLeft--;return finish(s,'Companion exchanged. '+s.swapsLeft+' exchanges remain.');}
 if(a.type==='restart-room'){
  if(s.route==='truth')return reject(s,'Truth cannot rewind one room.');
  if(s.stage===3){[s.x,s.y]=START;s.facing=[0,-1];s.angles=[...phaseConfig[s.phase].angles];s.memories=s.phase===0?0:3;s.echoes=s.phase===0?0:2;s.seen=1<<6;return finish(s,'Current fold rewound. Earlier folds and companion exchanges are preserved.');}
  const c=activeCore(s);if(!c)return finish(s,'All cores have already fused.');
  [s.x,s.y]=centres[c.from];s.facing=[0,-1];s.carrying=false;s.heat=null;s.used=0;s.tempered=false;
  return finish(s,'Current delivery rewound. Restored cores and companion exchanges are preserved.');
 }
 if(!['move','face','use'].includes(a.type)||!Number.isInteger(a.dx)||!Number.isInteger(a.dy)||Math.abs(a.dx)+Math.abs(a.dy)!==1)return s;
 const {dx,dy}=a,x=s.x+dx,y=s.y+dy;s.facing=[dx,dy];const t=convergenceTile(s,x,y),n=roomAt(x,y),i=gateIndex(x,y);
 if(a.type==='face')return finish(s,describe(s,x,y));
 if(a.type==='move')return walkable(s,x,y)?arrive(finish(s,''),x,y):finish(s,describe(s,x,y));
 if(['L','d','O','k','a'].includes(t)&&roomAt(s.x,s.y)!==n)return finish(s,'Step into the chamber before using its mechanism.');
 if(t==='L'){if(s.lit)return reject(s,'The lamp is already lit.');if(s.active!==2)return reject(s,'The lamp requires Flash.');s.lit=true;if(s.route==='truth'||s.stage===4)s.seen=511;return finish(s,s.stage===3?'The chamber doorways appear. Match their arms to open passages.':'The furnace chart reveals the three deliveries and the heat change of every duct.');}
 if(t==='E')return arrive(s,x,y);
 if(s.stage===3){
  if(t==='f'){if(s.active!==5)return reject(s,'The fissure requires Fly.');return arrive(finish(s,'You fly across the aligned fissure.'),x+dx,y+dy);}
  if(t==='d'){
   if(s.active!==1&&!(s.route==='ideals'&&s.active===4))return reject(s,'Use Strength to turn this dial'+(s.route==='ideals'?', or Cut to reverse it.':'.'));
   const next=rotateDial(s,n,s.active===4?-1:1);
   if(s.route==='truth'){const before=fractalPlan(s),after=fractalPlan(next);if(!before||!after||after.length!==before.length-1)return reject(s,'That turn does not advance the current fold.');}
   return finish(next,s.route==='corruption'?'The chamber folds and its linked dial turns in reverse.':'The chamber folds; its doorways realign.');
  }
  if(t==='O'){const ix=phaseConfig[s.phase].targets.indexOf(n),next={...s,memories:s.memories|1<<(s.phase*2+ix),echoes:s.echoes+1};if(s.route==='truth'){const before=fractalPlan(s),after=fractalPlan(next);if(!before||!after||after.length!==before.length-1)return reject(s,'That memory is not the next valid commitment.');}return next.phase===0&&phaseDone(next)?shiftFold(next):finish(next,next.echoes===3?'The final memory restores the centre exit.':'A memory returns; another piece of the pattern is clear.');}
 }else{
  const c=activeCore(s);
  if(t==='k'&&c&&!s.carrying){s.carrying=true;s.heat=c.start;s.used=0;s.tempered=false;if(s.route==='truth'&&!fusionPlan(s))return reject(s,'Your companions cannot complete this delivery.');return finish(s,'Core lifted at heat '+s.heat+'. Ducts now seal behind each crossing.');}
  if(t==='c'&&i>=0&&s.carrying){
   const cut=s.route==='ideals'&&s.active===4,reverse=cut&&heatDeltas[i]!==0;
   if(!cut&&s.active!==needed(i))return reject(s,'This duct requires '+MOVES[needed(i)]+'.');
   const next=heatNext(s,i,reverse);if(!next)return reject(s,reverse?'Cut can reverse only one non-neutral duct per core.':'That duct would take the core outside its safe heat range.');
   next.x=x+dx;next.y=y+dy;
   if(s.route==='truth'&&!fusionPlan(next))return reject(s,'That crossing leaves no viable route to the required heat.');
   return finish(next,'Heat '+next.heat+'. '+(reverse?'Reversed the duct. ':s.route==='corruption'&&paired[i]!==undefined?'Its paired duct also seals. ':'')+'The used duct seals behind you.');
  }
  if(t==='a'&&c&&s.carrying){if(s.heat!==c.target)return reject(s,'The socket requires heat '+c.target+', not '+s.heat+'.');s.echoes++;s.memories|=1<<(s.echoes-1);s.carrying=false;s.heat=null;s.used=0;s.tempered=false;return finish(s,s.echoes===3?'All three memories fuse. The centre opens.':'The core settles into its socket. The next core is revealed and all ducts reopen.');}
 }
 return reject(s,'There is no valid committed action here.');
}
export function convergenceFindPath(s,tx,ty){
 if(!valid(tx,ty)||convergenceTile(s,tx,ty)==='?')return null;
 const direct=walkable(s,tx,ty),targetTile=convergenceTile(s,tx,ty),q=[[s.x,s.y,[]]],seen=new Set([s.x+','+s.y]);
 for(let i=0;i<q.length;i++){const [x,y,p]=q[i];if(direct&&x===tx&&y===ty)return {path:p,face:null};if(!direct&&Math.abs(tx-x)+Math.abs(ty-y)===1&&(!['L','d','O','k','a'].includes(targetTile)||roomAt(x,y)===roomAt(tx,ty)))return {path:p,face:[tx-x,ty-y]};for(const [dx,dy] of DIRECTIONS){const nx=x+dx,ny=y+dy,key=nx+','+ny;if(!seen.has(key)&&walkable(s,nx,ny)){seen.add(key);q.push([nx,ny,[...p,[dx,dy]]]);}}}
 return null;
}
export const convergenceExitOpen=s=>s.echoes===3;
export const CONVERGENCE_ENDING='The Keeper finally understands: victory did not grant him the right to keep the past unchanged. Truth remembers what was lost. Ideals carry forward what can still be built. Corruption reveals why holding everything too tightly can destroy it. The three fragments belong to the same memory. Your six companions gather around you; the crown dims, but the memories remain. Victory was never the absence of sorrow. It was the company that made it worth carrying.';
