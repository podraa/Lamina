// The account and site-admin checks must precede every asset fetch, including
// the JavaScript puzzle data. No user-provided asset path is forwarded.
const ASSET_PATHS=new Map([
 ['/private-preview/victors-sorrow','/private-preview/victors-sorrow'],
 ['/private-preview/victors-sorrow.html','/private-preview/victors-sorrow.html'],
 ['/private-preview/victors-sorrow.css','/private-preview/victors-sorrow.css'],
 ['/private-preview/victors-sorrow-interludes.js','/private-preview/victors-sorrow-interludes.js'],
 ['/private-preview/victors-sorrow.js','/private-preview/victors-sorrow.js'],
 ['/private-preview/victors-sorrow-environments.js','/private-preview/victors-sorrow-environments.js'],
 ['/private-preview/victors-sorrow-environments.css','/private-preview/victors-sorrow-environments.css'],
 ['/private-preview/victors-sorrow-prologue.js','/private-preview/victors-sorrow-prologue.js'],
 ['/private-preview/victors-sorrow-engine.js','/private-preview/victors-sorrow-engine.js'],
 ['/private-preview/victors-sorrow-sanctuary.js','/private-preview/victors-sorrow-sanctuary.js'],
 ['/private-preview/victors-sorrow-convergence.js','/private-preview/victors-sorrow-convergence.js'],
 ['/private-preview/victors-sorrow-rewards.js','/private-preview/victors-sorrow-rewards.js']
]);
const headersFor=source=>{const h=new Headers(source);h.set('cache-control','private, no-store');h.set('vary','Cookie');h.set('referrer-policy','no-referrer');h.set('x-content-type-options','nosniff');h.set('x-robots-tag','noindex, nofollow');h.set('content-security-policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");return h;};
const reply=(status,message)=>new Response(message,{status,headers:headersFor({'content-type':'text/plain; charset=utf-8'})});
export async function handleVictorsSorrowPreview(request,env,ctx,{getSession,authorizedAccount,siteAdminFor,eligibilityFor}){
 const url=new URL(request.url),release=url.pathname.startsWith('/quest/'),assetPath=ASSET_PATHS.get(release?url.pathname.replace('/quest/','/private-preview/'):url.pathname);
 if(env.AUTH_PILOT_ENABLED!=='true'||!assetPath)return reply(404,'Not found');
 if(!['GET','HEAD'].includes(request.method))return reply(405,'Method not allowed');
 if(!env.AUTH_DB||!env.ASSETS)return reply(503,'Preview unavailable');
 try{
  const session=await getSession(request,env,ctx),u=session?.user;
  if(!session?.session?.id||!u?.id||!u?.email)return reply(401,'Sign in to Lamina first.');
  if(!await authorizedAccount(env,u))return reply(403,'Access denied.');
  if(release){const check=eligibilityFor||(await import('./lamina-victors-sorrow-release.mjs')).questEligibility;if(!(await check(env.AUTH_DB,u.id)).eligible)return reply(404,'Not found');}
  else if((await siteAdminFor(env.AUTH_DB,u.id))?.isSiteAdmin!==true)return reply(403,'Site administrator access required.');
  const asset=await env.ASSETS.fetch(new Request(new URL(assetPath+url.search,url),{method:request.method}));
  return new Response(asset.body,{status:asset.status,headers:headersFor(asset.headers)});
 }catch{return reply(503,'Preview unavailable');}
}
