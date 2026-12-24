// Forgotten Archives: original spatial puzzle rooms, progressive discovery,
// non-combat field moves. No networking or account mutation.
export const MOVES=['Rock Smash','Strength','Flash','Surf','Cut','Fly'];
export const SAMPLE_PARTY=['Garchomp','Machamp','Ampharos','Lapras','Scizor','Corviknight'];
export const ROUTES={truth:{name:'Truth',rule:'Three locked companions. Survey the rooms, then commit. A wrong action resets the trial.',swaps:0,partySize:3},ideals:{name:'Ideals',rule:'Three active companions; two exchanges anywhere. Station companions or exchange reserves to find your own route.',swaps:2,partySize:3},corruption:{name:'Corruption',rule:'All six companions. Reflections and shutters are linked; no automatic reset.',swaps:0,partySize:6}};
export const W=13,H=11,DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const id=(x,y)=>y*W+x,xy=n=>[n%W,Math.floor(n/W)];
const valid=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<W&&y>=0&&y<H;
const adj=(n,d)=>{const [x,y]=xy(n),[dx,dy]=DIRECTIONS[d];return valid(x+dx,y+dy)?id(x+dx,y+dy):-1;};
const boundary=(x,y)=>!valid(x,y)||x===0||x===W-1||y===0||y===H-1;
export const scouting=route=>route==='truth'?'A buried light source, heavy counterweights and a woven vault seal. Choose companions that can illuminate, push and sever.':route==='ideals'?'Light and counterweights are essential. Two hidden vaults have different exits; you can exchange companions when you discover them.':'All six field moves are available. Expect connected mechanisms and an additional weight.';
export function validParty(route,party){return Object.hasOwn(ROUTES,route)&&Array.isArray(party)&&party.length===ROUTES[route].partySize&&new Set(party).size===party.length&&party.every(i=>Number.isInteger(i)&&i>=0&&i<6);}

// First room: reflection geometry. Solving the first circuit changes its
// receiver into a mirror and exposes the lower half of the room.
const LIGHT=id(2,5),FIRST=id(8,7),SECOND=id(2,9),STAIR=id(11,9);
const MIRRORS=[[4,5],[4,2],[8,2],[8,7],[10,7],[10,9]].map(([x,y])=>id(x,y));
const INITIAL_MIRRORS=1|2|32;
const mirrorCount=phase=>phase===0?3:6;
const visibleMirror=(s,i)=>i>=0&&i<mirrorCount(s.mirrorPhase);
export function mirrorIndex(x,y){return MIRRORS.indexOf(id(x,y));}
export function mirrorBackslash(s,i){return Boolean(s.mirrors&(1<<i));}
function mirrorMask(route,i,phase){
 let mask=1<<i;
 if(route==='corruption'){
  if(i===0)mask|=1<<2;
  if(phase>0&&i>=3)mask|=1<<(i-3);
 }
 return mask;
}
function mirrorVisible(phase,x,y){return y<=7&&!(y===7&&x>=9)||phase>0;}
export function beamState(s,mask=s.mirrors,phase=s.mirrorPhase){
 if(!s.lit)return {path:[],hit:false};
 const target=phase===0?FIRST:SECOND;
 let pos=LIGHT,dir=1;const path=[LIGHT],seen=new Set();
 for(let i=0;i<200;i++){
  const next=adj(pos,dir);if(next<0)break;
  const [x,y]=xy(next);if(boundary(x,y)||!mirrorVisible(phase,x,y)||next===LIGHT)break;
  path.push(next);if(next===target)return {path,hit:true};const k=next*4+dir;if(seen.has(k))break;seen.add(k);
  const mi=MIRRORS.indexOf(next);if(mi>=0&&mi<mirrorCount(phase)){const back=Boolean(mask&(1<<mi));dir=(back?[3,2,1,0]:[1,0,3,2])[dir];}
  pos=next;
 }
 return {path,hit:false};
}
export function mirrorDistance(s,mask=s.mirrors){
 const phase=s.mirrorPhase;if(phase>=2)return 0;
 const queue=[[mask,0]],seen=new Set([mask]);
 for(let i=0;i<queue.length;i++){
  const [v,d]=queue[i];if(beamState(s,v,phase).hit)return d;
  for(let n=0;n<mirrorCount(phase);n++){const v2=v^mirrorMask(s.route,n,phase);if(!seen.has(v2)){seen.add(v2);queue.push([v2,d+1]);}}
 }
 return Infinity;
}
export function mirrorLinks(s,i){return Array.from({length:mirrorCount(s.mirrorPhase)},(_,n)=>n).filter(n=>n!==i&&(mirrorMask(s.route,i,s.mirrorPhase)&(1<<n)));}

