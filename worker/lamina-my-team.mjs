/**
 * Lamina CP4.198: first My Team projection from D1.
 * Scope: signed-in pilot user, active membership, active franchise, chosen league's
 * current season only. No raw season JSON, private queues, or writes leave Worker.
 */
import { loadPilotLeague } from './lamina-league.mjs';

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'private, no-store',
    'vary': 'Cookie',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  }
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function normalizeRoster(data, franchiseName) {
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid season data');
  }
  const rosters = data.settings?.rosters;
  if (!rosters || typeof rosters !== 'object' || Array.isArray(rosters)) {
    return { rosterStatus: 'unavailable', roster: [], rosterPoints: 0 };
  }
  // Do not search by approximate team name: this is ownership-sensitive.
  if (!own(rosters, franchiseName)) {
    return { rosterStatus: 'not_found_for_franchise', roster: [], rosterPoints: 0 };
  }
  const source = rosters[franchiseName];
  if (!Array.isArray(source) || source.length > 60) {
    throw new Error('Invalid roster projection');
  }
  const roster = source.map(mon => {
    const name = (typeof mon === 'string' ? mon : mon?.name);
    if (typeof name !== 'string' || name.trim().length === 0 || name.length > 120) {
      throw new Error('Invalid roster entry');
    }
    const rawPoints = typeof mon === 'string' ? null : mon?.points;
    const number = rawPoints === '' || rawPoints == null ? null : Number(rawPoints);
    const points = number !== null && Number.isFinite(number) && number >= 0 && number <= 999 ? number : null;
    return { name: name.trim(), points };
  });
  return {
    rosterStatus: roster.length ? 'available' : 'empty',
    roster,
    rosterPoints: roster.reduce((sum, mon) => sum + (mon.points ?? 0), 0)
  };
}

// Exported for explicit fake-D1 security and projection tests.
export async function loadPilotMyTeam(db, userId, email, leagueId) {
  // Reuse CP4.197's entire membership + legacy identity + active assignment gate.
  const overview = await loadPilotLeague(db, userId, email, leagueId);
  if (overview.status !== 200) return overview;
  const { league, activeFranchise } = overview.body;
  const rows = await db.prepare(`
    SELECT s.id AS seasonId, s.name AS seasonName, s.status AS seasonStatus,
           s.data AS seasonData, sm.status AS myParticipationStatus
    FROM league_seasons AS s
    LEFT JOIN league_season_memberships AS sm
      ON sm.league_id = s.league_id AND sm.season_id = s.id AND sm.user_id = ?
    WHERE s.league_id = ? AND s.status = 'active'
    ORDER BY s.created_at DESC, s.id DESC LIMIT 1
  `).bind(userId, leagueId).first();

  const season = rows ? {
    id: rows.seasonId,
    name: rows.seasonName,
    status: rows.seasonStatus,
    myParticipationStatus: rows.myParticipationStatus ?? 'not_recorded'
  } : null;
  let projected = { rosterStatus:'no_active_season', roster:[], rosterPoints:0 };
  if (rows) {
    if (!activeFranchise) projected.rosterStatus = 'no_active_franchise';
    else if (rows.myParticipationStatus === 'sitting_out') projected.rosterStatus = 'sitting_out';
    else projected = normalizeRoster(rows.seasonData, activeFranchise.franchiseName);
  }
  return { status: 200, body: {
    league: { leagueId: league.leagueId, leagueName: league.leagueName,
      role: league.role, membershipStatus: league.membershipStatus,
      memberType: league.memberType },
    activeFranchise: activeFranchise ? {
      franchiseId: activeFranchise.franchiseId,
      franchiseName: activeFranchise.franchiseName
    } : null,
    season,
    ...projected,
    source: 'cloudflare-d1-staging',
    readOnly: true
  } };
}

export async function handlePilotMyTeam(request, env, ctx, getSession) {
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed' });
  if (env.AUTH_PILOT_ENABLED !== 'true') return json(404, { error: 'Not found' });
  if (!env.AUTH_DB || typeof env.AUTH_DB.prepare !== 'function' ||
      !env.AUTH_PILOT_EMAIL || typeof getSession !== 'function') {
    return json(503, { error: 'My Team preview unavailable' });
  }
  const parts = new URL(request.url).pathname.split('/');
  const leagueId = parts.length === 5 && parts[1] === 'api' && parts[2] === 'pilot' &&
    parts[3] === 'my-team' ? parts[4] : '';
  if (!uuid.test(leagueId)) return json(400, { error: 'Invalid league identifier' });
  let session;
  try { session = await getSession(request, env, ctx); }
  catch { return json(503, { error: 'Session verification unavailable' }); }
  const user = session?.user;
  if (!session?.session?.id || !user?.id || !user?.email) {
    return json(401, { error: 'Sign in to the pilot first' });
  }
  if (user.email.trim().toLowerCase() !== env.AUTH_PILOT_EMAIL.trim().toLowerCase()) {
    return json(403, { error: 'Outside pilot' });
  }
  try {
    const {status,body} = await loadPilotMyTeam(env.AUTH_DB, user.id, user.email, leagueId);
    return json(status,body);
  } catch (error) {
    console.warn('[Lamina My Team] projection unavailable:', error?.message || 'unknown');
    return json(503, {error: 'Season roster projection unavailable'});
  }
}

/** Only the staging host with a deliberately requested switch gets preview HTML. */
export function shouldShowMyTeamPreview(url, env) {
  if (url.pathname !== '/league.html' || url.searchParams.get('lamina_d1_preview') !== '1') return false;
  if (env.AUTH_PILOT_ENABLED !== 'true' || !env.AUTH_BASE_URL) return false;
  try {
    const base = new URL(env.AUTH_BASE_URL);
    return base.protocol === 'https:' && url.origin === base.origin &&
      url.hostname.startsWith('battle-tower-staging.') && url.hostname.endsWith('.workers.dev');
  } catch { return false; }
}

export async function serveMyTeamPreview(request, env) {
  const requested = new URL('/lamina-my-team-preview.html', request.url);
  const asset = await env.ASSETS.fetch(new Request(requested, {method:'GET'}));
  const headers = new Headers(asset.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  return new Response(asset.body, {status:asset.status, headers});
}
