# Lamina staging: safe deployment workflow

This branch is for Cloudflare migration and development. The `main` branch remains the GitHub Pages website until an explicit production cutover.

## Current status
- The staging branch was created from `main` for isolation.
- GitHub Pages is configured to publish from `main` / `(root)`.
- The Cloudflare Worker `battle-tower-staging` already runs a separate staging app. **Do not connect automatic deployment until this branch contains the complete Cloudflare project, including its D1 binding and Better Auth dependency.**
- The live Supabase site and staging D1 data must not be reset or migrated automatically.

## Release safeguards
1. Never commit secrets, `.dev.vars`, `.env` files, private user exports, database dumps, or password reset tokens.
2. Keep Cloudflare secrets in Cloudflare, not GitHub.
3. Configure staging build to deploy only from `cloudflare-staging`.
4. Before each staging deployment: run tests and `wrangler deploy --dry-run`; verify `AUTH_DB`, `ASSETS`, Node compatibility and Worker-first routes.
5. Deployment of code must not apply D1 schema migrations automatically. Schema changes need separate review and backups.
6. Preserve the single-account Better Auth pilot and existing test D1 data. Do not broaden account rollout as a side effect of repository setup.
7. Do not deploy `main` to Cloudflare or staging to GitHub Pages.
8. Delay production cutover until authentication, league-scoped permissions, data parity, Free Agency availability, MVP voting, rollback, and staging acceptance are tested.

## Product priorities
Prioritise accurate, polished read-heavy Rosters, Free Agency, Season, Stats and Replays; retain MVP voting and personalisation as essential write features; commissioner-entered confirmed trades; live draft changes deferred until needed.

## Branches
- `main`: original public GitHub Pages site
- `cloudflare-staging`: future Lamina Worker and site deployment
