# Achievement analytics

Site Admin Hub → Achievement analytics is read-only and restricted to authorized site admins on the server. The default scope is the whole platform; the selected league is also available. Both account and achievement views use the same snapshot.

Unlock rate = unique sign-in-eligible accounts with a verified achievement / unique sign-in-eligible accounts with active league membership in that scope. Zero-unlock accounts are included; a member in two leagues counts once platform-wide. This is observed prevalence, not per-battle probability or a new rarity classification. In the selected league, battle achievements are league-specific and account-wide discoveries remain visible for the selected cohort. Platform-wide battle achievements are deduplicated across leagues and seasons, including earlier valid earned awards of current eligible members.

Verified live ledger awards respect the collection's replay/fixture source gate. Deleted or changed sources and private historical testing awards do not count. Secret discovery awards derive from durable artifact claims; locked secret definitions are available only in this privileged tool. No extra database migration, telemetry, or award writes. Missing storage or exceeded safe result limits is unavailable, not a fabricated zero or partial rate.
