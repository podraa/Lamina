# Lamina CP4.201 | GitHub staging MVP foundation

The source of truth is **podraa/Lamina@cloudflare-staging** (after the five CP4.200 centralisation merges). This is not a deployable ZIP or a request for manual patch application.

## Changes
- Adds authenticated \`GET /api/pilot/mvp/:leagueId\` exposing only published current-season matches, voting windows, each caller's own saved ballots and their eligible match-roster candidates.
- Adds feature-gated \`POST /api/pilot/mvp/:leagueId\`: \`operation=window\` commissioner opens/closes exact published games; \`operation=coach-ballot\` casts or edits one signed-in participant's 3/2/1 ballot while voting remains open.
- Rechecks league membership, current franchise ownership, season participation, published fixture and voting window in server-authorised D1 writes. No client-supplied voter ID is trusted.
- D1 SQL migration \`d1/003_mvp_audit.sql\` adds atomic metadata-only audit triggers for ballot changes and window controls. Never exposes selections in the event log.
- Existing Supabase MVP voting UI is untouched and remains live. The new D1 MVP endpoints do **not** silently redirect voting or introduce dual writes.

## Safety gates
\`LAMINA_WRITE_PILOT_ENABLED\` remains intentionally **absent** from Wrangler configuration. All POST requests receive 423 until a verified production cutover. An authenticated preview is available only to the nominated auth pilot account. Do not enable D1 writes against stale imported live-season data.

## Known next steps
- Assigned commissioner ballots (exactly one per match, eligible independent admin, configurable assignment limits) and release-controlled results/totals.
- Commissioner manual roster + Free Agency editor with transaction history and authoritative cross-page invalidation.
- Automated D1 migration application, two-account role testing, and source-vs-D1 parity before cutover.
