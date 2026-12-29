import {authorizedPilotAccount} from './lamina-account-access.mjs';
/**
 * Lamina CP4.196: one-account, server-authenticated, read-only identity check.
 * No unauthenticated member lists, writes, lookup parameters or admin powers.
 */
const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, private',
    'vary': 'Cookie',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  }
});

// Exported separately to allow tests with a fake D1 without credentials.
export async function loadPilotProfile(db, userId, email) {
  const source = await db.prepare(`
    SELECT id FROM legacy_auth_users
    WHERE id = ? AND lower(email) = lower(?) LIMIT 1
  `).bind(userId, email).first();
  if (!source) return null;

  // Leagues are constrained by the authenticated user ID at the SQL level.
  const members = await db.prepare(`
    SELECT m.league_id AS leagueId, l.name AS leagueName,
           m.role AS role, m.status AS membershipStatus,
           m.member_type AS memberType
    FROM league_members AS m
    JOIN leagues AS l ON l.id = m.league_id
    WHERE m.user_id = ? AND l.status='active'
    ORDER BY l.name COLLATE NOCASE, m.league_id
  `).bind(userId).all();

  // Include historic assignments explicitly; do not conflate with active ones.
  const assignments = await db.prepare(`
    SELECT a.league_id AS leagueId,
           a.franchise_id AS franchiseId, f.name AS franchiseName,
           a.status AS assignmentStatus,
           a.assigned_at AS assignedAt, a.vacated_at AS vacatedAt
    FROM franchise_assignments AS a
    JOIN franchises AS f ON f.id = a.franchise_id AND f.league_id = a.league_id
    JOIN leagues l ON l.id=a.league_id AND l.status='active'
    WHERE a.user_id = ?
    ORDER BY a.assigned_at DESC
  `).bind(userId).all();
  return {
    identityMatchesLegacy: true,
    accountId: userId,
    memberships: members.results || [],
    franchiseAssignments: assignments.results || []
  };
}

export async function handlePilotProfile(request, env, ctx, getSession) {
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed' });
  if (env.AUTH_PILOT_ENABLED !== 'true') return json(404, { error: 'Not found' });
  if (!env.AUTH_DB || typeof env.AUTH_DB.prepare !== 'function' ||
      !env.AUTH_PILOT_EMAIL || typeof getSession !== 'function') {
    return json(503, { error: 'Pilot identity check unavailable' });
  }
  let session;
  try {
    session = await getSession(request, env, ctx);
  } catch {
    return json(503, { error: 'Session verification unavailable' });
  }
  const user = session?.user;
  if (!session?.session?.id || !user?.id || !user?.email) {
    return json(401, { error: 'Sign in to the pilot first' });
  }
  if (!(await authorizedPilotAccount(env,user))) {
    return json(403, { error: 'Outside pilot' });
  }
  try {
    const profile = await loadPilotProfile(env.AUTH_DB, user.id, user.email);
    if (!profile) return json(409, { error: 'Legacy identity mapping mismatch' });
    return json(200, profile);
  } catch {
    // Do not send SQL or auth internals to the browser.
    return json(503, { error: 'Pilot identity data unavailable' });
  }
}
