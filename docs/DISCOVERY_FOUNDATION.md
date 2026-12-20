# Lamina discovery foundation

Discoveries are account-owned, noncompetitive artifacts. They survive league and season changes; the system has no effect on scores, achievement evaluation, MVP, draft, or historical replay records. No experience currency, banner art, capsule purchases, or public equip system is included in this first pass.

## Installation

Install the additive `d1/013_lamina_discovery_progression.sql` on the existing AUTH_DB. It is idempotent. From the repository root, with an authorized Wrangler session:

```sh
npx wrangler d1 execute battle-tower-migration-test --remote --file=d1/013_lamina_discovery_progression.sql
```

Without the migration, the archive and secret event controls remain unavailable and normal workspace reads continue.

## Verification

- My Team > Discoveries is available for actual signed-in accounts, not account-layout previews.
- Inspect the archive marks in the league home and Stats. The second mark only reveals the next fragment after the first. Solve the clue in Discoveries to obtain a permanent artifact.
- Site Admin > Release spotlight > Secret events: explicitly launch or close the first 72-hour event. Event content appears only in the archive while open; already-owned artifacts remain. There is no automatic announcement.
- Verify a second account cannot see the first account's artifact, and a closed/expired event cannot grant new artifacts. No retroactive awards are generated.
- `node --test tests/test-discoveries.mjs` exercises the real SQL using in-memory SQLite.

Account ownership is deliberately independent of league membership. The API uses the actual authenticated, authorized account and no request-supplied account ID. Site-admin-only mutations use an explicit confirmation and generation check. Unowned reward metadata is not serialized. The event is reusable by site admins, but its artifact is awarded at most once per account.
