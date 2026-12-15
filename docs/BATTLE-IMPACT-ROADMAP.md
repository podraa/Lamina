# Battle Impact Research roadmap and checkpoint register
2026-12-07, Melbourne. Research branch only; draft PR #108. Never merge or deploy through ordinary releases. Canonical gates: BATTLE-IMPACT-PROTOCOL-2026-12-07.md. Amendments must be numbered and dated before held-out inspection.

## Checkpoints
- R0: protocol and offline directory auditor implemented; prior CI pass reported. No empirical gates passed.
- R1: Hub acquisition adapter and offline bundle auditor / raw protocol event staging implemented. Fresh CI pending. No authenticated live acquisition performed in this checkpoint. User-reported inventory: 121 historical + 17 current = 138 unique; not independently reconciled or verified compatible.
- R2: acquire private bundle; reconcile scope overlap, missing IDs, duplicate hashes and unavailable logs; obtain complete historical census including archived league_replays and match-time league/season associations. Document access authorization and missingness.
- R3: independently approve actual ruleset and pinned simulator revision; quantify compatible completed battles, inspect representative rules/format mismatches and loss of information. No approval based only on label or fingerprint.
- R4: reconstruct stable individual IDs and observed state snapshots, uncertainty, source links, forced switches and residual boundaries. Annotate >=20 stratified battles, report field-level denominators and hard invariants.
- R5: freeze grouped splits and fit B0/B1 then B2-B4 only when supported. Evaluate calibration and attribution coverage under unchanged protocol. Author simulator-validated scenarios in parallel; blind independent evaluation after development and held-out split.
- R6: refinement and season aggregation only after upstream gates. No MVP formula or public scoring without separate decision.

## R1 acquisition instructions
An authorized site administrator opens Lamina on its own origin and runs the contents of tools/research-corpus-acquire.js in browser DevTools (review source first). This uses only existing same-origin Hub endpoints; no new production routes, no persistence or writes to Lamina. Explicitly authorize collection before running. It downloads one PRIVATE-research-corpus.json containing raw logs and redacted battle identities, but no private-link passwords. Treat it as confidential; store outside Git. Do not post it publicly or attach to public PR. No resumable checkpoint yet: if interrupted rerun, retain versioned private bundles and compare hashes.
Run locally:
```
node tools/research-corpus-bundle.mjs /private/PRIVATE-research-corpus.json /private/audit-v1.json
```
The output is also confidential (protocol fields can contain names/chat). Only aggregate counts may be shared publicly. It stages candidate protocol lines without claiming identities, before/after states or causality. Hash verification uses raw Hub bytes; dedup uses normalized line endings via existing auditor. Scope counts must reconcile; same hash under distinct identities is quarantined. Acquisition failures stay in denominator. Report log retrieval and format coverage separately. Existing endpoint filters incomplete logs; unavailable is not necessarily missing. Hub archive coverage and league/season provenance are incomplete; no full-corpus claim.

## Methodological decisions and unresolved questions
- Realised impact, expected contribution and strategic value are separate. No outcome leakage or invented hidden information.
- B0-B4, actor-first and unresolved bucket, calibration and attribution coverage gates unchanged.
- A protocol line is not a decision boundary, and a slot is not an individual. Raw field staging is not a validated reconstruction. Need switch/Illusion/Transform, hidden sets, HP intervals, forced actions, passive effects, surrender and simulator compatibility tests.
- Acquisition currently requires administrator browser session; no live credentials in research branch. Private provenance (league/season, access source, match-time knowledge) and retry/resume improvements outstanding.
- A finite inventory of 138 may yield fewer than 100 compatible battles. Do not broaden formats or relax gates retrospectively. Even 100 is feasibility, not adequate power by itself.
- No model, empirical accuracy, attribution or human validation results yet. Record actual counts and uncertainty after authorized acquisition.

## R1b mobile acquisition interface (2026-12-07)
- Standalone page public/lamina-research-corpus.html and browser module public/js/services/lamina-research-corpus.js, linked from the existing site-admin Parser Testing Hub. Browser memory only; no new API, database writes, production statistics, or external service.
- Scan both scopes, deduplicate by redacted identity, reject truncated inventories, require explicit collection authorisation, acquire sequentially with bounded retries and hash verification, pause/resume within the same page, download raw private bundle or aggregate-only screening summary. Partial bundles retain pending rows; offline audit must not treat these as attempted failures. 32 MiB raw-log cap; no persistent resume across reload, no live mobile/browser validation yet. Browser screen is a candidate filter, not rules approval or final cross-ID hash audit.
- Synthetic tests added; fresh CI and authorised live collection pending. The existing research branch must remain draft, not deployed to the live custom domain. Mobile access requires separately reviewed UI-only delivery against current production baseline or an isolated authenticated preview. Never deploy the research branch using its inherited production Wrangler config.
