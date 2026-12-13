-- Apply only with the coordinated owner/admin Worker release, after backup.
-- Abort if the audited ownership assumptions no longer hold.
CREATE TABLE _league_role_migration_guard (ok INTEGER NOT NULL CHECK(ok=1));
INSERT INTO _league_role_migration_guard SELECT CASE WHEN
 NOT EXISTS (SELECT 1 FROM league_members WHERE role='manager')
 AND NOT EXISTS (SELECT 1 FROM leagues l WHERE NOT EXISTS
 (SELECT 1 FROM league_members m WHERE m.league_id=l.id AND m.user_id=l.created_by AND m.status='active' AND m.role='commissioner'))
 THEN 1 ELSE 0 END;
CREATE TABLE "league_members_v2" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "franchise_id" TEXT,
  "role" TEXT NOT NULL DEFAULT 'player',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "requested_at" TEXT,
  "approved_at" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requested_franchise_id" TEXT,
  "member_type" TEXT NOT NULL DEFAULT 'player',
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "user_id"),
  CHECK (role IN ('player', 'admin', 'owner')),
  CHECK (status IN ('pending', 'active', 'rejected', 'cancelled', 'removed')),
  FOREIGN KEY ("franchise_id") REFERENCES "franchises" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("requested_franchise_id") REFERENCES "franchises" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("requested_franchise_id", "league_id") REFERENCES "franchises" ("id", "league_id") ON DELETE NO ACTION,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);
INSERT INTO league_members_v2 ("id", "league_id", "user_id", "franchise_id", "role", "status", "requested_at", "approved_at", "created_at", "updated_at", "requested_franchise_id", "member_type")
SELECT m."id", m."league_id", m."user_id", m."franchise_id", CASE WHEN m.role='commissioner' AND m.status='active' AND m.user_id=l.created_by THEN 'owner' WHEN m.role='commissioner' THEN 'admin' ELSE m.role END, m."status", m."requested_at", m."approved_at", m."created_at", m."updated_at", m."requested_franchise_id", m."member_type" FROM league_members m JOIN leagues l ON l.id=m.league_id;
INSERT INTO _league_role_migration_guard SELECT CASE WHEN
 (SELECT COUNT(*) FROM league_members_v2)=(SELECT COUNT(*) FROM league_members)
 THEN 1 ELSE 0 END;
DROP TABLE league_members;
ALTER TABLE league_members_v2 RENAME TO league_members;
CREATE INDEX "league_members_league_status_idx" ON "league_members" (league_id, status);
CREATE INDEX "league_members_requested_franchise_idx" ON "league_members" (requested_franchise_id) WHERE (requested_franchise_id IS NOT NULL);
CREATE INDEX "league_members_user_idx" ON "league_members" (user_id);
CREATE UNIQUE INDEX league_members_one_active_owner ON league_members(league_id) WHERE role='owner' AND status='active';
CREATE TABLE league_permission_audit (
 id TEXT PRIMARY KEY NOT NULL,
 league_id TEXT NOT NULL,
 actor_user_id TEXT NOT NULL,
 target_user_id TEXT NOT NULL,
 previous_role TEXT NOT NULL,
 new_role TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX league_permission_audit_league_idx ON league_permission_audit(league_id,created_at);
DROP TABLE _league_role_migration_guard;
