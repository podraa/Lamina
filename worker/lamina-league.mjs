import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina CP4.197: pilot-only authenticated, league-scoped, read-only overview.
 * Client-supplied league ID is a requested resource, never an authorization.
 * Every read is constrained by the server-verified user ID and membership.
 */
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
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadPilotLeague(db, userId, email, leagueId) {
  const linked = await db.prepare(`
    SELECT id FROM legacy_auth_users
    WHERE id = ? AND lower(email) = lower(?) LIMIT 1
  `).bind(userId, email).first();
  if (!linked) return { status: 409, body: { error: 'Legacy identity mapping mismatch' } };

  // Membership is the authorization gate. League admins don't bypass it,
  // and never get access to other coaches' private draft information.
  const membership = await db.prepare(`
    SELECT m.league_id AS leagueId, l.name AS leagueName,
           m.role AS role, m.status AS membershipStatus,
           m.member_type AS memberType
    FROM league_members AS m
    JOIN leagues AS l ON l.id = m.league_id
    WHERE m.user_id = ? AND m.league_id = ? AND m.status = 'active' AND l.status='active'
    LIMIT 1
  `).bind(userId, leagueId).first();
  if (!membership) return { status: 404, body: { error: 'League not available' } };

  // Active ownership only. Historical/vacated assignments are not current.
  const ownershipRows = await db.prepare(`
    SELECT a.franchise_id AS franchiseId, f.name AS franchiseName,
           a.assigned_at AS assignedAt
    FROM franchise_assignments AS a
    JOIN franchises AS f ON f.id = a.franchise_id AND f.league_id = a.league_id
    WHERE a.user_id = ? AND a.league_id = ? AND a.status = 'active'
    ORDER BY a.assigned_at DESC LIMIT 2
  `).bind(userId, leagueId).all();
  const owned = ownershipRows.results || [];
  if (owned.length > 1) {
    return { status: 409, body: { error: 'Multiple active franchise assignments require reconciliation' } };
  }

  // Season metadata and the caller's participation, NOT other members' data,
  // draft queues, the private season JSON, rosters, or unrestricted stats.
  const seasonsRows = await db.prepare(`
    SELECT s.id AS seasonId, s.name AS seasonName,
           s.season_key AS seasonKey, s.status AS seasonStatus,
           sm.status AS myParticipationStatus
    FROM league_seasons AS s
    LEFT JOIN league_season_memberships AS sm
      ON sm.league_id = s.league_id AND sm.season_id = s.id AND sm.user_id = ?
    WHERE s.league_id = ?
    ORDER BY CASE WHEN s.status = 'active' THEN 0 ELSE 1 END,
             s.updated_at DESC, s.id DESC LIMIT 30
  `).bind(userId, leagueId).all();

  return { status: 200, body: {
    league: membership,
    activeFranchise: owned[0] || null,
    seasons: seasonsRows.results || [],
    source: 'cloudflare-d1-staging',
    readOnly: true
  } };
}

export async function handlePilotLeague(request, env, ctx, getSession) {
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed' });
  if (env.AUTH_PILOT_ENABLED !== 'true') return json(404, { error: 'Not found' });
  if (!env.AUTH_DB || typeof env.AUTH_DB.prepare !== 'function' ||
      !env.AUTH_PILOT_EMAIL || typeof getSession !== 'function') {
    return json(503, { error: 'Pilot league service unavailable' });
  }
  const path = new URL(request.url).pathname;
  const parts = path.split('/');
  // Exact shape /api/pilot/leagues/<uuid>. No extra segments.
  const leagueId = parts.length === 5 && parts[1] === 'api' && parts[2] === 'pilot' &&
    parts[3] === 'leagues' ? parts[4] : '';
  if (!uuidPattern.test(leagueId)) return json(400, { error: 'Invalid league identifier' });
  let session;
  try { session = await getSession(request, env, ctx); }
  catch { return json(503, { error: 'Session verification unavailable' }); }
  const user = session?.user;
  if (!session?.session?.id || !user?.id || !user?.email) {
    return json(401, { error: 'Sign in to the pilot first' });
  }
  if (!(await authorizedPilotAccount(env,user))) {
    return json(403, { error: 'Outside pilot' });
  }
  try {
    const { status, body } = await loadPilotLeague(env.AUTH_DB, user.id, user.email, leagueId);
    return json(status, body);
  } catch {
    return json(503, { error: 'Pilot league data unavailable' });
  }
}
