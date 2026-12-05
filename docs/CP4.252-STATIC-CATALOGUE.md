# CP4.252 Static Pokémon catalogue

The catalogue is public reference data. Application state, permissions and user data stay in D1. No catalogue table is deleted or modified. The existing authenticated catalogue API and damage calculator use one static-first snapshot, with D1 fallback only when a manifest is absent or the operator explicitly disables the static source. Corrupt assets fail closed. Exact form IDs and source strings are preserved, but cross-generation learnability is not verified metagame legality.

## Operator: publish once from the original backup

Use a clean, current Git checkout of podraa/Lamina on cloudflare-staging, Node 22+, the original PostgreSQL archive (default Downloads/battle-tower-backup.dump), and installed pg_restore (default PostgreSQL 19 on Windows; override using --pg-restore). Run:

    node tools/build-static-catalogue.mjs --publish

If the backup is elsewhere, add --dump "C:\path\backup.dump". Omit --publish to generate and verify locally without a Git commit or remote writes. The tool only extracts four Pokémon catalogue tables and emits whitelisted public fields from the active source version. No account table, raw dump, raw_data or credentials enter the assets. The manifest counts, unique exact keys and parent references must agree before output. Each file is hashed, and a full reverse-index parity check runs before publish and on every Wrangler build. The immutable snapshot directory is content-addressed. --publish checks the repository, branch, clean working tree and remote HEAD, stages only the generated snapshot and manifest, commits and pushes them for the existing Cloudflare Git deployment. No D1 import is needed.

Verify Cloudflare deployment succeeded; open Site Admin Hub > Infrastructure readiness. Catalogue should identify a static snapshot with exact counts. Test move search, exact forms, Match Prep move evidence and damage scenarios. Missing roster forms are reported; absence of exact learnsets is not fabricated. Do not retire existing D1 catalogue data until full live acceptance and a backup. Set LAMINA_STATIC_CATALOGUE_ENABLED=false for rollback; this intentionally returns to the previous D1 dataset, which may have incomplete learnsets. No database mutations on rollback.

Assets are public reference files, and authenticated API requests continue to require normal authorization; this eliminates catalogue table reads but not authentication DB reads or Worker API requests. Build verification checks every learnset; the runtime audit checks the manifest, profile and move counts, reverse index and roster coverage without fetching thousands of files.
