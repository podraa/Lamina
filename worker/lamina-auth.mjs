/**
 * One-account Better Auth pilot. Does not replace existing Supabase login.
 * Only configured pilot account may request credentials; no open sign-up.
 * Do not enable without AUTH_DB and the verified, one-account seed.
 */
import { betterAuth } from 'better-auth';
import {allowedLoginEmail,authorizedPilotAccount} from './lamina-account-access.mjs';
import {prepareExistingRecovery,recoveryProvisionAllowed} from './lamina-existing-recovery.mjs';
import {registrationEnabled,validEmail,validUsername,registrationConflict,pendingNativeUser,activateVerifiedRegistration} from './lamina-registration.mjs';

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

export function pilotRouteAllowed(pathname, method, registration=false) {
  if(registration&&['POST /api/auth/sign-up/email','GET /api/auth/verify-email','POST /api/auth/send-verification-email'].includes(method+' '+pathname))return true;
  // Explicit allow-list prevents unintended registration or account management.
  const paths = new Set([
    'POST /api/auth/sign-in/email',
    'POST /api/auth/sign-out',
    'GET /api/auth/get-session',
    'POST /api/auth/request-password-reset',
    'POST /api/auth/reset-password',
    'POST /api/auth/change-password'
  ]);
  if (paths.has(`${method} ${pathname}`)) return true;
  // Better Auth validates single-use tokens before redirecting to the UI.
  return method === 'GET' && /^\/api\/auth\/reset-password\/[^/]+$/.test(pathname);
}

// Reports only *which checks failed* to private Worker logs, never configuration values.
function configurationFailures(env, requestURL) {
  const failed = [];
  if (!env.AUTH_DB || typeof env.AUTH_DB.prepare !== 'function') failed.push('AUTH_DB_BINDING');
  if (typeof env.BETTER_AUTH_SECRET !== 'string' || env.BETTER_AUTH_SECRET.length < 32) {
    failed.push('BETTER_AUTH_SECRET_LENGTH');
  }
  if (!env.AUTH_BASE_URL) failed.push('AUTH_BASE_URL_MISSING');
  if (!env.AUTH_PILOT_EMAIL || !String(env.AUTH_PILOT_EMAIL).trim()) {
    failed.push('AUTH_PILOT_EMAIL_MISSING');
  }
  if (env.AUTH_BASE_URL) {
    try {
      const desired = new URL(env.AUTH_BASE_URL);
      const incoming = new URL(requestURL);
      if (desired.origin !== incoming.origin) failed.push('AUTH_BASE_URL_ORIGIN_MISMATCH');
      if (desired.pathname !== '/') failed.push('AUTH_BASE_URL_HAS_PATH');
      if (desired.protocol !== 'https:' && desired.hostname !== 'localhost') {
        failed.push('AUTH_BASE_URL_NOT_HTTPS');
      }
    } catch {
      failed.push('AUTH_BASE_URL_INVALID');
    }
  }
  return failed;
}

export function configurationValid(env, requestURL) {
  return configurationFailures(env, requestURL).length === 0;
}

// Returns names of failed checks only. Never log secret contents or email addresses.
export function deliveryConfigurationFailures(env) {
  const failures = [];
  if (env.AUTH_EMAIL_ENABLED !== 'true') failures.push('AUTH_EMAIL_ENABLED_NOT_TRUE');
  if(env.AUTH_EMAIL_PROVIDER==='cloudflare'){
    if(typeof env.AUTH_EMAIL?.send!=='function')failures.push('CLOUDFLARE_EMAIL_BINDING_MISSING');
    return failures;
  }
  if(env.AUTH_EMAIL_PROVIDER&&env.AUTH_EMAIL_PROVIDER!=='resend'){failures.push('AUTH_EMAIL_PROVIDER_INVALID');return failures;}
  if (typeof env.RESEND_API_KEY !== 'string' || !env.RESEND_API_KEY.trim()) {
    failures.push('RESEND_API_KEY_MISSING');
  }
  if (typeof env.RESEND_FROM !== 'string' || !env.RESEND_FROM.trim()) {
    failures.push('RESEND_FROM_MISSING');
  }
  return failures;
}

