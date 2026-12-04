-- Default deny. Staging only. No accounts or grants are created by migration.
CREATE TABLE IF NOT EXISTS lamina_account_access (
 user_id TEXT PRIMARY KEY NOT NULL REFERENCES legacy_auth_users(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
 granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 revoked_at TEXT
);
