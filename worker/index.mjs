/** Lamina CP4.195 pilot. Existing Supabase-backed pages remain unchanged. */
import {legacyDomainRedirect,productionDomainActive,legacyWorkspaceRedirect} from './lamina-domain.mjs';
export const WORKSPACE_RELEASE='CP4.375';
export default {
  async scheduled(event,env,ctx){
    if(env.AUTH_PILOT_ENABLED!=='true')return;
    try{const {expirePresence}=await import('./lamina-presence.mjs');await expirePresence(env.AUTH_DB,event.scheduledTime);}catch{/* Presence cleanup must not interrupt roster activation. */}
    if(new Date(event.scheduledTime).getUTCMinutes()===5){try{const {expireUsage}=await import('./lamina-user-analytics.mjs');await expireUsage(env.AUTH_DB,event.scheduledTime);}catch{/* Optional analytics cleanup cannot interrupt roster activation. */}}
    if(new Date(event.scheduledTime).getUTCMinutes()%5===0){ctx?.waitUntil?.(import('./lamina-discord-companion.mjs').then(m=>m.pollDiscordCompanion(env)).catch(()=>{}));}
    const {activateDueMovements,rosterWritesEnabled}=await import('./lamina-roster-write.mjs');
    if(!rosterWritesEnabled(env))return;
    const result=await activateDueMovements(env.AUTH_DB,event.scheduledTime);
    if(result.applied||result.blocked)console.log('[Lamina scheduled movements]',JSON.stringify(result));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const domainRedirect=legacyDomainRedirect(request,env);
    if(domainRedirect)return domainRedirect;
    const workspaceRedirect=legacyWorkspaceRedirect(request,env);if(workspaceRedirect)return workspaceRedirect;
    if(url.pathname==='/api/pilot/victors-sorrow'){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {authorizedPilotAccount}=await import('./lamina-account-access.mjs');const {handleVictorsSorrowRelease}=await import('./lamina-victors-sorrow-release.mjs');return handleVictorsSorrowRelease(request,env,ctx,{getSession:getPilotSession,authorizedAccount:authorizedPilotAccount});
    }
    if(url.pathname==='/private-preview'||url.pathname.startsWith('/private-preview/')||url.pathname.startsWith('/quest/victors-sorrow')){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {authorizedPilotAccount}=await import('./lamina-account-access.mjs');const {siteAdminFor}=await import('./lamina-admin.mjs');const {handleVictorsSorrowPreview}=await import('./lamina-victors-sorrow-preview.mjs');
      return handleVictorsSorrowPreview(request,env,ctx,{getSession:getPilotSession,authorizedAccount:authorizedPilotAccount,siteAdminFor});
    }
    if((request.method==='GET'||request.method==='HEAD')&&['/','/index.html'].includes(url.pathname)&&env.LAMINA_LANDING_ENABLED==='true'){
      const asset=await env.ASSETS.fetch(new Request(new URL('/lamina-landing.html',url),request));
      const headers=new Headers(asset.headers);headers.set('cache-control','no-store');headers.set('referrer-policy','no-referrer');
      return new Response(asset.body,{status:asset.status,headers});
    }
    if(url.pathname==='/api/public/demo'){const {publicDemo}=await import('./lamina-public-demo.mjs');return publicDemo(request,env);}
    if(/^\/api\/pilot\/admin\/public-demo\/[^/]+$/.test(url.pathname)){const {getPilotSession}=await import('./lamina-auth.mjs');const {managePublicDemo}=await import('./lamina-public-demo.mjs');return managePublicDemo(request,env,ctx,getPilotSession);}
    if (url.pathname === '/api/pilot/analysis-replay') {const {handleAnalysisReplay}=await import('./lamina-analysis-replay.mjs');return handleAnalysisReplay(request,env,ctx);}
    if (url.pathname === '/api/health') {
      return new Response(JSON.stringify({
        status: 'ok', release: 'CP4.200', workspaceRelease: WORKSPACE_RELEASE, migrationStage: 'auth-pilot-not-cutover', recoveryRelease:'CP4.251',
        backendCutoverComplete: false, authPilotEnabled: env.AUTH_PILOT_ENABLED === 'true',
        productionDomainActive: productionDomainActive(env),legacyRouteGuardEnabled: env.LAMINA_LEGACY_ROUTE_GUARD==='true',
        registrationEnabled: env.LAMINA_REGISTRATION_ENABLED==='true'&&env.LAMINA_MULTI_ACCOUNT_ENABLED==='true',
        multiAccountEnabled: env.LAMINA_MULTI_ACCOUNT_ENABLED==='true',
        replayImportEnabled: env.LAMINA_REPLAY_IMPORT_ENABLED !== 'false' && (env.LAMINA_REPLAY_IMPORT_ENABLED === 'true' || env.LAMINA_WRITE_PILOT_ENABLED === 'true'),
        mvpWriteEnabled: env.LAMINA_MVP_WRITE_ENABLED !== 'false' && (env.LAMINA_MVP_WRITE_ENABLED === 'true' || env.LAMINA_WRITE_PILOT_ENABLED === 'true'),
        fixtureWriteEnabled: env.LAMINA_FIXTURE_WRITE_ENABLED !== 'false' && (env.LAMINA_FIXTURE_WRITE_ENABLED === 'true' || env.LAMINA_WRITE_PILOT_ENABLED === 'true'),
        rosterWriteEnabled: env.LAMINA_ROSTER_WRITE_ENABLED !== 'false' && (env.LAMINA_ROSTER_WRITE_ENABLED === 'true' || env.LAMINA_WRITE_PILOT_ENABLED === 'true')
      }), { status: 200, headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff'
      }});
    }
    if (url.pathname === '/api/auth' || url.pathname.startsWith('/api/auth/')) {
      // Fail closed: no staging authentication until explicitly enabled.
      if (env.AUTH_PILOT_ENABLED !== 'true') {
        return new Response(JSON.stringify({ error: 'Auth pilot unavailable' }), {
          status: 404, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
        });
      }
      const { handlePilotAuth } = await import('./lamina-auth.mjs');
      return handlePilotAuth(request, env, ctx);
    }
    // Read-only, session-scoped migration verification. Never accept a user_id
    // or a league_id from the browser to determine what this caller can see.
    if(/^\/api\/pilot\/draft-room\/[^/]+$/.test(url.pathname)){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleDraftRoom}=await import('./lamina-draft-room.mjs');return handleDraftRoom(request,env,ctx,getPilotSession);
    }
    if(/^\/api\/pilot\/admin\/setup\/[^/]+$/.test(url.pathname)){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleLeagueSetup}=await import('./lamina-league-setup.mjs');return handleLeagueSetup(request,env,ctx,getPilotSession);
    }
    if(/^\/api\/pilot\/admin\/career-history\/[^/]+$/.test(url.pathname)){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleCareerHistoryAdmin}=await import('./lamina-career-history.mjs');return handleCareerHistoryAdmin(request,env,ctx,getPilotSession);
    }
    if(/^\/api\/pilot\/career\/[^/]+$/.test(url.pathname)){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleCareer}=await import('./lamina-career.mjs');return handleCareer(request,env,ctx,getPilotSession);
    }
    if(/^\/api\/pilot\/season-history\/[^/]+$/.test(url.pathname)){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleSeasonHistory}=await import('./lamina-season-history.mjs');return handleSeasonHistory(request,env,ctx,getPilotSession);
    }
    if(url.pathname==='/api/pilot/onboarding'){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleOnboarding}=await import('./lamina-onboarding.mjs');return handleOnboarding(request,env,ctx,getPilotSession);
    }
    if (url.pathname === '/api/pilot/me') {
      if (env.AUTH_PILOT_ENABLED !== 'true') {
        return new Response(JSON.stringify({ error: 'Not found' }), {
          status: 404, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
        });
      }
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotProfile } = await import('./lamina-profile.mjs');
      return handlePilotProfile(request, env, ctx, getPilotSession);
    }
    // D1 claim decisions require an explicit separate post-cutover write flag.
    if (url.pathname.startsWith('/api/pilot/admin/claim-decision/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotClaimDecision } = await import('./lamina-claims-write.mjs');
      return handlePilotClaimDecision(request, env, ctx, getPilotSession);
    }
    // Commissioner-scoped People & Franchises review queue; read-only.
    if (url.pathname.startsWith('/api/pilot/admin/colours/')) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleColours}=await import('./lamina-colours.mjs');
      return handleColours(request,env,ctx,getPilotSession);
    }
    if(url.pathname.startsWith('/api/pilot/admin/members/remove/')){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleMemberRemoval}=await import('./lamina-member-removal.mjs');return handleMemberRemoval(request,env,ctx,getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/admin/people/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotAdminPeople } = await import('./lamina-admin-people.mjs');
      return handlePilotAdminPeople(request, env, ctx, getPilotSession);
    }
    if(url.pathname.startsWith('/api/pilot/admin/user-analytics/')){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleUserAnalytics}=await import('./lamina-user-analytics.mjs');return handleUserAnalytics(request,env,ctx,getPilotSession);}
    if(url.pathname.startsWith('/api/pilot/presence/')||url.pathname.startsWith('/api/pilot/admin/presence/')){const {getPilotSession}=await import('./lamina-auth.mjs');const {handlePresence}=await import('./lamina-presence.mjs');return handlePresence(request,env,ctx,getPilotSession);}
    // Retired owner-only presentation feature. Preserve saved data; no more reads/writes.
    if(url.pathname.startsWith('/api/pilot/admin/broadcast-desk/')){
      return new Response(JSON.stringify({error:'Broadcast Desk has been retired'}),{status:410,headers:{'content-type':'application/json','cache-control':'no-store'}});
    }
    if(url.pathname==='/api/pilot/admin/league-directory'||url.pathname.startsWith('/api/pilot/admin/league-directory/')){
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleSiteLeagues}=await import('./lamina-site-leagues.mjs');return handleSiteLeagues(request,env,ctx,getPilotSession);
    }
    // Admin role recognition and read-only league/site overview, session-gated.
    // UI visibility is not authorization: all admin endpoints enforce D1 roles.
    if (url.pathname === '/api/pilot/admin/access' ||
        url.pathname === '/api/pilot/admin/site' ||
        url.pathname.startsWith('/api/pilot/admin/overview/') ||
        url.pathname.startsWith('/api/pilot/admin/data-health/') ||
        url.pathname.startsWith('/api/pilot/admin/permissions/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotAdmin } = await import('./lamina-admin.mjs');
      return handlePilotAdmin(request, env, ctx, getPilotSession);
    }
    // First league-scoped D1 read, gated by the signed-in pilot membership.
    if (url.pathname === '/api/pilot/leagues' || url.pathname.startsWith('/api/pilot/leagues/')) {
      if (env.AUTH_PILOT_ENABLED !== 'true') {
        return new Response(JSON.stringify({ error: 'Not found' }), {
          status: 404, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
        });
      }
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotLeague } = await import('./lamina-league.mjs');
      return handlePilotLeague(request, env, ctx, getPilotSession);
    }
    if (url.pathname === '/api/pilot/admin/achievement-analytics') {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleAchievementAnalytics}=await import('./lamina-achievement-analytics.mjs');
      return handleAchievementAnalytics(request,env,ctx,getPilotSession);
    }
    if (/^\/api\/pilot\/achievement-celebrations\/[^/]+$/.test(url.pathname)) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleAchievementCelebrations}=await import('./lamina-achievement-celebrations.mjs');
      return handleAchievementCelebrations(request,env,ctx,getPilotSession);
    }
    if (url.pathname === '/api/pilot/discoveries' || url.pathname === '/api/pilot/admin/discoveries') {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleDiscoveries}=await import('./lamina-discoveries.mjs');
      return handleDiscoveries(request,env,ctx,getPilotSession);
    }
    if (url.pathname === '/api/pilot/release-spotlight' || url.pathname === '/api/pilot/admin/release-spotlight') {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleReleaseSpotlight}=await import('./lamina-release-spotlight.mjs');
      return handleReleaseSpotlight(request,env,ctx,getPilotSession);
    }
    if (/^\/api\/pilot\/achievements\/[^/]+$/.test(url.pathname)) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleBattleAchievements}=await import('./lamina-battle-achievements.mjs');
      return handleBattleAchievements(request,env,ctx,getPilotSession);
    }
    // First read-only My Team data endpoint, authenticated via Better Auth.
    if (url.pathname === '/api/pilot/my-team' || url.pathname.startsWith('/api/pilot/my-team/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotMyTeam } = await import('./lamina-my-team.mjs');
      return handlePilotMyTeam(request, env, ctx, getPilotSession);
    }
    // Staging read-only published fixtures, using the Better Auth pilot session.
    if (url.pathname === '/api/pilot/fixtures' || url.pathname.startsWith('/api/pilot/fixtures/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotFixtures } = await import('./lamina-fixtures.mjs');
      return handlePilotFixtures(request, env, ctx, getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/fixture-editor/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handleFixtureWrite } = await import('./lamina-fixture-write.mjs');
      return handleFixtureWrite(request, env, ctx, getPilotSession);
    }
    if(url.pathname.startsWith('/api/pilot/pickem/')){const {getPilotSession}=await import('./lamina-auth.mjs');const {handlePickem}=await import('./lamina-pickem.mjs');return handlePickem(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/pilot/admin/historical-elo'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleHistoricalElo}=await import('./lamina-elo-history.mjs');return handleHistoricalElo(request,env,ctx,getPilotSession);}
    // Verified fixture-driven league ladder, available only to pilot sessions.
    if (url.pathname.startsWith('/api/pilot/finals/')) {
      const {getPilotSession}=await import('./lamina-auth.mjs');const {handleFinals}=await import('./lamina-finals.mjs');return handleFinals(request,env,ctx,getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/ladder/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotLadder } = await import('./lamina-ladder.mjs');
      return handlePilotLadder(request, env, ctx, getPilotSession);
    }
    // Configured league/season roster constraints and cap-free semantics.
    if (url.pathname.startsWith('/api/pilot/rules/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotLeagueRules } = await import('./lamina-rules.mjs');
      return handlePilotLeagueRules(request, env, ctx, getPilotSession);
    }
    // Feature-gated current-season MVP voting migration. No production write cutover.
    if(url.pathname==='/api/pilot/admin/recovery-inspection'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleRecoveryInspection}=await import('./lamina-recovery-inspection.mjs');return handleRecoveryInspection(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/pilot/admin/utility-backfill'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleUtilityBackfill}=await import('./lamina-utility-backfill.mjs');return handleUtilityBackfill(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/pilot/admin/replay-reconciliation'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleReplayReconciliation}=await import('./lamina-replay-reconciliation.mjs');return handleReplayReconciliation(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/pilot/admin/infrastructure'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleInfrastructure}=await import('./lamina-infrastructure.mjs');return handleInfrastructure(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/pilot/admin/parser-testing'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleParserTesting}=await import('./lamina-parser-testing.mjs');return handleParserTesting(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/pilot/admin/parsers'){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleParserAdmin}=await import('./lamina-parser-admin.mjs');return handleParserAdmin(request,env,ctx,getPilotSession);}
    if(url.pathname==='/api/discord/interactions'){const {handleDiscordInteraction}=await import('./lamina-discord-companion.mjs');return handleDiscordInteraction(request,env,ctx);}
    if(/^\/api\/pilot\/admin\/discord-companion\/[^/]+$/.test(url.pathname)){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleDiscordCompanion}=await import('./lamina-discord-companion.mjs');return handleDiscordCompanion(request,env,ctx,getPilotSession);}
    if(/^\/api\/pilot\/admin\/discord-mvp\/[^/]+$/.test(url.pathname)){const {getPilotSession}=await import('./lamina-auth.mjs');const {handleDiscordMvp}=await import('./lamina-discord-mvp.mjs');return handleDiscordMvp(request,env,ctx,getPilotSession);}
    if (url.pathname === '/api/pilot/admin/mvp-setup') {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handleMvpSetup } = await import('./lamina-mvp-setup.mjs');
      return handleMvpSetup(request, env, ctx, getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/mvp/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotMvp } = await import('./lamina-mvp.mjs');
      try{return await handlePilotMvp(request, env, ctx, getPilotSession);}catch(e){console.warn('[Lamina MVP route]',e?.message||'unknown');return new Response(JSON.stringify({error:'MVP service temporarily unavailable'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});}
    }
    if (url.pathname.startsWith('/api/pilot/admin/showdown-mapper/')) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleMapper}=await import('./lamina-showdown-mapper.mjs');
      return handleMapper(request,env,ctx,getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/replay-import/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handleReplayImport } = await import('./lamina-replay-import.mjs');
      return handleReplayImport(request, env, ctx, getPilotSession);
    }
    // Canonical replay facts read API, available only for authenticated pilot league members.
    if (url.pathname.startsWith('/api/pilot/replay-facts/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotReplayFacts } = await import('./lamina-replay-facts.mjs');
      return handlePilotReplayFacts(request, env, ctx, getPilotSession);
    }
    // Account-owned Match Prep notes in staging D1; never accept caller user IDs.
    if (url.pathname==='/api/pilot/battle-mechanics') {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleBattleMechanics}=await import('./lamina-battle-mechanics.mjs');return handleBattleMechanics(request,env,ctx,getPilotSession);
    }
    if (url.pathname==='/api/pilot/catalogue') {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleCatalogue}=await import('./lamina-catalogue.mjs');return handleCatalogue(request,env,ctx,getPilotSession);
    }
    // Compatibility for cached Social hub clients. Only the existing authenticated read handler is exposed.
    if (url.pathname.startsWith('/api/pilot/personal/preferences/') ||
        (request.method==='GET' && url.searchParams.get('view')==='social' && /^\/api\/pilot\/preferences\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(url.pathname))) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handlePreferences}=await import('./lamina-preferences.mjs');return handlePreferences(request,env,ctx,getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/personal/worksheet/')) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handleWorksheet}=await import('./lamina-worksheet.mjs');return handleWorksheet(request,env,ctx,getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/personal/prep-items/')) {
      const {getPilotSession}=await import('./lamina-auth.mjs');
      const {handlePrepItems}=await import('./lamina-prep-items.mjs');return handlePrepItems(request,env,ctx,getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/personal/notes/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotPersonal } = await import('./lamina-personal.mjs');
      return handlePilotPersonal(request, env, ctx, getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/roster-editor/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handleRosterWrite } = await import('./lamina-roster-write.mjs');
      return handleRosterWrite(request, env, ctx, getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/trade-history/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handleTradeHistory } = await import('./lamina-trade-history.mjs');
      return handleTradeHistory(request, env, ctx, getPilotSession);
    }
    if (url.pathname.startsWith('/api/pilot/admin/participation-repair/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handleParticipationRepair } = await import('./lamina-participation-repair.mjs');
      return handleParticipationRepair(request, env, ctx, getPilotSession);
    }
    // CP4.200 read-heavy staging migration. Exact league-scoped, GET-only APIs.
    if (url.pathname.startsWith('/api/pilot/read/')) {
      const { getPilotSession } = await import('./lamina-auth.mjs');
      const { handlePilotRead } = await import('./lamina-read.mjs');
      return handlePilotRead(request, env, ctx, getPilotSession);
    }
    if (request.method === 'GET' && url.searchParams.get('lamina_d1_preview') === '1') {
      const { shouldServeReadView, serveReadView } = await import('./lamina-read.mjs');
      if (shouldServeReadView(url, env)) return serveReadView(request, env);
    }
    // This runs only when Wrangler is configured to run Worker first for
    // /league.html. Normal visits continue to the unchanged Supabase asset.
    if (request.method === 'GET' && url.pathname === '/league.html' && url.searchParams.get('lamina_d1_preview') === '1') {
      const { shouldShowMyTeamPreview, serveMyTeamPreview } = await import('./lamina-my-team.mjs');
      if (shouldShowMyTeamPreview(url, env)) {
        return serveMyTeamPreview(request, env);
      }
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Endpoint not yet migrated', code: 'BACKEND_NOT_MIGRATED' }), {
        status: 501, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    }
    if (['/lamina-workspace','/lamina-workspace.html'].includes(url.pathname)) {
      if(request.method==='GET'||request.method==='HEAD'){try{const {getPilotSession}=await import('./lamina-auth.mjs');if(!await getPilotSession(request,env,ctx))return Response.redirect(new URL('/',url),302);}catch{return new Response('Account service temporarily unavailable',{status:503});}}
      const asset=await env.ASSETS.fetch(request);
      const headers=new Headers(asset.headers);
      headers.set('cache-control','no-store');
      headers.set('x-lamina-workspace-release',WORKSPACE_RELEASE);
      return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
    }
    return env.ASSETS.fetch(request);
  }
};

