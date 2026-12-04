import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Canonical, immutable league + active season roster/trade rule read contract.
 * No hardcoded cap, minimum or trade limit. Missing rules != cap-free.
 * All effective mutations must recheck these rules server-side at write time.
 */
import {loadPilotLeague} from './lamina-league.mjs';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
 'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
 'x-robots-tag':'noindex, nofollow'
}});
const lower=x=>String(x||'').trim().toLowerCase();
const field=(row,camel,snake)=>Object.prototype.hasOwnProperty.call(row,camel)?row[camel]:row[snake];
const safeNumber=(x,label,{integer=false,nullable=false}={})=>{
 if(nullable&&x===null)return null;
 if(x===null||x===undefined||x===''||typeof x==='boolean')throw Error('Missing '+label);
 const n=Number(x);
 if(!Number.isFinite(n)||n<0||n>100000||(integer&&!Number.isInteger(n)))throw Error('Invalid '+label);
 return n;
};
const object=x=>{
 const parsed=typeof x==='string'?JSON.parse(x):x;
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Invalid team salary caps');
 return parsed;
};
export function normalizeTradeRules(row){
 if(!row)return null;
 const overrides=object(row.teamSalaryCaps??row.team_salary_caps??'{}');
 const teamSalaryCaps={};
 for(const [name,cap] of Object.entries(overrides)){
   if(typeof name!=='string'||!name.trim()||name.length>160||Object.prototype.hasOwnProperty.call(teamSalaryCaps,name))
     throw Error('Invalid team cap key');
   teamSalaryCaps[name]=safeNumber(cap,'team cap',{nullable:true});
 }
 const minRoster=safeNumber(field(row,'minRosterSize','min_roster_size'),'minimum roster',{integer:true});
 const maxRoster=safeNumber(field(row,'maxRosterSize','max_roster_size'),'maximum roster',{integer:true,nullable:true});
 if(maxRoster!==null&&maxRoster<minRoster)throw Error('Maximum roster below minimum');
 return {
   leagueId:String(row.leagueId??row.league_id),
   seasonId:String(row.seasonId??row.season_id),
   salaryCap:safeNumber(field(row,'salaryCap','salary_cap'),'salary cap',{nullable:true}),
   teamSalaryCaps,
   minRosterSize:minRoster,maxRosterSize:maxRoster,
   teamTradeLimit:safeNumber(field(row,'teamTradeLimit','team_trade_limit'),'team trade limit',{integer:true}),
   freeAgencyTradeLimit:safeNumber(field(row,'freeAgencyTradeLimit','free_agency_trade_limit'),'Free Agency trade limit',{integer:true}),
   updatedAt:row.updatedAt??row.updated_at??null
 };
}
export function effectiveSalaryCap(rules,franchiseName){
 if(!rules)throw Error('League rules not configured');
 const name=String(franchiseName||'').trim();
 if(Object.prototype.hasOwnProperty.call(rules.teamSalaryCaps,name))
   return rules.teamSalaryCaps[name];
 return rules.salaryCap;
}
export function validateRosterProposal(rules,{franchiseName,points,count}){
 if(!rules)return {valid:false,errors:['League/season roster rules are not configured']};
 const errors=[];
 const n=safeNumber(count,'roster size',{integer:true});
 const budget=safeNumber(points,'roster points');
 if(n<rules.minRosterSize)errors.push('Roster below configured minimum');
 if(rules.maxRosterSize!==null&&n>rules.maxRosterSize)errors.push('Roster exceeds configured maximum');
 const cap=effectiveSalaryCap(rules,franchiseName);
 if(cap!==null&&budget>cap)errors.push('Roster exceeds configured salary cap');
 return {valid:errors.length===0,errors,cap};
}
export async function loadPilotLeagueRules(db,userId,email,leagueId){
 const access=await loadPilotLeague(db,userId,email,leagueId);
 if(access.status!==200)return access;
 const league={leagueId,leagueName:access.body.league.leagueName};
 const season=await db.prepare(`SELECT id AS seasonId,name AS seasonName FROM league_seasons
   WHERE league_id=? AND status='active' ORDER BY created_at DESC,id DESC LIMIT 1`).bind(leagueId).first();
 if(!season)return {status:200,body:{league,season:null,status:'no_active_season',readOnly:true,rules:null}};
 const row=await db.prepare(`SELECT league_id AS leagueId,season_id AS seasonId,
 salary_cap AS salaryCap,team_salary_caps AS teamSalaryCaps,
 min_roster_size AS minRosterSize,max_roster_size AS maxRosterSize,
 team_trade_limit AS teamTradeLimit,free_agency_trade_limit AS freeAgencyTradeLimit,
 updated_at AS updatedAt
 FROM league_trade_rules WHERE league_id=? AND season_id=? LIMIT 1`)
 .bind(leagueId,season.seasonId).first();
 const rules=normalizeTradeRules(row);
 if(rules&&(rules.leagueId!==leagueId||rules.seasonId!==season.seasonId))
   throw Error('Trade rules scope mismatch');
 return {status:200,body:{league,season:{id:season.seasonId,name:season.seasonName},
   status:rules?'configured':'not_configured',rules,readOnly:true,source:'cloudflare-d1-staging',
   note:rules?'These published rules will be revalidated by future server-side write endpoints.':'Unconfigured rules must never be interpreted as cap-free.'}};
}
export async function handlePilotLeagueRules(request,env,ctx,getSession){
 if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!env.AUTH_DB||!env.AUTH_PILOT_EMAIL||typeof getSession!=='function')return reply(503,{error:'League rules unavailable'});
 const match=new URL(request.url).pathname.match(/^\/api\/pilot\/rules\/([^/]+)$/);
 if(!match||!UUID.test(match[1]))return reply(400,{error:'Invalid league identifier'});
 let session;
 try{session=await getSession(request,env,ctx);}catch{return reply(503,{error:'Session verification unavailable'});}
 const user=session?.user;
 if(!session?.session?.id||!user?.id||!user?.email)return reply(401,{error:'Sign in to the pilot first'});
 if (!(await authorizedPilotAccount(env,user)))return reply(403,{error:'Outside pilot'});
 try{const result=await loadPilotLeagueRules(env.AUTH_DB,user.id,user.email,match[1]);
   return reply(result.status,result.body);}
 catch(e){console.warn('[Lamina rules] Unavailable:',e?.message||'unknown');
   return reply(503,{error:'League rules unavailable'});}
}
