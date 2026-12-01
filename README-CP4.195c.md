# Lamina CP4.195c | Diagnose missing Resend email configuration

**Scope:** Single-account Cloudflare staging pilot. Patch CP4.195b only, do not merge into an older version of `worker/lamina-auth.mjs`. No SQL, auth identities, frontend or production changes. No secrets are included.

## Why

The Worker's log says `PASSWORD_RESET_EMAIL_CALLBACK` followed by `EMAIL_DELIVERY_CONFIG_MISSING`. In CP4.195b, the latter is caused by any of three conditions:
- `AUTH_EMAIL_ENABLED` is not exactly the lowercase string `true`;
- `RESEND_API_KEY` is missing or blank;
- `RESEND_FROM` is missing or blank.

Listing secrets proves the names exist, but not their values. This patch logs **only the failed setting names**, never values, recipients, reset tokens or email payloads. It also returns HTTP 503 *before generating another reset token* when email configuration is missing.

## Installation

1. Back up your current `worker\lamina-auth.mjs` in your existing CP4.188 staging project (which should already contain CP4.195b).
2. Extract this patch and copy `worker\lamina-auth.mjs` to the matching folder; copy `tests\test-auth-email-config.mjs` into `tests`.
3. In Windows Command Prompt, from the staging project root, run **separately**:

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs tests/test-auth-email-config.mjs
npx wrangler deploy --dry-run
npm run deploy
```

4. In another Command Prompt, start logging:

```bat
npx wrangler tail battle-tower-staging --format pretty
```

5. From `https://battle-tower-staging.poorvanshshukla9.workers.dev/auth-pilot.html`, submit one pilot password-setup request. If the configuration is invalid, the log will include e.g.:

```text
[Lamina auth pilot] EMAIL_DELIVERY_CONFIG_MISSING: AUTH_EMAIL_ENABLED_NOT_TRUE
```

Or `RESEND_API_KEY_MISSING`, `RESEND_FROM_MISSING`, or multiple labels.

6. Share only those **check names**, not any secret values or reset links. We will correct only the indicated setting. If no missing check appears, look for `RESEND_REQUEST_STARTED` and `RESEND_HTTP_STATUS ...`.

**Do not repeatedly trigger reset requests.** The authentication pilot limits reset requests and previous tokens may remain in the staging database. Keep the pilot limited to one account; do not change Supabase or production.

## Rollback

Restore your previous `worker\lamina-auth.mjs` and redeploy staging with `npm run deploy`. No database rollback is needed.
