# Lamina CP4.197: protected league overview (Cloudflare staging)

**Baseline:** Your existing CP4.188 Cloudflare staging project, already patched through CP4.196. Preserve CP4.195b/195c and CP4.196. CP4.197 is a patch-only ZIP, not a full replacement site.

## What this adds

- `GET /api/pilot/leagues/:leagueId`, a read-only D1 overview requiring a valid Better Auth pilot session, an identity match to `legacy_auth_users`, and **active membership in the requested league**.
- Returns only the caller's league role/membership, their **active** franchise assignment (never historic/vacated assignments), and per-league season names/statuses plus **their own** season participation.
- A separate `/lamina-leagues.html` staging preview that first loads `/api/pilot/me`, lets you choose among your active memberships, then reads the selected league from the new endpoint.
- A link to the new preview from `auth-pilot.html`.
- New `tests/test-pilot-league.mjs` covering session enforcement, member scope, query binding, isolation, active ownership and route rules.

**Not included:** No changes to production, no database schema changes, no writes, no new accounts, no email sending, no Supabase removal, no draft queues, no league-admin bypass, no franchise transfer, no private roster/stats reads. Your current My Team and other site pages still use Supabase. This preview is the bridge toward migrating those pages safely.

## Files to copy into your existing CP4.188 folder

- `worker/index.mjs` -> replace existing version after backing it up
- `worker/lamina-league.mjs` -> new file
- `public/auth-pilot.html` -> replace existing version (adds only a preview link)
- `public/lamina-leagues.html` -> new page
- `public/js/pages/lamina-leagues.js` -> new file
- `tests/test-pilot-league.mjs` -> new test

**Do not** replace `wrangler.jsonc`, the `AUTH_DB` binding, `worker/lamina-auth.mjs`, any secrets, or anything in D1. Make sure the `worker/lamina-profile.mjs` and other CP4.196 files remain installed.

## Commands (run separately, from the existing staging folder)

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs tests/test-auth-email-config.mjs tests/test-pilot-profile.mjs tests/test-pilot-league.mjs
```

If all tests pass:

```bat
npx wrangler deploy --dry-run
```

Then, for **staging only**:

```bat
npm run deploy
```

## Live acceptance tests

1. Visit your staging `/api/health`. `release` should be `CP4.197`, `backendCutoverComplete` must remain `false`.
2. Sign in with your previously tested pilot account on `/auth-pilot.html`.
3. Open `https://battle-tower-staging.poorvanshshukla9.workers.dev/lamina-leagues.html` in the same browser. It should offer the four active league memberships you previously confirmed. Select SBL, which should report **Nefarious Necrozmas as the active franchise** (not the vacated ones). Season entries depend on the staging data; don't assume specific counts.
4. Change between the other leagues. If you lack a franchise in one, "No active franchise assignment" is correct.
5. Sign out on `/auth-pilot.html` and refresh `/lamina-leagues.html`. It must not show your league data. Direct requests to `/api/pilot/leagues/<league-id>` must return `401` while signed out.
6. If you're signed in but request a league you don't actively belong to, the API must return `404` rather than disclosing its data.
7. Avoid sharing session cookies or authorization headers in screenshots or logs.

On unexpected errors, stop and report only the visible error text and HTTP status. Leave Supabase running: it's still the site's production auth/data source and rollback path.

## Security design

- League IDs from the URL are **not** trusted authorization. Server-verified Better Auth user ID plus active `league_members` record are required for each requested league.
- Legacy identity is checked again before any domain-data read.
- A `GET` can't mutate. Data responses set `private, no-store`, `Vary: Cookie` and `nosniff`.
- All SQL parameters are bound. No raw `league_seasons.data`, rosters, draft plans, private queues, other coaches' memberships, or other users' histories are exposed.
- Two simultaneous active franchise assignments for the caller in the same league fail closed with HTTP 409, rather than arbitrarily choosing one.

## After it passes

The next patch can move selected My Team read-only data (starting with season roster/summary projections) to the Cloudflare Worker behind a staging-only switch, while retaining the current Supabase implementation for comparison and rollback. Protected writes and the remaining 41 users come later.
