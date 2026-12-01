# Lamina CP4.200: consolidated read-only migration batch

**Base:** deployed CP4.199 staging project (containing CP4.195c auth fixes and CP4.196–CP4.198).  
**Scope:** one-user authenticated Cloudflare D1 pilot only. **Production is unchanged.**  
**Format:** patch-only ZIP with changed files; no database migration, no changes to authentication secrets, no overwrites of `wrangler.jsonc`.

## Included features

A single batch migrates protected **read-only** views for five areas:

| Area | Cloudflare functionality added | Deliberately not ported yet |
|---|---|---|
| Rosters | Published current-season rosters for **participating** franchises, rostered Pokémon and known point values | Player owner profiles, signatures, sprites and detailed Pokémon profile overlay |
| Free Agency | Current published pool, numeric point costs, available/taken owner labels from published rosters, name, availability, Mega and point filtering | Advanced stat/move/ability filters, acquisition execution and draft queue mutations |
| Season | Existing validated published rounds and matchups | Full standings, result adjudication, publishing/admin editing |
| Stats | Basic published roster, pick and Free Agency pool totals | Replay-derived K/D, usage, damage, MVP and team statistics |
| Replays | Dedupe-safe, season-scoped replay **metadata** listing | Replay parsing, playback detail, historical seasons and data-derived performance analysis |

The views use one shared interface on the **existing URLs** when `lamina_d1_preview=1` is present. The ordinary pages without this switch remain the original Supabase website. The site does not migrate its write operations in this patch. The new data may be stale compared with live Supabase until the final synchronisation.

### Important integrity boundaries

- Pilot session plus original-identity match and active league membership checked server-side before each league read.
- League ID supplied in the URL is a resource request, never an authorization decision.
- All endpoints require GET and only emit approved fields. No raw `league_seasons.data`, raw `replay_data`, draft queues, admin notes, or email/token values are returned.
- Free Agency marks a Pokémon as **unknown**, not available, when roster ownership is not published. Names use conservative form-aware normalization. Published snapshots can still be outdated or contain unresolvable names. Do **not** treat staging as authoritative for transactions.
- The Rosters directory hides sitting-out and unassigned franchises, while Free Agency continues to recognise Pokémon on the canonical published rosters rather than silently releasing them.
- Read-only views are staging opt-in only and never run for other hostnames.
- The existing pilot is restricted to a single email; **not** a production multi-user login cutover.

## Install to your existing CP4.188 folder containing CP4.199

1. Back up your existing staging project folder.
2. Extract this ZIP separately, then merge the `worker`, `public`, `tools` and `tests` folders into the **matching** folders of your existing project. Replace only paths included in this ZIP. Do not overwrite any other files.
3. **Do not copy a new `wrangler.jsonc`**. This patch does not contain one. Keep all your current D1 bindings, compatibility flags and stored Worker secrets.
4. Open Command Prompt in the existing project folder and run, **one line at a time**:

```bat
node tools/enable-read-batch.mjs
```

This idempotently adds Worker-first routes for `/rosters.html`, `/free-agency.html`, `/season.html`, `/stats.html` and `/replays.html`. It preserves existing routes such as `/league.html`, `/api` and `/api/*`, and keeps other Wrangler settings intact.

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs tests/test-auth-email-config.mjs tests/test-pilot-profile.mjs tests/test-pilot-league.mjs tests/test-pilot-my-team.mjs tests/test-pilot-fixtures.mjs tests/test-read-batch.mjs
```

Expected **46 tests passed, 0 failed**, if the previous CP4.199 baseline and all previous tests are installed. `test-read-batch.mjs` uses Node's built-in SQLite test module (Node 22.5+); if your Node is older, upgrade Node before running the new test. Some Node builds may print an experimental module warning; this is not a test failure.

```bat
npx wrangler deploy --dry-run
```

Check that `AUTH_DB`, `ASSETS`, and all existing Worker bindings still appear. The dry run must not deploy. Only if that passes:

```bat
npm run deploy
```

**Do not modify Supabase, import another database dump, or invite the other 41 accounts.**

## One-click browser acceptance

1. Sign into `/auth-pilot.html` on the Cloudflare staging hostname.
2. Open the **Rosters** preview (exact URL below). It now links to all five migrated sections and My Team through the shared navigation.
3. Use **Check all 5 reads**. Expected: `5/5 read endpoints passed` for your league (some sections may correctly contain no current-season data).
4. Open Free Agency and confirm search, costs, availability filtering, point range and Hide Megas. Compare key ownership and points to the actual Supabase site before treating the data as authoritative.
5. Check that sitting-out coaches' rosters are not displayed. Inspect published fixture weeks. Stats intentionally shows only overview numbers and Replay currently shows metadata only.
6. Switch to another authorised league. Check that different league data appears, not SBL data.
7. Sign out through the pilot login page, reload the Rosters preview, and verify that private league data is not visible.
8. Open `/rosters.html?league=...` **without** the preview switch and verify the original Supabase site still loads.

Entry URL:

`https://battle-tower-staging.poorvanshshukla9.workers.dev/rosters.html?league=4c8706ad-7046-4b6e-8261-b51101766e42&lamina_d1_preview=1`

The same `league` query parameter works with `/free-agency.html`, `/season.html`, `/stats.html`, `/replays.html`, always with `&lamina_d1_preview=1`.

## Rollback

The patch has **no schema writes**. Rollback is to redeploy the backed-up CP4.199 Worker and assets plus the previous `wrangler.jsonc` (which had the previous Worker-first route list), leaving D1 and secrets unchanged. Do not roll back by deleting users or database records.

## Next batch: write minimisation

Prioritise essential MVP voting and user personalisation, then commissioner-only roster updates and manually confirmed trade history. Defer real-time draft infrastructure until the next draft cycle. Full Stats and replay-derived analysis require an explicit parser parity pass; this CP4.200 does not claim that work is finished.
