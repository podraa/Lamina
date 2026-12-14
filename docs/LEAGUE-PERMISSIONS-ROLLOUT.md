# League permissions rollout

PR #251 requires a coordinated Worker and D1 release. CI is not a production migration runner.

## Preflight (private)
- Confirm the production Worker binding AUTH_DB matches the intended remote D1 database in wrangler.jsonc.
- Freeze membership and roster administration during the change. Do not assume a UI freeze prevents API writes; arrange a maintenance window.
- Export a private backup and record the D1 Time Travel bookmark. Never commit the backup or audit results.
- Run the following read-only checks against remote D1:
```sql
SELECT COUNT(*) AS manager_rows FROM league_members WHERE role='manager';
SELECT COUNT(*) AS leagues_without_active_creator FROM leagues l WHERE NOT EXISTS (SELECT 1 FROM league_members m WHERE m.league_id=l.id AND m.user_id=l.created_by AND m.status='active' AND m.role='commissioner');
SELECT role,status,COUNT(*) AS total FROM league_members GROUP BY role,status;
SELECT name,type FROM sqlite_schema WHERE name IN ('league_members_v2','_league_role_migration_guard','league_permission_audit');
SELECT name,sql FROM sqlite_schema WHERE type IN ('table','trigger','view') AND lower(sql) LIKE '%league_members%';
PRAGMA foreign_key_check;
```
Stop on any manager, missing active creator, unexpected dependency, partial migration artifact or foreign key violation. Review all leagues, including inactive leagues. Preserve unlinked accounts.

## Release
1. Verify exact PR head CI and mergeability; merge only after success.
2. Deploy the compatible Worker first (supports legacy and new roles). Verify the live build and existing admin access before migration. Owner-only controls are unavailable until migration.
3. From an authenticated local checkout of the merged commit, apply the single approved SQL file using Wrangler D1 execute with --remote and --file=d1/008_league_permissions.sql against the confirmed database. Do not rerun the whole schema or use an unverified database name.
4. Check row counts and role distribution against preflight, one active owner per league, unchanged member identities and franchise assignments, and foreign_key_check. Verify owner access, admin access, ordinary member denial, and owner-only grant/revoke using a designated test membership. Do not change real admin assignments just to test.
5. Resume writes only after verification.

## Recovery
Stop on unexpected results. Before migration, the prior Worker can be restored. After migration, do not deploy a legacy-only Worker against the new roles. Restore the database and matching Worker together only after evaluating intervening writes and obtaining explicit approval. Time Travel restore can affect unrelated data. Prefer a forward repair when safe.
