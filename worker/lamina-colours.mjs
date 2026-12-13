/** Legacy season teamColors, scoped to the active D1 league and verified franchise IDs. */
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadLeagueAdminOverview} from './lamina-admin.mjs';
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const key=x=>String(x??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export function normalizeColour(v){
 if(typeof v!=='string')return null;
 const m=v.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
 if(!m)return null;
 const h=m[1].toLowerCase();return '#'+(h.length===3?h.split('').map(c=>c+c).join(''):h);
}
export function franchiseColour(settings,name){
 const map=settings?.teamColors;
 if(!map||typeof map!=='object'||Array.isArray(map))return null;
 const entries=Object.entries(map).filter(([n])=>key(n)===key(name));
 const colours=new Set(entries.map(([,v])=>normalizeColour(v)));
 return colours.size===1?[...colours][0]:null;
}
export function planColours(snapshot,franchises,changes){
 const data=typeof snapshot==='string'?JSON.parse(snapshot):structuredClone(snapshot);
 if(!data?.settings||typeof data.settings!=='object'||Array.isArray(data.settings))throw Error('Season settings unavailable');
 const map=data.settings.teamColors??{};
 if(!map||typeof map!=='object'||Array.isArray(map))throw Error('Existing franchise colours require review');
 if(!Array.isArray(changes)||!changes.length||changes.length>300)throw Error('Select at least one franchise colour');
 const seen=new Set(),out=Object.fromEntries(Object.entries(map));
 const audit=[];
 for(const c of changes){
  const team=franchises.find(f=>f.id===c?.franchiseId);
  if(!team||seen.has(team.id)||franchises.filter(f=>key(f.name)===key(team.name)).length!==1)throw Error('Invalid or ambiguous franchise');
  seen.add(team.id);
  const previous=franchiseColour(data.settings,team.name);
  if(c.previous!==previous)throw Error('Franchise colour changed; refresh before saving');
  const colour=c.colour===null?null:normalizeColour(c.colour);
  if(c.colour!==null&&!colour)throw Error('Invalid colour');
  for(const n of Object.keys(out))if(key(n)===key(team.name))delete out[n];
  if(colour)Object.defineProperty(out,team.name,{value:colour,enumerable:true,writable:true,configurable:true});
  audit.push({franchiseId:team.id,name:team.name,previous,colour});
 }
 data.settings.teamColors=out;
 return {data,audit};
}
async function context(db,userId,email,leagueId){
 const access=await loadLeagueAdminOverview(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const active=access.body.season;
 if(!active)return res(409,{error:'No active season'});
 const season=await db.prepare("SELECT id,name,data FROM league_seasons WHERE league_id=? AND id=? AND status='active'").bind(leagueId,active.seasonId).first();
 if(!season)return res(409,{error:'Active season changed; refresh'});
 const franchises=(await db.prepare("SELECT id,name FROM franchises WHERE league_id=? AND status='active' ORDER BY name LIMIT 301").bind(leagueId).all()).results||[];
 if(franchises.length>300)return res(409,{error:'Franchise directory exceeds limit'});
 return res(200,{league:access.body.league,season,franchises});
}
export async function loadColours(db,userId,email,leagueId,enabled){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {league,season,franchises}=c.body,settings=JSON.parse(season.data).settings;
 return res(200,{league,season:{id:season.id,name:season.name},franchises:franchises.map(f=>({franchiseId:f.id,name:f.name,colour:franchiseColour(settings,f.name)})),writeAvailable:enabled});
}
export async function saveColours(db,userId,email,leagueId,payload){
 const c=await context(db,userId,email,leagueId);if(c.status!==200)return c;
 const {season,franchises}=c.body;
 if(payload?.seasonId!==season.id)return res(409,{error:'Active season changed; refresh'});
 let plan;try{plan=planColours(season.data,franchises,payload.changes);}catch(e){return res(400,{error:e.message});}
 const token=crypto.randomUUID();plan.data.settings.teamColourRevision=token;
 const q="UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id AND l.status='active' WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager')) AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM franchises f WHERE f.league_id=league_seasons.league_id AND f.status='active' AND f.id=json_extract(x.value,'$.franchiseId') AND f.name=json_extract(x.value,'$.name')))";
 const result=await db.batch([
 db.prepare(q).bind(JSON.stringify(plan.data),leagueId,season.id,season.data,userId,JSON.stringify(plan.audit)),
 db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'set_team_colours','Updated franchise colours',?,league_id FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.teamColourRevision')=?").bind(userId,JSON.stringify({seasonId:season.id,changes:plan.audit}),leagueId,season.id,token)
 ]);
 const changed=r=>Number(r?.meta?.changes??r?.changes??0);
 return changed(result[0])===1&&changed(result[1])===1?res(200,{saved:true}):res(409,{error:'Colour change not confirmed; refresh'});
}
export async function handleColours(request,env,ctx,getSession){
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 const leagueId=new URL(request.url).pathname.split('/').pop();
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(leagueId))return reply(400,{error:'Invalid league'});
 const enabled=env.LAMINA_COLOUR_WRITE_ENABLED!=='false'&&(env.LAMINA_COLOUR_WRITE_ENABLED==='true'||env.LAMINA_WRITE_PILOT_ENABLED==='true');
 if(request.method==='POST'&&!enabled)return reply(423,{error:'Colour writes disabled'});
 try{
  const session=await getSession(request,env,ctx),user=session?.user;
  if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,user))return reply(403,{error:'Outside pilot'});
  let result;
  if(request.method==='GET')result=await loadColours(env.AUTH_DB,user.id,user.email,leagueId,enabled);
  else{
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
   const raw=await request.text();if(raw.length>50000)return reply(413,{error:'Too large'});
   let payload;try{payload=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
   result=await saveColours(env.AUTH_DB,user.id,user.email,leagueId,payload);
  }
  return reply(result.status,result.body);
 }catch(e){console.warn('[Lamina colours]',e?.message||'unknown');return reply(503,{error:'Franchise colours unavailable'});}
}
