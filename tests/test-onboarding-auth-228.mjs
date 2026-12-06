import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getPlatformProxy} from 'wrangler';
import {handlePilotAuth,getPilotSession} from '../worker/lamina-auth.mjs';
import {allowedLoginEmail} from '../worker/lamina-account-access.mjs';
test('native signup, mocked email verification, sign-in and account activation using local D1', {timeout:30000}, async()=>{
 const mf=await getPlatformProxy({configPath:'wrangler.jsonc',persist:false,remoteBindings:false});
 const originalFetch=globalThis.fetch;
 try{
  const db=mf.env.AUTH_DB;
  for(const name of ['001_staging_schema.sql','002_auth_pilot_schema.sql','004_account_access.sql']){
   const sql=readFileSync(new URL('../d1/'+name,import.meta.url),'utf8').split('\n').filter(l=>!l.trim().startsWith('--')).join('\n');
   const statements=sql.split(';').map(x=>x.trim()).filter(Boolean);
   for(let i=0;i<statements.length;i+=50)await db.batch(statements.slice(i,i+50).map(s=>db.prepare(s)));
  }
  const email='new@example.test',origin='https://staging.example.test',pw='test-long-password-123',mail=[];
  const introspection=[];
  const trackedDb=new Proxy(db,{get(target,key){
   if(key==='prepare')return sql=>{if(/pragma_table_info|pragma\s+index_list|sqlite_master|sqlite_schema/i.test(sql))introspection.push(sql);return target.prepare(sql);};
   const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
  }});
  const env={AUTH_DB:trackedDb,AUTH_PILOT_ENABLED:'true',AUTH_PILOT_EMAIL:'existing@example.test',LAMINA_MULTI_ACCOUNT_ENABLED:'true',LAMINA_REGISTRATION_ENABLED:'true',BETTER_AUTH_SECRET:'test-only-secret-at-least-32-characters-long',AUTH_BASE_URL:origin,AUTH_EMAIL_ENABLED:'true',RESEND_API_KEY:'test-key',RESEND_FROM:'Test <test@example.test>'};
  const tasks=[],ctx={waitUntil(p){tasks.push(Promise.resolve(p))}};
  globalThis.fetch=async(input,init)=>{const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;if(url==='https://api.resend.com/emails'){mail.push(JSON.parse(init.body));return new Response(JSON.stringify({id:'test-message'}),{status:200,headers:{'content-type':'application/json'}});}return originalFetch(input,init);};
  const post=(path,body)=>new Request(origin+'/api/auth/'+path,{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.10'},body:JSON.stringify(body)});
  const signup=await handlePilotAuth(post('sign-up/email',{name:'FreshCoach',email,password:pw}),env,ctx);
  assert.ok(signup.ok,'signup HTTP '+signup.status+' '+await signup.text());
  await Promise.all(tasks);
  assert.equal(mail.length,1,'one verification email');
  assert.equal(mail[0].to[0],email);
  assert.equal(await allowedLoginEmail(env,email),false);
  assert.equal((await handlePilotAuth(post('sign-in/email',{email,password:pw}),env,ctx)).status,403);
  const link=mail[0].text.match(/https:\/\/[^\s]+/)[0];
  const verify=await handlePilotAuth(new Request(link,{headers:{'cf-connecting-ip':'192.0.2.10'}}),env,ctx);
  assert.ok(verify.status===302||verify.ok,'verification HTTP '+verify.status+' '+await verify.text());
  const login=await handlePilotAuth(post('sign-in/email',{email,password:pw}),env,ctx);
  assert.ok(login.ok,'signin HTTP '+login.status+' '+await login.text());
  assert.equal(await allowedLoginEmail(env,email),true);
  const cookie=login.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);
  const session=await getPilotSession(new Request(origin+'/api/pilot/me',{headers:{cookie}}),env,ctx);
  assert.equal(session?.user?.email,email);
  // Verify repeated requests still authenticate and read fresh eligibility.
  for(let i=0;i<3;i++)assert.equal((await getPilotSession(new Request(origin+'/api/pilot/me',{headers:{cookie}}),env,ctx))?.user?.email,email);
  assert.deepEqual(introspection,[],'auth lifecycle must not perform repeated schema discovery');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM league_members WHERE user_id=?').bind(session.user.id).first()).n,0);
 }finally{globalThis.fetch=originalFetch;await mf.dispose();}
});
