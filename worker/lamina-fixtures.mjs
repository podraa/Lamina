import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * CP4.199: read-only published fixture schedule, scoped to one authorised league.
 * Never return raw league_seasons.data or unpublished import/preview documents.
 */
import { loadPilotLeague } from './lamina-league.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const response = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'private, no-store',
    'vary': 'Cookie',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  }
});

export function projectPublishedFixtures(snapshot) {
  const data = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid season snapshot');
  const rounds = data?.settings?.fixture?.rounds;
  if (rounds === undefined || rounds === null || (Array.isArray(rounds) && rounds.length === 0)) {
    return { fixtureStatus: 'not_published', rounds: [], matchCount: 0 };
  }
  if (!Array.isArray(rounds) || rounds.length > 80) throw new Error('Invalid published rounds');
  let total = 0;
  const projected = rounds.map(round => {
    if (!round || typeof round !== 'object' || Array.isArray(round)) throw new Error('Malformed round');
    const week = typeof round.week === 'number' ? String(round.week) : round.week;
    if (typeof week !== 'string' || week.length > 80 || !week.trim()) throw new Error('Invalid week');
    if (!Array.isArray(round.matches) || round.matches.length > 80) throw new Error('Malformed matches');
    const matches = round.matches.map(match => {
      if (!match || typeof match !== 'object' || Array.isArray(match)) throw new Error('Malformed match');
      const { home, away } = match;
      if (typeof home !== 'string' || !home.trim() || home.length > 160 ||
          typeof away !== 'string' || !away.trim() || away.length > 160) {
        throw new Error('Invalid match teams');
      }
      return { home: home.trim(), away: away.trim() };
    });
    total += matches.length;
    if (total > 2000) throw new Error('Too many published matches');
    return { week: week.trim(), matches };
  });
  return { fixtureStatus: 'published', rounds: projected, matchCount: total };
}

export async function loadPilotFixtures(db, userId, email, leagueId) {
  // Reuse CP4.197 membership, identity and active-assignment reconciliation.
  const overview = await loadPilotLeague(db, userId, email, leagueId);
  if (overview.status !== 200) return overview;
  const season = await db.prepare(`
    SELECT s.id AS seasonId, s.name AS seasonName, s.status AS seasonStatus,
           s.data AS seasonData
    FROM league_seasons AS s
    WHERE s.league_id = ? AND s.status = 'active'
    ORDER BY s.created_at DESC, s.id DESC LIMIT 1
  `).bind(leagueId).first();
  const projected = season ? projectPublishedFixtures(season.seasonData) :
    {fixtureStatus:'no_active_season',rounds:[],matchCount:0};
  return {status:200,body:{
    league:{leagueId:overview.body.league.leagueId,leagueName:overview.body.league.leagueName},
    season:season ? {id:season.seasonId,name:season.seasonName,status:season.seasonStatus} : null,
    ...projected,
    readOnly:true,
    source:'cloudflare-d1-staging'
  }};
}

export async function handlePilotFixtures(request, env, ctx, getSession) {
  if (request.method !== 'GET') return response(405,{error:'Method not allowed'});
  if (env.AUTH_PILOT_ENABLED !== 'true') return response(404,{error:'Not found'});
  if (!env.AUTH_DB || typeof env.AUTH_DB.prepare !== 'function' || !env.AUTH_PILOT_EMAIL || typeof getSession !== 'function') {
    return response(503,{error:'Fixture preview unavailable'});
  }
  const parts = new URL(request.url).pathname.split('/');
  const leagueId = parts.length === 5 && parts[1] === 'api' && parts[2] === 'pilot' && parts[3] === 'fixtures' ? parts[4] : '';
  if (!UUID.test(leagueId)) return response(400,{error:'Invalid league identifier'});
  let session;
  try { session = await getSession(request,env,ctx); }
  catch { return response(503,{error:'Session verification unavailable'}); }
  if (!session?.session?.id || !session?.user?.id || !session?.user?.email) {
    return response(401,{error:'Sign in to the pilot first'});
  }
  if (!(await authorizedPilotAccount(env,session.user))) {
    return response(403,{error:'Outside pilot'});
  }
  try {
    const {status,body} = await loadPilotFixtures(env.AUTH_DB,session.user.id,session.user.email,leagueId);
    return response(status,body);
  } catch (e) {
    console.warn('[Lamina fixtures] Published fixture projection unavailable:',e?.message || 'unknown');
    return response(503,{error:'Published fixtures unavailable'});
  }
}
