# Archive trails and museum

This release expands the existing account-owned discovery archive. The first trail and Anomaly remain compatible with migration 013. Migration 014 enables a three-location follow-up trail and a second independently administered, 48-hour secret event. The history mark may expose both relevant clues if both trails are eligible.

The personal museum groups only owned artifacts by permanent archive discovery or limited-time event; there are no locked-item spoilers, historical awards, XP, purchases, or competitive effects. Rewards are private and survive season and league changes.

## Install

Apply 013 first if it has not already been applied, then 014. Both scripts are additive and safe to rerun on the existing AUTH_DB.

```sh
npx wrangler d1 execute battle-tower-migration-test --remote --file=d1/013_lamina_discovery_progression.sql
npx wrangler d1 execute battle-tower-migration-test --remote --file=d1/014_lamina_archive_trails.sql
```

If 014 is absent, the original discovery system remains usable. The visitor event is not available and the additional marks are inert. If 013 is absent, the archive is unavailable without blocking normal workspace reads.

## Verify privately

- My Team > Discoveries: verify the museum displays only earned artifacts, and distinguishes archive artifacts from secret event artifacts.
- Earn the initial seal via Home, Stats and the final fragment; an erased reference leads to Season > History, Teams > Rosters and My Team > Roster in that order. Assemble the impressions in Discoveries.
- Site Admin > Release spotlight > Secret events: both events have separate explicit launch/stop controls and time windows. Launch The Visitor, then follow the clues in Discoveries to Free Agency and Season > History. Its clue is solvable from the collected sentences. Do not reveal answers in announcements.
- Close or let an event expire; earned artifacts remain. Launching another instance requires the visitor trail to be completed in its current event generation. The Anomaly and Visitor can coexist.
- `node --test tests/test-discoveries.mjs` exercises the real migrations, access checks, account separation, ordered progress, expiration, and generation boundaries.

Only explicit mark inspections change trail progress; the system does not record user navigation history.
