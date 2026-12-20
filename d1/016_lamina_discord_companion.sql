-- Opt-in Discord imports and commands. No existing season or roster data changes.
CREATE TABLE IF NOT EXISTS lamina_discord_companion (
 league_id TEXT PRIMARY KEY,
 connection_revision TEXT NOT NULL,
 guild_id TEXT NOT NULL,
 results_channel_id TEXT NOT NULL,
 trade_channel_id TEXT,
 replay_enabled INTEGER NOT NULL DEFAULT 0 CHECK (replay_enabled IN (0,1)),
 trade_enabled INTEGER NOT NULL DEFAULT 0 CHECK (trade_enabled IN (0,1)),
 commands_enabled INTEGER NOT NULL DEFAULT 0 CHECK (commands_enabled IN (0,1)),
 application_id TEXT,
 verify_key TEXT,
 enabled_at INTEGER NOT NULL,
 last_scan INTEGER,
 last_status TEXT,
 lease_until INTEGER NOT NULL DEFAULT 0,
 lease_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS lamina_discord_companion_commands_guild
 ON lamina_discord_companion(guild_id) WHERE commands_enabled=1;
CREATE UNIQUE INDEX IF NOT EXISTS lamina_discord_companion_trade_channel
 ON lamina_discord_companion(trade_channel_id) WHERE trade_channel_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS lamina_discord_inbox (
 league_id TEXT NOT NULL,
 season_id TEXT NOT NULL,
 connection_revision TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('replay','trade')),
 source_key TEXT NOT NULL,
 channel_id TEXT NOT NULL,
 message_id TEXT NOT NULL,
 posted_at INTEGER NOT NULL,
 payload TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','dismissed','handled')),
 PRIMARY KEY(league_id,season_id,connection_revision,kind,source_key)
);
CREATE INDEX IF NOT EXISTS lamina_discord_inbox_pending
 ON lamina_discord_inbox(league_id,season_id,connection_revision,kind,state,posted_at);
CREATE TABLE IF NOT EXISTS lamina_discord_streams (
 league_id TEXT NOT NULL,
 connection_revision TEXT NOT NULL,
 season_id TEXT NOT NULL,
 channel_id TEXT NOT NULL,
 checked_at INTEGER NOT NULL,
 PRIMARY KEY(league_id,connection_revision,season_id,channel_id)
);