export async function sendCloudflareAccountEmail(env,recipient,secureURL,verification=false){
  return env.AUTH_EMAIL.send({
    from:{email:'accounts@laminaapp.org',name:'Lamina'},
    to:recipient,
    subject:verification?'Verify your Lamina email':'Set your Lamina password',
    text:'Use this secure link to '+(verification?'verify your Lamina email':'set your Lamina password')+'. It expires in 1 hour.\n\n'+secureURL+'\n\nIf you did not request this, you can ignore this message.'
  });
}
async function sendPilotEmail(env, userEmail, link, verification=false) {
  console.info('[Lamina auth pilot] PASSWORD_RESET_EMAIL_CALLBACK');
  const failedDeliveryChecks = deliveryConfigurationFailures(env);
  if (failedDeliveryChecks.length) {
    console.error('[Lamina auth pilot] EMAIL_DELIVERY_CONFIG_MISSING:', failedDeliveryChecks.join(', '));
    throw new Error('Password recovery delivery is not configured');
  }
  if(verification){if(!registrationEnabled(env)||!await pendingNativeUser(env.AUTH_DB,String(userEmail).trim().toLowerCase()))throw Error('Recipient not awaiting verification');}
  else if (!(await allowedLoginEmail(env,userEmail))) {
    console.warn('[Lamina auth pilot] EMAIL_RECIPIENT_OUTSIDE_PILOT');
    throw new Error('Recipient outside auth pilot');
  }
  if(env.AUTH_EMAIL_PROVIDER==='cloudflare'){
    console.info('[Lamina auth] CLOUDFLARE_EMAIL_REQUEST_STARTED');
    try{
      const result=await sendCloudflareAccountEmail(env,userEmail,link,verification);
      if(!result?.messageId)throw Error('Missing delivery acknowledgement');
      console.info('[Lamina auth] CLOUDFLARE_EMAIL_ACCEPTED');
      return;
    }catch{
      console.error('[Lamina auth] CLOUDFLARE_EMAIL_SEND_FAILED');
      throw Error('Email transport unavailable');
    }
  }
  console.info('[Lamina auth pilot] RESEND_REQUEST_STARTED');
  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: env.RESEND_FROM, to: [userEmail],
        subject: verification?'Verify your Lamina email':'Set your Lamina password',
        text: `Use this secure link to ${verification?'verify your Lamina email':'set your Lamina password'}. It expires in 1 hour.\n\n${link}\n\nIf you did not request this, you can ignore this message.`
      })
    });
  } catch {
    console.error('[Lamina auth pilot] RESEND_FETCH_FAILED');
    throw new Error('Email transport unavailable');
  }
  // Only an HTTP status code appears in logs, never provider payloads or reset links.
  console.info('[Lamina auth pilot] RESEND_HTTP_STATUS', response.status);
  if (!response.ok) throw new Error('Email provider refused request');
}

function createPilotAuth(env, ctx, nativeRegistration=false) {
  return betterAuth({
    appName: 'Lamina',
    baseURL: env.AUTH_BASE_URL,
    trustedOrigins: [env.AUTH_BASE_URL],
    secret: env.BETTER_AUTH_SECRET,
    database: env.AUTH_DB,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      ...(nativeRegistration?{disableSignUp:false,requireEmailVerification:true,autoSignIn:false}:{}),
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => sendPilotEmail(env, user.email, url)
    },
    ...(nativeRegistration?{emailVerification:{sendOnSignUp:true,sendOnSignIn:true,autoSignInAfterVerification:false,expiresIn:3600,sendVerificationEmail:async({user,url})=>sendPilotEmail(env,user.email,url,true)}}:{}),
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 15,
      customRules: {
        '/request-password-reset': { window: 900, max: 3 },
        '/sign-in/email': { window: 60, max: 5 },
        '/reset-password': { window: 60, max: 5 },
        '/change-password': { window: 60, max: 5 },
        '/sign-up/email': {window:900,max:3},
        '/send-verification-email': {window:900,max:3},
        '/verify-email': {window:60,max:10}
      }
    },
    advanced: {
      // Better Auth defers password-reset email delivery; a Worker must keep
      // that promise alive after returning HTTP 200.
      backgroundTasks: {
        handler: (promise) => {
          ctx.waitUntil(Promise.resolve(promise).catch(() => {
            // Deliberately omit error details that could contain secret tokens.
            console.error('[Lamina auth pilot] BACKGROUND_TASK_FAILED');
          }));
        }
      },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      // The deployed schema is installed explicitly and validated in CI.
      // Creating an auth instance per request must not introspect every D1 table.
      // This disables schema diagnostics only, not session or access validation.
      database:{generateId:'uuid',validateSchema:false},
      useSecureCookies: true
    }
  });
}

