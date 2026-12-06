# Lamina replay parser acceptance plan

Recovered from the November 20 Replay Parser Lab plan and subsequent parser releases. This is the durable workplan for the single authoritative parser, not a claim of complete validation.

## Contract
- Read raw Showdown protocol logs, including private replay JSON where the importer is authorized. Keep league, season, fixture, replay ID and parser checksum scoped by the Worker. No raw replay interpretation in client views.
- Distinguish actual physical identity, roster identity and temporary appearance. Preserve permanent Mega/Primal variants, Illusion/Transform ownership, stable nicknames and historical roster evidence; never guess across ambiguous movements.
- Brought = team preview slot once per game; sent-in games = at least one entry; sentOut = actual switch/drag events including leads. Non-opening entries include forced replacements; active-turn records are a separate metric.
- Track direct and indirect credited HP loss, received HP loss and uncredited loss separately; never infer missing HP or overkill. Current stored damage units follow the existing HP-token contract. Different HP denominators/format and max-HP changes still require real-replay validation.
- Credit KO only from established lethal damage or independently evidenced faint-causing effect. Unknown, self-inflicted or unsupported effects do not inherit stale attackers. Preserve finishing damage (null when unknown), victim, cause and turn.
- Preserve status source on the physical Pokémon across switches; clear on cure/faint. Toxic/Toxic Spikes, burn, hazards, delayed attacks, weather and lingering effects require confirmed origin, removal and expiry handling.
- Assists: existing healing-adjusted threshold max(25, 50 * initialHP / availableHP) percent of victim HP pool. Exclude killer, duplicate credit and victim side. Item-removal and explicitly evidenced Healing Wish/Revival Blessing support may qualify. Do not manufacture damage. Support policy remains league-admin reviewable.
- Items: confirmed/inferred evidence, actual loss vs reveal, removal/consumption/transfer, no speculative item from one heal.
- Observed moves, hits, misses, targets, damage ranges and critical-hit evidence. Luck scores must distinguish deterministic, known probabilistic and unknown outcomes; never present base accuracy as exact battle probability where modifiers are unknown.
- Misc records, stats and Match Prep must consume accepted canonical replay facts only. Removed and non-fixture replays excluded. Preserve fixtures and MVP ballots when reprocessing.
- Site admins select and activate checksum-reviewed parser versions. League admins review individual event correctness; old parser remains available for rollback.

## CP4.269 implementation and tests
Parser 2.10 retains 2.9 bytes and registry selection. New targeted tests cover repeated send-outs, failed/removed hazards, explicit burn and self burn, stale lethal attribution, unknown HP, two-target sethp and duplicate item/faint handling. New damage/KO reconciliation fields and finishing-hit damage are recorded. The offline audit utility compares candidate and baseline with per-Pokémon diffs, ledger invariants and optional human-authored expectations. See `tools/audit-replay-corpus.mjs`.

## Release acceptance gates (not all passed yet)
1. CI full regression suite, new version scenarios and Cloudflare dry run pass.
2. Recover original 121 raw replay corpus and supplement with current league examples. Compare 2.9 and 2.10 on identical immutable logs. Record counts and parser hashes. All failures, unexplained diffs and attribution warnings reviewed against raw logs, not only a successful parse.
3. Expand expected outcomes for poison/burn after switches, hazards including Court Change/multiple layers, weather changes, delayed and lingering damage, recoil/self KOs, ability/item contact, Destiny Bond/Perish Song, healing and revival, doubles/spread/multi-hit, permanent and temporary forms, Illusion/Transform, nickname ambiguity and missing data. Verify no duplicate assists and correct HP denominator.
4. Review item classification, luck probability modifiers (accuracy/evasion, abilities/items/weather/terrain, multi-hit), move and secondary evidence, active turns and every misc counter. Unknown probabilities stay unscored; counterfactual damage/set inference remains separate from observed facts. Current parser has approximate/unsupported mechanics; a passing invariant alone is not semantic correctness.
5. Live read-only comparison with current accepted fixture replays, including the reported Mega Delphox/Excadrill, Air Balloon test game and combined-switch example. Verify current roster/fixture scoping, removed records and historic identity. Review diffs before activation.
6. Site-admin activation, reprocess accepted season replays, confirm Stats, Match Prep and MVP without affecting historical ballots, fixture results or old parser assets. Only after verified live acceptance label the release stable.

