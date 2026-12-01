# Lamina Staging Workflow

- `main` hosts original GitHub Pages website, unchanged during migration.
- `cloudflare-staging` is the source for the `battle-tower-staging` Cloudflare Worker.
- Connect Cloudflare Builds only after the complete source is pushed and tested; choose `cloudflare-staging`, NOT `main`.
- Root directory `./`, build command `npm test`, deploy command `npx wrangler deploy`. Set Node version >=22.5.0 if a builder uses an older one. Dependency install is performed by Cloudflare Builds.
- Preserve Cloudflare-stored secrets; DO NOT put `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, or private exports in GitHub.
- Keep pilot auth limited to one account. Do not run migrations automatically or replace staging D1.
- The D1 ID in wrangler config is a non-secret public resource identifier, not database credentials. Runtime D1 binding and membership checks still enforce access.
- Before connecting auto-deployment, validate `npm test`, `npx wrangler deploy --dry-run`, and verify the exact `AUTH_DB` binding, `ASSETS`, and `nodejs_compat`.
- Do not merge into `main` or cut over users until authentication, permission boundaries, and data parity pass.
- Some read-only views are pilot previews, not final feature parity.
