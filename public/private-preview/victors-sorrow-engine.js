// Deterministic, tile-based puzzle engine for the private Victor's Sorrow playtest.
// No battle mechanics, networking, account mutation, or reward code.
export const MOVES=['Rock Smash','Strength','Flash','Surf','Cut','Fly'];
export const SAMPLE_PARTY=['Garchomp','Machamp','Ampharos','Lapras','Scizor','Corviknight'];
export const ROUTES={truth:{name:'Truth',rule:'Choose three companions. Every wrong committed puzzle action resets the trial.',swaps:0,partySize:3},ideals:{name:'Ideals',rule:'Choose three companions. Exchange up to two companions anywhere in the trial; your route choice persists.',swaps:2,partySize:3},corruption:{name:'Corruption',rule:'All six companions. Mechanisms alter connected passages; no automatic reset.',swaps:0,partySize:6}};
export const W=17,H=13;
export const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const blank=()=>Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>x===0||x===W-1||y===0||y===H-1?'#':'.'));
const vertical=(g,x)=>{for(let y=1;y<H-1;y++)g[y][x]='#';};
const place=(g,objects)=>{for(const [x,y,t] of objects)g[y][x]=t;};
const room=(route)=>{
 const g=blank();vertical(g,5);vertical(g,11);
 if(route==='truth'){
  place(g,[[5,9,'r'],[11,3,'v'],[2,2,'L'],[3,3,'A'],[8,9,'B'],[14,3,'C'],[14,10,'Q'],[15,10,'E'],[2,5,'#'],[3,5,'#'],[4,5,'#'],[6,5,'#'],[7,5,'#'],[8,5,'#'],[9,5,'#'],[8,10,'#'],[13,7,'#'],[14,7,'#'],[15,7,'#'],[2,10,'S']]);
  return {g,start:[2,10],preview:'A dark mural, a fractured stone arch and a vine-bound passage. Three companions can reach the seals and restore the archive relay.',order:['B','A','C']};
 }
 if(route==='ideals'){
  place(g,[[5,3,'~'],[5,9,'^'],[11,3,'r'],[11,9,'v'],[3,2,'A'],[8,7,'B'],[14,2,'C'],[14,10,'Q'],[15,10,'E'],[2,10,'S'],[8,6,'S'],[8,9,'S'],[8,3,'L'],[1,6,'#'],[2,6,'#'],[3,6,'#'],[6,8,'#'],[7,8,'r'],[8,8,'#'],[9,8,'b'],[10,8,'#'],[12,6,'#'],[13,6,'#']]);
  return {g,start:[2,10],preview:'Two crossings into the archive: water or a chasm. Two exchanges are available anywhere. Restore the final relay with Flash after recovering the memories.',order:[]};
 }
 // Corruption: opposite mirror gates, a breakable spine, a rail counterweight
 // and a rope-linked bridge. Each interaction has a visible deterministic effect.
 place(g,[[5,3,'U'],[5,9,'D'],[11,3,'~'],[11,10,'^'],[3,5,'L'],[9,4,'L'],[3,2,'A'],[8,2,'B'],[14,9,'C'],[14,2,'Q'],[15,2,'E'],[2,10,'S'],[6,6,'#'],[7,6,'#'],[8,6,'r'],[9,6,'#'],[10,6,'#'],[8,9,'t'],[9,9,'b'],[10,9,'P'],[12,6,'#'],[13,6,'v'],[14,6,'#'],[15,6,'#'],[2,7,'#'],[3,7,'#']]);
 return {g,start:[2,10],preview:'All companions are available. Mirror gates oppose each other; breaking the archive spine and cutting the bridge rope alter linked passages. The final relay has additional mirrored connections.',order:[]};
};
const ROOMS=Object.fromEntries(Object.keys(ROUTES).map(route=>[route,room(route)]));
export const scouting=route=>ROOMS[route].preview;
export function validParty(route,party){return Object.hasOwn(ROUTES,route)&&Array.isArray(party)&&party.length===ROUTES[route].partySize&&new Set(party).size===party.length&&party.every(i=>Number.isInteger(i)&&i>=0&&i<6);}
// A compact spatial circuit. A pulse reverses the chosen node and its cardinal
// neighbours; Corruption additionally reverses the opposite node. Distances
// are measured exactly so Truth accepts every optimal next move, never an
// arbitrary predetermined order.
export const RELAY_FULL=511;
export function relayMask(route,index){
 if(!Number.isInteger(index)||index<0||index>8)return 0;
 const x=index%3,y=Math.floor(index/3);let mask=1<<index;
 for(const [dx,dy] of DIRECTIONS){const nx=x+dx,ny=y+dy;if(nx>=0&&nx<3&&ny>=0&&ny<3)mask|=1<<(ny*3+nx);}
 if(route==='corruption')mask|=1<<(8-index);
 return mask;
}
const RELAY_SEEDS={truth:[1,5,6],ideals:[0,2,4,7],corruption:[0,1,4,5,8]};
export function initialRelay(route){return RELAY_SEEDS[route].reduce((b,i)=>b^relayMask(route,i),RELAY_FULL);}
const relayDistances=Object.fromEntries(Object.keys(ROUTES).map(route=>{
 const d=new Map([[RELAY_FULL,0]]),queue=[RELAY_FULL];
 for(let i=0;i<queue.length;i++){const v=queue[i];for(let n=0;n<9;n++){const next=v^relayMask(route,n);if(!d.has(next)){d.set(next,d.get(v)+1);queue.push(next);}}}
 return [route,d];
}));
export function relayDistance(route,board){return relayDistances[route]?.get(board)??Infinity;}
export function createRun(route,party){
 if(!validParty(route,party))throw Error('Invalid party');
 const {start}=ROOMS[route];
 return {version:2,route,party:[...party],active:party[0],x:start[0],y:start[1],facing:[0,-1],removed:[],seals:[],lit:false,mirror:false,spine:false,rope:false,weight:false,branch:null,relay:initialRelay(route),relayOpen:false,relayPulses:0,swapsLeft:ROUTES[route].swaps,attempts:0,finished:false,failed:false,message:'Enter the archive. Examine the environment before using a field move.'};
}
const key=(x,y)=>`${x},${y}`;
const copy=s=>({...s,party:[...s.party],facing:[...s.facing],removed:[...s.removed],seals:[...s.seals]});
export function rawTile(route,x,y){return ROOMS[route].g[y]?.[x]||'#';}
export function tile(s,x,y){
 const t=rawTile(s.route,x,y);
 if(s.removed.includes(key(x,y)))return '.';
 if(t==='Q'&&s.relay===RELAY_FULL)return '.';
 if(['A','B','C'].includes(t)&&s.seals.includes(t))return '.';
 if(s.route==='ideals'){
  if(x===5&&y===3&&s.branch==='high')return '#';
  if(x===5&&y===9&&s.branch==='water')return '#';
 }
 if(s.route==='corruption'){
  if(t==='U')return s.mirror?'.':'G';
  if(t==='D')return !s.mirror&&!s.spine?'.':'G';
  if(x===9&&y===9&&s.weight)return 't';
  if(x===10&&y===9&&s.weight)return 'b';
  if(x===11&&y===3&&s.rope)return 'G';
  if(x===11&&y===10&&!s.weight)return 'G';
 }
 return t;
}
export function exitOpen(s){return s.relay===RELAY_FULL&&s.seals.length===3&&(s.route!=='truth'||s.lit)&&(s.route!=='corruption'||s.spine&&s.weight&&s.rope);}
export function walkable(s,x,y){
 const t=tile(s,x,y);return ['.','S','P','t'].includes(t)||(t==='~'&&s.active===3)||(t==='E'&&exitOpen(s));
}
const finish=(s,message)=>({...s,message});
function failedTruth(s,reason){const reset=createRun('truth',s.party);return {...reset,attempts:s.attempts+1,failed:true,message:reason+' The entire Truth trial has reset. Choose your party again.'};}
const reject=(s,reason)=>s.route==='truth'?failedTruth(s,reason):finish(s,reason);
function arrive(s,x,y){s.x=x;s.y=y;if(s.route==='ideals'&&s.branch===null&&x===5&&y===3){s.branch='water';s.message='You committed to the flooded entrance. The elevated entrance seals behind you.';}if(tile(s,x,y)==='E'&&exitOpen(s)){s.finished=true;s.message='The three memories return to the archive. Trial complete.';}return s;}
export function transition(old,action){
 if(!old||!action||typeof action.type!=='string')return old;
 const s=copy(old);if(s.finished||s.failed)return s;
 if(action.type==='select'){
  if(!s.party.includes(action.index))return finish(s,'That companion is not in the active party.');
  s.active=action.index;return finish(s,`${MOVES[s.active]} ready.`);
 }
 if(action.type==='swap'){
  if(s.route!=='ideals'||s.swapsLeft<1)return finish(s,'Ideals permits only two exchanges per trial.');
  if(!s.party.includes(action.out)||!Number.isInteger(action.in)||action.in<0||action.in>=6||s.party.includes(action.in))return finish(s,'Choose an active and a reserve companion.');
  s.party=s.party.map(i=>i===action.out?action.in:i);s.active=action.in;s.swapsLeft--;return finish(s,`Companion exchanged. ${MOVES[s.active]} is ready. ${s.swapsLeft} exchanges remain.`);
 }
 if(action.type==='relay-close'){s.relayOpen=false;return finish(s,'Relay pattern preserved. Return whenever you are ready.');}
 if(action.type==='relay-pulse'){
  if(!s.relayOpen||!Number.isInteger(action.index)||action.index<0||action.index>8)return s;
  if(s.active!==2)return reject(s,'The relay needs Flash, not '+MOVES[s.active]+'.');
  const next=s.relay^relayMask(s.route,action.index);
  if(s.route==='truth'&&relayDistance(s.route,next)!==relayDistance(s.route,s.relay)-1)return failedTruth(s,'That pulse does not move the relay toward its solution.');
  s.relay=next;s.relayPulses++;
  if(next===RELAY_FULL){s.relayOpen=false;return finish(s,'The relay is restored. The archive exit is now open.');}
  return finish(s,'The linked nodes change. Keep working toward a fully lit relay.');
 }
 if(s.relayOpen)return finish(s,'Close or restore the relay before moving.');
 if(action.type!=='move'&&action.type!=='face'&&action.type!=='use')return s;
 const dx=action.dx,dy=action.dy;if(!Number.isInteger(dx)||!Number.isInteger(dy)||Math.abs(dx)+Math.abs(dy)!==1)return s;
 s.facing=[dx,dy];const x=s.x+dx,y=s.y+dy,t=tile(s,x,y);
 if(action.type==='face')return finish(s,describe(s,x,y));
 if(action.type==='move'){
  if(!walkable(s,x,y))return finish(s,describe(s,x,y));
  return arrive(finish(s,''),x,y);
 }
 // Movement and facing are inspection; using an ability or binding a seal is a committed input.
 const required={r:0,b:1,L:2,Q:2,'~':3,v:4,'^':5}[t];
 if(required!==undefined&&s.active!==required)return reject(s,MOVES[s.active]+' cannot operate this target. It requires '+MOVES[required]+'.');
 if(['A','B','C'].includes(t)){
  if(s.route==='truth'){
   if(!s.lit)return failedTruth(s,'An unreadable memory cannot be bound before the mural is lit.');
   if(ROOMS[s.route].order[s.seals.length]!==t)return failedTruth(s,'The memories were bound in the wrong order.');
  }
  s.seals.push(t);return finish(s,`Recovered ${SIGILS[t].name}. ${s.seals.length} of 3 memories.`);
 }
 if(t==='Q'){
  if(s.seals.length!==3||(s.route==='corruption'&&!(s.spine&&s.weight&&s.rope)))return reject(s,'Restore all memories and passage mechanisms before activating the relay.');
  s.relayOpen=true;return finish(s,'The relay awakens. Select a node to preview its pulse, then commit.');
 }
 if(t==='L'&&s.active===2){if(s.route==='truth'&&s.lit)return failedTruth(s,'The mural is already lit. A repeated pulse is unnecessary.');s.lit=true;if(s.route==='corruption'){s.mirror=!s.mirror;return finish(s,s.mirror?'Upper mirror gate opens; lower gate closes.':'Lower mirror gate opens unless the spine has been broken. Upper gate closes.');}return finish(s,s.route==='truth'?'The mural is illuminated. Study the three symbols before binding the seals.':'The archive lantern reveals an optional memory of the Keeper.');}
 if(t==='r'&&s.active===0){s.removed.push(key(x,y));if(s.route==='corruption'){s.spine=true;return finish(s,'The fractured spine breaks; the lower mirror gate jams shut. The upper mirror gate can still be opened.');}return finish(s,'Cracked stone removed.');}
 if(t==='v'&&s.active===4){s.removed.push(key(x,y));if(s.route==='corruption'){s.rope=true;return finish(s,'The rope releases the inner door, but the upper water crossing closes. The lower crossing requires the counterweight.');}return finish(s,'Vines removed.');}
 if(t==='^'&&s.active===5){const nx=x+dx,ny=y+dy;if(!walkable(s,nx,ny))return reject(s,'No safe landing on the other side.');if(s.route==='ideals'&&x===5&&y===9&&s.branch===null)s.branch='high';return arrive(finish(s,s.route==='ideals'&&x===5?'You committed to the elevated entrance. The flooded entrance seals.':'You cross the chasm.'),nx,ny);}
 if(t==='~'&&s.active===3)return arrive(finish(s,'You cross the water.'),x,y);
 if(t==='b'&&s.active===1){
  if(s.route==='corruption'){
   if(x===9&&y===9&&dx===1&&!s.weight){s.weight=true;return arrive(finish(s,'The counterweight locks onto the plate. The lower gap is now accessible.'),x,y);}
   return finish(s,'The counterweight follows a fixed rail onto its plate. Approach from the left.');
  }
  if(s.route==='ideals'&&x===9&&y===8&&dx===0&&Math.abs(dy)===1){s.removed.push(key(x,y));return finish(s,'The weight rolls into a recessed pocket; the lower reading room is accessible.');}
  return finish(s,'Push the weight from the north or south.');
 }
 if(t==='E')return exitOpen(s)?finish(s,'The exit is open. Walk through.'):reject(s,'The exit requires all three memories and a restored relay.');
 return reject(s,'There is no valid puzzle action here.');
}
export const SIGILS={A:{name:'Sun',label:'☀',color:'#efca82'},B:{name:'Crescent',label:'☾',color:'#aec6e2'},C:{name:'Diamond',label:'◆',color:'#e1a7c3'}};
export function describe(s,x,y){const t=tile(s,x,y);if(['A','B','C'].includes(t))return s.route==='truth'&&!s.lit?'An unreadable seal. The mural must be illuminated.':`${SIGILS[t].name} seal. Interact to bind this memory.`;return ({'#':'Solid wall.',G:'Linked gate closed. Inspect the nearby mechanisms.',r:'Cracked stone. Rock Smash.',v:'Tangled vines or rope. Cut.',L:s.route==='corruption'?'Mirror lantern. Flash switches the upper and lower gates.':'Archive mural lamp. Flash.',b:'Heavy counterweight. Strength.',Q:'Archive relay. Restore all three memories, then activate it with Flash.',P:'Counterweight plate.',t:'Counterweight rail.',S:'Sanctuary. A safe place to pause.','~':'Water. Surf.','^':'Chasm. Fly across from an adjacent tile.',E:exitOpen(s)?'The exit is open.':'The exit is locked until the memories, mechanisms and relay are restored.'})[t]||'Open passage.';}
export function actionLabel(s){const t=tile(s,s.x+s.facing[0],s.y+s.facing[1]);return ['A','B','C'].includes(t)?'Bind memory':t==='E'?'Try exit':'Use '+MOVES[s.active];}
export function visibleOrder(s){return s.route==='truth'&&s.lit?ROOMS.truth.order.map(k=>SIGILS[k]):[];}
export function findPath(s,tx,ty){
 if(!Number.isInteger(tx)||!Number.isInteger(ty)||tx<0||tx>=W||ty<0||ty>=H)return null;
 const direct=walkable(s,tx,ty),q=[[s.x,s.y,[]]],seen=new Set([key(s.x,s.y)]);
 for(let i=0;i<q.length;i++){const [x,y,p]=q[i];if(direct&&x===tx&&y===ty)return {path:p,face:null};if(!direct&&Math.abs(tx-x)+Math.abs(ty-y)===1)return {path:p,face:[tx-x,ty-y]};for(const [dx,dy] of DIRECTIONS){const nx=x+dx,ny=y+dy,k=key(nx,ny);if(!seen.has(k)&&walkable(s,nx,ny)){seen.add(k);q.push([nx,ny,[...p,[dx,dy]]]);}}}return null;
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
