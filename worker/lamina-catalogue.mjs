import {ownershipKey} from './lamina-ownership.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const decode=(v,fallback)=>{try{return JSON.parse(v)??fallback;}catch{return fallback;}};
export async function catalogueProfiles(db,names){
 const meta=await db.prepare('SELECT active_version AS version FROM pokemon_catalog_meta WHERE singleton=1').first();
 const ids=[...new Set(names.map(ownershipKey).filter(Boolean))];
 if(!meta?.version)return {version:null,profiles:[],missing:ids,learnsetsAvailable:false};
 const profiles=[];
 for(let i=0;i<ids.length;i+=50){
  const chunk=ids.slice(i,i+50);
  const rows=(await db.prepare('SELECT pokemon_id AS id,name,types,base_stats AS stats,abilities,source_version AS version FROM pokemon_catalog WHERE source_version=? AND pokemon_id IN ('+chunk.map(()=>'?').join(',')+')').bind(meta.version,...chunk).all()).results||[];
  for(const r of rows){
   const types=decode(r.types,[]),stats=decode(r.stats,{}),abilities=decode(r.abilities,{});
   if(!Array.isArray(types)||!types.length||types.length>2||!['hp','atk','def','spa','spd','spe'].every(k=>Number.isFinite(stats[k])&&stats[k]>0))continue;
   profiles.push({id:r.id,name:r.name,types,stats,abilities:Object.values(abilities).filter(x=>typeof x==='string'),version:r.version});
  }
 }
 const present=new Set(profiles.map(p=>p.id));
 const learnsets=await db.prepare('SELECT EXISTS(SELECT 1 FROM pokemon_learnsets WHERE source_version=?) AS available').bind(meta.version).first();
 return {version:meta.version,profiles,missing:ids.filter(k=>!present.has(k)),learnsetsAvailable:!!learnsets?.available};
}
export async function catalogueLearnset(db,name){
 const id=ownershipKey(name);
 const meta=await db.prepare('SELECT active_version AS version FROM pokemon_catalog_meta WHERE singleton=1').first();
 if(!meta?.version||!id)return {version:meta?.version??null,id,available:false,moves:[]};
 const rows=(await db.prepare(`SELECT m.move_id AS id,m.name,m.type,m.category,m.base_power AS power,l.sources FROM pokemon_learnsets l JOIN pokemon_moves m ON m.move_id=l.move_id AND m.source_version=l.source_version WHERE l.pokemon_id=? AND l.source_version=? ORDER BY m.name LIMIT 1201`).bind(id,meta.version).all()).results||[];
 if(rows.length>1200)throw Error('Learnset limit');
 return {version:meta.version,id,available:rows.length>0,moves:rows.map(x=>({...x,sources:decode(x.sources,[])}))};
}
export async function handleCatalogue(req,env,ctx,getSession){
 if(req.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 try{
 const session=await getSession(req,env,ctx),u=session?.user;
 if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});
 if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 const params=new URL(req.url).searchParams,learnset=params.get('learnset');
 if(learnset!==null){if(!learnset.trim()||learnset.length>120)return reply(400,{error:'Invalid exact form'});return reply(200,await catalogueLearnset(env.AUTH_DB,learnset));}
 const names=params.getAll('name');
 if(names.length>100||names.some(x=>!x.trim()||x.length>120))return reply(400,{error:'Request up to 100 exact Pokémon names'});
 return reply(200,await catalogueProfiles(env.AUTH_DB,names));
 }catch{return reply(503,{error:'Catalogue unavailable'});}
}
