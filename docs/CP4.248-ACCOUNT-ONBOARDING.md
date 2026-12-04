# CP4.248 Account onboarding and email transport

Returning players: request a password link using the original league email. Already-approved imported profiles with an active membership in an active league can have missing Better Auth identity/credential rows and missing access grant created at recovery time. Existing explicit active grants may also repair missing credential rows. No password, franchise, membership or role is assigned. Revocations, ambiguous identities, conflicting credentials and an existing password without an explicit grant are not automatically repaired. Recovery bootstrap requires same-origin requests and a bounded Cloudflare IP rate limit. Set LAMINA_EXISTING_MEMBER_RECOVERY_ENABLED=false to disable self-service provisioning.

New players: create and verify an account, then enter a league join code and request a franchise or spectator membership. League approval is unchanged.

## Cloudflare Email Sending (optional)
Resend remains the default. To migrate:
1. Cloudflare dashboard > Compute > Email Service > Email Sending > Onboard Domain > laminaapp.org. Review DNS records before applying; keep existing Resend DNS/credentials until verified. Workers Paid is required for arbitrary recipient addresses.
2. Add `"send_email": [{"name":"AUTH_EMAIL"}]` to wrangler.jsonc and deploy with the native binding. Keep provider set to Resend while adding the binding.
3. Set Worker variable AUTH_EMAIL_PROVIDER=cloudflare only when the sending domain and binding are ready. Keep AUTH_EMAIL_ENABLED=true. Sender is accounts@laminaapp.org. No API key is required for the native binding.
4. Test password reset and new-account verification for an authorised non-admin account, check Cloudflare Email Sending logs and verify link completion. Existing session, password and league data remain intact.
5. If sending fails, set AUTH_EMAIL_PROVIDER=resend; do not delete Resend credentials before successful validation.

Private Worker logs distinguish eligibility, transport configuration and provider acceptance; they do not include email addresses, reset tokens or provider payloads. Generic public responses continue to prevent account enumeration. Provider acceptance is not proof of inbox delivery.
