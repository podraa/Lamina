// Archive trails are account-level and server validated. No route visits or
// navigation history are recorded; only explicit archive-mark interactions.
const first=(db,sql,...v)=>db.prepare(sql).bind(...v).first();
const all=(db,sql,...v)=>db.prepare(sql).bind(...v).all();
const missing=e=>/no such table: lamina_discovery_trails/i.test(String(e?.message));
const result=(status,body)=>({status,body});
export const EXTENDED_REWARDS=Object.freeze({
 'lost-page':Object.freeze({id:'lost-page',name:'The Lost Page',kind:'artifact',mark:'page',description:'A recovered leaf of the archive, reconstructed from three separated impressions.'}),
 visitor:Object.freeze({id:'visitor',name:'Visitor’s calling card',kind:'event artifact',mark:'visitor',description:'A note left by an unnamed wanderer who briefly passed through the archive.'})
});
export const EXTENDED_ANSWERS=Object.freeze({'lost-page':'palimpsest',visitor:'wanderer'});
export const ARCHIVE_PLACES=Object.freeze(['history','rosters','team','free-agency']);
const EVENT='visitor';
const L='lost-page';
const eventRow=db=>first(db,"SELECT generation,starts_at AS startsAt,ends_at AS endsAt FROM lamina_discovery_events WHERE event_id='visitor'");
const active=(e,now)=>!!e&&e.startsAt<=now&&now<e.endsAt;
const owned=(db,u,id)=>first(db,'SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?',u,id);
const progress=(db,u,id,g)=>first(db,'SELECT stage FROM lamina_discovery_trails WHERE user_id=? AND trail_id=? AND generation=?',u,id,g);
const lostHints=[
 'An erased reference in the first seal points to the place where past seasons are kept.',
 'First impression: PALI. Find the next impression among the league’s franchises.',
 'First impression: PALI. Middle impression: MP. The final impression is hidden in your own roster.',
 'First impression: PALI. Middle impression: MP. Last impression: SEST. Join the three in order. What word is formed?'
];
export const visitorHints=Object.freeze([
 'Someone has arrived without a franchise. Look where unassigned Pokémon wait.',
 'Walk quietly. Ask nothing. Never announce yourself. Disappear before dawn. The visitor has followed an old path: look where past seasons are kept.',
 'Walk quietly. Ask nothing. Never announce yourself. Disappear before dawn. Every road returns. Remember no name. Enter without a sound. Return before dawn. Read the first letter of each sentence, in order.'
]);
export async function extensionReady(db){
 try{await first(db,'SELECT stage FROM lamina_discovery_trails LIMIT 1');return !!await eventRow(db);}
 catch(e){if(missing(e))return false;throw e;}
}
export async function extendedDiscoveryState(db,userId,collection,now){
 if(!await extensionReady(db))return null;
 const [rows,event]=await Promise.all([all(db,'SELECT trail_id,generation,stage FROM lamina_discovery_trails WHERE user_id=?',userId),eventRow(db)]);
 const stageFor=(id,g)=>Number(rows.results?.find(x=>x.trail_id===id&&x.generation===g)?.stage||0);
 const has=id=>collection.some(r=>r.id===id);
 const l=stageFor(L,0),v=stageFor(EVENT,event.generation);
 return {visitorAdmin:{...event,active:active(event,now)},lostTrail:has('layer')&&!has(L)?{stage:l,hint:lostHints[Math.min(l,3)]}:null,
  visitorEvent:active(event,now)&&!has(EVENT)?{stage:v,hint:visitorHints[Math.min(v,2)],endsAt:event.endsAt}:null};
}
// Advance precisely one ordered step. Re-inspecting a completed step is safe.
async function advanceLost(db,u,stage){
 // Account ownership and ordered progression are validated with the write.
 // Returning the stage in the same D1 batch also avoids a stale read after
 // the mark has already been saved.
 const eligible="EXISTS(SELECT 1 FROM lamina_discovery_claims WHERE user_id=? AND discovery_id='layer') AND NOT EXISTS(SELECT 1 FROM lamina_discovery_claims WHERE user_id=? AND discovery_id='lost-page')";
 const write=stage===1?db.prepare("INSERT OR IGNORE INTO lamina_discovery_trails(user_id,trail_id,generation,stage) SELECT ?,'lost-page',0,1 WHERE "+eligible).bind(u,u,u)
  :db.prepare("UPDATE lamina_discovery_trails SET stage=? WHERE user_id=? AND trail_id='lost-page' AND generation=0 AND stage=? AND "+eligible).bind(stage,u,stage-1,u,u);
 const read=db.prepare("SELECT stage FROM lamina_discovery_trails WHERE user_id=? AND trail_id='lost-page' AND generation=0 AND "+eligible).bind(u,u,u);
 const [,saved]=await db.batch([write,read]);
 const actual=Number(saved.results?.[0]?.stage||0);
 return actual>=stage?lostHints[actual]:null;
}
async function advanceVisitor(db,u,stage,now){
 const e=await eventRow(db);
 if(!active(e,now)||await owned(db,u,EVENT))return null;
 const write=stage===1?db.prepare(`INSERT INTO lamina_discovery_trails(user_id,trail_id,generation,stage)
  SELECT ?,'visitor',?,1 WHERE EXISTS(SELECT 1 FROM lamina_discovery_events WHERE event_id='visitor' AND generation=? AND starts_at<=? AND ends_at>?)
  ON CONFLICT(user_id,trail_id) DO UPDATE SET generation=excluded.generation,stage=1 WHERE generation<excluded.generation`).bind(u,e.generation,e.generation,now,now)
  :db.prepare(`UPDATE lamina_discovery_trails SET stage=2 WHERE user_id=? AND trail_id='visitor' AND generation=? AND stage=1
  AND EXISTS(SELECT 1 FROM lamina_discovery_events WHERE event_id='visitor' AND generation=? AND starts_at<=? AND ends_at>?)`).bind(u,e.generation,e.generation,now,now);
 const read=db.prepare("SELECT stage FROM lamina_discovery_trails WHERE user_id=? AND trail_id='visitor' AND generation=?").bind(u,e.generation);
 const [,saved]=await db.batch([write,read]);
 const actual=Number(saved.results?.[0]?.stage||0);
 return actual>=stage?visitorHints[Math.min(actual,2)]:null;
}
export async function inspectArchiveTrail(db,u,place,now){
 if(!await extensionReady(db)){
  // Do not disguise a missing continuation migration as a wrong location.
  if(['history','rosters','team'].includes(place)&&await owned(db,u,'layer'))return result(503,{error:'The extended archive is not available yet'});
  return result(200,{message:'Nothing unusual here.'});
 }
 const messages=[];
 const stage=['history','rosters','team'].indexOf(place)+1;
 if(stage){const m=await advanceLost(db,u,stage);if(m)messages.push(m);}
 if(place==='free-agency'||place==='history'){
  const m=await advanceVisitor(db,u,place==='free-agency'?1:2,now);if(m)messages.push(m);
 }
 return result(200,{message:messages.join(' · ')||'Nothing unusual here.'});
}
export async function extendedEligibility(db,u,id,now){
 if(!await extensionReady(db))return {error:'Discovery storage is not installed',status:503};
 if(id===L){
  if(!await owned(db,u,'layer')||Number((await progress(db,u,L,0))?.stage)!==3)return {status:409,error:'The trail is incomplete'};
  return {generation:0};
 }
 const e=await eventRow(db);
 if(!active(e,now))return {status:409,error:'The visitor has departed'};
 if(Number((await progress(db,u,EVENT,e.generation))?.stage)!==2)return {status:409,error:'The trail is incomplete'};
 return {generation:e.generation};
}
export function claimExtended(db,u,id,generation,now){
 if(id===L)return db.prepare(`INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at)
  SELECT ?,'lost-page',? WHERE EXISTS(SELECT 1 FROM lamina_discovery_claims WHERE user_id=? AND discovery_id='layer')
  AND EXISTS(SELECT 1 FROM lamina_discovery_trails WHERE user_id=? AND trail_id='lost-page' AND generation=0 AND stage=3)`).bind(u,now,u,u);
 return db.prepare(`INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at)
  SELECT ?,'visitor',? WHERE EXISTS(SELECT 1 FROM lamina_discovery_events WHERE event_id='visitor' AND generation=? AND starts_at<=? AND ends_at>?)
  AND EXISTS(SELECT 1 FROM lamina_discovery_trails WHERE user_id=? AND trail_id='visitor' AND generation=? AND stage=2)`).bind(u,now,generation,now,now,u,generation);
}
