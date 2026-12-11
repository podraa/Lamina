# Core parser v3.0 acceptance (luck frozen)

Scope: finish non-luck parser work before returning to the separate luck branch. PR #203 is draft; do not merge it into core acceptance. Candidate core v2.34 unchanged, Git blob d2d0306871e2102c2655577db229774f1d082d98, SHA-256 18172660666814b08afce18d6ba18d11fbd2ee53f43076ccf78462495c99f37c.

## Fresh independent run, 2026-12-11
Ran `node tools/audit-core-parser.mjs PRIVATE_BUNDLE public/parser-v2.34.js` locally, using 139 original checksum-matched logs. Passed all 139, zero integrity failures, parser failures or audit issues. Reconciled raw preview counts, per-side entry/faint and move-name counts, winner and turn counts; matched explicit item (401) and ability (457) event names to the correct side; paired KO and death records and checked damage/HP invariants. Totals: 1206 KOs, 1232 faints, 509 assists, 3273 entries, 5702 moves, 4001 turns, 163157 observed HP-token damage, 140339 credited direct and 17734 credited indirect. Zero unknown-source damage groups. 36 unknown-source recovery groups (72 observed gains) retain amounts without claiming source. One previously unresolved Sandstorm faint independently reconciled: same-side explicit weather setter, lethal tagged damage, no opposing KO. Added synthetic tests for same-side weather, opposite-side misassignment, duplicate/tampered/missing logs (3/3 passed locally). Private raw logs never committed.

## Gates
- Passed: raw protocol counts and integrity; aggregate observed core accounting; KO/death log consistency; known corpus non-luck damage defects addressed.
- Pending: semantic review of individual item and ability ownership and rare mechanics beyond side-level evidence, independent assist/provenance and identity validation, current league roster/fixture mapping, live read-only comparison and controlled activation/reprocessing with preserved fixtures/MVP ballots. Full branch CI and live verification required before stable v3.0.
- Observability limit: untagged historical bench healing cannot be made certain by guessing. Explicitly distinguish unknown origin from missing HP. A passing audit is not 100% semantic correctness; 100% completion means all supported acceptance gates closed, unsupported/unobservable cases explicitly documented, and no unresolved known defects.

No luck modifications, production activation or live reprocessing in this checkpoint.
