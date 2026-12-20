import {EXTENDED_REWARDS,EXTENDED_ANSWERS,visitorHints,ARCHIVE_PLACES,extensionReady,extendedDiscoveryState,inspectArchiveTrail,extendedEligibility,claimExtended} from './lamina-discovery-trails.mjs';
// Server-owned immutable discovery catalogue. Only earned items are serialized.
const HOUR=3600000;
const anomalyHint='I return without moving, repeat without speaking, and exist only after something else. What am I?';
const EVENT_DURATION=72*HOUR;
const REWARDS=Object.freeze({
 ...EXTENDED_REWARDS,
 layer:Object.freeze({id:'layer',name:'The Hidden Layer',kind:'artifact',mark:'layers',description:'The first seal of the Lamina archive. Found, never purchased.'}),
 anomaly:Object.freeze({id:'anomaly',name:'Anomaly imprint',kind:'event artifact',mark:'anomaly',description:'A trace of a fleeting disturbance in the Lamina archive.'})
});
const absent=e=>/no such table: lamina_discovery_(claims|progress|attempts|events)/i.test(String(e?.message));
const first=(db,sql,...values)=>db.prepare(sql).bind(...values).first();
const all=(db,sql,...values)=>db.prepare(sql).bind(...values).all();
const run=(db,sql,...values)=>db.prepare(sql).bind(...values).run();
const changed=r=>Number(r?.meta?.changes||0);
const answerFor=Object.freeze({layer:'strata',anomaly:'echo',...EXTENDED_ANSWERS});
const normalizeAnswer=x=>typeof x==='string'&&x.length<=80?x.trim().toLowerCase().replace(/\s+/g,' '):'';
const eventRow=(db,id='anomaly')=>first(db,'SELECT generation,starts_at AS startsAt,ends_at AS endsAt FROM lamina_discovery_events WHERE event_id=?',id);
const isActive=(e,now)=>!!e&&e.startsAt<=now&&now<e.endsAt;
const result=(status,body)=>({status,body});
const owns=(db,userId,id)=>first(db,'SELECT claimed_at FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?',userId,id);

export async function discoveryState(db,userId,{admin=false,now=Date.now()}={}){
 try{
  const [rows,progress,event]=await Promise.all([
   all(db,'SELECT discovery_id,claimed_at FROM lamina_discovery_claims WHERE user_id=? ORDER BY claimed_at,discovery_id',userId),
   first(db,'SELECT stage FROM lamina_discovery_progress WHERE user_id=?',userId),eventRow(db)
  ]);
  if(!event)return {ready:false,collection:[]};
  const collection=(rows.results||[]).flatMap(r=>Object.hasOwn(REWARDS,r.discovery_id)?[{...REWARDS[r.discovery_id],claimedAt:r.claimed_at}]:[]);
  const active=isActive(event,now);
  const extended=await extendedDiscoveryState(db,userId,collection,now);
  if(admin)return {ready:true,event:{...event,active},events:[{id:'anomaly',title:'The Anomaly',hours:72,...event,active,preview:{steps:[{title:'An unfamiliar disturbance',location:'My Team → Discoveries',hint:anomalyHint,challenge:true}],reward:REWARDS.anomaly}},...(extended?[{id:'visitor',title:'The Visitor',hours:48,...extended.visitorAdmin,preview:{steps:visitorHints.map((hint,i)=>({title:i===2?'The visitor’s message':'A visitor’s trace',location:['My Team → Discoveries','Teams → Free Agency → Inspect the archive mark','Season → History → Inspect the archive mark, then Discoveries'][i],hint,challenge:i===2})),reward:REWARDS.visitor}}]:[])],extendedReady:!!extended};
  const hasLayer=collection.some(r=>r.id==='layer'),hasAnomaly=collection.some(r=>r.id==='anomaly');
  const stage=Number(progress?.stage||0);
  return {ready:true,collection,trail:hasLayer?null:stage===2?{stage,hint:'The geological word for layers of rock (plural). Six letters.'}:stage===1?{stage,hint:'The archive remembers more than the score. Look where battles become records.'}:null,
   ...(extended?{lostTrail:extended.lostTrail,visitorEvent:extended.visitorEvent}:hasLayer?{extensionUnavailable:true}:{}),event:active&&!hasAnomaly?{endsAt:event.endsAt,hint:anomalyHint}:null};
 }catch(e){if(absent(e))return {ready:false,collection:[]};throw e;}
}

