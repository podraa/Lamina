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

/* Explicit, reversible retirement of already migrated Supabase page entry
 points. Draft/tracker and source assets remain untouched for deferred work. */
const migratedLegacyViews=Object.freeze({'/league':'my-team','/rosters':'rosters','/free-agency':'free-agency','/season':'season','/stats':'stats','/match-prep':'prep','/admin':'admin','/admin-hub':'site-admin'});
export function legacyWorkspaceRedirect(request,env){
 if(env.LAMINA_LEGACY_ROUTE_GUARD!=='true'||env.AUTH_PILOT_ENABLED!=='true'||env.LAMINA_LANDING_ENABLED!=='true'||!productionDomainActive(env)||!['GET','HEAD'].includes(request.method))return null;
 const source=new URL(request.url);if(source.origin!==productionOrigin)return null;
 const view=migratedLegacyViews[source.pathname.replace(/\.html$/,'')];if(typeof view!=='string')return null;
 const target=new URL('/lamina-workspace.html',productionOrigin);target.searchParams.set('view',view);
 const league=source.searchParams.get('league');if(league&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(league))target.searchParams.set('league',league);
 return new Response(null,{status:302,headers:{location:target.href,'cache-control':'no-store','referrer-policy':'no-referrer'}});
}
