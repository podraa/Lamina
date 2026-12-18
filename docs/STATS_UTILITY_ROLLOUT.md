# Stats utility rollout

The Stats views are consolidated into Battle record, Damage and Utility, retaining the five top-level destinations. Utility metrics are observed events and actual recipient-max-HP percentages, not a utility score. Season rankings default to three appearances (entered battles for utility); week rankings default to one. Missing or partially attributable samples stay outside rankings. A positive partial amount is labelled recorded.

## Data and deployment

New replay imports and explicitly requested existing replay reprocessing attach a bounded, versioned utility-evidence sidecar to the existing replay JSON. There is no migration or automatic reprocess; the official parser output, league results, MVP, achievement and luck formulas are untouched. Existing HP-flow records can contribute observed HP changes without a sidecar. Historical placement/pivot/removal counts are unavailable until separately derived from verified raw logs. Unsupported formats and unverified actor identities fail closed; team-side observations are retained without individual credit.

Hazard placements count confirmed opposing side-start events, including additional layers, not presence or damage. Pivot events count successful tagged departures. Removal counts own-side hazard types actually cleared by an explicit move; absorption and transfers are not removal credit. Ally healing counts distinct same-franchise endpoints in the existing Team support HP-flow category; self-healing and HP redistribution are separate. Damage source metrics are actual attributed HP-flow amounts, not differences between parser aggregates. Missing coverage is intentionally conservative, including unknown actor evidence.

The public Stats projection and permission-checked Prep projection expose aggregate measurements only. Prep shows at most three positive observed counts; franchise habits are historical, while its Pokémon scouting evidence follows existing ownership episode selection. No private raw replay content or queue information is exposed.

A separate read-only historical sidecar backfill should be designed and corpus-audited before applying it to production records. Do not batch reprocess production merely to fill utility boards.

## Verification

Test cases cover completed pivots, explicit removal, ambiguity/Illusion, opposing copies of the same species, ally vs self healing, legacy evidence, HP-flow source categories, measured zero vs unknown, team-level unallocated events, and minimum entered-game ranking. Run npm test and the staging CI before merging.