export async function discoveryAction(db,userId,p,now=Date.now()){
 try{
  // Migration readiness, even for early actions, fails closed.
  if(!await eventRow(db))return result(503,{error:'Discovery storage is not installed'});
  if(p?.action==='inspect'){
   if(ARCHIVE_PLACES.includes(p.place))return await inspectArchiveTrail(db,userId,p.place,now);
   if(!['home','stats'].includes(p.place))return result(400,{error:'Unknown interaction'});
   if(await owns(db,userId,'layer'))return result(200,{message:'The seal is already part of your collection.'});
   // D1 batches execute sequentially in one transaction. Read the actual
   // persisted stage with the write, not a later potentially stale read.
   const write=p.place==='home'
    ?db.prepare('INSERT OR IGNORE INTO lamina_discovery_progress(user_id,stage) VALUES(?,1)').bind(userId)
    :db.prepare('UPDATE lamina_discovery_progress SET stage=2 WHERE user_id=? AND stage=1').bind(userId);
   const [,read]=await db.batch([write,db.prepare('SELECT stage FROM lamina_discovery_progress WHERE user_id=?').bind(userId)]);
   const stage=Number(read.results?.[0]?.stage||0);
   if(p.place==='home'&&stage!==1&&stage!==2)return result(503,{error:'Archive progress could not be verified. Retry shortly'});
   if(stage===2)return result(200,{message:'A second fragment: the geological word for layers of rock (plural). Six letters. Return to your collection.'});
   return result(200,{message:p.place==='home'?'A thin seam opens. The archive remembers more than the score. Look where battles become records.':'Nothing unusual here.'});

  }
  if(p?.action!=='solve'||typeof p?.id!=='string'||!Object.hasOwn(answerFor,p.id)||!normalizeAnswer(p?.answer))return result(400,{error:'Invalid discovery action'});
  const id=p.id;
  let eligibility=null;
  if(await owns(db,userId,id))return result(200,{saved:true,alreadyOwned:true});
  if(id==='layer'&&(await first(db,'SELECT stage FROM lamina_discovery_progress WHERE user_id=?',userId))?.stage!==2)return result(409,{error:'The trail is incomplete'});
  if(id==='anomaly'&&!isActive(await eventRow(db),now))return result(409,{error:'The disturbance has passed'});
  if(Object.hasOwn(EXTENDED_ANSWERS,id)){
   eligibility=await extendedEligibility(db,userId,id,now);
   if(eligibility.error)return result(eligibility.status,{error:eligibility.error});
  }
  const hour=Math.floor(now/HOUR);
  const limit=await run(db,`INSERT INTO lamina_discovery_attempts(user_id,discovery_id,hour,attempts) VALUES(?,?,?,1)
   ON CONFLICT(user_id,discovery_id) DO UPDATE SET hour=excluded.hour,attempts=CASE WHEN hour=excluded.hour THEN attempts+1 ELSE 1 END
   WHERE hour<excluded.hour OR (hour=excluded.hour AND attempts<5)`,userId,id,hour);
  if(!changed(limit))return result(429,{error:'The archive is quiet for now. Try again later.'});
  if(normalizeAnswer(p.answer)!==answerFor[id])return result(422,{error:'That does not seem to fit. Look at the clue again.'});
  // Eligibility is checked again in the INSERT, atomically with ownership.
  if(id==='layer')await run(db,`INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at)
   SELECT ?,'layer',? WHERE EXISTS(SELECT 1 FROM lamina_discovery_progress WHERE user_id=? AND stage=2)`,userId,now,userId);
  else if(id==='anomaly')await run(db,`INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at)
   SELECT ?,'anomaly',? WHERE EXISTS(SELECT 1 FROM lamina_discovery_events WHERE event_id='anomaly' AND starts_at<=? AND ends_at>?)`,userId,now,now,now);
  else await claimExtended(db,userId,id,eligibility.generation,now);
  if(!await owns(db,userId,id))return result(409,{error:'The discovery is no longer available'});
  return result(200,{saved:true});
 }catch(e){if(absent(e))return result(503,{error:'Discovery storage is not installed'});throw e;}
}

export async function changeDiscoveryEvent(db,p,now=Date.now()){
 if(!p||p.confirm!==true||!['launch','stop'].includes(p.action)||!Number.isSafeInteger(p.generation)||p.generation<0)return result(400,{error:'Explicit confirmation and current event generation required'});
 const id=p.eventId??'anomaly';
 if(!['anomaly','visitor'].includes(id))return result(400,{error:'Unknown event'});
 try{
  if(id==='visitor'&&!await extensionReady(db))return result(503,{error:'Archive trail migration is not installed'});
  const duration=id==='visitor'?48*HOUR:EVENT_DURATION;
  const sql=p.action==='launch'
   ?"UPDATE lamina_discovery_events SET generation=generation+1,starts_at=?,ends_at=? WHERE event_id=? AND generation=? AND ends_at<=?"
   :"UPDATE lamina_discovery_events SET ends_at=? WHERE event_id=? AND generation=? AND starts_at<=? AND ends_at>?";
  const values=p.action==='launch'?[now,now+duration,id,p.generation,now]:[now,id,p.generation,now,now];
  return changed(await run(db,sql,...values))===1?result(200,{saved:true}):result(409,{error:'Event changed or is not eligible. Refresh and try again.'});
 }catch(e){if(absent(e))return result(503,{error:'Discovery storage is not installed'});throw e;}
}
