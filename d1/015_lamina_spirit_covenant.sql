-- Additive migration. Run after 013/014; does not alter existing claims or trails.
CREATE TABLE IF NOT EXISTS lamina_spirit_quests (
 user_id TEXT PRIMARY KEY,
 version INTEGER NOT NULL DEFAULT 2 CHECK(version=2),
 stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 13),
 snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
