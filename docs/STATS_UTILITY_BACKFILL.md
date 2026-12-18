# Historical utility evidence

Site Admin → Infrastructure → Historical utility evidence. Select an active season, refresh the plan, audit the missing evidence, review aggregate counts and unallocated events, then explicitly confirm Apply. Each request handles at most four replays. Stop after the current batch or refresh the plan to retry. Users with league-only administration cannot access the operation.

Only canonical, valid, unique published-fixture records in an active league and season are eligible. A duplicate fixture, unresolved alias, unsupported format, missing log, identity mismatch, incomplete evidence or stale preview is not silently accepted. Conflicting replay stores block the season until reconciled. Legacy-only records, inactive seasons, and any existing non-null utility sidecars are not modified. No migration, core parser install, replay reprocessing, award evaluation, or score updates are required.

The server derives actor evidence from the official replay log, compares participants and winner against the processed record, independently reconciles raw protocol counts and team-level evidence, and binds the audit proof to the old full record, season snapshot and source log. Apply rederives the evidence, verifies the same proof, and adds only the utilityEvidence field using a compare-and-swap update. An audit log records opaque tokens and aggregate counts. A unique guarded audit marker and the exact updated JSON are verified inside the same D1 transaction. D1 change-count metadata and changes() are not used to decide success. Ambiguous source attribution remains unallocated; missing HP evidence is not fabricated or reprocessed.

## Offline evidence audit (2026-12-18)

The local-only command `node tools/audit-utility-sidecar-corpus.mjs PRIVATE_EXPORT.json` validated all 148 logs from the private replay-review corpus, including stored log hashes and unique records. All 5,096 numeric reconciliation checks passed.

| Metric | Protocol total | Unallocated actor events |
|---|---:|---:|
| Completed pivots | 345 | 17 |
| Hazards placed | 222 | 30 |
| Own hazard types cleared | 84 | 5 |
| Other hazard types cleared | 6 | 0 |
| Own clearance turns | 76 | 5 |

No raw replay content or identities are committed. These are offline corpus results, not a report of production data mutation. The existing parser HP-ledger audit is documented separately in UTILITY-OUTCOMES.md. The backfill reuses stored HP-flow facts exactly as they were; unavailable older HP evidence stays unknown. A private replay export is not required for the production admin tool.