// Second room: actual pushable weights. A powered socket reveals a hidden
// half of the vault; the corrupted vault has an opposite shutter.
const BOARDS={
 woven:[
 '#############',
 '#.....#.....#',
 '#..q..#..p..#',
 '#.....G.....#',
 '#...#.#..#..#',
 '#..b..#.....#',
 '#..#..#..b..#',
 '#.....#.....#',
 '#@....#....X#',
 '#.....#...#E#',
 '#############'],
 stone:[
 '#############',
 '#.....#.....#',
 '#..#..#..p..#',
 '#..b..#.....#',
 '#.....G..#..#',
 '#.q...#.....#',
 '#..#..#..b..#',
 '#.....#.....#',
 '#@....#....X#',
 '#.....#...#E#',
 '#############'],
 corrupted:[
 '#############',
 '#.....#.....#',
 '#..q..#..p..#',
 '#.....G.....#',
 '#...b.#..#..#',
 '#..#..#.....#',
 '#.....K..b..#',
 '#.p...#..#..#',
 '#@..b.#....X#',
 '#.....#...#E#',
 '#############']
};
function parse(rows){let start,boxes=[],goals=[],trigger;const map=rows.flatMap((r,y)=>{if(r.length!==W)throw Error('Invalid board');return [...r].map((c,x)=>{const p=id(x,y);if(c==='@')start=p;if(c==='b')boxes.push(p);if(c==='p'||c==='q')goals.push(p);if(c==='q')trigger=p;return c==='@'||c==='b'?'.':c;});});if(boxes.length!==goals.length)throw Error('Invalid socket count');return {map,start,boxes,goals,trigger};}
const SPECS=Object.fromEntries(Object.entries(BOARDS).map(([k,rows])=>[k,parse(rows)]));
const spec=s=>SPECS[s.branch];
const powered=(b,boxes)=>boxes.includes(b.trigger);
const solved=(b,boxes)=>b.goals.every(g=>boxes.includes(g));
function terrain(b,boxes,p){const t=b.map[p];return Boolean(t&&t!=='#'&&t!=='X'&&t!=='E'&&(t!=='G'||powered(b,boxes))&&(t!=='K'||!powered(b,boxes)));}
function canBox(b,boxes,p){return terrain(b,boxes,p)&&!['G','K'].includes(b.map[p])&&!boxes.includes(p);}
function reachable(b,boxes,player){const seen=new Set([player]),q=[player],occupied=new Set(boxes);for(let i=0;i<q.length;i++)for(let d=0;d<4;d++){const p=adj(q[i],d);if(!seen.has(p)&&terrain(b,boxes,p)&&!occupied.has(p)){seen.add(p);q.push(p);}}return seen;}
function boardKey(boxes,region){return [...boxes].sort((a,b)=>a-b).join(',')+'|'+Math.min(...region);}
// Breadth-first over pushes, not player steps. All optimal choices are
// accepted, and Truth never requires guessing at a hidden right-hand layout:
// until the shutter opens, the left-side weights can be solved independently.
// No solver runs during ordinary movement.
const solveCache=new Map();
export function vaultSolution(s,{limit=60000}={}){
 const b=spec(s);if(!b)return null;
 const start=id(s.x,s.y),initialRegion=reachable(b,s.boxes,start),initialKey=s.branch+':'+boardKey(s.boxes,initialRegion);
 if(solveCache.has(initialKey))return solveCache.get(initialKey);
 const queue=[{boxes:s.boxes,player:start,steps:[]}],seen=new Set();
 for(let i=0;i<queue.length;i++){
  const v=queue[i],region=reachable(b,v.boxes,v.player),key=boardKey(v.boxes,region);
  if(seen.has(key))continue;seen.add(key);
  if(solved(b,v.boxes)){if(solveCache.size>250)solveCache.clear();solveCache.set(initialKey,v.steps);return v.steps;}
  if(seen.size>=limit)return null;
  for(const box of v.boxes)for(let d=0;d<4;d++){const dest=adj(box,d),stand=adj(box,(d+2)%4);if(region.has(stand)&&canBox(b,v.boxes,dest)){queue.push({boxes:v.boxes.map(x=>x===box?dest:x),player:box,steps:[...v.steps,{box:xy(box),dir:d}]});}}
 }
 return null;
}
export function createRun(route,party){
 if(!validParty(route,party))throw Error('Invalid party');
 return {version:3,route,party:[...party],active:party[0],x:1,y:6,facing:[1,0],chamber:0,lit:false,mirrorPhase:0,mirrors:INITIAL_MIRRORS,echoes:0,branch:null,breached:false,boxes:[],seenRight:false,pushes:0,swapsLeft:ROUTES[route].swaps,attempts:0,finished:false,failed:false,message:'Only a narrow reading alcove is visible. A dark lens catches a little light.'};
}
const copy=s=>({...s,party:[...s.party],facing:[...s.facing],boxes:[...s.boxes]});
const finish=(s,message)=>({...s,message});
function failedTruth(s,reason){return {...createRun('truth',s.party),attempts:s.attempts+1,failed:true,message:reason+' The entire Truth trial has reset. Choose your party again.'};}
const reject=(s,reason)=>s.route==='truth'?failedTruth(s,reason):finish(s,reason);
export function tile(s,x,y){
 if(boundary(x,y))return '#';const p=id(x,y);
 if(s.chamber===0){
  if(!s.lit&&!(x<=3&&y>=4&&y<=6))return '?';
  if(p===LIGHT)return 'L';
  if(!s.lit)return '.';
  if(!mirrorVisible(s.mirrorPhase,x,y))return '?';
  if(p===STAIR)return s.mirrorPhase===2?'D':'#';
  if(p===(s.mirrorPhase===0?FIRST:SECOND))return s.mirrorPhase===2?'Y':'O';
  if(visibleMirror(s,MIRRORS.indexOf(p)))return 'M';
  return '.';
 }
 if(!s.branch){
  if(!(x<=5&&y>=7&&y<=9))return '?';
  if(p===id(3,7)&&(s.route!=='corruption'||s.breached))return 'v';
  if(p===id(5,8)&&s.route!=='truth'&&!s.breached)return 'r';
  return '.';
 }
 const b=spec(s),t=b.map[p];
 if(x>6&&!s.seenRight)return '?';
 if(s.boxes.includes(p))return b.goals.includes(p)?'B':'b';
 if(t==='q'||t==='p')return t==='q'?'q':'P';
 if(t==='G'||t==='K')return terrain(b,s.boxes,p)?'g':'G';
 if(t==='X')return solved(b,s.boxes)?s.route==='truth'?'.':s.branch==='woven'?'^':'~':'#';
 if(t==='E')return solved(b,s.boxes)?'E':'#';
 return t;
}
export function exitOpen(s){return s.chamber===1&&Boolean(s.branch)&&solved(spec(s),s.boxes);}
export function walkable(s,x,y){
 if(boundary(x,y))return false;
 const t=tile(s,x,y);
 // Corruption's open lower shutter is allowed to reveal the unseen side.
 if(s.chamber===1&&s.branch&&!s.seenRight&&x===7&&spec(s).map[id(x,y)]==='.'&&terrain(spec(s),s.boxes,id(6,y))&&['G','K'].includes(spec(s).map[id(6,y)]))return true;
 return ['.','g','P','q','D','Y'].includes(t)||(t==='~'&&s.active===3)||(t==='E'&&exitOpen(s));
}
function enterVault(s){
 s.chamber=1;s.x=1;s.y=8;s.facing=[1,0];return finish(s,'The wall folds away. A sealed vault lies beyond; only its entrance is visible.');
}
export function archiveSurvey(room=0,route='truth',current=null){
 const s=current?copy(current):createRun(route,route==='corruption'?[0,1,2,3,4,5]:[1,2,4]);
 if(room===2){if(s.chamber!==1||!s.branch){s.chamber=1;activateVault(s,route==='corruption'?'corrupted':'woven');}s.seenRight=true;return s;}
 s.chamber=0;s.lit=true;s.mirrorPhase=room===1?1:0;return s;
}
function activateVault(s,branch){
 s.branch=branch;s.echoes=2;const b=spec(s);s.boxes=[...b.boxes];[s.x,s.y]=xy(b.start);s.facing=[1,0];s.seenRight=s.route==='truth';s.pushes=0;
 return finish(s,branch==='corrupted'?'Two shutters share one circuit. A weight on the etched socket opens one and seals the other.':branch==='woven'?(s.route==='truth'?'Woven vault discovered. The full layout is visible; the etched socket controls the sealed shutter.':'Woven vault discovered. An etched socket controls a shutter; the other side remains unknown.'):'Stone vault discovered. An etched socket controls a shutter; the other side remains unknown.');
}
function arrive(s,x,y){
 s.x=x;s.y=y;const t=tile(s,x,y);
 if(s.chamber===0&&t==='D')return enterVault(s);
 if(s.chamber===1&&s.branch&&(x>6||x===6&&t==='g')&&!s.seenRight){s.seenRight=true;s.message='Beyond the shutter, previously hidden weights and sockets emerge.';}
 if(s.chamber===1&&t==='E'&&exitOpen(s)){s.finished=true;s.message='The Keeper’s first memory returns. The archive is restored.';}
 return s;
}
export function describe(s,x,y){
 const t=tile(s,x,y);
 if(t==='M'){const i=mirrorIndex(x,y),links=mirrorLinks(s,i);return 'Rotating mirror '+String.fromCharCode(65+i)+' · '+(mirrorBackslash(s,i)?'\\':'/')+(links.length?' · also turns '+links.map(n=>String.fromCharCode(65+n)).join(', '):'')+'. Follow the reflection to a receiver.';}
 if(t==='O')return 'A light receiver. It reacts only when the beam reaches it.';
 if(t==='L')return s.lit?'The lens is illuminated. Follow the beam.':'An unlit lens. It needs a source of light.';
 if(t==='b'||t==='B')return 'A heavy weight. It can be pushed one tile from this side, not pulled.';
 if(t==='q')return 'An etched pressure socket; its connected shutter changes when occupied.';
 if(t==='P')return 'A pressure socket. A weight must rest here.';
 if(t==='v')return 'A woven seal. Beyond it is a high exit; opening it reveals the vault.';
 if(t==='r')return s.route==='corruption'?'A cracked outer shell. Something is sealed beneath.':'A cracked seal. Beyond it is a flooded exit; opening it reveals the vault.';
 return ({'#':'Solid wall.','?':'Unexplored space. Something must reveal it first.',G:'A closed shutter linked to the etched socket.',g:'An open shutter.',D:'A newly revealed stair. Walk through.',Y:'A restored receiver.','~':'A flooded exit channel.','^':'A gap before the elevated exit.',E:'The exit is open. Walk through.'})[t]||'Open passage.';
}
export function actionLabel(s){const t=tile(s,s.x+s.facing[0],s.y+s.facing[1]);return t==='M'?'Turn mirror':t==='E'?'Exit':t==='D'?'Enter vault':'Use '+MOVES[s.active];}
export function objective(s){
 if(s.chamber===0){if(!s.lit)return 'Investigate what is visible. The rest of the archive is concealed.';if(s.mirrorPhase===0)return 'Trace the beam to the dormant receiver. Mirrors reflect it at right angles.';if(s.mirrorPhase===1)return 'The first receiver uncovered a second circuit. Redirect the beam through the new reflections.';return 'The completed circuit has revealed a stair.';}
 if(!s.branch)return s.route==='truth'?'Find a way through the woven seal.':s.route==='ideals'?'Choose which sealed vault to open. The choice changes the room and the exit.':'The outer shell conceals a second seal.';
 if(exitOpen(s))return s.route==='truth'?'The last memory revealed the exit.':s.branch==='woven'?'The elevated exit has appeared.':'The flooded exit has appeared.';
 return 'Slide weights onto sockets. A powered etched socket changes the architecture; unseen space may be revealed.';
}
export function transition(old,action){
 if(!old||!action||typeof action.type!=='string')return old;const s=copy(old);if(s.finished||s.failed)return s;
 if(action.type==='select'){if(!s.party.includes(action.index))return finish(s,'That companion is not active.');s.active=action.index;return finish(s,MOVES[s.active]+' ready.');}
 if(action.type==='swap'){if(s.route!=='ideals'||s.swapsLeft<1)return finish(s,'Ideals permits two exchanges per trial.');if(!s.party.includes(action.out)||!Number.isInteger(action.in)||action.in<0||action.in>=6||s.party.includes(action.in))return finish(s,'Choose an active and reserve companion.');s.party=s.party.map(i=>i===action.out?action.in:i);s.active=action.in;s.swapsLeft--;return finish(s,'Companion exchanged. '+MOVES[s.active]+' is ready. '+s.swapsLeft+' exchanges remain.');}
 if(action.type==='restart-room'){
  if(s.route==='truth')return failedTruth(s,'Truth cannot rewind a single room.');
  if(s.chamber===0){const r=createRun(s.route,s.party);return {...r,active:s.active,swapsLeft:s.swapsLeft,attempts:s.attempts,message:'Reflection room reset. Companion exchanges are not refunded.'};}
  if(s.branch)return activateVault(s,s.branch);
  return finish(s,'The vestibule has not yet been opened.');
 }
 if(!['move','face','use'].includes(action.type))return s;
 const {dx,dy}=action;if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1)return s;
 s.facing=[dx,dy];const x=s.x+dx,y=s.y+dy,t=tile(s,x,y),p=id(x,y);
 if(action.type==='face')return finish(s,describe(s,x,y));
 if(action.type==='move')return walkable(s,x,y)?arrive(finish(s,''),x,y):finish(s,describe(s,x,y));
 if(t==='M'){
  if(s.mirrorPhase===2)return reject(s,'The circuit is already restored.');
  const i=mirrorIndex(x,y),next=s.mirrors^mirrorMask(s.route,i,s.mirrorPhase);
  if(s.route==='truth'&&mirrorDistance(s,next)!==mirrorDistance(s)-1)return failedTruth(s,'That reflection does not advance the active light circuit.');
  s.mirrors=next;
  if(beamState(s).hit){s.mirrorPhase++;s.echoes++;return finish(s,s.mirrorPhase===1?'A memory returns. The receiver unfolds into another mirror, revealing a hidden chamber beneath the floor.':'The second memory returns. A concealed stair has appeared.');}
  return finish(s,mirrorLinks(s,i).length?'The mirror and its linked reflection turn together.':'The mirror turns; the light changes direction.');
 }
 const required={L:2,r:0,v:4,b:1,B:1,'~':3,'^':5}[t];
 if(required!==undefined&&s.active!==required)return reject(s,MOVES[s.active]+' cannot operate this target. It requires '+MOVES[required]+'.');
 if(t==='L'){if(s.lit)return reject(s,'The lens is already lit.');s.lit=true;return finish(s,'The light exposes hidden mirrors and a dormant receiver. Follow the beam.');}
 if(t==='D')return enterVault(s);
 if(t==='r'&&!s.branch){if(s.route==='corruption'){s.breached=true;return finish(s,'The cracked shell falls away, revealing a second seal.');}return activateVault(s,'stone');}
 if(t==='v'&&!s.branch)return activateVault(s,s.route==='corruption'?'corrupted':'woven');
 if((t==='b'||t==='B')&&s.branch){
  const b=spec(s),dest=id(x+dx,y+dy);
  if(!valid(x+dx,y+dy)||!canBox(b,s.boxes,dest))return reject(s,'The weight cannot move in that direction.');
  const before=powered(b,s.boxes),next={...s,boxes:s.boxes.map(z=>z===p?dest:z),x,y,pushes:s.pushes+1};
  if(s.route==='truth'){const a=vaultSolution(s),v=vaultSolution(next);if(!a||!v||v.length!==a.length-1)return failedTruth(s,'That push does not advance the weight puzzle.');}
  const after=powered(b,next.boxes);if(after)next.seenRight=true;
  if(solved(b,next.boxes)){next.echoes=3;return finish(next,'The last socket activates. A hidden exit emerges.');}
  next.echoes=2;
  if(before!==after)return finish(next,after?'The etched socket activates. The upper shutter opens'+(s.route==='corruption'?' and the lower shutter closes.':', exposing the concealed chamber.'):'The etched socket loses its weight. The upper shutter closes'+(s.route==='corruption'?' and the lower shutter opens.':'.'));
  return finish(next,'The weight slides one tile.');
 }
 if(t==='~')return arrive(finish(s,'You cross the flooded channel.'),x,y);
 if(t==='^'){const nx=x+dx,ny=y+dy;if(!walkable(s,nx,ny))return reject(s,'There is no safe landing.');return arrive(finish(s,'You cross the gap.'),nx,ny);}
 if(t==='E')return arrive(s,x,y);
 return reject(s,'There is no valid committed action here.');
}
export function findPath(s,tx,ty){
 if(!valid(tx,ty)||tile(s,tx,ty)==='?')return null;
 const direct=walkable(s,tx,ty),queue=[[s.x,s.y,[]]],seen=new Set([id(s.x,s.y)]);
 for(let i=0;i<queue.length;i++){const [x,y,p]=queue[i];if(direct&&x===tx&&y===ty)return {path:p,face:null};if(!direct&&Math.abs(tx-x)+Math.abs(ty-y)===1)return {path:p,face:[tx-x,ty-y]};for(const [dx,dy] of DIRECTIONS){const nx=x+dx,ny=y+dy,k=id(nx,ny);if(!seen.has(k)&&walkable(s,nx,ny)){seen.add(k);queue.push([nx,ny,[...p,[dx,dy]]]);}}}return null;
}
export function championParties(career){
 if(career?.readOnly!==true||!Array.isArray(career.history)||!Array.isArray(career.pokemon))return [];
 return career.history.filter(h=>h.champion&&typeof h.seasonId==='string').map(h=>{
  const rows=career.pokemon.map(p=>({name:p.name,id:p.formId,e:p.bySeason?.find(r=>r.seasonId===h.seasonId)})).filter(p=>typeof p.name==='string'&&typeof p.id==='string'&&p.e&&(p.e.used>0||p.e.drafted>0||p.e.rostered>0));
  const used=rows.filter(p=>p.e.used>0).sort((a,b)=>b.e.used-a.e.used||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return {id:h.seasonId,name:h.name,names:used.length>=6?used.slice(0,6).map(p=>p.name):[],partial:!!h.partial,verified:used.length,roster:rows.map(p=>p.name)};
 });
}
// Preview allows manually chosen labels; this helper intentionally makes no
// claim about legal learnsets. Production assignment will use catalogue data.
export function normalParty(names){return Array.isArray(names)&&names.length===6&&names.every(n=>typeof n==='string'&&n.trim().length>0&&n.trim().length<=80)&&new Set(names.map(n=>n.trim().toLowerCase())).size===6?names.map(n=>n.trim()):null;}
