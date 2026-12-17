# Utility outcomes v1 (isolated development)

Goal: meaningful role-specific observed outcomes, not a weighted universal utility score. No production parser changes or public rankings in this first slice.

## Definitions
- Hazards: successful placement protocol events on affected side (not attributed to setter), entries while hazards are present (not necessarily affected by them), explicit own and other-side condition types cleared by a move, Toxic Spikes absorption, forced entries, transferred conditions. Count a removal of Spikes as one condition type, not an inferred number of layers. A turn with own-side clearance counts once even if several types are removed. Unmatched ends and unknown removal sources remain separate.
- Screens: successful placements and observed turn starts with at least one screen present. These are not attacks protected or damage prevented. Do not infer counterfactual prevented HP from rounded HP changes.
- Pivots: completed entries explicitly tagged with a supported pivot move, separated by move. Do not count attempted moves or infer successful pivots from an untagged switch. Baton Pass and Shed Tail are included as tagged move-mediated entries; no assertion about the value of the resulting position. Actor credit is supported when the explicitly tagged pivot follows a matching move by the departing active stint in the same turn. A missing or stale move, uncertain preview or unresolved Illusion remains at team level.
- Actual hazard damage, burn/poison damage and ally HP restoration: aggregate existing supported HP-flow rows, in recipient-max-HP percentage units. Only existing supported opposing sources get damage credit; hazard source attribution inherits the core parser's existing policy, not per-layer ownership. Team support separates actual restoration to distinct known allies from self-healing and missing attribution; excludes terrain. Source species still require the authoritative league roster resolver before public use.
- Forced entries are explicit drag events on the affected side, not a claim about why the opponent voluntarily switched. No counterfactual or universal score.

## Acceptance audit (2026-12-17)
Exact v2.41 parser SHA-256 bbf7eafe0e58f054fdd36d2f6c44a5a634b6bee243635a80c2850e6c98858b49. Utility source Git blob 7145496ce5a19895350cfad503ae724a8ddb0639. 148/148 private replays executed with matching hashes. Raw regex counts independently reconciled per replay for placement, tagged removal, pivot and forced-entry events. 888 source-total balance checks passed. No unmatched condition ends or missing HP-flow evidence. This checks reproducible protocol extraction and existing ledger aggregation, not independently reconstructed per-layer hazard attribution.

- 222 hazard placement events; 772 entries with hazards present; 84 own-side condition types removed by move across 76 clearance turns; 6 other-side condition types removed by move; 4 Toxic Spikes absorptions; 4 unallocated hazard ends; 1 side transfer.
- 128 screen placements; 567 turn starts with screens active.
- 345 completed tagged pivots: 156 U-turn, 56 Volt Switch, 54 Parting Shot, 43 Flip Turn, 20 Chilly Reception, 11 Baton Pass, 5 Teleport.
- 29 forced entries, 13 with hazards present.
- Observed HP ledger: 7345% hazard damage received (7296% credited to opposing sources, 49% not credited to opposing sources); 7212% burn/poison damage received (7045% credited to opposing sources); 1655% team-support healing received, of which 967% credited to distinct known allies. These totals sum recipient-relative HP percentages across games and are not raw HP or prevention estimates.

Re-run privately: `node tools/audit-utility-private-corpus.mjs PRIVATE_EXPORT.json`. Never commit raw logs, private replay IDs or per-replay exports.

## Individual Pokémon attribution
A separate read-only actor extractor follows active stints rather than nicknames alone. Pivot credit is assigned to the departing actor; clearance credit follows explicit move/source tags. Form changes and Transform do not overwrite the entry identity, and an explicit Illusion reveal corrects that physical stint; unrevealed possible disguises remain unallocated rather than guessing. Future public projection must still resolve the entry species against the authoritative league roster and withhold ambiguous forms.

Local 148-replay validation: 2,368 exact actor/team balance assertions passed. 328 of 345 completed pivots, 79 of 84 own-side hazard condition removals, all 6 other-side removals and 71 of 76 own-clearance turns were attributed to observed Pokémon stints. Remaining events are retained at team level. These are attribution completeness results, not proof that every possible Illusion/form sequence is covered.

## Next gate
Integrate a scoped role-based public projection with sample sizes, replay links, metric definitions and missing-data handling. Validate scoped source-level identity projection; evaluate opposing boost removal, actual disruption and weather/terrain coverage before expanding public metrics. Do not publish missing legacy evidence as zero, expose private raw logs, or alter official scores. No production activation from this evidence-only module.
