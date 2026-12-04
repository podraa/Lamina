// Activate only after the operator changes AUTH_BASE_URL to the verified custom domain.
export const productionOrigin='https://laminaapp.org';
export const previousOrigin='https://battle-tower-staging.poorvanshshukla9.workers.dev';
export function productionDomainActive(env){
  try{
    const u=new URL(env.AUTH_BASE_URL);
    return u.origin===productionOrigin&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password;
  }catch{return false;}
}
export function legacyDomainRedirect(request,env){
  if(!productionDomainActive(env)||!['GET','HEAD'].includes(request.method))return null;
  const source=new URL(request.url);
  if(source.origin!==previousOrigin)return null;
  const verify=source.pathname==='/api/auth/verify-email';
  const reset=/^\/api\/auth\/reset-password\/[^/]+$/.test(source.pathname);
  // Never forward API calls or writes across origins. Only navigation and emailed links.
  if((source.pathname==='/api'||source.pathname.startsWith('/api/'))&&!verify&&!reset)return null;
  const target=new URL(productionOrigin);
  target.pathname=source.pathname;
  target.search=source.search;
  // Old email links may contain the previous callback origin; pin them to the new account UI.
  if(verify)target.searchParams.set('callbackURL',productionOrigin+'/auth-pilot.html?mode=verified');
  if(reset){target.searchParams.set('callbackURL',productionOrigin+'/auth-pilot.html');if(target.searchParams.has('redirectTo'))target.searchParams.set('redirectTo',productionOrigin+'/auth-pilot.html');}
  return new Response(null,{status:302,headers:{location:target.href,'cache-control':'no-store','referrer-policy':'no-referrer'}});
}
