-- Site-wide release spotlight; one acknowledgement per account per launch.
CREATE TABLE IF NOT EXISTS lamina_release_spotlight (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 generation INTEGER NOT NULL DEFAULT 0 CHECK(generation>=0),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 published_at TEXT
);
INSERT OR IGNORE INTO lamina_release_spotlight(singleton) VALUES(1);
CREATE TABLE IF NOT EXISTS lamina_release_spotlight_seen (
 generation INTEGER NOT NULL CHECK(generation>0),
 user_id TEXT NOT NULL,
 seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(generation,user_id),
 FOREIGN KEY(user_id) REFERENCES legacy_auth_users(id) ON DELETE CASCADE
);
