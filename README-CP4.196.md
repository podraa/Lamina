# Lamina CP4.196 - read-only authenticated profile verification

This patch proves an authenticated Lamina pilot session can read its **own** league memberships and franchise assignments from D1. It does not switch the existing Supabase-backed website login, import any additional users, alter the schema, or grant any admin privileges.

## Baseline

Apply to the **same CP4.188 Cloudflare staging folder already patched through CP4.195c**. The single pilot account's password setup, sign-in, and sign-out have been tested, and the auth tables and selected legacy data are already in the staging D1 database. Do not apply to the production site.

## Patch contents (only changed/new files)

- `worker/index.mjs`: adds `GET /api/pilot/me`; health release becomes `CP4.196`. Keeps unimplemented `/api/*` at 501 and cutover false.
- `worker/lamina-auth.mjs`: preserves all CP4.195c email delivery safeguards and adds `getPilotSession` using Better Auth's server-side cookie/session verification.
- `worker/lamina-profile.mjs`: new read-only, user-scoped D1 reader. Uses only `session.user.id`, never query parameters to select a user or league.
- `tests/test-pilot-profile.mjs`: local authorization and data-isolation tests.

## Installation (Windows)

1. Close any earlier `wrangler tail` log sessions (optional). Back up `worker/index.mjs` and `worker/lamina-auth.mjs` first.
2. Copy the two updated worker files and new `worker/lamina-profile.mjs` into the existing `worker` folder. Copy the new test into `tests`. **Preserve your existing `wrangler.jsonc`, `package.json`, `.env` and `public` folder.**
3. Run the following commands *one at a time*, from your CP4.188 folder:

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs tests/test-auth-email-config.mjs tests/test-pilot-profile.mjs
npx wrangler deploy --dry-run
npm run deploy
```

4. Sign into `https://battle-tower-staging.poorvanshshukla9.workers.dev/auth-pilot.html` with your new pilot password.
5. In **the same browser**, open `https://battle-tower-staging.poorvanshshukla9.workers.dev/api/pilot/me`.
6. A `200` JSON response should include `identityMatchesLegacy: true`, the same `accountId` used by your original Supabase account, **four** membership records and **four** franchise assignment records if those are still the imported data. This endpoint includes historic as well as active assignments, explicitly labelled by `assignmentStatus`, `assignedAt` and `vacatedAt`. Do not equate record counts with active positions.
7. Sign out on the pilot page, then reload `/api/pilot/me`. It **must** return HTTP `401` and must not display your memberships. This is an essential access-control test.

If it returns 409: legacy ID/email mismatch. If it returns 503: inspect Worker logs using `npx wrangler tail battle-tower-staging --format pretty` (do not send tokens, cookies, passwords, or private account data). If it returns 401 despite being signed in, check the browser is using the same site and that the session cookie is set. No database or secrets need changing for this patch.

## Security limits

- Only the one enrolled pilot identity can access the endpoint.
- Server-side session verification, SQL parameter binding, and self-scoped queries are mandatory.
- No writes, no D1 schema changes, no bulk emails, no migration of the other 41 users, and **no public access to membership or franchise data**.
- This is a proof of the first session-aware backend read. It is not a replacement for all RLS policies, an authorization framework, or a complete front-end migration. Supabase must remain live.
