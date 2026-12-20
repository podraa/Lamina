// Catalogue IDs and explicit snapshot aliases are not roster ownership keys.
import {cataloguePokemonId} from './lamina-form-identity.mjs';
import {openStaticCatalogue} from './lamina-static-catalogue.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const decode=(v,fallback)=>{try{return JSON.parse(v)??fallback;}catch{return fallback;}};
export async function catalogueProfiles(db,names){
 const meta=await db.prepare('SELECT active_version AS version FROM pokemon_catalog_meta WHERE singleton=1').first();
 const ids=names===null?null:[...new Set(names.map(cataloguePokemonId).filter(Boolean))];
 if(!meta?.version)return {version:null,profiles:[],missing:ids||[],learnsetsAvailable:false};
 const profiles=[];
 const chunks=ids===null?[null]:Array.from({length:Math.ceil(ids.length/50)},(_,i)=>ids.slice(i*50,i*50+50));
 for(const chunk of chunks){
  const query='SELECT pokemon_id AS id,name,types,base_stats AS stats,abilities,source_version AS version FROM pokemon_catalog WHERE source_version=?'+(chunk===null?' ORDER BY pokemon_id LIMIT 3501':' AND pokemon_id IN ('+chunk.map(()=>'?').join(',')+')');
  const rows=(await db.prepare(query).bind(meta.version,...(chunk||[])).all()).results||[];
  if(rows.length>3500)throw Error('Catalogue limit');
  for(const r of rows){
   const rawTypes=decode(r.types,[]),types=Array.isArray(rawTypes)?rawTypes.map(t=>typeof t==='string'?t[0]?.toUpperCase()+t.slice(1).toLowerCase():''):[],stats=decode(r.stats,{}),abilities=decode(r.abilities,{});
   if(!Array.isArray(types)||!types.length||types.length>2||!['hp','atk','def','spa','spd','spe'].every(k=>Number.isFinite(stats[k])&&stats[k]>0))continue;
   profiles.push({id:r.id,name:r.name,types,stats,abilities:Object.values(abilities).filter(x=>typeof x==='string'),version:r.version});
  }
 }
 const present=new Set(profiles.map(p=>p.id));
 const learnsets=await db.prepare('SELECT EXISTS(SELECT 1 FROM pokemon_learnsets WHERE source_version=?) AS available').bind(meta.version).first();
 return {version:meta.version,profiles,missing:(ids||[]).filter(k=>!present.has(k)),learnsetsAvailable:!!learnsets?.available};
}
export async function catalogueLearnset(db,name){
 const id=cataloguePokemonId(name);
 const meta=await db.prepare('SELECT active_version AS version FROM pokemon_catalog_meta WHERE singleton=1').first();
 if(!meta?.version||!id)return {version:meta?.version??null,id,available:false,moves:[]};
 const rows=(await db.prepare(`SELECT m.move_id AS id,m.name,m.type,m.category,m.base_power AS power,l.sources FROM pokemon_learnsets l JOIN pokemon_moves m ON m.move_id=l.move_id AND m.source_version=l.source_version WHERE l.pokemon_id=? AND l.source_version=? ORDER BY m.name LIMIT 1201`).bind(id,meta.version).all()).results||[];
 if(rows.length>1200)throw Error('Learnset limit');
 return {version:meta.version,id,available:rows.length>0,moves:rows.map(x=>({...x,sources:decode(x.sources,[])}))};
}
export async function catalogueMoveSearch(db,term){
 const meta=await db.prepare('SELECT active_version AS version,learnset_count AS expected FROM pokemon_catalog_meta WHERE singleton=1').first();
 const key=cataloguePokemonId(term);if(!key||!meta?.version)return {version:meta?.version??null,known:[],matches:[]};
 const rows=(await db.prepare(`SELECT l.pokemon_id AS id,MAX(CASE WHEN instr(l.move_id,?)>0 THEN 1 ELSE 0 END) AS matched,COUNT(*) AS evidence_count FROM pokemon_learnsets l JOIN pokemon_moves m ON m.move_id=l.move_id AND m.source_version=l.source_version JOIN pokemon_catalog p ON p.pokemon_id=l.pokemon_id AND p.source_version=l.source_version WHERE l.source_version=? GROUP BY l.pokemon_id LIMIT 3501`).bind(key,meta.version).all()).results||[];
 if(rows.length>3500)throw Error('Learnset limit');
 // Positive evidence remains useful during a partial import. Absence is not
 // evidence until the active manifest and joined learnset row count agree.
 const matches=rows.filter(r=>r.matched===1).map(r=>r.id);
 const actual=rows.reduce((n,r)=>n+Number(r.evidence_count),0);
 const complete=Number(meta.expected)>0&&actual===Number(meta.expected);
 return {version:meta.version,complete,known:complete?rows.map(r=>r.id):matches,matches};
}
export async function openCatalogue(env,origin){
 const snapshot=await openStaticCatalogue(env,origin);
 if(snapshot)return snapshot;
 const db=env.AUTH_DB;
 return {source:'d1',profiles:names=>catalogueProfiles(db,names),learnset:name=>catalogueLearnset(db,name),moveSearch:term=>catalogueMoveSearch(db,term)};
}
export async function handleCatalogue(req,env,ctx,getSession){
 if(req.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 try{
 const session=await getSession(req,env,ctx),u=session?.user;
 if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 const catalogue=await openCatalogue(env,new URL(req.url).origin);
 const params=new URL(req.url).searchParams,learnset=params.get('learnset');
 if(learnset!==null){if(!learnset.trim()||learnset.length>120)return reply(400,{error:'Invalid exact form'});return reply(200,await catalogue.learnset(learnset));}
 const move=params.get('move');if(move!==null){if(!move.trim()||move.length>80)return reply(400,{error:'Invalid move search'});return reply(200,await catalogue.moveSearch(move));}
 if(params.get('all')==='1')return reply(200,await catalogue.profiles(null));
 const names=params.getAll('name');
 if(names.length>100||names.some(x=>!x.trim()||x.length>120))return reply(400,{error:'Request up to 100 exact Pokémon names'});
 return reply(200,await catalogue.profiles(names));
 }catch{return reply(503,{error:'Catalogue unavailable'});}
}
