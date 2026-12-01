# Battle Tower | Cloudflare migration plan (CP4.188 staging bridge)

**Source:** CP4.187a organised full-site archive, inspected 26 November 2026.  
**Status:** Stage 1 deployable staging package, **NOT a completed backend migration**.

## 1. Baseline audit

- 71 JavaScript files inspected; 48 contain the term Supabase.
- 216 `.from()` query-builder usages (call-site occurrences, not distinct endpoints).
- 70 `.rpc()` call sites calling Postgres functions.
- 46 `.auth.` call sites and 3 `.channel()` realtime call sites.
- 62 PostgreSQL migration scripts in `supabase/migrations/` (not equivalent to table count).
- Account sign-in, password recovery, league/season access, private draft tracker, rosters, season state, replays and MVP voting all require a server-side replacement.
- **Key constraint:** Postgres RLS policies, triggers and `SECURITY DEFINER` RPC functions do not execute in Cloudflare D1. Each must be explicitly ported into secure Worker endpoints and SQLite-compatible storage operations.

## 2. Target architecture

| Existing | Proposed Cloudflare architecture | Important migration work |
|---|---|---|
| GitHub Pages/static hosting | Workers Static Assets | Stage first; keep existing production domain untouched |
| Browser Supabase API + PostgreSQL functions | Workers REST endpoints | Reimplement validated mutations, preserve league and user permissions |
| Postgres tables | D1 SQLite | Design new schema, map UUIDs and JSONB, import data safely |
| Supabase Auth | Better Auth or equivalent hosted in Worker with D1 | Explicit account migration; password login + reset; ID mapping |
| Supabase Realtime | Durable Objects and/or polling | Live draft, roster notifications, versioned updates |
| File assets / object storage, if used | R2 | Audit usage and migrate with private access controls |
| Season scheduled workflows | Workers Cron / queue where needed | Monday effective-time semantics; trades remain shelved |

Cloudflare Workers Static Assets is appropriate for this multi-page static frontend. The D1 SQLite migration is **not** a SQL restore from PostgreSQL.

## 3. What this ZIP does now

- Contains a ready-to-configure Cloudflare Workers project with the **existing CP4.187a site files** under `public/`.
- Avoids uploading `supabase/`, tests, SQL repairs, changelogs or internal documentation as public static files.
- Adds `/api/health`, which reports that the Cloudflare Worker is active **without claiming the Supabase backend has been replaced**.
- Reserves `/api/*` for the future Cloudflare backend; unimplemented routes return HTTP 501.
- **Still uses Supabase** for actual sign-in, database data and live functionality. Do not delete or pause Supabase at this stage.
- Adds no mutations to league data and requires no new SQL migration.

## 4. Staging setup

1. Install current Node.js LTS (with npm), unzip this project, and from its root run `npm install`.
2. Authenticate with Cloudflare using `npx wrangler login`, then run `npm run dev` to preview locally.
3. Run `npm run deploy` for a **staging Worker**. This will deploy to your Cloudflare account; it does not switch your production domain automatically.
4. Visit `https://<your-staging-worker>.workers.dev/api/health` and confirm `backendCutoverComplete: false`.
5. In Supabase Auth URL settings, add the **exact staging reset-password redirect URL** as an approved redirect before testing reset-password flow. For example, your staging domain followed by `/reset-password.html`. Keep production redirects intact.
6. Test navigation, light/dark theme, page loading, account sign-in/out, password recovery, roster display, fixture page and MVP before routing real traffic.
7. **Do not** set the production domain to point at the staging Worker until the cutover checklist is complete.

## 5. Backend migration order

### Gate A: Backup and account mapping

- Take a full consistent PostgreSQL snapshot and separately export Auth users, including IDs, emails, roles, membership assignments and password-verification metadata via secured admin methods.
- Inventory all Postgres RLS policies/functions/triggers before designing D1 tables.
- Maintain a permanent `legacy_supabase_user_id → new_auth_user_id` mapping; do not invalidate foreign keys in rosters, MVP votes or historical replays.
- Decide whether password hashes are safely portable to the chosen auth stack; otherwise require verified password resets. **Never migrate by exporting plaintext passwords.**

### Gate B: Domain data and authorised APIs

Implement these Worker modules in order, each with authentication, role checks and tenant isolation:

1. User, league memberships, active franchise assignments, sit-outs and preferences.
2. Current season and read-only rosters, fixtures and stats/replays.
3. Manual fixture import/preview/publish and MVP ballots/tallies. Retain 3/2/1 validation.
4. Free Agency list management and export endpoints; draft board, ownership and atomic draft commands.
5. Match Prep shared analysis and private layouts/notes; history/replay import and archive.
6. Deferred trade operations only after an isolated design/test phase.

**Security invariant:** Never allow a client-supplied `league_id`, `season_id` or `user_id` to determine authorization by itself. Resolve the authenticated user on the server and check memberships, active participation, league roles and site-admin-only boundaries for each request.

### Gate C: Realtime and reliable writes

- Use Durable Objects or other coordinated WebSocket architecture for live draft state, not a naive global KV cache.
- Preserve draft pick order, no duplicate picks, atomic roster writes, MVP one-ballot-per-voter constraints and immutable audit history.
- D1 batch transactions can roll back on statement failures, but complex workflows still need explicitly designed concurrency control and idempotency.
- Show current published rosters consistently across Stats, Rosters, Match Prep and My Team.

### Gate D: Parity tests and cutover

- Run staging against imported, anonymised test data before attempting production import.
- Compare row counts, foreign keys, season identifiers, ownership, 3/2/1 MVP totals, fixture state, roster point totals and replay appearance counts between systems.
- Verify login, password recovery, admin and site-admin permission separation, private queues, absence of cross-league access, mobile UI and two user accounts simultaneously.
- Plan a short write freeze, final delta export/import and verification, then change the production domain after all parity checks pass.
- Keep a tested rollback path and a read-only backup of Supabase until reconciliation is complete.

## 6. Decisions that should be made before Gate B

- **Full Cloudflare backend?** If yes, D1 plus Worker-hosted auth is the direction. Keeping PostgreSQL under a different vendor via Hyperdrive can preserve much more existing SQL, but it is **not** Cloudflare-only data storage.
- **User login experience:** preserve email/password using an auth library with D1, or change login to passkeys/social auth? Recommend preserving existing logins where feasible with an explicit reset fallback.
- **Cloudflare region/cost plan:** size D1 and Worker usage for current season and replay volumes, validate per-database limits before migration.

## 7. Strictly excluded from stage 1

No account transfer, database transfer, SQL conversion, authentication cutover, domain migration, cron scheduling or realtime rewrite is performed by this bridge. All require separate implementation and validation before Supabase can be decommissioned.
