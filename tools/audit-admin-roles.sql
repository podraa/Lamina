-- Read-only. Run privately against the authoritative D1 database.
-- Do not publish individual account identifiers or results.
SELECT l.id AS league_id,l.name,l.status,l.created_by,
 SUM(CASE WHEN m.status='active' AND m.role='commissioner' THEN 1 ELSE 0 END) AS commissioners,
 SUM(CASE WHEN m.status='active' AND m.role='manager' THEN 1 ELSE 0 END) AS active_managers,
 MAX(CASE WHEN m.user_id=l.created_by AND m.status='active' THEN m.role END) AS creator_active_role
FROM leagues l LEFT JOIN league_members m ON m.league_id=l.id
GROUP BY l.id,l.name,l.status,l.created_by;
SELECT m.league_id,m.user_id,m.role,m.status,
 CASE WHEN a.id IS NULL THEN 'missing_auth_account' WHEN lower(a.email)<>lower(u.email) THEN 'identity_mismatch' ELSE 'linked' END AS identity_status
FROM league_members m LEFT JOIN "user" a ON a.id=m.user_id
LEFT JOIN legacy_auth_users u ON u.id=m.user_id
WHERE m.role IN ('commissioner','manager')
ORDER BY m.league_id,m.role,m.user_id;
SELECT role,status,COUNT(*) AS total FROM league_members GROUP BY role,status;
SELECT s.user_id,s.role,s.status,CASE WHEN a.id IS NULL THEN 'missing_auth_account' WHEN lower(a.email)<>lower(u.email) THEN 'identity_mismatch' ELSE 'linked' END AS identity_status
FROM site_admins s LEFT JOIN "user" a ON a.id=s.user_id LEFT JOIN legacy_auth_users u ON u.id=s.user_id;
-- Compare these records with the original private Supabase cutover export.
-- Creator is evidence, not proof of current ownership. No automatic grants.
