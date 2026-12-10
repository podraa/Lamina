# CP4.383: v2.32 corpus acceptance and v2.33 candidate

The latest authorized browser export compares v2.22 and v2.32. All 139 replay IDs and raw-log SHA-256 hashes match the preceding v2.31 export (121 historical, 18 current). Each record is validated/read-only/test-only. Exact candidate checksum: 2ef13ebd0a21d2d5c2b037a2f369dea497c1c9da641b0f15887b16110de2ebb3. Direct comparison of candidate evidence shows seven HP-flow changes only, plus the corresponding baseline comparison section flags. No competitive statistic changes, candidate invariant failures, invalid HP events, or RNG evidence changes.

Unknown-source damage groups: v2.30 26, v2.31 11, v2.32 4. All seven expected self-orb groups resolved. Remaining:
- Ceruledge: 13% of max HP, one poison tick. Hazard-origin record identifies same-team Glimmora on turn 19 after side conditions were transferred. v2.33 retains that setter's physical identity in a dedicated same-side status HP-flow ledger. Competitive damage, kills, assists and opponent status provenance remain unchanged.
- Comfey: 42% of max HP, seven burn ticks; bare status event on turn 10.
- Quaquaval: 6%, one burn tick; bare status event on turn 10.
- Dracovish: 12%, two burn ticks; bare status event on turn 23.

The three burn events follow the affected Pokémon's own move; a contact-triggered ability is possible but is not established by this export. Do not infer a hidden ability or credit the currently active opponent. Inspect raw logs before changing attribution. The 36 unknown-source between-entry recovery groups are unchanged and remain honest unknowns without explicit evidence.

v2.33 acceptance: exactly one expected source-only poison group correction, preserving all damage quantities, other evidence, and competitive statistics. Tests cover side-condition swap, persistent identity after switches and hazard removal, and clearing provenance on cure. No production activation/reprocessing. Independent raw-log validation and adjusted luck remain v3.0 gates.
