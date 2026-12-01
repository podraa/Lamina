# Lamina CP4.195b - Cloudflare reset-email delivery fix

**Scope:** One-account staging pilot ONLY. Builds on CP4.195a in your CP4.188 Cloudflare staging project. It does not change production Supabase, account records, passwords, reset tokens, D1 schema, or your secrets.

## Why this patch

Your staging API now creates verification tokens, but Resend's email and API logs are both empty. The CP4.195a Better Auth configuration didn't register a Cloudflare `waitUntil` handler for deferred email delivery. Better Auth expects `advanced.backgroundTasks.handler` on serverless platforms. This patch adds that handler, keeps background tasks alive, and logs safe milestone codes (no emails, reset links, tokens, passwords, secret values, or provider response bodies).

**This is a likely fix, not proof of delivery.** It may expose a second error (for example, Resend could reject a sender). Don't change secrets unless logs show a reason.

## Install (Windows Command Prompt)

1. In your existing `BATTLE-TOWER-CP4.188-CLOUDFLARE-STAGING-BRIDGE` folder, make a copy of `worker\lamina-auth.mjs` for rollback.
2. Extract this ZIP and copy `worker\lamina-auth.mjs` into the matching folder. Also copy `tests\test-auth-email-delivery.mjs` into your existing `tests` folder. Leave `worker\index.mjs`, `wrangler.jsonc`, and all other files unchanged.
3. In Command Prompt opened inside your project folder, run the commands **separately**:

```bat
node --test tests/test-auth-pilot.mjs tests/test-auth-email-delivery.mjs
npx wrangler deploy --dry-run
npm run deploy
```

Expect seven passing static tests (4 existing, 3 new). These are source-level checks, not an end-to-end email test. Confirm Wrangler deploys to `battle-tower-staging`, not production.

4. In a **second** Command Prompt, start Worker tail logs:

```bat
npx wrangler tail battle-tower-staging --format pretty
```

5. Open the staging `/auth-pilot.html` page. Submit **one** password setup request for the pilot email only. The `/request-password-reset` endpoint may still return generic HTTP 200 regardless of delivery.
6. Read the following SAFE log labels only (do not share full request bodies, reset URLs, emails, or API keys):

| Tail label | Meaning |
|---|---|
| `PASSWORD_RESET_EMAIL_CALLBACK` | Better Auth reached the send callback |
| `RESEND_REQUEST_STARTED` | Worker attempted the Resend fetch |
| `RESEND_HTTP_STATUS 200` (or other 2xx) | Resend accepted the API request; check Email Activity |
| `RESEND_HTTP_STATUS 401` | API key/auth issue |
| `RESEND_HTTP_STATUS 403` or `422` | Often recipient/sender/domain validation; check Resend API logs |
| `RESEND_FETCH_FAILED` | Network/transport failure before response |
| `EMAIL_DELIVERY_CONFIG_MISSING` | Missing/disabled email flag, key, or FROM value |
| `EMAIL_RECIPIENT_OUTSIDE_PILOT` | Recipient does not match pilot email |
| `BACKGROUND_TASK_FAILED` | Background email task rejected; compare with other labels |
| `WAITUNTIL_CONTEXT_UNAVAILABLE` | Worker execution context missing (unexpected) |

If you see `RESEND_HTTP_STATUS 2xx` but no email, check Resend's delivery details and spam folder. If logs show no callback at all, stop requesting resets and report the endpoint's HTTP status plus whether any callback label appeared; we will inspect the account lookup/pilot flow.

**Safety:** Keep this limited to the single seeded pilot account. Do not resend repeatedly because rate limits apply (max three reset requests per 15 minutes in CP4.195). Never expose reset tokens. D1 already has two reset records; no cleanup is necessary before testing one new request.

## Rollback

Restore your previous `worker\lamina-auth.mjs` and run `npm run deploy` from the staging project. No data rollback is needed.
