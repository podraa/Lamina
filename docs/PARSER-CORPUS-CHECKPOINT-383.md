# CP4.383: v2.32 corpus acceptance and v2.33 candidate

The latest authorized browser export compares v2.22 and v2.32. All 139 replay IDs and raw-log SHA-256 hashes match the preceding v2.31 export (121 historical, 18 current). Each record is validated/read-only/test-only. Exact candidate checksum: 2ef13ebd0a21d2d5c2b037a2f369dea497c1c9da641b0f15887b16110de2ebb3. Direct comparison of candidate evidence shows seven HP-flow changes only, plus the corresponding baseline comparison section flags. No competitive statistic changes, candidate invariant failures, invalid HP events, or RNG evidence changes.

Unknown-source damage groups: v2.30 26, v2.31 11, v2.32 4. All seven expected self-orb groups resolved. Remaining:
- Ceruledge: 13% of max HP, one poison tick. Hazard-origin record identifies same-team Glimmora on turn 19 after side conditions were transferred. v2.33 retains that setter's physical identity in a dedicated same-side status HP-flow ledger. Competitive damage, kills, assists and opponent status provenance remain unchanged.
- Comfey: 42% of max HP, seven burn ticks; bare status event on turn 10.
- Quaquaval: 6%, one burn tick; bare status event on turn 10.
- Dracovish: 12%, two burn ticks; bare status event on turn 23.

The three burn events follow the affected Pokémon's own move; a contact-triggered ability is possible but is not established by this export. Do not infer a hidden ability or credit the currently active opponent. Inspect raw logs before changing attribution. The 36 unknown-source between-entry recovery groups are unchanged and remain honest unknowns without explicit evidence.

v2.33 acceptance: exactly one expected source-only poison group correction, preserving all damage quantities, other evidence, and competitive statistics. Tests cover side-condition swap, persistent identity after switches and hazard removal, and clearing provenance on cure. No production activation/reprocessing. Independent raw-log validation and adjusted luck remain v3.0 gates.

## Consolidated non-luck pass

The 139-replay v2.32 export contains 72 between-entry gains across 36 recovery groups; 37 replays have unknown HP-flow sources, and 11 identity warnings (five preidentified Illusions, five Illusion reveals, one Transform). No truncated ability ledger. These warnings are review evidence, not established defects. Public .log retrieval of the three remaining burn cases was unavailable; no source is assigned on speculation.

Keep the combined candidate v2.33 on the existing unmerged PR. In addition to the transferred Toxic Spikes fix, capture explicitly tagged off-field Regenerator heals when the bench nickname resolves uniquely on the correct side, a known HP baseline exists, and the maximum HP matches. Update the bench snapshot to prevent double counting on re-entry. Do not claim this resolves untagged recovery gains. No competitive credit or luck changes intended.

Testing Hub adds a non-luck acceptance summary and opt-in private review bundle containing exact checksum-verified raw logs and audit records, using existing admin-only acquisition. No access tokens copied; original log may contain player names and other private battle details. Export only to authorized reviewers. The offline runner can compare subsequent versions on this corpus without repeated browser tests. Missing logs, duplicates, incomplete coverage and invariant failures must be visible.

Single combined review gate: compare v2.32/v2.33; check zero unexpected competitive-stat changes and no luck changes, validate the same-team poison and explicitly tagged recovery cases, review the three burns and all unresolved recovery with raw logs, inspect Illusion/Transform and roster/form ownership evidence, and retain unknowns when replay protocol cannot establish causation. No production activation or reprocessing. Raw-log review remains a blocker to declaring non-luck correctness complete. 
