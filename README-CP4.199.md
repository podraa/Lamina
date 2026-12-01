# Lamina CP4.199: Read-only published fixtures from Cloudflare D1

**Patch only.** Apply to your existing **CP4.188 Cloudflare staging folder after CP4.198**. Do not apply to GitHub Pages or production. No database migrations, secret changes, password invitations, Supabase cutover or writes.

## Scope

- Adds `GET /api/pilot/fixtures/:leagueId`: requires a genuine Better Auth pilot session, an exact pilot email, the original user identity mapping, and **active membership in the requested league**. Role alone grants no access.
- Reads the newest active league season from D1 and exposes **only published** `settings.fixture.rounds`, whitelisting `week`, `home`, and `away` fields. It does not return the whole season JSON, draft/planning fields, roster snapshots, notes, private queues, or unpublished fixture drafts.
- Does not fabricate data: leagues with no active season or no published fixture are explicitly labelled.
- Adds `/lamina-fixtures.html`, a read-only fixture preview with a selector of the signed-in pilot's active leagues. The My Team D1 preview gets a link to this new page.
- The standard `season.html` and ordinary `league.html` **still use Supabase** and remain untouched. A preview isn't a production feature migration.
- Requests made after signing out return **401**. Requests to another league where the caller is not an active member return **404**, and cannot read its season document.

## Files to copy

Make a backup of the existing staging project first. Extract this ZIP separately and copy the files to the same relative paths in your existing CP4.188 project:

| File | Action |
|---|---|
| `worker/index.mjs` | Replace (includes all previous pilot routes, health release CP4.199) |
| `worker/lamina-fixtures.mjs` | Add |
| `public/lamina-fixtures.html` | Add |
| `public/js/pages/lamina-fixtures-preview.js` | Add |
| `public/css/pages/lamina-fixtures-preview.css` | Add |
| `public/lamina-my-team-preview.html` | Replace to add Fixtures preview link |
| `public/js/pages/lamina-my-team-preview.js` | Replace to link selected league |
| `tests/test-pilot-fixtures.mjs` | Add |
| `tests/test-pilot-league.mjs` | Replace (updates health release assertion only) |
| `tests/test-pilot-my-team.mjs` | Replace (updates health release assertion only) |

**Do not** replace `worker/lamina-auth.mjs`, `worker/lamina-league.mjs`, `worker/lamina-my-team.mjs`, `worker/lamina-profile.mjs`, `wrangler.jsonc`, `package.json`, or Cloudflare secrets. No D1 command is needed.

## Local verification (Windows Command Prompt)

From the project root, run each command **separately**:

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs tests/test-auth-email-config.mjs tests/test-pilot-profile.mjs tests/test-pilot-league.mjs tests/test-pilot-my-team.mjs tests/test-pilot-fixtures.mjs
```

Expected with these patch baselines: **36 tests passed, 0 failed**. Stop if anything fails.

```bat
npx wrangler deploy --dry-run
```

Ensure the output still lists `AUTH_DB (battle-tower-migration-test)` and `ASSETS` and the staging Worker name `battle-tower-staging`.

```bat
npm run deploy
```

Only deploy to the staging Worker. No DNS or production changes.

## Live acceptance tests

1. Check `/api/health`: `release` should be `CP4.199`; `backendCutoverComplete` remains `false`.
2. Sign into `/auth-pilot.html` using your staging password.
3. Open:
   `https://battle-tower-staging.poorvanshshukla9.workers.dev/lamina-fixtures.html?league=4c8706ad-7046-4b6e-8261-b51101766e42`
4. Confirm SBL shows its current season, and either published matchups or a clear **No fixtures published** message. An empty fixture is a legitimate D1 result, not automatically a failure.
5. Switch between all four leagues and make sure the season and fixtures change with the league (no SBL content is accidentally reused).
6. From My Team D1 preview, select a league, click `Fixtures (D1 preview)`, and verify the same league is selected.
7. Sign out in `/auth-pilot.html`, refresh `/lamina-fixtures.html`, and verify protected data disappears. Direct API access while signed out must return HTTP **401**.
8. The original `/season.html?league=...` must remain unchanged and Supabase-backed.

**Security:** No resets, keys, session cookies, or secret logs should be posted to chat. This patch is read-only and never sends invitations. If the API responds `503`, stop rather than adjusting the database or hiding errors.

## How to undo

Restore the previous `worker/index.mjs`, the My Team preview HTML/JS, and the two updated test files from your project backup. Re-deploy staging. The newly added fixture files may remain unused. No database rollback is necessary.

## Next after acceptance

Validate published fixture parity against Supabase. Then migrate selected user preferences and remaining My Team read-only components on staging, before any protected writes or site-wide cutover. The authentication pilot is still only enabled for one account.
