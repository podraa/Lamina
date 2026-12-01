# Lamina CP4.198: My Team staging read-only integration

**Patch type:** Copy changed files into the existing `BATTLE-TOWER-CP4.188-CLOUDFLARE-STAGING-BRIDGE` folder, already patched through CP4.197. This is **not** a full website ZIP. Do not extract over production.

**Status:** Local tests passed (26 of 26). Cloudflare staging has **not** been deployed or tested by the patch author. No D1 schema changes, account changes, invitations, data mutations, or production cutover.

## What it does

- Adds `GET /api/pilot/my-team/:leagueId`, requiring the validated Better Auth pilot session, exact pilot email, existing legacy user identity, active membership of the requested league and unambiguous active franchise assignment.
- Uses the same league-level authorization gate as CP4.197. The requested `leagueId` is never accepted as proof of membership.
- Reads only the newest **active** `league_seasons` row for that league, and returns a minimal owner-only roster projection from `data.settings.rosters[activeFranchise.franchiseName]`, if available.
- Returns only Pokémon **name and points**, current franchise name, current season status, your own participation, and your membership. Never returns raw season JSON, other teams' rosters, private queues, other member details, or writes.
- When the pilot member has `sitting_out` participation, retains the franchise reservation in the display but deliberately hides the current-season roster. This mirrors the existing My Team spectator logic and is relevant to the staging SBL Season 16 data you shared.
- Adds a staging-only **switch on the existing `league.html` URL**: `?league=<league-id>&lamina_d1_preview=1`. The Worker serves a separate read-only rendering for this request. An ordinary `/league.html?league=<league-id>` visit still serves the unchanged Supabase-powered site.
- Requires both `AUTH_PILOT_ENABLED=true` and the exact HTTPS `AUTH_BASE_URL`, and only enables the HTML switch at the `battle-tower-staging.*.workers.dev` host. There is no general switch for arbitrary hosts.
- A tiny local script adds `/league.html` to Wrangler's `assets.run_worker_first` list **without overwriting the D1 binding, compatibility flags, or other existing settings**. It can be run again safely.

## Before copying

Back up `worker/index.mjs`, `tests/test-pilot-league.mjs`, and `wrangler.jsonc` from your working staging project. Keep a backup of the entire project if practical.

## Patch files to copy

| File inside ZIP | Destination in your existing project | Action |
|---|---|---|
| `worker/index.mjs` | `worker/index.mjs` | Replace |
| `worker/lamina-my-team.mjs` | `worker/lamina-my-team.mjs` | Add |
| `public/lamina-my-team-preview.html` | `public/lamina-my-team-preview.html` | Add |
| `public/js/pages/lamina-my-team-preview.js` | `public/js/pages/lamina-my-team-preview.js` | Add |
| `public/css/pages/lamina-my-team-preview.css` | `public/css/pages/lamina-my-team-preview.css` | Add |
| `tools/enable-my-team-preview.mjs` | `tools/enable-my-team-preview.mjs` | Add |
| `tests/test-pilot-my-team.mjs` | `tests/test-pilot-my-team.mjs` | Add |
| `tests/test-pilot-league.mjs` | `tests/test-pilot-league.mjs` | Replace (release assertion only) |

Do not replace `worker/lamina-auth.mjs`, `worker/lamina-league.mjs`, `worker/lamina-profile.mjs`, `wrangler.jsonc`, `package.json`, or any secrets. Do not create new D1 tables or reset accounts.

## Run these commands individually (Windows Command Prompt)

Open Command Prompt in the existing CP4.188 staging project folder, **not** the extracted patch directory.

**1. Enable the staging-only preview routing:**

```bat
node tools/enable-my-team-preview.mjs
```

Expected: `Updated Wrangler run_worker_first: added /league.html. Other settings preserved.` Or, if already run, `Wrangler already handles /league.html first. No changes needed.`

This local command changes only `assets.run_worker_first` in your existing `wrangler.jsonc` and preserves `AUTH_DB` and the database ID. Do **not** replace your Wrangler file with a ZIP copy; no Wrangler file is supplied by this patch.

**2. Run the whole pilot suite:**

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs tests/test-auth-email-config.mjs tests/test-pilot-profile.mjs tests/test-pilot-league.mjs tests/test-pilot-my-team.mjs
```

Expected: **26 passed, 0 failed** (if your existing CP4.197 test suite matches the files shipped in previous patches). Stop if any test fails.

**3. Check the Worker build:**

```bat
npx wrangler deploy --dry-run
```

Expect `AUTH_DB (battle-tower-migration-test)` and `ASSETS`. This does not deploy. If either is missing, stop and inspect your existing `wrangler.jsonc` rather than deploying.

**4. Deploy only the staging Worker:**

```bat
npm run deploy
```

Expect deployment to `battle-tower-staging`. Do not change Cloudflare custom routes, production DNS, Supabase, or production authentication.

## Live acceptance checklist

1. Open `https://battle-tower-staging.poorvanshshukla9.workers.dev/api/health`. It should show `release: "CP4.198"` and `backendCutoverComplete: false`.
2. Sign in using your new Lamina password at `/auth-pilot.html` in the same browser.
3. Open the staging My Team preview, using the existing My Team route:

   `https://battle-tower-staging.poorvanshshukla9.workers.dev/league.html?league=4c8706ad-7046-4b6e-8261-b51101766e42&lamina_d1_preview=1`

   The page should say **Lamina / D1 staging preview**, list SBL, show the active Nefarious Necrozmas franchise, and show Season 16's `sitting_out` status. For that season, **a roster is intentionally not shown**. The view is not a complete replacement for the current My Team page.
4. Switch to your other three leagues from the selector. Leagues without an active franchise must say so; they must never show SBL's roster or franchise.
5. Sign out using `/auth-pilot.html`, return to preview, and reload. It must not display private information. A direct request to `/api/pilot/my-team/4c8706ad-7046-4b6e-8261-b51101766e42` must return HTTP **401** while signed out.
6. Open the **ordinary** URL without the switch: `/league.html?league=4c8706ad-7046-4b6e-8261-b51101766e42`. It must still display the original Supabase My Team page (which may require the old Supabase login).
7. If you see HTTP **404**, **503**, a mismatched franchise, or a legacy page when the preview switch is present, stop and send only the error and status code. Do not rerun migrations.

## Limits and security notes

- This is an explicit staging preview of selected My Team reads, not a site-wide backend cutover or a complete My Team feature replacement. The main My Team script and all its writes still use Supabase in ordinary mode.
- A season with no active franchise or no configured roster returns an explicit status. Team names must match the authoritative franchise name exactly; the code does not guess or show a different team's data.
- Every data response uses `private, no-store` and `Vary: Cookie`. The HTML preview includes no private data and is no-index. Client rendering uses `textContent`, never `innerHTML`.
- All queries use bound parameters and the validated session identity; there is no commissioner/site-admin shortcut to cross-league data.
- Password tokens, cookies, private SQL and API keys must never be posted in chat or logs.

## Backout

Restore the previous `worker/index.mjs` (CP4.197 version), `tests/test-pilot-league.mjs` if desired, and original `wrangler.jsonc` from your backup. Deploy only to staging again. The added files can remain unused. No database rollback is required.

## Next step after acceptance

Extend from the My Team read-only projection to a small set of shared **league-scoped read-only Worker APIs** (current-season roster, fixtures and user preferences), then progressively migrate the main page components in staging. Keep Supabase available for production and rollback until parity/security tests pass. Do not roll out password invitations to the other 41 users yet.
