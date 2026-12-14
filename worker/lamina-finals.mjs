import {isLeagueAdminRole} from './lamina-league-permissions.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {loadPilotLeague} from './lamina-league.mjs';
import {loadLadder} from './lamina-ladder.mjs';
import {validateConfig,readConfig,qualify,generate,score} from './lamina-finals-rules.mjs';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie'}});
const admin=r=>isLeagueAdminRole(r);
export async function handleFinals(req,env,ctx,getSession){
 const leagueId=new URL(req.url).pathname.split('/').pop();
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(leagueId))return reply(400,{error:'Invalid league'});
 try{
  const session=await getSession(req,env,ctx),user=session?.user;
  if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in first'});
  if(!await authorizedPilotAccount(env,user))return reply(403,{error:'Account unavailable'});
  const db=env.AUTH_DB,access=await loadPilotLeague(db,user.id,user.email,leagueId);
  if(access.status!==200)return reply(access.status,access.body);
  const role=access.body.league.role,canAdmin=admin(role);
  if(req.method==='POST'&&!canAdmin)return reply(404,{error:'League management not available'});
  const season=await db.prepare("SELECT id,name,data FROM league_seasons WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1").bind(leagueId).first();
  if(!season)return reply(409,{error:'No active season'});
  const data=JSON.parse(season.data),s=data.settings;if(!s||typeof s!=='object')return reply(409,{error:'Season settings unavailable'});
  const legacy=!!(s.finals?.rounds?.length&&s.finals.status!=='inactive'),config=readConfig(s),revision=s.laminaFinalsRevision||null,enabled=env.LAMINA_FINALS_WRITE_ENABLED==='true';
  const visible=s.laminaFinalsVisible===true;
  const out={visible,visibilityWriteAvailable:canAdmin&&enabled,league:{leagueId,leagueName:access.body.league.leagueName},season:{id:season.id,name:season.name},config,bracket:s.laminaFinals||null,legacyProtected:legacy,writeAvailable:canAdmin&&enabled&&!legacy,revision};
  if(req.method==='GET'){
   if(canAdmin&&out.writeAvailable&&!out.bracket){const l=await loadLadder(db,user.id,user.email,leagueId);if(l.status===200&&l.body.season?.id===season.id){out.groups=l.body.groups;out.regularComplete=!l.body.partialReplayIndex&&l.body.playedMatches>0&&l.body.unverifiedMatches===0;}}
   return reply(200,out);
  }
  if(!enabled)return reply(423,{error:'Finals editing disabled'});
  if(req.headers.get('origin')!==new URL(req.url).origin)return reply(403,{error:'Invalid origin'});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(415,{error:'JSON required'});
  const raw=await req.text();if(raw.length>30000)return reply(413,{error:'Too large'});let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
  if(p?.seasonId!==season.id||p.revision!==revision)return reply(409,{error:'Finals changed; refresh'});
  try{
   if(p.action==='visibility'){
    if(typeof p.visible!=='boolean')throw Error('Visibility must be true or false.');
    s.laminaFinalsVisible=p.visible;
   }else if(legacy){return reply(423,{error:'Existing legacy finals protected'});}
   else if(p.action==='configure'||p.action==='publish'){
    if(s.laminaFinals)throw Error('Published bracket is locked.');
    const c=validateConfig(p.config),l=await loadLadder(db,user.id,user.email,leagueId);
    if(l.status!==200||l.body.season?.id!==season.id)throw Error('Standings unavailable');
    const eligible=qualify(l.body.groups,c).map(t=>t.team);
    if(eligible.length!==c.mainDraw+c.playIns)throw Error('Not enough participating teams for this qualification cut.');
    if(p.action==='configure')s.laminaFinalsConfig=c;
    else{
     if(!config||JSON.stringify(config)!==JSON.stringify(c))throw Error('Save format first.');
     if(l.body.partialReplayIndex||!l.body.playedMatches||l.body.unverifiedMatches)throw Error('Resolve all regular-season results before publishing finals.');
     s.laminaFinals=generate(c,p.seeds,eligible,p.start);
    }
   }else if(p.action==='score'){if(!s.laminaFinals)throw Error('Publish bracket first.');s.laminaFinals=score(s.laminaFinals,p.matchId,p.scoreA,p.scoreB);}
   else throw Error('Unknown finals action');
  }catch(e){return reply(400,{error:e.message});}
  const token=crypto.randomUUID();s.laminaFinalsRevision=token;
  const sql="UPDATE league_seasons SET data=?,updated_at=CURRENT_TIMESTAMP WHERE league_id=? AND id=? AND status='active' AND data=? AND EXISTS(SELECT 1 FROM league_members m JOIN leagues l ON l.id=m.league_id AND l.status='active' WHERE m.league_id=league_seasons.league_id AND m.user_id=? AND m.status='active' AND m.role IN ('owner','admin','commissioner','manager'))";
  const audit="INSERT INTO admin_logs(admin_id,action_type,message,metadata,league_id) SELECT ?,'finals_update','Updated season finals',?,league_id FROM league_seasons WHERE league_id=? AND id=? AND json_extract(data,'$.settings.laminaFinalsRevision')=?";
  const r=await db.batch([db.prepare(sql).bind(JSON.stringify(data),leagueId,season.id,season.data,user.id),db.prepare(audit).bind(user.id,JSON.stringify({seasonId:season.id,action:p.action,visible:p.action==='visibility'?s.laminaFinalsVisible:undefined,config:s.laminaFinalsConfig,matchId:p.matchId??null,scoreA:p.scoreA??null,scoreB:p.scoreB??null}),leagueId,season.id,token)]);
  return r.every(x=>Number(x?.meta?.changes??x?.changes)===1)?reply(200,{saved:true}):reply(409,{error:'Finals changed; refresh'});
 }catch(e){console.warn('[Lamina finals]',e?.message||'unknown');return reply(503,{error:'Finals unavailable'});}
}
