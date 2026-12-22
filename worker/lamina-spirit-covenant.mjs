import {originEligible,originEligibilitySql} from './lamina-origin-cipher.mjs';

export const SPIRIT_ID='covenant-of-spirit-v2';
export const SPIRIT_THEME='threefold-spirit';
// Distinct from earned claims: never listed in the museum or achievement ledger.
export const SPIRIT_ADMIN_GRANT='spirit-admin-cosmetics';
export const SPIRIT_SEALS=Object.freeze(['spirit-acuity','spirit-verity','spirit-valor']);
export const SPIRIT_TITLES=Object.freeze({
 'acuity-title':{label:'Sage of Acuity',claim:SPIRIT_SEALS[0]},
 'verity-title':{label:'Heart of Verity',claim:SPIRIT_SEALS[1]},
 'valor-title':{label:'Will of Valor',claim:SPIRIT_SEALS[2]},
 'guardian-title':{label:'Guardian of the Three Lakes',claim:SPIRIT_ID}
});
export const SPIRIT_REWARDS=Object.freeze({
 [SPIRIT_SEALS[0]]:{id:SPIRIT_SEALS[0],name:'Seal of Acuity',kind:'spirit seal',mark:'acuity',description:'Knowledge has recognised you. Unlocks the Sage of Acuity title.'},
 [SPIRIT_SEALS[1]]:{id:SPIRIT_SEALS[1],name:'Seal of Verity',kind:'spirit seal',mark:'verity',description:'Emotion has recognised you. Unlocks the Heart of Verity title.'},
 [SPIRIT_SEALS[2]]:{id:SPIRIT_SEALS[2],name:'Seal of Valor',kind:'spirit seal',mark:'valor',description:'Willpower has recognised you. Unlocks the Will of Valor title.'},
 [SPIRIT_ID]:{id:SPIRIT_ID,name:'Covenant of Spirit',kind:'artifact',mark:'spirit',description:'The three lake seals united. Unlocks the Spirit Crest, Threefold Spirit theme, Covenant banner and Guardian of the Three Lakes title.'}
});
const first=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
const all=(db,sql,...args)=>db.prepare(sql).bind(...args).all();
const res=(status,body)=>({status,body});
const unavailable=e=>/no such table: (lamina_spirit_quests|lamina_discovery_claims|lamina_discovery_attempts)/i.test(String(e?.message));
const noDraft=e=>/no such table: (draft_picks|league_season_memberships|franchise_assignments|league_seasons|league_members|leagues|franchises)/i.test(String(e?.message));
const normalize=x=>typeof x==='string'&&x.length<=120?x.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,''):'';
const cleanName=x=>typeof x==='string'&&x.trim()&&x.length<=120&&normalize(x).length>=2?x.trim():null;
const HOUR=3600000;
// Stable curated National Pokédex entries. Not draft history and never presented as such.
const catalogue=Object.freeze([
 [131,'Lapras'],[147,'Dratini'],[201,'Unown'],[230,'Kingdra'],[196,'Espeon'],[197,'Umbreon'],[280,'Ralts'],[350,'Milotic'],[359,'Absol'],[448,'Lucario'],[475,'Gallade'],[442,'Spiritomb'],[468,'Togekiss'],[570,'Zorua'],[607,'Litwick'],[700,'Sylveon'],[778,'Mimikyu'],[887,'Dragapult'],[655,'Delphox'],[706,'Goodra'],[478,'Froslass'],[282,'Gardevoir'],[571,'Zoroark'],[579,'Reuniclus']
]);
const shuffle=items=>{const a=[...items];const rand=new Uint32Array(a.length);crypto.getRandomValues(rand);for(let i=a.length-1;i>0;i--){const j=rand[i]%(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const randInt=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;
async function draftAnchors(db,u){
 try{
  const rows=(await all(db,`SELECT d.pick_number AS number,d.mon_name AS name,s.id AS seasonId,s.name AS seasonName,l.name AS leagueName,f.name AS franchiseName
    FROM draft_picks d JOIN league_seasons s ON s.id=d.season_id AND s.league_id=d.league_id AND s.status='active'
    JOIN leagues l ON l.id=s.league_id AND l.status='active'
    JOIN franchise_assignments a ON a.league_id=l.id AND a.user_id=? AND a.status='active'
    JOIN franchises f ON f.id=a.franchise_id AND f.league_id=l.id AND f.status='active' AND f.name=d.team
    JOIN league_members m ON m.league_id=l.id AND m.user_id=a.user_id AND m.status='active'
    JOIN league_season_memberships sm ON sm.league_id=l.id AND sm.season_id=s.id AND sm.user_id=a.user_id AND sm.status='participating'
    WHERE d.reverted_at IS NULL AND (SELECT COUNT(*) FROM franchise_assignments a2 WHERE a2.league_id=l.id AND a2.status='active' AND (a2.user_id=a.user_id OR a2.franchise_id=f.id))=1
    AND (SELECT COUNT(*) FROM draft_picks d2 WHERE d2.league_id=d.league_id AND d2.season_id=d.season_id AND d2.reverted_at IS NULL AND d2.pick_number=d.pick_number)=1
    ORDER BY s.created_at DESC,s.id,d.pick_number LIMIT 401`,u)).results||[];
  if(rows.length>400)return null;
  const groups=new Map();
  for(const r of rows){const name=cleanName(r.name);if(!name||!Number.isSafeInteger(r.number)||r.number<=0)continue;
   if(!groups.has(r.seasonId))groups.set(r.seasonId,[]);
   const group=groups.get(r.seasonId);if(!group.some(x=>normalize(x.name)===normalize(name)))group.push({name,number:r.number,source:'draft',season:String(r.seasonName||'Season').slice(0,100),league:String(r.leagueName||'League').slice(0,100),franchise:String(r.franchiseName||'').slice(0,100)});
  }
  for(const g of groups.values())if(g.length>=3)return shuffle(g).slice(0,3);
  return null;
 }catch(e){if(noDraft(e))return null;throw e;}
}
const catalogueAnchors=()=>shuffle(catalogue).slice(0,3).map(([number,name])=>({source:'catalogue',name,number}));
const makeSnapshot=anchors=>({anchors:anchors.map(a=>({...a,letter:1+randInt(normalize(a.name).length)})),offset:1+randInt(8)});
async function snapshot(db,u){return makeSnapshot(await draftAnchors(db,u)||catalogueAnchors());}
const rowFor=(db,u)=>first(db,'SELECT stage,snapshot,created_at,updated_at FROM lamina_spirit_quests WHERE user_id=? AND version=2',u);
function parseSnapshot(row){
 const s=JSON.parse(row.snapshot);
 if(!Array.isArray(s.anchors)||s.anchors.length!==3||!Number.isInteger(s.offset)||s.offset<1||s.offset>8||s.anchors.some(a=>!cleanName(a.name)||!Number.isSafeInteger(a.number)||a.number<1||!['draft','catalogue'].includes(a.source)||!Number.isInteger(a.letter)||a.letter<1||a.letter>normalize(a.name).length))throw Error('Invalid covenant snapshot');
 return s;
}
const guardian=[
 {name:'Uxie',lake:'Acuity',index:480,trial:'Knowledge',riddle:'The being said to have given humankind the ability to solve problems dwells at the northernmost of Sinnoh’s three named lakes. Name that Pokémon.',second:'Write this guardian’s National Pokédex number.',answer:'480'},
 {name:'Mesprit',lake:'Verity',index:481,trial:'Emotion',riddle:'It is said to have taught people joy and sorrow. Which Pokémon is the being of emotion?',second:'Name the lake in Sinnoh associated with this guardian (lake name only).',answer:'verity'},
 {name:'Azelf',lake:'Valor',index:482,trial:'Willpower',riddle:'The spirit of determination is the fastest of the three lake guardians by base Speed. Name it.',second:'What ability is shared by all three lake guardians?',answer:'levitate'}
];
const letters=a=>normalize(a.name);
const digitSum=n=>String(n).split('').reduce((sum,x)=>sum+Number(x),0);
function anchorClue(a){
 return a.source==='draft'?'The archive has preserved your official '+a.league+' / '+a.season+' draft for '+a.franchise+'. Find overall recorded pick #'+a.number+'. Enter the Pokémon’s recorded name (including its form if applicable). A later trade does not change this record.':'The archive has no verified complete set of personal draft picks to use. Consult the National Pokédex entry #'+a.number+' and enter that Pokémon’s species name.';
}
export function spiritPuzzle(s,stage){
 if(stage===12){
  const sequence=s.anchors.map(a=>letters(a)[a.letter-1]).join('');
  return {title:'The convergence',hint:'Reassemble your three extracted characters in Acuity, Verity, Valor order ('+s.anchors.map(a=>a.name+': character '+a.letter).join('; ')+'). Ignore spaces, punctuation and accents. Append the sum of the three guardians’ National Pokédex numbers, plus '+s.offset+'. Enter the letters and number together.',answer:sequence+String(1443+s.offset)};
 }
 const g=guardian[Math.floor(stage/4)],a=s.anchors[Math.floor(stage/4)],n=stage%4;
 if(n===0)return {title:'The being of '+g.trial.toLowerCase(),hint:g.riddle,answer:g.name};
 if(n===1)return {title:'The lake’s inscription',hint:g.second,answer:g.answer};
 if(n===2)return {title:'Your remembered companion',hint:anchorClue(a),answer:a.name};
 // Distinct numerical rules; all accept canonical letter + number, no separators required.
 const rule=[
  ['Add the digits of the knowledge guardian’s National Pokédex number to the number of letters/digits in your companion’s recorded name.',digitSum(g.index)+letters(a).length],
  ['Subtract the emotion guardian’s National Pokédex number from the willpower guardian’s, then add the number of letters/digits in your companion’s recorded name.',1+letters(a).length],
  ['Add the last digit of the willpower guardian’s National Pokédex number to the number of letters/digits in your companion’s recorded name.',2+letters(a).length]
 ][Math.floor(stage/4)];
 return {title:'Seal of '+g.lake,hint:'Ignore spaces, hyphens, punctuation and accents (count ASCII letters and digits only). Extract character '+a.letter+' from your companion’s name. '+rule[0]+' Enter that character followed by the resulting number. Keep the character for convergence.',answer:letters(a)[a.letter-1]+String(rule[1])};
}
function privateState(row){
 const s=parseSnapshot(row),stage=Number(row.stage);
 if(stage>=13)return {completed:true,anchors:s.anchors.map(a=>a.name)};
 const {title,hint}=spiritPuzzle(s,stage);
 return {started:true,stage,total:13,trial:stage===12?'Convergence':guardian[Math.floor(stage/4)].trial,title,hint,anchors:s.anchors.slice(0,Math.floor(stage/4)).map(a=>a.name)};
}
export async function spiritState(db,u){
 try{
  const row=await rowFor(db,u);
  if(row?.stage===13)return await first(db,'SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?',u,SPIRIT_ID)?privateState(row):null;
  if(!await originEligible(db,u))return null;
  return row?privateState(row):{available:true,started:false,total:13};
 }catch(e){if(unavailable(e))return null;throw e;}
}
export async function startSpirit(db,u,now){
 try{
  if(!await originEligible(db,u))return res(409,{error:'The covenant remains sealed.'});
  const existing=await rowFor(db,u);if(existing)return res(200,{saved:true,alreadyStarted:true});
  const s=await snapshot(db,u);
  const [,read]=await db.batch([db.prepare(`INSERT OR IGNORE INTO lamina_spirit_quests(user_id,version,stage,snapshot,created_at,updated_at) SELECT ?,2,0,?,?,? WHERE ${originEligibilitySql}`).bind(u,JSON.stringify(s),now,now,u,u),db.prepare('SELECT stage FROM lamina_spirit_quests WHERE user_id=? AND version=2').bind(u)]);
  return read.results?.length?res(200,{saved:true}):res(409,{error:'The covenant could not be verified.'});
 }catch(e){if(unavailable(e))return res(503,{error:'Covenant storage is unavailable. Contact a site administrator.'});throw e;}
}
export async function answerSpirit(db,u,p,now){
 if(!Number.isInteger(p?.stage)||p.stage<0||p.stage>12||!normalize(p.answer))return res(400,{error:'Invalid covenant response'});
 try{
  const row=await rowFor(db,u);
  if(!row)return res(409,{error:'Begin the covenant first.'});
  if(row.stage===13&&await first(db,'SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?',u,SPIRIT_ID))return res(200,{saved:true,completed:true,alreadyOwned:true});
  if(!await originEligible(db,u))return res(409,{error:'The covenant remains sealed.'});
  if(row.stage!==p.stage)return res(409,{error:'The covenant has changed. Refresh your collection.'});
  const limit=await first(db,`INSERT INTO lamina_discovery_attempts(user_id,discovery_id,hour,attempts) VALUES(?,?,?,1)
   ON CONFLICT(user_id,discovery_id) DO UPDATE SET hour=excluded.hour,attempts=CASE WHEN hour=excluded.hour THEN attempts+1 ELSE 1 END
   WHERE hour<excluded.hour OR (hour=excluded.hour AND attempts<5) RETURNING attempts`,u,SPIRIT_ID+':'+p.stage,Math.floor(now/HOUR));
  if(!limit)return res(429,{error:'The lake is quiet. Try again later.'});
  const puzzle=spiritPuzzle(parseSnapshot(row),p.stage);
  if(normalize(p.answer)!==normalize(puzzle.answer))return res(422,{error:'The inscription does not align. Check the clue.'});
  const next=p.stage+1,claim=next===13?SPIRIT_ID:next%4===0?SPIRIT_SEALS[next/4-1]:null;
  const commands=[db.prepare(`UPDATE lamina_spirit_quests SET stage=?,updated_at=? WHERE user_id=? AND version=2 AND stage=? AND ${originEligibilitySql}`).bind(next,now,u,p.stage,u,u)];
  if(claim)commands.push(db.prepare(`INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at)
   SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM lamina_spirit_quests WHERE user_id=? AND version=2 AND stage>=?)`).bind(u,claim,now,u,next));
  commands.push(db.prepare('SELECT stage FROM lamina_spirit_quests WHERE user_id=? AND version=2').bind(u));
  if(claim)commands.push(db.prepare('SELECT claimed_at FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?').bind(u,claim));
  const results=await db.batch(commands),read=results[claim?results.length-2:results.length-1];
  if(Number(read.results?.[0]?.stage)<next||!read.results?.length||(claim&&!results.at(-1).results?.length))return res(409,{error:'The inscription could not be verified. Refresh and retry.'});
  return res(200,{saved:true,completed:next===13,...(claim?{seal:claim}:{})});
 }catch(e){if(unavailable(e))return res(503,{error:'Covenant storage is unavailable.'});throw e;}
}
// Admin-only sandbox: no real quest, claim, attempt or preference writes.
const testDraft=Object.freeze([
 {number:2,name:'Milotic'}, {number:17,name:'Lucario'}, {number:29,name:'Dragapult'}
].map(a=>({...a,source:'draft',league:'Example league',season:'Example season',franchise:'Example franchise'})));
export function spiritPreview(p){
 if(p.action==='spirit-preview-start'){
  if(!['draft','catalogue'].includes(p.mode))return res(400,{error:'Choose a test scenario'});
  const s=makeSnapshot(p.mode==='draft'?shuffle(testDraft):catalogueAnchors());
  return res(200,{simulation:true,snapshot:s,state:privateState({snapshot:JSON.stringify(s),stage:0}),sampleDraft:p.mode==='draft'?testDraft.map(({number,name})=>({number,name})):null});
 }
 if(!['spirit-preview-answer','spirit-preview-skip'].includes(p.action)||!Number.isInteger(p.stage)||p.stage<0||p.stage>12)return res(400,{error:'Invalid simulation stage'});
 let s;try{s=parseSnapshot({snapshot:JSON.stringify(p.snapshot)});}catch{return res(400,{error:'Invalid simulation snapshot'});}
 const rule=spiritPuzzle(s,p.stage);
 if(p.action==='spirit-preview-answer'&&normalize(p.answer)!==normalize(rule.answer))return res(422,{error:'The inscription does not align. Check the clue.'});
 const next=p.stage+1,claim=next===13?SPIRIT_ID:next%4===0?SPIRIT_SEALS[next/4-1]:null;
 return res(200,{simulation:true,state:privateState({snapshot:JSON.stringify(s),stage:next}),...(claim?{reward:SPIRIT_REWARDS[claim]}:{})});
}
export async function spiritAdminStatus(db,u){
 let ready=false;try{await first(db,'SELECT stage FROM lamina_spirit_quests WHERE user_id=? AND version=2',u);ready=true;}catch(e){if(!unavailable(e))throw e;}
 const own=await spiritOwnership(db,u);
 return {simulation:true,migrationReady:ready,eligible:await originEligible(db,u),earned:own.final,adminGrant:own.adminGrant===true};
}
export async function changeSpiritAdminGrant(db,u,p,now=Date.now()){
 if(p.confirm!==true||typeof p.enabled!=='boolean'||Object.keys(p).some(k=>!['action','confirm','enabled'].includes(k)))return res(400,{error:'Confirm your own cosmetic grant'});
 // Defense in depth: authorization is checked inside the same transaction as the write.
 const guard="EXISTS(SELECT 1 FROM site_admins WHERE user_id=? AND lower(trim(status))='active' AND lower(trim(role)) IN ('super_admin','superadmin'))";
 const write=p.enabled?db.prepare('INSERT OR IGNORE INTO lamina_discovery_claims(user_id,discovery_id,claimed_at) SELECT ?,?,? WHERE '+guard).bind(u,SPIRIT_ADMIN_GRANT,now,u)
  :db.prepare('DELETE FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=? AND '+guard).bind(u,SPIRIT_ADMIN_GRANT,u);
 const [,allowed,read]=await db.batch([write,db.prepare('SELECT 1 AS allowed WHERE '+guard).bind(u),db.prepare('SELECT 1 AS owned FROM lamina_discovery_claims WHERE user_id=? AND discovery_id=?').bind(u,SPIRIT_ADMIN_GRANT)]);
 if(!allowed.results?.length)return res(403,{error:'Super administrator required'});
 if(!!read.results?.length!==p.enabled)return res(409,{error:'Cosmetic grant could not be verified'});
 return res(200,{saved:true,adminGrant:p.enabled});
}
// Entitlement is always derived from durable awards, never from the preferences JSON.
export async function spiritOwnership(db,u){
 try{
  const ids=(await all(db,'SELECT discovery_id AS id FROM lamina_discovery_claims WHERE user_id=? AND discovery_id IN (?,?,?,?,?)',u,...SPIRIT_SEALS,SPIRIT_ID,SPIRIT_ADMIN_GRANT)).results||[];
  const owned=new Set(ids.map(r=>r.id)),final=owned.has(SPIRIT_ID);
  return {final,titles:Object.keys(SPIRIT_TITLES).filter(id=>owned.has(SPIRIT_TITLES[id].claim)),...(owned.has(SPIRIT_ADMIN_GRANT)?{adminGrant:true}:{})};
 }catch(e){if(unavailable(e))return {final:false,titles:[]};throw e;}
}
export async function ownSpiritAnchors(db,u){try{const row=await rowFor(db,u);return row?.stage===13?parseSnapshot(row).anchors.map(a=>a.name):null;}catch(e){if(unavailable(e))return null;throw e;}}
export function spiritAppearance(p,owned){
 const unlocked=owned.final||owned.adminGrant===true;
 return {unlocked,titles:owned.titles,title:owned.titles.includes(p.spiritTitle)?p.spiritTitle:null,crest:unlocked&&p.spiritCrest===true,banner:unlocked&&p.spiritBanner===true,shareAnchors:owned.final&&p.spiritShareAnchors===true,...(owned.adminGrant&&!owned.final?{adminGranted:true}:{})};
}
export async function publicSpiritCosmetics(db,league,participants){
 if(!participants.length)return [];
 try{
  const rows=(await all(db,`SELECT d.user_id AS userId,d.discovery_id AS id,p.layout
   FROM lamina_discovery_claims d JOIN match_prep_layouts p ON p.user_id=d.user_id
   JOIN league_members m ON m.user_id=d.user_id AND m.league_id=? AND m.status='active'
   WHERE d.discovery_id IN (?,?,?,?,?)`,league,...SPIRIT_SEALS,SPIRIT_ID,SPIRIT_ADMIN_GRANT)).results||[];
  const groups=new Map();
  for(const row of rows){if(!groups.has(row.userId)){let prefs={};try{prefs=JSON.parse(row.layout)?.laminaPreferences||{};}catch{}groups.set(row.userId,{prefs,claims:new Set()});}groups.get(row.userId).claims.add(row.id);}
  const shared=new Map();
  if([...groups.values()].some(g=>g.claims.has(SPIRIT_ID)&&g.prefs.spiritBanner===true&&g.prefs.spiritShareAnchors===true)){
   try{const snapshots=(await all(db,`SELECT q.user_id AS userId,q.snapshot FROM lamina_spirit_quests q JOIN league_members m ON m.user_id=q.user_id AND m.league_id=? AND m.status='active' WHERE q.version=2 AND q.stage=13`,league)).results||[];
    for(const q of snapshots){try{shared.set(q.userId,parseSnapshot(q).anchors.map(a=>a.name));}catch{/* corrupted snapshot is never published */}}
   }catch(e){if(!unavailable(e))throw e;}
  }
  return participants.flatMap(p=>{const g=groups.get(p.userId);if(!g)return [];const appearance=spiritAppearance(g.prefs,{final:g.claims.has(SPIRIT_ID),adminGrant:g.claims.has(SPIRIT_ADMIN_GRANT),titles:Object.keys(SPIRIT_TITLES).filter(id=>g.claims.has(SPIRIT_TITLES[id].claim))});
   const {title,crest,banner,shareAnchors}=appearance;return title||crest||banner?[{franchiseId:p.franchiseId,title,crest,banner,...(appearance.adminGranted?{adminGranted:true}:{}),...(banner&&shareAnchors&&shared.has(p.userId)?{anchors:shared.get(p.userId)}:{})}]:[];
  });
 }catch(e){if(unavailable(e))return [];throw e;}
}
