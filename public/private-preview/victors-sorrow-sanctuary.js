// Original second trial: a six-chamber tidal maze. Pure deterministic state;
// no account writes, battles, persistence or external content.
import {MOVES,ROUTES,W,H,DIRECTIONS,validParty} from './victors-sorrow-engine.js';
export const BASINS=['Amber','Azure','Pearl'];
const NAMES=['Upper West','Lower West','Upper Middle','Lower Middle','Upper East','Lower East'];
const GATES=[
 {a:0,b:1,x:2,y:5,mask:1,value:1},
 {a:2,b:3,x:6,y:5,mask:2,value:0},
 {a:4,b:5,x:10,y:5,mask:4,value:4},
 {a:0,b:2,x:4,y:2,mask:1,value:0,water:true},
 {a:1,b:3,x:4,y:8,mask:2,value:2},
 {a:2,b:4,x:8,y:2,mask:6,value:4},
 {a:3,b:5,x:8,y:8,mask:4,value:0,water:true}
];
const CONFIG={
 truth:{valves:[1,1,2,4,4,1],memories:[{node:0,mask:1,value:0},{node:3,mask:2,value:2},{node:4,mask:1,value:1}]},
 ideals:{valves:[1,0,1,4,4,2],memories:[{node:0,mask:2,value:2},{node:3,mask:2,value:2},{node:4,mask:1,value:1}]},
 corruption:{valves:[5,5,3,3,5,3],memories:[{node:0,mask:2,value:2},{node:3,mask:2,value:2},{node:4,mask:4,value:0}]}
};
const MEMORY_POS=[[1,2],[7,9],[11,2]];
const VALVE_POS=[[2,3],[2,7],[6,3],[6,7],[10,3],[10,7]];
const STATIONS=[{flag:1,x:1,y:7,skill:1,name:'West brace'},{flag:2,x:3,y:7,skill:2,name:'Channel beacon'},{flag:4,x:11,y:3,skill:null,name:'East countergate'}];
const LAMP=[2,8],EXIT=[11,9],START=[2,9];
const same=(a,x,y)=>a[0]===x&&a[1]===y;
const inBounds=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<W&&y<H;
const getGate=(x,y)=>GATES.findIndex(g=>g.x===x&&g.y===y);
const getValve=(x,y)=>VALVE_POS.findIndex(p=>same(p,x,y));
const getMemory=(x,y)=>MEMORY_POS.findIndex(p=>same(p,x,y));
const stationAt=(x,y)=>STATIONS.find(t=>t.x===x&&t.y===y);
const inside=(x,y)=>inBounds(x,y)&&x>0&&x<W-1&&y>0&&y<H-1;
export function nodeAt(x,y){if(!inside(x,y)||x===4||x===8||y===5)return -1;return (x<4?0:x<8?2:4)+(y>5?1:0);}
function positionNode(s){const n=nodeAt(s.x,s.y);if(n>=0)return n;const g=GATES[getGate(s.x,s.y)];return g?g.a:1;}
const getConfig=s=>CONFIG[s.route];
export function basinLabel(mask){return BASINS.filter((_,i)=>mask&(1<<i)).join(' + ');}
export function tideConditions(mask,value){return BASINS.map((n,i)=>mask&(1<<i)?n+' '+(value&(1<<i)?'high':'low'):null).filter(Boolean).join(' & ');}
function gateOpen(s,i){const g=GATES[i],a=s.anchorsMask||0;return (s.tide&g.mask)===g.value||Boolean(s.route==='ideals'&&((i===0&&a&1)||(i===4&&a&2)||(i===2&&a&4)));}
function memoryReady(s,i){const m=getConfig(s).memories[i];return (s.tide&m.mask)===m.value;}
export function sanctuaryExitOpen(s){return s.memories===7&&(s.route!=='ideals'||Boolean(s.anchorsMask&4));}
export const sanctuaryScouting=route=>route==='ideals'?'Bring light, strength and a swimmer. Two companions must hold different channels while your remaining companions explore. Stationing can bring a reserve in or leave you with fewer active companions.':route==='truth'?'A drowned chamber, tide wheels and channels. Bring Flash, Strength and Surf. Plan the current circuit before committing.':'All six companions enter. Each wheel changes two connected tides; inspect its markings before turning it.';
export function createSanctuaryRun(route,party){
 if(!validParty(route,party))throw Error('Invalid Sanctuary party');
 return {version:1,stage:2,route,party:[...party],initialParty:[...party],active:party[0],x:START[0],y:START[1],facing:[0,-1],lit:false,tide:0,seen:1<<1,memories:0,echoes:0,anchored:[],anchorsMask:0,anchorPending:0,swapsLeft:ROUTES[route].swaps,attempts:0,finished:false,failed:false,message:'The sanctuary is submerged. A single drowned lantern protrudes from the water.'};
}
const copy=s=>({...s,party:[...s.party],facing:[...s.facing],anchored:s.anchored.map(a=>({...a}))});
export function sanctuarySurvey(route='truth',current=null){return {...(current||createSanctuaryRun(route,route==='corruption'?[0,1,2,3,4,5]:[1,2,3])),lit:true,seen:63};}
const finish=(s,message)=>({...s,message});
const reject=(s,msg)=>s.route==='truth'?{...createSanctuaryRun(s.route,s.initialParty||s.party),attempts:s.attempts+1,failed:true,message:msg+' The entire Sanctuary trial has reset.'}:finish(s,msg);
const stationVisible=(s,t)=>s.route==='ideals'&&s.lit&&(t.flag===4?Boolean(s.anchorsMask&3):!(s.anchorsMask&3)||Boolean(s.anchorsMask&t.flag));
function stationSkill(s,t){return t.skill===null?(s.anchorsMask&1?2:1):t.skill;}
const gateSeen=(s,g)=>Boolean(s.seen&(1<<g.a)||s.seen&(1<<g.b));
export function sanctuaryTile(s,x,y){
 if(!inside(x,y))return '#';const node=nodeAt(x,y),gi=getGate(x,y);
 if(!s.lit){if(same(LAMP,x,y))return 'L';return node===1&&x<=3&&y>=7?'.':'?';}
 if(gi>=0){if(!gateSeen(s,GATES[gi]))return '?';return gateOpen(s,gi)?GATES[gi].water?'~':'g':'T';}
 if(node<0)return '#';
 if(!(s.seen&(1<<node)))return '?';
 if(same(LAMP,x,y))return 'L';
 if(same(EXIT,x,y))return sanctuaryExitOpen(s)?'E':'#';
 const st=stationAt(x,y);
 if(st&&stationVisible(s,st))return s.anchorsMask&st.flag?'h':'H';
 const mi=getMemory(x,y);if(mi>=0)return s.memories&(1<<mi)?'Y':memoryReady(s,mi)?'O':'u';
 const vi=getValve(x,y);if(vi>=0&&getConfig(s).valves[vi])return 'V';
 // Chamber corners visually respond to their basin's tide; traversable
 // shallow water does not secretly change graph connectivity.
 if((x===1||x===5||x===9)&&(y===1||y===9)&&!(x===1&&y===9))return s.tide&(1<<Math.floor(node/2))?'w':'.';
 return '.';
}
export function sanctuaryWalkable(s,x,y){
 if(!inside(x,y))return false;const t=sanctuaryTile(s,x,y);return ['.','g','w','Y','h'].includes(t)||t==='~'&&s.active===3||t==='E'&&sanctuaryExitOpen(s);
}
export function sanctuaryGateInfo(s,x,y){const i=getGate(x,y);if(i<0)return null;const g=GATES[i];return {label:BASINS.map((n,j)=>g.mask&(1<<j)?n[0]+(g.value&(1<<j)?'↑':'↓'):null).filter(Boolean).join(' '),open:gateOpen(s,i),condition:tideConditions(g.mask,g.value),water:!!g.water};}
export function sanctuaryValveInfo(s,x,y){const i=getValve(x,y);if(i<0)return null;const m=getConfig(s).valves[i];return {label:BASINS.filter((_,j)=>m&(1<<j)).map(n=>n[0]).join('+'),effect:basinLabel(m)};}
export function sanctuaryStationInfo(s,x,y){const t=stationAt(x,y);if(!t||!stationVisible(s,t))return null;return {...t,skill:stationSkill(s,t),companion:s.anchored.find(a=>a.flag===t.flag)?.index??null};}
export function sanctuaryChart(s){
 if(!s.lit)return [];
 const c=getConfig(s);
 return [
 'A ↑/↓ = Amber high/low; B = Azure; P = Pearl. A tide wheel flips the marked basin(s). Pale blue channels require Surf; rushing water is impassable.',
 ...GATES.map(g=>NAMES[g.a]+' ↔ '+NAMES[g.b]+': '+tideConditions(g.mask,g.value)+(g.water?' (Surf)':'')),
 ...c.valves.map((m,i)=>m?NAMES[i]+' wheel: '+basinLabel(m):null).filter(Boolean),
 ...c.memories.map(m=>NAMES[m.node]+' memory: '+tideConditions(m.mask,m.value)),
 ...(s.route==='ideals'?['A stationed west companion holds the corresponding gate independently of the tide. The other companion can hold the east countergate. Anchored companions rejoin after the trial.']:[])
 ];
}
// Abstract exact solution search over regions, flood state, memories and
// stations. Ordinary movement and inspection are not counted as actions.
function region(s,node,hasSurf=true){const seen=new Set([node]),q=[node];for(let j=0;j<q.length;j++)for(let i=0;i<GATES.length;i++){const g=GATES[i];if(!gateOpen(s,i)||g.water&&!hasSurf)continue;const n=g.a===q[j]?g.b:g.b===q[j]?g.a:-1;if(n>=0&&!seen.has(n)){seen.add(n);q.push(n);}}return seen;}
export function sanctuaryPlan(s,{firstAnchor=0}={}){
 const c=getConfig(s),start={node:positionNode(s),tide:s.tide,memories:s.memories,anchorsMask:s.anchorsMask,path:[]},q=[start],seen=new Set();
 const hasSurf=s.route!=='truth'||s.party.includes(3);
 for(let i=0;i<q.length;i++){
  const v=q[i],state={...s,...v},r=region(state,v.node,hasSurf),key=Math.min(...r)+':'+v.tide+':'+v.memories+':'+v.anchorsMask;
  if(seen.has(key))continue;seen.add(key);
  if(sanctuaryExitOpen(state)&&r.has(5))return v.path;
  for(const n of r){
   if(c.valves[n])q.push({...v,node:n,tide:v.tide^c.valves[n],path:[...v.path,{type:'turn',node:n,at:VALVE_POS[n]}]});
   c.memories.forEach((m,j)=>{if(m.node===n&&!(v.memories&(1<<j))&&(v.tide&m.mask)===m.value)q.push({...v,node:n,memories:v.memories|(1<<j),path:[...v.path,{type:'claim',index:j,at:MEMORY_POS[j]}]});});
   if(s.route==='ideals'&&n===1&&!v.anchorsMask)for(const flag of firstAnchor?[firstAnchor]:[1,2]){const st=STATIONS.find(t=>t.flag===flag);q.push({...v,node:n,anchorsMask:flag,path:[...v.path,{type:'anchor',flag,at:[st.x,st.y]}]});}
   if(s.route==='ideals'&&n===4&&(v.anchorsMask===1||v.anchorsMask===2)){const st=STATIONS[2];q.push({...v,node:n,anchorsMask:v.anchorsMask|4,path:[...v.path,{type:'anchor',flag:4,at:[st.x,st.y]}]});}
  }
 }
 return null;
}
function commit(s,next,msg){
 if(s.route==='truth'){const before=sanctuaryPlan(s),after=sanctuaryPlan(next);if(!before||!after||after.length!==before.length-1)return reject(s,'That committed change does not advance the sanctuary circuit.');}
 return finish(next,msg);
}
function arrive(s,x,y){
 s.x=x;s.y=y;s.anchorPending=0;const gi=getGate(x,y);let reveal=0;
 if(gi>=0){const g=GATES[gi];reveal=(1<<g.a)|(1<<g.b);}else{const n=nodeAt(x,y);if(n>=0)reveal=1<<n;}
 if(s.lit&&reveal&~s.seen){s.seen|=reveal;s.message='A concealed chamber comes into view. Its sluice and submerged features are now visible.';}
 if(same(EXIT,x,y)&&sanctuaryExitOpen(s)){s.finished=true;s.message='The sanctuary remembers its keeper. Your companions reunite at the exit.';}
 return s;
}
function anchorReserve(s){return Array.from({length:6},(_,i)=>i).filter(i=>!s.party.includes(i)&&!s.anchored.some(a=>a.index===i));}
export const sanctuaryReserves=anchorReserve;
export function sanctuaryDescribe(s,x,y){
 const t=sanctuaryTile(s,x,y);
 if(t==='V'){const v=sanctuaryValveInfo(s,x,y);return 'Tide wheel: flips '+v.effect+'. '+(s.route==='ideals'?'Turn the wheel.':'Requires Strength. ')+'Observe which gates and submerged memories change.';}
 if(t==='T'||t==='g'||t==='~'){const g=sanctuaryGateInfo(s,x,y);return g?'Channel opens at '+g.condition+(g.water?'; cross using Surf.':'.')+(g.open?' Currently open.':' Currently closed.'):'Water channel.';}
 if(t==='H'||t==='h'){const st=sanctuaryStationInfo(s,x,y);return st.companion!==null?'A companion is stationed here, maintaining the gate.':st.name+' · '+MOVES[st.skill]+' can maintain this gate while you explore.';}
 if(t==='u'||t==='O'){const mi=getMemory(x,y),m=getConfig(s).memories[mi];return 'Memory relief: revealed at '+tideConditions(m.mask,m.value)+'.';}
 return ({L:s.lit?'The sanctuary lantern glows.':'A submerged lantern needs light.',Y:'A memory restored.',E:'The revealed exit.','?':'Unexplored chamber. Reach an open channel to reveal it.','#':'Solid stone.',w:'Shallow tide water.'})[t]||'The sanctuary floor.';
}
export function sanctuaryActionLabel(s){const t=sanctuaryTile(s,s.x+s.facing[0],s.y+s.facing[1]);return t==='V'?(s.route==='ideals'?'Turn tide wheel':'Turn wheel · Strength'):t==='O'?'Bind memory':t==='H'?'Station companion':t==='E'?'Exit':'Use '+MOVES[s.active];}
export function sanctuaryObjective(s){
 if(!s.lit)return 'Illuminate the lantern to reveal the flooded maze and its hydraulic chart.';
 if(s.route==='ideals'&&!(s.anchorsMask&3))return 'Choose a companion to hold the west brace or channel beacon. The held gate stays open even when the tides change.';
 if(s.route==='ideals'&&!(s.anchorsMask&4))return 'Reach the east countergate and station the other companion to keep it open. Recover the revealed memories as you navigate.';
 if(sanctuaryExitOpen(s))return 'The exit has emerged in the Lower East chamber. Reach it while your restored memories remain bound.';
 return 'Turn tide wheels to change the channels. Recover three memories by revealing their reliefs at the right tide.';
}
export function sanctuaryTransition(old,a){
 if(!old||!a||old.finished||old.failed)return old;const s=copy(old);
 if(a.type==='select'){if(!s.party.includes(a.index))return finish(s,'That companion is not active.');s.active=a.index;s.anchorPending=0;return finish(s,MOVES[s.active]+' ready.');}
 if(a.type==='swap'){if(s.route!=='ideals'||s.swapsLeft<1)return finish(s,'No exchanges remain.');if(!s.party.includes(a.out)||!anchorReserve(s).includes(a.in))return finish(s,'Select an active and an available reserve; stationed companions cannot be exchanged.');s.party=s.party.map(i=>i===a.out?a.in:i);s.active=a.in;s.swapsLeft--;s.anchorPending=0;return finish(s,MOVES[s.active]+' is ready. '+s.swapsLeft+' exchanges remain.');}
 if(a.type==='restart-room'){
  if(s.route==='truth')return reject(s,'Truth cannot rewind the room.');
  // Stations release on rewind, and the chosen three companions regroup.
  // The two-exchange budget is never refunded by a room reset.
  const r=createSanctuaryRun(s.route,s.initialParty);
  return {...r,swapsLeft:s.swapsLeft,attempts:s.attempts,message:'Sanctuary rewound. Stations released; exchanges are not refunded.'};
 }
 if(a.type==='anchor-cancel'){s.anchorPending=0;return finish(s,'Stationing cancelled.');}
 if(a.type==='anchor-confirm'){
  const st=STATIONS.find(t=>t.flag===s.anchorPending);
  if(!st||s.route!=='ideals'||!stationVisible(s,st)||s.anchorsMask&st.flag||s.active!==stationSkill(s,st)||!same([st.x,st.y],s.x+s.facing[0],s.y+s.facing[1]))return finish(s,'Approach the station with its required companion.');
  if(s.party.length<=1)return finish(s,'At least one mobile companion must remain.');
  const incoming=a.incoming;
  if(incoming!==null&&(!Number.isInteger(incoming)||!anchorReserve(s).includes(incoming)||s.swapsLeft<1))return finish(s,'That reserve cannot join. Continue without a replacement or choose an available reserve.');
  const index=s.active;s.anchored.push({index,flag:st.flag,x:st.x,y:st.y});s.anchorsMask|=st.flag;s.party=s.party.filter(i=>i!==index);if(incoming!==null){s.party.push(incoming);s.swapsLeft--;s.active=incoming;}else{s.active=s.party[0];}
  s.anchorPending=0;return finish(s,'The '+st.name.toLowerCase()+' is held by your companion. '+(incoming!==null?'A reserve joins the active party.':'Continue with '+s.party.length+' mobile companions.')+' The gate stays open regardless of tide.');
 }
 if(!['move','face','use'].includes(a.type))return s;
 const {dx,dy}=a;if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1)return s;
 const x=s.x+dx,y=s.y+dy,t=sanctuaryTile(s,x,y);s.facing=[dx,dy];s.anchorPending=0;
 if(a.type==='face')return finish(s,sanctuaryDescribe(s,x,y));
 if(a.type==='move')return sanctuaryWalkable(s,x,y)?arrive(finish(s,''),x,y):finish(s,sanctuaryDescribe(s,x,y));
 if(t==='L'){if(s.active!==2)return reject(s,'The lantern requires Flash, not '+MOVES[s.active]+'.');if(s.lit)return reject(s,'The lantern is already lit.');s.lit=true;if(s.route==='truth')s.seen=63;return finish(s,s.route==='truth'?'The lantern reveals every chamber and the tide connections. Gates still obey their tide conditions.':'The lantern reveals the first chamber and a chart of the tide connections. Other chambers remain concealed.');}
 if(t==='V'){if(s.route!=='ideals'&&s.active!==1)return reject(s,'Strength is needed to turn this wheel.');const i=getValve(x,y),m=getConfig(s).valves[i],next={...s,tide:s.tide^m};return commit(s,next,'The '+basinLabel(m)+' tide'+(m&(m-1)?'s':'')+' reverse. Channels and memory reliefs change.');}
 if(t==='O'){const i=getMemory(x,y),next={...s,memories:s.memories|(1<<i),echoes:s.echoes+1};return commit(s,next,next.memories===7?'All three memories are restored. '+(sanctuaryExitOpen(next)?'A submerged exit emerges.':'The east countergate still needs a companion.'):'A submerged memory rises and is restored.');}
 if(t==='H'){
  const st=stationAt(x,y),skill=stationSkill(s,st);if(s.active!==skill)return finish(s,'Station '+MOVES[skill]+' here, not '+MOVES[s.active]+'.');s.anchorPending=st.flag;return finish(s,'Choose whether a reserve will replace the stationed companion. A held gate stays open independently of the water.');
 }
 if(t==='~'){if(s.active!==3)return reject(s,'This channel requires Surf.');return arrive(finish(s,'You cross the calm channel.'),x,y);}
 if(t==='E')return arrive(s,x,y);
 return reject(s,t==='u'?'The memory is still submerged. Change its basin tide.':'There is no valid committed action here.');
}
export function sanctuaryFindPath(s,tx,ty){
 if(!inBounds(tx,ty)||sanctuaryTile(s,tx,ty)==='?')return null;
 const direct=sanctuaryWalkable(s,tx,ty),q=[[s.x,s.y,[]]],seen=new Set([s.x+','+s.y]);
 for(let i=0;i<q.length;i++){const [x,y,p]=q[i];if(direct&&x===tx&&y===ty)return {path:p,face:null};if(!direct&&Math.abs(tx-x)+Math.abs(ty-y)===1)return {path:p,face:[tx-x,ty-y]};for(const [dx,dy] of DIRECTIONS){const nx=x+dx,ny=y+dy,key=nx+','+ny;if(!seen.has(key)&&sanctuaryWalkable(s,nx,ny)){seen.add(key);q.push([nx,ny,[...p,[dx,dy]]]);}}}return null;
}