// Always forward the same canonical email checked by the access gate.
export function passwordResetPayload(data,baseURL){
 return {email:typeof data?.email==='string'?data.email.trim().toLowerCase():'',redirectTo:new URL('/auth-pilot.html',baseURL).href};
}
export async function handlePilotAuth(request, env, ctx) {
  const url = new URL(request.url);
  const failedChecks = configurationFailures(env, request.url);
  if (failedChecks.length) {
    // No secret values, URLs, emails, or request bodies are logged.
    console.warn('[Lamina auth pilot] Failed configuration checks:', failedChecks.join(', '));
    return json(503, { error: 'Auth pilot not configured' });
  }
  if (!pilotRouteAllowed(url.pathname, request.method,registrationEnabled(env))) return json(404, { error: 'Not found' });
  if (!ctx || typeof ctx.waitUntil !== 'function') {
    console.error('[Lamina auth pilot] WAITUNTIL_CONTEXT_UNAVAILABLE');
    return json(503, { error: 'Pilot authentication temporarily unavailable' });
  }
  try{
  let nativeRegistration=false;
  const registrationRoute=['/api/auth/sign-up/email','/api/auth/send-verification-email','/api/auth/verify-email'].includes(url.pathname);
  if(registrationRoute){
    if(!registrationEnabled(env)||deliveryConfigurationFailures(env).length)return json(503,{error:'Registration is temporarily unavailable'});
    nativeRegistration=true;
    if(request.method==='POST'){
      if(request.headers.get('origin')!==url.origin)return json(403,{error:'Invalid origin'});
      if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json(415,{error:'JSON required'});
      let data;try{const raw=await request.text();if(raw.length>4096)return json(413,{error:'Request too large'});data=JSON.parse(raw);}catch{return json(400,{error:'Invalid JSON'});}
      const email=String(data?.email||'').trim().toLowerCase(),callbackURL=new URL('/auth-pilot.html?mode=verified',env.AUTH_BASE_URL).href;
      if(!validEmail(email))return json(400,{error:'Enter a valid email.'});
      if(url.pathname.endsWith('sign-up/email')){
        const name=String(data?.name||'').trim(),password=data?.password;
        if(!validUsername(name)||typeof password!=='string'||password.length<12||password.length>128)return json(400,{error:'Use a 2 to 24 character username and a 12 to 128 character password.'});
        if(await registrationConflict(env.AUTH_DB,email,name))return json(409,{error:'Account or username unavailable. Existing members should reset their password.'});
        request=new Request(request,{body:JSON.stringify({name,email,password,callbackURL})});
      }else{
        if(!await pendingNativeUser(env.AUTH_DB,email))return json(200,{status:true});
        request=new Request(request,{body:JSON.stringify({email,callbackURL})});
      }
    }else{
      const target=new URL(request.url);target.searchParams.set('callbackURL',new URL('/auth-pilot.html?mode=verified',env.AUTH_BASE_URL).href);
      request=new Request(target,request);
    }
  }
  // Fail before issuing a new reset token if email delivery cannot work.
  // Do not expose which secret failed in the public API response.
  if (request.method === 'POST' && url.pathname === '/api/auth/request-password-reset') {
    const failedDeliveryChecks = deliveryConfigurationFailures(env);
    if (failedDeliveryChecks.length) {
      console.error('[Lamina auth pilot] EMAIL_DELIVERY_CONFIG_MISSING:', failedDeliveryChecks.join(', '));
      return json(503, { error: 'Password recovery delivery unavailable' });
    }
  }
  if (request.method === 'POST' &&
      (url.pathname === '/api/auth/request-password-reset' || url.pathname === '/api/auth/sign-in/email')) {
    let data;
    try { data = await request.clone().json(); } catch { return json(400, { error: 'Invalid JSON' }); }
    const email = String(data?.email || '').trim().toLowerCase();
    if (!(await allowedLoginEmail(env,email)) && !(await activateVerifiedRegistration(env,email)) && !(url.pathname.endsWith('request-password-reset') && await recoveryProvisionAllowed(env,request) && await prepareExistingRecovery(env,email))) {
      if(url.pathname.endsWith('sign-in/email')&&registrationEnabled(env)&&await pendingNativeUser(env.AUTH_DB,email))return json(403,{error:'Verify your email first, then sign in. You can resend the verification link below.'});
      // Do not reveal if a different email has an existing legacy account.
      if (url.pathname.endsWith('request-password-reset')) {
        console.info('[Lamina auth] PASSWORD_RESET_ACCESS_NOT_ELIGIBLE');
        return json(200, { status: true });
      }
      console.warn('[Lamina auth] SIGN_IN_ACCESS_REJECTED');
      return json(401, { error: 'Invalid email or password' });
    }
    if (url.pathname.endsWith('sign-in/email')) {
      // Use the same canonical email as registration; never transform the password.
      if(data.email!==email)request=new Request(request,{body:JSON.stringify({...data,email})});
    }
    if (url.pathname.endsWith('request-password-reset')) {
      // Ignore client-supplied redirectTo: only our staging pilot UI is allowed.
      console.info('[Lamina auth] PASSWORD_RESET_ACCESS_VERIFIED');
      request = new Request(request, { body: JSON.stringify(passwordResetPayload(data,env.AUTH_BASE_URL)) });
    }
  }
    if(url.pathname==='/api/auth/change-password'){
      if(request.headers.get('origin')!==url.origin)return json(403,{error:'Invalid origin'});
      if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json(415,{error:'JSON required'});
      if(!await getPilotSession(request,env,ctx))return json(401,{error:'Sign in first'});
      let data;try{data=await request.clone().json();}catch{return json(400,{error:'Invalid JSON'});}
      if(typeof data?.currentPassword!=='string'||data.currentPassword.length>128||typeof data.newPassword!=='string'||data.newPassword.length<12||data.newPassword.length>128)return json(400,{error:'Use a valid current password and a new password of 12 to 128 characters.'});
      request=new Request(request,{body:JSON.stringify({currentPassword:data.currentPassword,newPassword:data.newPassword,revokeOtherSessions:true})});
    }
    const response = nativeRegistration?await createPilotAuth(env, ctx,true).handler(request):await createPilotAuth(env, ctx).handler(request);
    if(url.pathname==='/api/auth/request-password-reset')console.info('[Lamina auth] PASSWORD_RESET_PROVIDER_STATUS',response.status);
    if(url.pathname==='/api/auth/sign-in/email'&&!response.ok)console.warn('[Lamina auth] SIGN_IN_PROVIDER_REJECTED',response.status);
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'no-store');
    headers.set('referrer-policy', 'no-referrer');
    return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
  } catch {
    if(url.pathname==='/api/auth/sign-in/email')console.error('[Lamina auth] SIGN_IN_HANDLER_FAILED');
    if(url.pathname==='/api/auth/request-password-reset')console.error('[Lamina auth] PASSWORD_RESET_HANDLER_FAILED');
    // No sensitive auth errors or token contents are exposed to clients.
    return json(503, { error: 'Pilot authentication temporarily unavailable' });
  }
}

/** CP4.196: server-side session lookup for the isolated, read-only pilot endpoint.
 * Better Auth verifies the signed session cookie and its session state.
 * Never infer identity from a browser-supplied user ID or email address.
 */
export async function getPilotSession(request, env, ctx) {
  if (env.AUTH_PILOT_ENABLED !== 'true' || !configurationValid(env, request.url)) {
    return null;
  }
  const session=await createPilotAuth(env, ctx).api.getSession({ headers: request.headers });
  return session?.user&&await authorizedPilotAccount(env,session.user)?session:null;
}
