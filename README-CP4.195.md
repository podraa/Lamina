# Lamina CP4.195: Cloudflare password setup, ONE-ACCOUNT pilot

**Purpose:** Continue from CP4.194 (42 Supabase users exported with confirmed emails and legacy UUIDs already preserved in the D1 staging data). This patch **does not switch the website to Cloudflare authentication**, does not send bulk invitations, and does not modify production Supabase.

## What's included

- Isolated Better Auth 1.7.29 endpoint on `/api/auth/*`, **disabled by default**.
- Closed registration (`disableSignUp: true`), restricted to an explicitly chosen test account.
- Private, local-only, one-user D1 seed generator. Preserves the original user UUID; credential row starts with `NULL` password, so no old hashes/passwords are used.
- Pilot page at `/auth-pilot.html` for email-based setup, sign-in, and sign-out.
- Optional Resend integration for one test email only. Rate-limiting uses D1, not per-instance memory.
- D1 auth schema and local safety tests.

## Apply the patch (Windows)

1. Work from the **existing CP4.188 Cloudflare staging project folder** to which you have already applied CP4.189 to CP4.194. Save a copy of that folder first.
2. Copy from this patch to matching locations:
   `worker/index.mjs`, `worker/lamina-auth.mjs`, `public/auth-pilot.html`, `public/js/pages/auth-pilot.js`, `d1/002_auth_pilot_schema.sql`, `tools/make-auth-pilot-seed.mjs`, `tests/test-auth-pilot.mjs`.
3. From the project folder run `npm install better-auth@1.7.29`. Keep the existing `pg` dependency and all other project files. Do not replace the existing `package.json` or `wrangler.jsonc` with generic templates.
4. Run `node --test tests/test-auth-pilot.mjs` and check for 4 passing tests. This is only source-level verification, not an end-to-end Worker test.
5. Check D1 before any changes:
   `npx wrangler d1 execute battle-tower-migration-test --remote --command="SELECT COUNT(*) AS accounts, COUNT(email) AS with_email, COUNT(DISTINCT lower(email)) AS distinct_emails FROM legacy_auth_users;"`
   Expected **42 / 42 / 42**. Stop if different. Preserve this D1 database and Supabase backup as rollback sources.
6. Create Better Auth's tables **only in the isolated test D1**:
   `npx wrangler d1 execute battle-tower-migration-test --remote --file="d1/002_auth_pilot_schema.sql"`
   The SQL uses the documented Better Auth 1.7 core schema. Runtime schema compatibility **must still be checked with the pinned library** when installed. Do not run against production D1.
7. Make the seed privately on your computer:
   `node tools/make-auth-pilot-seed.mjs`
   Type the email of an existing account **you personally control**. It writes a file under `%USERPROFILE%\Downloads\BattleTowerPrivateMigration\lamina-auth-pilot-seed-PRIVATE.sql`, refusing to overwrite an existing file. Never upload that file to ChatGPT or GitHub.
8. **Before applying** the seed, independently check that exactly one legacy row matches the selected account in D1, and that `SELECT COUNT(*) FROM "user";` and `SELECT COUNT(*) FROM "account";` both return zero. If you cannot confirm these, stop; do not run the private seed.
9. Apply the seed to **test** D1 only:
   `npx wrangler d1 execute battle-tower-migration-test --remote --file="%USERPROFILE%\Downloads\BattleTowerPrivateMigration\lamina-auth-pilot-seed-PRIVATE.sql"`
   Verify `SELECT COUNT(*) FROM "user";` and `SELECT COUNT(*) FROM "account";` both return **1**. Verify that `user.id = account.userId`, account.providerId is `credential`, password is NULL, and `user.id = legacy_auth_users.id`. Avoid outputting email addresses publicly. **Do not rerun a seed that errors without diagnosis**.
10. In the project's existing `wrangler.jsonc`, add a D1 binding (copy the actual database ID from your Cloudflare dashboard or `npx wrangler d1 list`):

```jsonc
"d1_databases": [
  {
    "binding": "AUTH_DB",
    "database_name": "battle-tower-migration-test",
    "database_id": "<your existing test D1 database UUID>"
  }
]
```

Also add `"compatibility_flags": ["nodejs_compat"]` to the root of `wrangler.jsonc` if absent. Keep the existing assets settings, Worker name, and deployment configuration unchanged.

11. Set secrets for **staging only**. These values are not kept in `public/`, files, or Git:

```bat
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put AUTH_BASE_URL
npx wrangler secret put AUTH_PILOT_EMAIL
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put RESEND_FROM
npx wrangler secret put AUTH_EMAIL_ENABLED
npx wrangler secret put AUTH_PILOT_ENABLED
```

Use the exact HTTPS staging origin (no trailing path) for `AUTH_BASE_URL`, the same account as the SQL seed for `AUTH_PILOT_EMAIL`, and `true` for `AUTH_EMAIL_ENABLED` **only after** configuring the email provider. Generate `BETTER_AUTH_SECRET` with a cryptographically secure random value of at least 32 characters, e.g. `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` (copy directly to Wrangler; don't paste it in chats). `RESEND_FROM` must be an authorized sender at Resend. For an initial pilot, Resend may restrict recipients until a sending domain is verified. See [Resend](https://resend.com/better-auth).

Set `AUTH_PILOT_ENABLED` to `true` **only after** the database checks, sender verification, and secrets are complete. Otherwise set it to `false`. `wrangler secret put` is scoped to the Worker/environment; make sure you are modifying `battle-tower-staging`, not a production Worker. If setting secrets triggers a deployment, auth stays unavailable while the pilot flag is false.

12. Run `npm run deploy` **only for staging** after reviewing the actual Wrangler config and binding. Confirm `/api/health` reports `backendCutoverComplete: false` and `authPilotEnabled: true`. The public site's login must still be Supabase.
13. Open `https://<your-staging-worker>.workers.dev/auth-pilot.html`. With your one pilot email:
    - Request setup email and confirm successful delivery.
    - Open the time-limited link and choose a new password.
    - Sign in on the pilot page; compare the returned user UUID with the existing legacy UUID (no personal details need to be shared).
    - Sign out and confirm session expires.
    - Try a wrong password; it must fail.
    - Test reusing an expired or consumed reset link; it must fail.
    - Test requesting a reset for a different account; no email must be sent.
    - Verify `/api/auth/sign-up/email` rejects registration.

## Important limitations / NOT DONE

- **Cannot validate the live Better Auth runtime here**: dependency installation and Cloudflare Workers/D1 connectivity were unavailable in the authoring environment. Local source checks and SQLite schema/foreign-key tests passed, but runtime schema compatibility, token redemption and actual email delivery still require staging tests.
- This patch intentionally does not change the site's Supabase login, auth.js, password-recovery.js, or 216 existing Supabase `.from()` callers.
- Do not send emails to the other 41 accounts yet. The one-user pilot must prove identity preservation, password setup, session creation and permission scoping first.
- Before broader enrollment, implement server-side league-scoped authorization in Worker APIs; the D1 `legacy_auth_users` table is not an auth provider and D1 has no Supabase RLS by default.
- Real cutover requires a final delta sync and parity checks. Don't turn off Supabase yet.
- If a schema error occurs, stop and share a redacted error and safe table counts, not emails, reset links, tokens, passwords, or secrets.