The raw 121-replay archive and live D1 credentials were not accessible during CP4.269 development. Do not mark the corpus or live acceptance gates as complete without evidence.

Protocol reference: https://github.com/smogon/pokemon-showdown/blob/master/sim/SIM-PROTOCOL.md

## CP4.270 read-only live validation
League Admin > Replays > Replay Parser Lab runs selected reviewed baseline and candidate against identical existing raw replay logs. Compare with saved results; expand numeric differences, changed evidence sections, parser warnings and attribution invariants, and export a bounded JSON audit. This never activates the parser or writes results. A no-difference report is not proof of semantic correctness. Review against raw replays before activation; historical corpus and live acceptance remain outstanding until actually run.


## v2.16 Life Orb self-KO assists

Only an explicitly tagged lethal Life Orb damage event invokes this rule; it never credits a kill. An opponent receives one assist per faint for >=25% max-HP lifetime damage, >=10% remaining damage, or strictly enough remaining damage to have survived nominal recoil. Healing scales remaining contributions proportionally across the entire deficit, including self/unknown damage. Full healing clears only remaining contributions. Known lifetime damage persists across revival; remaining contributions reset at faint. Public 100/48-unit health bars estimate recoil at 10%; exact denominators use floored recoil. Invalid HP clears uncertain remaining damage, not known lifetime damage. Independent ordinary KO/item-removal rules are unchanged for non-Life-Orb faints. Audit exports include awarded and rejected candidates and threshold evidence.


## v2.17 entry poison and omitted charge targets

Confirmed Toxic Spikes can attribute bare poison status during switch-in, not after a new move/turn or when an explicit unrelated source exists. Toxic Debris ability events can supply the hazard setter. Untagged damage after a recognized charging attack can resolve an omitted or side-only target when exactly one opposing active slot exists and the action has not failed. Explicit delayed-hit evidence takes precedence. Audit includes faint-time HP, last move and last damage evidence; uncredited faint targets included in relevant damage traces. Regieleki remains unverified pending original evidence.


## CP4.279 independent Site Admin Parser Testing Hub

Use Site Admin > Parser Testing Hub to compare reviewed parser versions on arbitrary completed Showdown raw logs or public/private replay links. Load historical IDs from available legacy replay tables, or upload original logs/JSON manifests. This test endpoint performs no D1 writes, does not call activation or match import, and does not require a league/season context. Raw logs are not persisted; the queue lives in the current page session. Audit results include the raw log SHA and both parser checksums, but omit raw logs and private replay passwords. Historical availability depends on retained IDs and Showdown accessibility; export original logs separately for reproducibility. Ties/incomplete games are not accepted by the current parser contract. Acceptance still requires manual semantic review, not merely invariant success.


## CP4.280 testing consolidation

The league-level Replay Parser Lab is retired, including the legacy validation action (returns HTTP 410). Site Admin > Parser Testing Hub is the only parser testing interface. Normal league replay import, editing, deletion and active-parser reprocessing remain unchanged. The site-wide test hub is read-only and does not modify competitive data.


## CP4.282 / v2.19 guaranteed critical hits

Flower Trick and existing guaranteed-crit moves are excluded from team/Pokémon luck, Misc critical-hit counts and critical-hit calculator review cases. Actual damage, KO credit and factual per-move critHits metadata remain unchanged. Explicit Laser Focus, Merciless against poisoned targets and observable modern critical-stage combinations are also excluded. Unknown hidden items/abilities are not guessed. Full historical probability modelling and complex transferred/suppressed states remain future work. Reprocess with v2.19 after activation and audit.


## CP4.283 / v2.20 HP accounting

Recognize observed untagged self expenditure, Disguise loss, original Wish and Healing Wish users, confirmed Synchronize reflections, and explicit Regenerator. Unexplained between-entry healing remains unknown. Substitute hit and break counts are separate from actual HP loss; exact absorbed HP is not invented. Pain Split redistribution is reported separately and excluded from conventional damage-healed leaderboard. Conflicting known stored battle lengths are now detected during replay reconciliation; the actual 54-turn replay parses correctly and the origin of the reported 59 remains unverified. No live records are modified by this release.
