import {sourceGate} from './lamina-achievement-source-gate.mjs';
import {rarityGroups} from './lamina-achievement-rarity.mjs';

const ID='origin-cipher',HOUR=3600000;
export const ORIGIN_REWARD=Object.freeze({id:ID,name:'The Origin Cipher',kind:'artifact',mark:'origin',description:'A recovered cipher linking the Pokédex, evolution and the mechanics of battle.'});
const puzzles=Object.freeze([
 {title:'The impossible inhabitant',hint:'One index, six shapes. In its native shape it is a ghost born of electricity; when it inhabits five common household machines, each machine replaces its Ghost type with another. Identify the species in its native form.',answer:'rotom'},
 {title:'The reflection',hint:'Find the National Pokédex index of your first answer. Read its digits in reverse. The reflected index belongs to a Pokémon that can evolve with an Ice Stone. Name that Pokémon, not its evolution.',answer:'cetoddle'},
 {title:'The difference',hint:'Subtract the first species’ National Pokédex number from the second species’ number. The resulting index is the next species. Name it. Keep its hidden ability in mind.',answer:'snivy'},
 {title:'The inversion',hint:'For the third species, identify its hidden ability and the 130-base-power special Grass move that normally lowers the user’s Special Attack by two stages. If the species uses that move successfully twice, beginning at a neutral stat stage with its hidden ability active and no other modifiers, what is its resulting Special Attack stage? Enter ability, move, then stage (for example: Ability, Move, +2).',answer:'contraryleafstorm+4'}
]);
const first=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
const result=(status,body)=>({status,body});
const missing=e=>/no such table: (battle_achievement_evaluations|league_seasons|league_replays|replays|lamina_discovery_trails)/i.test(String(e?.message));
const normalize=s=>typeof s==='string'&&s.length<=80?s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9+]/g,''):'';
// Each rarity is formed from the same known, non-secret ID list as the visible gallery.
// The ledger already rejects archive-only/testing awards. Deleted or replaced evidence
// is suppressed by the same predicate used in the regular achievement collection.
const tierCase='CASE '+Object.entries(rarityGroups).map(([tier,ids])=>"WHEN json_extract(a.value,'$.achievementId') IN ("+ids.map(id=>"'"+id+"'").join(',')+") THEN '"+tier+"'").join(' ')+' END';
const basics="(SELECT COUNT(*) FROM lamina_discovery_claims WHERE user_id=? AND discovery_id IN ('layer','lost-page'))=2";
const gate=basics+` AND (SELECT COUNT(DISTINCT ${tierCase})
 FROM battle_achievement_evaluations e JOIN league_seasons s ON s.id=e.season_id AND s.league_id=e.league_id
 JOIN json_each(e.awards) a WHERE json_extract(a.value,'$.coachId')='account:'||? AND ${sourceGate})=4`;
async function eligible(db,u){
 try{return Number((await first(db,'SELECT CASE WHEN '+gate+' THEN 1 ELSE 0 END AS allowed',u,u))?.allowed)===1;}
 catch(e){if(missing(e))return false;throw e;}
}
const progress=(db,u)=>first(db,"SELECT stage FROM lamina_discovery_trails WHERE user_id=? AND trail_id=? AND generation=0",u,ID);
const owned=(db,u)=>first(db,'SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?',u,ID);

export async function originCipherState(db,u,collection){
 if(collection.some(c=>c.id===ID))return null;
 if(!collection.some(c=>c.id==='layer')||!collection.some(c=>c.id==='lost-page'))return null;
 if(!await eligible(db,u))return null;
 const stage=Number((await progress(db,u))?.stage||0),p=puzzles[stage];
 if(!p)return null;
 return {stage,total:puzzles.length,title:p.title,hint:p.hint};
}

export async function answerOriginCipher(db,u,p,now){
 if(!Number.isInteger(p?.stage)||p.stage<0||p.stage>=puzzles.length||!normalize(p.answer))return result(400,{error:'Invalid cipher response'});
 try{
  if(await owned(db,u))return result(200,{saved:true,completed:true,alreadyOwned:true});
  if(!await eligible(db,u))return result(409,{error:'The cipher remains sealed.'});
  const stage=Number((await progress(db,u))?.stage||0);
  if(p.stage!==stage)return result(409,{error:'The cipher has changed. Refresh your discoveries.'});
  const limit=await first(db,`INSERT INTO lamina_discovery_attempts(user_id,discovery_id,hour,attempts) VALUES(?,?,?,1)
   ON CONFLICT(user_id,discovery_id) DO UPDATE SET hour=excluded.hour,attempts=CASE WHEN hour=excluded.hour THEN attempts+1 ELSE 1 END
   WHERE hour<excluded.hour OR (hour=excluded.hour AND attempts<5) RETURNING attempts`,u,ID+':'+stage,Math.floor(now/HOUR));
  if(!limit)return result(429,{error:'The cipher is quiet for now. Try again later.'});
  const answer=normalize(p.answer),expected=puzzles[stage].answer;
  if(answer!==expected&&!(stage===3&&answer===expected.replace('+','')))return result(422,{error:'The inscription does not align. Check your answer.'});
  if(stage===3){
   const write=db.prepare(`INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at)
    SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM lamina_discovery_trails WHERE user_id=? AND trail_id=? AND generation=0 AND stage=3) AND ${gate}`).bind(u,ID,now,u,ID,u,u);
   const [,read]=await db.batch([write,db.prepare('SELECT claimed_at FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?').bind(u,ID)]);
   return read.results?.length?result(200,{saved:true,completed:true}):result(409,{error:'The cipher could not be verified. Refresh and retry.'});
  }
  const write=stage===0?db.prepare(`INSERT OR IGNORE INTO lamina_discovery_trails(user_id,trail_id,generation,stage)
    SELECT ?,?,0,1 WHERE ${gate}`).bind(u,ID,u,u)
   :db.prepare(`UPDATE lamina_discovery_trails SET stage=? WHERE user_id=? AND trail_id=? AND generation=0 AND stage=? AND ${gate}`).bind(stage+1,u,ID,stage,u,u);
  const [,read]=await db.batch([write,db.prepare('SELECT stage FROM lamina_discovery_trails WHERE user_id=? AND trail_id=? AND generation=0').bind(u,ID)]);
  return Number(read.results?.[0]?.stage||0)>=stage+1?result(200,{saved:true,completed:false}):result(409,{error:'The cipher could not be verified. Refresh and retry.'});
 }catch(e){if(missing(e))return result(503,{error:'The cipher is unavailable. Try again later.'});throw e;}
}
