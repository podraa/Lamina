import {loadAdminAccess} from './lamina-admin.mjs';
import {authorizedPilotAccount} from './lamina-account-access.mjs';
import {reviewedParsers} from './generated-parsers/index.mjs';
const res=(status,body)=>({status,body});
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const gate="EXISTS(SELECT 1 FROM site_admins a WHERE a.user_id=? AND a.status='active' AND lower(a.role) IN ('admin','super_admin','superadmin'))";
async function active(db){return db.prepare("SELECT a.parser_id AS id,v.version_label AS version,v.sha256 AS sha FROM replay_parser_active a LEFT JOIN replay_parser_versions v ON v.id=a.parser_id WHERE a.singleton=1").bind().first();}
export async function parserStatus(db){
 const a=await active(db);
 const rows=(await db.prepare("SELECT id,version_label AS version,sha256 AS sha,status FROM replay_parser_versions ORDER BY staged_at DESC LIMIT 101").bind().all()).results||[];
 if(rows.length>100)throw Error('Registry limit exceeded');
 return {active:a?.id?a:null,versions:reviewedParsers.map(p=>({...p,registered:rows.some(r=>r.version===p.version&&r.sha===p.sha),conflict:rows.some(r=>r.version===p.version&&r.sha!==p.sha)})),readOnly:true};
}
export async function activateParser(db,userId,payload,assetLoader){
 const choice=reviewedParsers.find(p=>p.version===payload?.version&&p.sha===payload?.sha);
 if(!choice||payload.confirm!==true||!Object.hasOwn(payload,'previousId'))return res(400,{error:'Select a reviewed parser and confirm activation'});
 const before=await active(db);if((before?.id??null)!==payload.previousId)return res(409,{error:'Active parser changed; refresh'});
 const source=await assetLoader(choice.asset);if(typeof source!=='string'||source.length>1000000||await hash(source)!==choice.sha)return res(409,{error:'Reviewed asset checksum mismatch'});
 const existing=await db.prepare('SELECT id,sha256 AS sha,source_text AS source FROM replay_parser_versions WHERE version_label=?').bind(choice.version).first();
 if(existing&&(existing.sha!==choice.sha||await hash(existing.source)!==choice.sha))return res(409,{error:'Version label already exists with different source'});
 const id=existing?.id||crypto.randomUUID();
 const prev=before?.id??null;
 const guard=" AND "+gate+" AND COALESCE((SELECT parser_id FROM replay_parser_active WHERE singleton=1),'')=COALESCE(?,'')";
 const stage=db.prepare("INSERT INTO replay_parser_versions(id,version_label,source_text,sha256,status,staged_by,deployed_by,deployed_at,deployment_note) SELECT ?,?,?,?,'deployed',?,?,CURRENT_TIMESTAMP,'Reviewed bundled parser' WHERE 1=1"+guard+" ON CONFLICT(version_label) DO UPDATE SET status='deployed',deployed_by=excluded.deployed_by,deployed_at=CURRENT_TIMESTAMP WHERE replay_parser_versions.id=excluded.id AND replay_parser_versions.sha256=excluded.sha256 AND replay_parser_versions.source_text=excluded.source_text").bind(id,choice.version,source,choice.sha,userId,userId,userId,prev);
 const swap=db.prepare("INSERT INTO replay_parser_active(singleton,parser_id,updated_at) SELECT 1,?,CURRENT_TIMESTAMP WHERE 1=1"+guard+" AND EXISTS(SELECT 1 FROM replay_parser_versions v WHERE v.id=? AND v.sha256=? AND v.source_text=? AND v.status='deployed') ON CONFLICT(singleton) DO UPDATE SET parser_id=excluded.parser_id,updated_at=CURRENT_TIMESTAMP RETURNING parser_id").bind(id,userId,prev,id,choice.sha,source);
 const audit=db.prepare("INSERT INTO admin_logs(admin_id,action_type,message,metadata) SELECT ?,'parser_activation','Reviewed replay parser activated',? WHERE changes()=1").bind(userId,JSON.stringify({previousId:prev,parserId:id,version:choice.version,sha:choice.sha}));
 const out=await db.batch([stage,swap,audit]);
 if(out[1]?.results?.length!==1)return res(409,{error:'Parser or privileges changed; refresh'});
 return res(200,{saved:true,active:{id,version:choice.version,sha:choice.sha}});
}
export async function handleParserAdmin(req,env,ctx,getSession){
 if(env.AUTH_PILOT_ENABLED!=='true')return reply(404,{error:'Not found'});
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'Method not allowed'});
 const url=new URL(req.url);
 if(req.method==='POST'&&(req.headers.get('origin')!==url.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return reply(403,{error:'Invalid origin or content type'});
 try{
 const session=await getSession(req,env,ctx),u=session?.user;if(!session?.session?.id||!u?.id||!u?.email)return reply(401,{error:'Sign in first'});if(!await authorizedPilotAccount(env,u))return reply(403,{error:'Account unavailable'});
 const access=await loadAdminAccess(env.AUTH_DB,u.id,u.email);if(access.status!==200||!access.body.siteAdmin?.isSiteAdmin)return reply(403,{error:'Site administrator required'});
 if(req.method==='GET')return reply(200,await parserStatus(env.AUTH_DB));
 const raw=await req.text();if(raw.length>2048)return reply(413,{error:'Request too large'});let p;try{p=JSON.parse(raw);}catch{return reply(400,{error:'Invalid JSON'});}
 const r=await activateParser(env.AUTH_DB,u.id,p,async path=>{const r=await env.ASSETS.fetch(new Request(new URL(path,url)));if(!r.ok)throw Error('Asset missing');return r.text();});return reply(r.status,r.body);
 }catch(e){console.warn('[Lamina parser admin] REQUEST_FAILED');return reply(503,{error:'Parser registry unavailable'});}
}
