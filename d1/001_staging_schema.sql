-- BATTLE TOWER CP4.189 - STAGING ONLY
-- Generated from the uploaded PostgreSQL public schema. Contains NO user records.
-- Not a live-site migration: PostgreSQL functions, triggers, RLS and most CHECKs still require reimplementation.
-- Do not attach to the production website before authorization parity testing.

CREATE TABLE IF NOT EXISTS "legacy_auth_users" ("id" TEXT PRIMARY KEY, "email" TEXT, "created_at" TEXT);

CREATE TABLE "franchise_trade_limits" (
  "season" INTEGER NOT NULL,
  "team_name" TEXT NOT NULL,
  "team_trade_limit" INTEGER NOT NULL DEFAULT 8,
  "free_agency_trade_limit" INTEGER NOT NULL DEFAULT 8,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "league_id" TEXT,
  "season_id" TEXT,
  PRIMARY KEY ("season", "team_name"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE SET NULL
);

CREATE TABLE "site_change_log" (
  "id" TEXT NOT NULL,
  "build_version" TEXT NOT NULL,
  "change_type" TEXT NOT NULL DEFAULT 'change',
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "details" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" TEXT,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "league_members" (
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
  CHECK (role IN ('player', 'manager', 'commissioner')),
  CHECK (status IN ('pending', 'active', 'rejected', 'cancelled', 'removed')),
  FOREIGN KEY ("franchise_id") REFERENCES "franchises" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("requested_franchise_id") REFERENCES "franchises" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("requested_franchise_id", "league_id") REFERENCES "franchises" ("id", "league_id") ON DELETE NO ACTION,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "site_admins" (
  "user_id" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'admin',
  "status" TEXT NOT NULL DEFAULT 'active',
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("user_id"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "league_trade_rules" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "salary_cap" REAL,
  "team_salary_caps" TEXT NOT NULL DEFAULT '{}' CHECK ("team_salary_caps" IS NULL OR json_valid("team_salary_caps")),
  "min_roster_size" INTEGER NOT NULL,
  "max_roster_size" INTEGER,
  "team_trade_limit" INTEGER NOT NULL,
  "free_agency_trade_limit" INTEGER NOT NULL,
  "updated_by" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("updated_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "league_trade_timing_settings" (
  "league_id" TEXT NOT NULL,
  "cutoff_day" INTEGER NOT NULL DEFAULT 5,
  "cutoff_hour" INTEGER NOT NULL DEFAULT 23,
  "cutoff_minute" INTEGER NOT NULL DEFAULT 59,
  "weekday_weeks_ahead" INTEGER NOT NULL DEFAULT 1,
  "after_cutoff_weeks_ahead" INTEGER NOT NULL DEFAULT 2,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" TEXT,
  PRIMARY KEY ("league_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("updated_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "franchises" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "conference" TEXT,
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'active',
  "archived_at" TEXT,
  "claim_state" TEXT NOT NULL DEFAULT 'available',
  "locked_reason" TEXT,
  "locked_by" TEXT,
  "locked_at" TEXT,
  PRIMARY KEY ("id"),
  UNIQUE ("id", "league_id"),
  UNIQUE ("league_id", "name"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("locked_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "trade_requests" (
  "id" INTEGER PRIMARY KEY,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "proposer_team" TEXT NOT NULL,
  "target_team" TEXT,
  "mons_offered" TEXT NOT NULL DEFAULT '[]' CHECK ("mons_offered" IS NULL OR json_valid("mons_offered")),
  "mons_requested" TEXT NOT NULL DEFAULT '[]' CHECK ("mons_requested" IS NULL OR json_valid("mons_requested")),
  "status" TEXT NOT NULL DEFAULT 'pending',
  "responded_at" TEXT,
  "responded_by" TEXT,
  "season" INTEGER,
  "league_id" TEXT,
  "season_id" TEXT,
  "timing_snapshot" TEXT CHECK ("timing_snapshot" IS NULL OR json_valid("timing_snapshot")),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("responded_by") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE SET NULL
);

CREATE TABLE "leagues" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "join_code" TEXT,
  "created_by" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "state" TEXT NOT NULL DEFAULT '{}' CHECK ("state" IS NULL OR json_valid("state")),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("join_code"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE RESTRICT
);

CREATE TABLE "league_seasons" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "season_key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "data" TEXT NOT NULL DEFAULT '{}' CHECK ("data" IS NULL OR json_valid("data")),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "season_key"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "admin_logs" (
  "id" INTEGER PRIMARY KEY,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "admin_id" TEXT,
  "admin_email" TEXT,
  "action_type" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  "league_id" TEXT,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "admin_roster_transactions" (
  "id" TEXT NOT NULL,
  "league_id" TEXT,
  "season_id" TEXT,
  "actor_id" TEXT,
  "actor_username" TEXT NOT NULL DEFAULT 'Unknown admin',
  "league_name" TEXT NOT NULL,
  "season_name" TEXT NOT NULL,
  "reason" TEXT,
  "transaction_type" TEXT NOT NULL,
  "operations" TEXT NOT NULL DEFAULT '[]' CHECK ("operations" IS NULL OR json_valid("operations")),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  PRIMARY KEY ("id"),
  CHECK (transaction_type IN ('roster_edit', 'manual_trade')),
  FOREIGN KEY ("actor_id") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE SET NULL
);

CREATE TABLE "draft_picks" (
  "id" INTEGER PRIMARY KEY,
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "pick_number" INTEGER NOT NULL,
  "team" TEXT NOT NULL,
  "pool_id" TEXT NOT NULL,
  "mon_name" TEXT NOT NULL,
  "points" INTEGER NOT NULL DEFAULT 0,
  "fa_removed" INTEGER NOT NULL DEFAULT 0 CHECK ("fa_removed" IS NULL OR "fa_removed" IN (0, 1)),
  "made_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reverted_at" TEXT,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "draft_queue_baseline_captures" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "captured_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "draft_queue_baselines" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "pool_ids" TEXT NOT NULL DEFAULT '[]' CHECK ("pool_ids" IS NULL OR json_valid("pool_ids")),
  "captured_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("season_id", "user_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "draft_queues" (
  "season_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "pool_ids" TEXT NOT NULL DEFAULT '[]' CHECK ("pool_ids" IS NULL OR json_valid("pool_ids")),
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("season_id", "user_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "draft_tracker_events" (
  "pick_id" INTEGER PRIMARY KEY,
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "pick_number" INTEGER NOT NULL,
  "picked_pool_id" TEXT NOT NULL,
  "picked_mon_name" TEXT NOT NULL,
  "picking_team" TEXT NOT NULL,
  "captured_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reverted_at" TEXT,
  "queue_snapshot" TEXT NOT NULL DEFAULT '[]' CHECK ("queue_snapshot" IS NULL OR json_valid("queue_snapshot")),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("pick_id") REFERENCES "draft_picks" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "draft_tracker_publications" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "published_at" TEXT,
  "published_by" TEXT,
  PRIMARY KEY ("league_id", "season_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "franchise_assignments" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "franchise_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "assigned_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "vacated_at" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("id", "league_id"),
  FOREIGN KEY ("franchise_id", "league_id") REFERENCES "franchises" ("id", "league_id") ON DELETE RESTRICT,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE RESTRICT
);

CREATE TABLE "franchise_claim_history" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "user_id" TEXT,
  "franchise_id" TEXT,
  "from_status" TEXT,
  "to_status" TEXT NOT NULL,
  "changed_by" TEXT,
  "changed_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "request_id" TEXT,
  "event_type" TEXT,
  "reason" TEXT,
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  PRIMARY KEY ("id"),
  FOREIGN KEY ("changed_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("franchise_id") REFERENCES "franchises" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("request_id") REFERENCES "franchise_requests" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "franchise_mulligan_allowances" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "franchise_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "allowance_total" INTEGER NOT NULL DEFAULT 1,
  "updated_by" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id", "franchise_id"),
  FOREIGN KEY ("franchise_id") REFERENCES "franchises" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("updated_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "franchise_mulligan_events" (
  "id" TEXT NOT NULL,
  "league_id" TEXT,
  "season_id" TEXT,
  "franchise_id" TEXT,
  "user_id" TEXT,
  "league_name" TEXT NOT NULL,
  "season_name" TEXT NOT NULL,
  "franchise_name" TEXT NOT NULL,
  "outgoing_name" TEXT NOT NULL,
  "incoming_name" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  PRIMARY KEY ("id"),
  FOREIGN KEY ("franchise_id") REFERENCES "franchises" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "franchise_mulligan_settings" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "enabled" INTEGER NOT NULL DEFAULT 0 CHECK ("enabled" IS NULL OR "enabled" IN (0, 1)),
  "closes_at" TEXT,
  "updated_by" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("updated_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "franchise_requests" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "franchise_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "rejection_reason" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TEXT,
  "resolved_by" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("franchise_id") REFERENCES "franchises" ("id") ON DELETE RESTRICT,
  FOREIGN KEY ("franchise_id", "league_id") REFERENCES "franchises" ("id", "league_id") ON DELETE RESTRICT,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("resolved_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "league_member_preferences" (
  "league_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "signature_pokemon" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "user_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "league_replays" (
  "league_id" TEXT NOT NULL,
  "replay_id" TEXT NOT NULL,
  "replay_data" TEXT NOT NULL DEFAULT '{}' CHECK ("replay_data" IS NULL OR json_valid("replay_data")),
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "season_id" TEXT,
  PRIMARY KEY ("league_id", "replay_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE SET NULL
);

CREATE TABLE "league_season_memberships" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'participating',
  "updated_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id", "user_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("updated_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "league_settings" (
  "league_id" TEXT NOT NULL,
  "framework" TEXT NOT NULL DEFAULT '{}' CHECK ("framework" IS NULL OR json_valid("framework")),
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "match_prep_items" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "opponent_key" TEXT NOT NULL,
  "opponent_name" TEXT NOT NULL,
  "item_type" TEXT NOT NULL,
  "content" TEXT NOT NULL DEFAULT '',
  "is_done" INTEGER NOT NULL DEFAULT 0 CHECK ("is_done" IS NULL OR "is_done" IN (0, 1)),
  "source_widget" TEXT,
  "context" TEXT NOT NULL DEFAULT '{}' CHECK ("context" IS NULL OR json_valid("context")),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "match_prep_layouts" (
  "user_id" TEXT NOT NULL,
  "layout" TEXT NOT NULL DEFAULT '{"version": 1, "widgets": []}' CHECK ("layout" IS NULL OR json_valid("layout")),
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("user_id"),
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "match_prep_notes" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "season_id" TEXT,
  "note_type" TEXT NOT NULL,
  "opponent_team" TEXT,
  "species" TEXT,
  "scope_key" TEXT NOT NULL,
  "content" TEXT NOT NULL DEFAULT '',
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "week_key" TEXT NOT NULL DEFAULT 'legacy',
  PRIMARY KEY ("id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "pokemon_catalog" (
  "pokemon_id" TEXT NOT NULL,
  "source_version" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "base_species" TEXT,
  "forme" TEXT,
  "num" INTEGER,
  "generation" INTEGER,
  "types" TEXT NOT NULL DEFAULT '[]' CHECK ("types" IS NULL OR json_valid("types")),
  "base_stats" TEXT NOT NULL DEFAULT '{}' CHECK ("base_stats" IS NULL OR json_valid("base_stats")),
  "abilities" TEXT NOT NULL DEFAULT '{}' CHECK ("abilities" IS NULL OR json_valid("abilities")),
  "height_m" REAL,
  "weight_kg" REAL,
  "color" TEXT,
  "egg_groups" TEXT NOT NULL DEFAULT '[]' CHECK ("egg_groups" IS NULL OR json_valid("egg_groups")),
  "gender" TEXT,
  "is_battle_only" INTEGER NOT NULL DEFAULT 0 CHECK ("is_battle_only" IS NULL OR "is_battle_only" IN (0, 1)),
  "is_mega" INTEGER NOT NULL DEFAULT 0 CHECK ("is_mega" IS NULL OR "is_mega" IN (0, 1)),
  "is_primal" INTEGER NOT NULL DEFAULT 0 CHECK ("is_primal" IS NULL OR "is_primal" IN (0, 1)),
  "required_item" TEXT,
  "required_move" TEXT,
  "required_ability" TEXT,
  "sprite_key" TEXT,
  "is_nonstandard" TEXT,
  "raw_data" TEXT NOT NULL DEFAULT '{}' CHECK ("raw_data" IS NULL OR json_valid("raw_data")),
  "imported_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("pokemon_id", "source_version")
);

CREATE TABLE "pokemon_catalog_meta" (
  "singleton" INTEGER NOT NULL DEFAULT 1 CHECK ("singleton" IS NULL OR "singleton" IN (0, 1)),
  "active_version" TEXT,
  "source_url" TEXT,
  "synced_at" TEXT,
  "species_count" INTEGER NOT NULL DEFAULT 0,
  "move_count" INTEGER NOT NULL DEFAULT 0,
  "learnset_count" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("singleton")
);

CREATE TABLE "pokemon_learnsets" (
  "pokemon_id" TEXT NOT NULL,
  "move_id" TEXT NOT NULL,
  "source_version" TEXT NOT NULL,
  "sources" TEXT NOT NULL DEFAULT '[]' CHECK ("sources" IS NULL OR json_valid("sources")),
  "raw_data" TEXT NOT NULL DEFAULT '{}' CHECK ("raw_data" IS NULL OR json_valid("raw_data")),
  "imported_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("pokemon_id", "move_id", "source_version"),
  FOREIGN KEY ("move_id", "source_version") REFERENCES "pokemon_moves" ("move_id", "source_version") ON DELETE CASCADE,
  FOREIGN KEY ("pokemon_id", "source_version") REFERENCES "pokemon_catalog" ("pokemon_id", "source_version") ON DELETE CASCADE
);

CREATE TABLE "pokemon_moves" (
  "move_id" TEXT NOT NULL,
  "source_version" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" TEXT,
  "category" TEXT,
  "base_power" INTEGER,
  "accuracy" TEXT CHECK ("accuracy" IS NULL OR json_valid("accuracy")),
  "pp" INTEGER,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "target" TEXT,
  "flags" TEXT NOT NULL DEFAULT '{}' CHECK ("flags" IS NULL OR json_valid("flags")),
  "is_nonstandard" TEXT,
  "raw_data" TEXT NOT NULL DEFAULT '{}' CHECK ("raw_data" IS NULL OR json_valid("raw_data")),
  "imported_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("move_id", "source_version")
);

CREATE TABLE "profiles" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "team_name" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "is_commissioner" INTEGER NOT NULL DEFAULT 0 CHECK ("is_commissioner" IS NULL OR "is_commissioner" IN (0, 1)),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "trade_credits" INTEGER NOT NULL DEFAULT 0,
  "username" TEXT,
  "username_changed_at" TEXT,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "replay_parser_active" (
  "singleton" INTEGER NOT NULL DEFAULT 1 CHECK ("singleton" IS NULL OR "singleton" IN (0, 1)),
  "parser_id" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("singleton"),
  FOREIGN KEY ("parser_id") REFERENCES "replay_parser_versions" ("id")
);

CREATE TABLE "replay_parser_deployments" (
  "id" INTEGER PRIMARY KEY,
  "parser_id" TEXT,
  "previous_parser_id" TEXT,
  "deployed_by" TEXT NOT NULL,
  "deployed_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "action" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  FOREIGN KEY ("deployed_by") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("parser_id") REFERENCES "replay_parser_versions" ("id"),
  FOREIGN KEY ("previous_parser_id") REFERENCES "replay_parser_versions" ("id")
);

CREATE TABLE "replay_parser_versions" (
  "id" TEXT NOT NULL,
  "version_label" TEXT NOT NULL,
  "source_text" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'staged',
  "staged_by" TEXT NOT NULL,
  "staged_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deployed_by" TEXT,
  "deployed_at" TEXT,
  "deployment_note" TEXT,
  PRIMARY KEY ("id"),
  UNIQUE ("version_label"),
  FOREIGN KEY ("deployed_by") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("staged_by") REFERENCES "legacy_auth_users" ("id")
);

CREATE TABLE "replay_review_decisions" (
  "id" INTEGER PRIMARY KEY,
  "event_id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "decision" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "authority" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("actor_id") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("event_id", "league_id") REFERENCES "replay_review_events" ("id", "league_id") ON DELETE CASCADE,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "replay_review_events" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "import_id" TEXT NOT NULL,
  "event_key" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "turn_number" INTEGER NOT NULL DEFAULT 0,
  "fingerprint" TEXT NOT NULL,
  "evidence" TEXT NOT NULL DEFAULT '{}' CHECK ("evidence" IS NULL OR json_valid("evidence")),
  "parser_assessment" TEXT NOT NULL DEFAULT 'unknown',
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("id", "league_id"),
  UNIQUE ("import_id", "event_key"),
  FOREIGN KEY ("import_id") REFERENCES "replay_review_imports" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "replay_review_imports" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "replay_id" TEXT NOT NULL,
  "raw_log" TEXT NOT NULL,
  "source_type" TEXT NOT NULL DEFAULT 'historical',
  "imported_by" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "replay_id"),
  FOREIGN KEY ("imported_by") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "replay_review_rule_history" (
  "id" INTEGER PRIMARY KEY,
  "rule_id" TEXT NOT NULL,
  "league_id" TEXT,
  "fingerprint" TEXT NOT NULL,
  "decision" TEXT NOT NULL,
  "rationale" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("actor_id") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("rule_id") REFERENCES "replay_review_rules" ("id") ON DELETE CASCADE
);

CREATE TABLE "replay_review_rules" (
  "id" TEXT NOT NULL,
  "league_id" TEXT,
  "fingerprint" TEXT NOT NULL,
  "decision" TEXT NOT NULL,
  "rationale" TEXT NOT NULL,
  "enabled" INTEGER NOT NULL DEFAULT 1 CHECK ("enabled" IS NULL OR "enabled" IN (0, 1)),
  "created_by" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "fingerprint"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "replays" (
  "replay_id" TEXT NOT NULL,
  "replay_data" TEXT NOT NULL CHECK ("replay_data" IS NULL OR json_valid("replay_data")),
  "created_at" TEXT DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT DEFAULT CURRENT_TIMESTAMP,
  "league_id" TEXT,
  "season_id" TEXT,
  PRIMARY KEY ("replay_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE SET NULL
);

CREATE TABLE "sbl_legacy_audit_log" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "legacy_season_id" TEXT,
  "actor_id" TEXT,
  "action" TEXT NOT NULL,
  "details" TEXT NOT NULL DEFAULT '{}' CHECK ("details" IS NULL OR json_valid("details")),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("actor_id") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("legacy_season_id") REFERENCES "sbl_legacy_seasons" ("id") ON DELETE SET NULL
);

CREATE TABLE "sbl_legacy_identity_suggestions" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "legacy_season_id" TEXT NOT NULL,
  "showdown_username" TEXT NOT NULL,
  "username_key" TEXT NOT NULL,
  "franchise_name" TEXT NOT NULL,
  "match_ratio" REAL NOT NULL,
  "evidence" TEXT NOT NULL DEFAULT '{}' CHECK ("evidence" IS NULL OR json_valid("evidence")),
  "status" TEXT NOT NULL DEFAULT 'pending',
  "created_by" TEXT,
  "reviewed_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TEXT,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "legacy_season_id", "username_key", "franchise_name"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("legacy_season_id") REFERENCES "sbl_legacy_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("reviewed_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL
);

CREATE TABLE "sbl_legacy_replays" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "legacy_season_id" TEXT NOT NULL,
  "replay_id" TEXT NOT NULL,
  "replay_url" TEXT NOT NULL,
  "replay_data" TEXT NOT NULL CHECK ("replay_data" IS NULL OR json_valid("replay_data")),
  "imported_by" TEXT,
  "imported_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "legacy_season_id", "replay_id"),
  FOREIGN KEY ("imported_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("legacy_season_id") REFERENCES "sbl_legacy_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("legacy_season_id") REFERENCES "sbl_legacy_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "sbl_legacy_seasons" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "season_label" TEXT,
  "status" TEXT NOT NULL DEFAULT 'legacy',
  "franchise_snapshot" TEXT NOT NULL DEFAULT '[]' CHECK ("franchise_snapshot" IS NULL OR json_valid("franchise_snapshot")),
  "created_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "name"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE TABLE "sbl_legacy_username_mappings" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "legacy_season_id" TEXT NOT NULL,
  "showdown_username" TEXT NOT NULL,
  "username_key" TEXT NOT NULL,
  "franchise_name" TEXT NOT NULL,
  "mapping_type" TEXT NOT NULL DEFAULT 'manual',
  "status" TEXT NOT NULL DEFAULT 'approved',
  "evidence" TEXT NOT NULL DEFAULT '{}' CHECK ("evidence" IS NULL OR json_valid("evidence")),
  "created_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "account_user_id" TEXT,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "legacy_season_id", "username_key"),
  FOREIGN KEY ("account_user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("legacy_season_id") REFERENCES "sbl_legacy_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "sbl_mvp_ballots" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "week" TEXT NOT NULL,
  "home_team" TEXT NOT NULL,
  "away_team" TEXT NOT NULL,
  "voter_id" TEXT NOT NULL,
  "voter_role" TEXT NOT NULL,
  "first_pick" TEXT NOT NULL,
  "second_pick" TEXT NOT NULL,
  "third_pick" TEXT NOT NULL,
  "submitted_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id", "week", "home_team", "away_team", "voter_id", "voter_role"),
  CHECK (voter_role IN ('coach', 'admin')),
  CHECK (length(trim(first_pick)) BETWEEN 1 AND 100 AND length(trim(second_pick)) BETWEEN 1 AND 100 AND length(trim(third_pick)) BETWEEN 1 AND 100),
  CHECK (lower(trim(first_pick)) <> lower(trim(second_pick)) AND lower(trim(first_pick)) <> lower(trim(third_pick)) AND lower(trim(second_pick)) <> lower(trim(third_pick))),
  FOREIGN KEY ("league_id", "season_id", "week", "home_team", "away_team") REFERENCES "sbl_mvp_matches" ("league_id", "season_id", "week", "home_team", "away_team") ON DELETE CASCADE,
  FOREIGN KEY ("voter_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "sbl_mvp_matches" (
  "league_id" TEXT NOT NULL,
  "season_id" TEXT NOT NULL,
  "week" TEXT NOT NULL,
  "home_team" TEXT NOT NULL,
  "away_team" TEXT NOT NULL,
  "voting_open" INTEGER NOT NULL DEFAULT 0 CHECK ("voting_open" IS NULL OR "voting_open" IN (0, 1)),
  "updated_by" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("league_id", "season_id", "week", "home_team", "away_team"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("updated_by") REFERENCES "legacy_auth_users" ("id")
);

CREATE TABLE "sbl_pokekipe_requests" (
  "request_id" INTEGER PRIMARY KEY,
  "league_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "sbl_season_frozen_snapshots" (
  "season_id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "season_key" TEXT NOT NULL,
  "season_name" TEXT NOT NULL,
  "frozen_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "season_state" TEXT NOT NULL CHECK ("season_state" IS NULL OR json_valid("season_state")),
  "franchise_definitions" TEXT NOT NULL DEFAULT '[]' CHECK ("franchise_definitions" IS NULL OR json_valid("franchise_definitions")),
  "ownership_assignments" TEXT NOT NULL DEFAULT '[]' CHECK ("ownership_assignments" IS NULL OR json_valid("ownership_assignments")),
  "effective_trade_rules" TEXT NOT NULL DEFAULT '{}' CHECK ("effective_trade_rules" IS NULL OR json_valid("effective_trade_rules")),
  PRIMARY KEY ("season_id"),
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("season_id") REFERENCES "league_seasons" ("id") ON DELETE CASCADE
);

CREATE TABLE "showdown_account_aliases" (
  "id" TEXT NOT NULL,
  "league_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "showdown_username" TEXT NOT NULL,
  "username_key" TEXT,
  "created_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id"),
  UNIQUE ("league_id", "username_key"),
  FOREIGN KEY ("created_by") REFERENCES "legacy_auth_users" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "legacy_auth_users" ("id") ON DELETE CASCADE
);

CREATE TABLE "trade_season_settings" (
  "id" INTEGER PRIMARY KEY,
  "active_season" INTEGER NOT NULL,
  "updated_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "league_id" TEXT,
  FOREIGN KEY ("league_id") REFERENCES "leagues" ("id") ON DELETE CASCADE
);

CREATE INDEX "admin_logs_action_type_idx" ON "admin_logs" (action_type);
CREATE INDEX "admin_logs_created_at_idx" ON "admin_logs" (created_at DESC);
CREATE INDEX "admin_logs_league_created_idx" ON "admin_logs" (league_id, created_at DESC);
CREATE INDEX "admin_roster_transactions_scope_idx" ON "admin_roster_transactions" (league_id, season_id, created_at DESC);
CREATE UNIQUE INDEX "draft_picks_active_number" ON "draft_picks" (season_id, pick_number) WHERE (reverted_at IS NULL);
CREATE UNIQUE INDEX "draft_picks_active_pool" ON "draft_picks" (season_id, pool_id) WHERE (reverted_at IS NULL);
CREATE INDEX "draft_picks_season_idx" ON "draft_picks" (season_id, pick_number);
CREATE INDEX "draft_tracker_events_history_idx" ON "draft_tracker_events" (league_id, season_id, pick_number);
CREATE INDEX "franchise_assignments_franchise_idx" ON "franchise_assignments" (league_id, franchise_id);
CREATE INDEX "franchise_assignments_history_idx" ON "franchise_assignments" (league_id, franchise_id, assigned_at DESC);
CREATE INDEX "franchise_assignments_league_idx" ON "franchise_assignments" (league_id);
CREATE UNIQUE INDEX "franchise_assignments_one_active_franchise" ON "franchise_assignments" (league_id, franchise_id) WHERE (status = 'active');
CREATE UNIQUE INDEX "franchise_assignments_one_active_franchise_idx" ON "franchise_assignments" (league_id, franchise_id) WHERE (status = 'active');
CREATE UNIQUE INDEX "franchise_assignments_one_active_user" ON "franchise_assignments" (league_id, user_id) WHERE (status = 'active');
CREATE UNIQUE INDEX "franchise_assignments_one_active_user_idx" ON "franchise_assignments" (league_id, user_id) WHERE (status = 'active');
CREATE INDEX "franchise_assignments_user_idx" ON "franchise_assignments" (league_id, user_id);
CREATE INDEX "franchise_claim_history_franchise_idx" ON "franchise_claim_history" (league_id, franchise_id, changed_at DESC);
CREATE INDEX "franchise_claim_history_lookup_idx" ON "franchise_claim_history" (league_id, user_id, changed_at DESC);
CREATE INDEX "franchise_claim_history_request_idx" ON "franchise_claim_history" (request_id, changed_at DESC);
CREATE INDEX "franchise_mulligan_events_scope_idx" ON "franchise_mulligan_events" (league_id, season_id, franchise_id, created_at DESC);
CREATE INDEX "franchise_requests_franchise_idx" ON "franchise_requests" (league_id, franchise_id);
CREATE INDEX "franchise_requests_league_idx" ON "franchise_requests" (league_id);
CREATE UNIQUE INDEX "franchise_requests_one_pending_user" ON "franchise_requests" (league_id, user_id) WHERE (status = 'pending');
CREATE UNIQUE INDEX "franchise_requests_one_pending_user_franchise" ON "franchise_requests" (league_id, user_id, franchise_id) WHERE (status = 'pending');
CREATE INDEX "franchise_requests_pending_franchise_idx" ON "franchise_requests" (league_id, franchise_id) WHERE (status = 'pending');
CREATE INDEX "franchise_requests_user_idx" ON "franchise_requests" (league_id, user_id);
CREATE INDEX "franchise_trade_limits_league_season_idx" ON "franchise_trade_limits" (league_id, season_id);
CREATE INDEX "franchises_claim_state_idx" ON "franchises" (league_id, claim_state);
CREATE INDEX "franchises_league_idx" ON "franchises" (league_id);
CREATE INDEX "franchises_league_status_idx" ON "franchises" (league_id, status);
CREATE INDEX "league_member_preferences_league_idx" ON "league_member_preferences" (league_id);
CREATE INDEX "league_members_league_status_idx" ON "league_members" (league_id, status);
CREATE INDEX "league_members_requested_franchise_idx" ON "league_members" (requested_franchise_id) WHERE (requested_franchise_id IS NOT NULL);
CREATE INDEX "league_members_user_idx" ON "league_members" (user_id);
CREATE INDEX "league_replays_league_idx" ON "league_replays" (league_id);
CREATE INDEX "league_replays_league_season_idx" ON "league_replays" (league_id, season_id);
CREATE INDEX "league_season_memberships_user_idx" ON "league_season_memberships" (league_id, user_id, updated_at DESC);
CREATE INDEX "league_trade_rules_season_idx" ON "league_trade_rules" (season_id, league_id);
CREATE INDEX "match_prep_items_scope_idx" ON "match_prep_items" (user_id, league_id, season_id, opponent_key, created_at DESC);
CREATE INDEX "match_prep_notes_history_idx" ON "match_prep_notes" (user_id, league_id, season_id, scope_key, updated_at DESC);
CREATE INDEX "match_prep_notes_league_season_idx" ON "match_prep_notes" (league_id, season_id, updated_at DESC);
CREATE UNIQUE INDEX "match_prep_notes_user_league_season_scope_week_uidx" ON "match_prep_notes" (user_id, league_id, season_id, note_type, scope_key, week_key);
CREATE INDEX "pokemon_catalog_base_species_idx" ON "pokemon_catalog" (lower(base_species));
CREATE INDEX "pokemon_catalog_name_idx" ON "pokemon_catalog" (lower(name));
CREATE INDEX "pokemon_catalog_version_idx" ON "pokemon_catalog" (source_version);
CREATE INDEX "pokemon_learnsets_move_idx" ON "pokemon_learnsets" (move_id, source_version);
CREATE INDEX "pokemon_learnsets_species_idx" ON "pokemon_learnsets" (pokemon_id, source_version);
CREATE INDEX "pokemon_moves_name_idx" ON "pokemon_moves" (lower(name));
CREATE UNIQUE INDEX "profiles_team_approved_unique" ON "profiles" (team_name) WHERE (status = 'approved');
CREATE UNIQUE INDEX "profiles_username_lower_unique" ON "profiles" (lower(username)) WHERE ((username IS NOT NULL) AND (trim(username) <> ''));
CREATE INDEX "replay_review_decisions_event_idx" ON "replay_review_decisions" (event_id, id DESC);
CREATE INDEX "replay_review_events_lookup" ON "replay_review_events" (league_id, fingerprint);
CREATE UNIQUE INDEX "replay_review_global_rule_unique" ON "replay_review_rules" (fingerprint) WHERE (league_id IS NULL);
CREATE INDEX "replay_review_imports_league_idx" ON "replay_review_imports" (league_id, created_at DESC);
CREATE INDEX "replays_league_id_idx" ON "replays" (league_id);
CREATE INDEX "replays_league_season_idx" ON "replays" (league_id, season_id);
CREATE INDEX "sbl_legacy_audit_log_idx" ON "sbl_legacy_audit_log" (league_id, created_at DESC);
CREATE INDEX "sbl_legacy_replays_season_idx" ON "sbl_legacy_replays" (league_id, legacy_season_id, imported_at DESC);
CREATE INDEX "sbl_legacy_seasons_league_idx" ON "sbl_legacy_seasons" (league_id, created_at DESC);
CREATE INDEX "sbl_legacy_username_account_idx" ON "sbl_legacy_username_mappings" (league_id, legacy_season_id, account_user_id);
CREATE INDEX "sbl_legacy_username_key_idx" ON "sbl_legacy_username_mappings" (league_id, username_key);
CREATE UNIQUE INDEX "sbl_mvp_one_admin_per_game" ON "sbl_mvp_ballots" (league_id, season_id, week, home_team, away_team) WHERE (voter_role = 'admin');
CREATE INDEX "sbl_pokekipe_requests_created_idx" ON "sbl_pokekipe_requests" (created_at);
CREATE INDEX "sbl_season_frozen_snapshots_league_idx" ON "sbl_season_frozen_snapshots" (league_id, frozen_at);
CREATE INDEX "showdown_alias_owner_lookup" ON "showdown_account_aliases" (league_id, user_id);
CREATE INDEX "site_admins_status_idx" ON "site_admins" (status);
CREATE INDEX "site_change_log_created_idx" ON "site_change_log" (created_at DESC);
CREATE INDEX "site_change_log_version_idx" ON "site_change_log" (build_version, created_at DESC);
CREATE UNIQUE INDEX "site_change_log_version_title_uidx" ON "site_change_log" (build_version, title);
CREATE INDEX "trade_requests_league_season_idx" ON "trade_requests" (league_id, season_id, created_at DESC);
CREATE UNIQUE INDEX "trade_season_settings_league_uidx" ON "trade_season_settings" (league_id) WHERE (league_id IS NOT NULL);

-- These views expose global Pokemon catalogue versions only. Implement access checks in the Worker.
CREATE VIEW "pokemon_catalog_active" AS SELECT p.* FROM "pokemon_catalog" p JOIN "pokemon_catalog_meta" m ON (m."singleton"=1 AND p."source_version"=m."active_version");
CREATE VIEW "pokemon_moves_active" AS SELECT p.* FROM "pokemon_moves" p JOIN "pokemon_catalog_meta" m ON (m."singleton"=1 AND p."source_version"=m."active_version");
CREATE VIEW "pokemon_learnsets_active" AS SELECT p.* FROM "pokemon_learnsets" p JOIN "pokemon_catalog_meta" m ON (m."singleton"=1 AND p."source_version"=m."active_version");

-- There are intentionally no user-facing API endpoints, credentials or data inserts in this file.
