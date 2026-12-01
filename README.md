# Lamina staging (CP4.200)

Cloudflare Workers + static assets + staging D1 + Better Auth pilot. This is **not yet** the production cutover: normal pages still use Supabase; D1 reads are pilot-preview-only.

## Local checks

```sh
npm install
npm test
npx wrangler deploy --dry-run
```

## Deployment safety

This project is intended for **only** the existing Cloudflare Worker `battle-tower-staging`, connected to GitHub branch `cloudflare-staging`. The GitHub Pages `main` branch stays untouched. Deploy only after source tests, D1 binding checks, and approval. Cloudflare Workers Builds may run `npm test` as its build command and `npx wrangler deploy` as its deploy command.

All Better Auth and email secrets are stored on Cloudflare and are not part of this repository. No automated D1 migrations.

Read `docs/STAGING-WORKFLOW.md` and `README-CP4.200.md` for status, limitations and acceptance checks.
