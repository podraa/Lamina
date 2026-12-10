# Parser correctness checkpoint: CP4.380

Production parser work, separate from Battle Impact Research. Latest checked-in immutable release v2.30 (CP4.311). Actual active D1 checksum is not available through GitHub. CP4.323 documented 138 unique v2.20/v2.27 comparisons (121 historical, 17 current), 26 uncredited faints, and no reported invariant or invalid-HP failures. This is not independent correctness evidence.

An older 12-replay v2.16/v2.17 export contains two uncredited faints: Quaquaval Life Orb recoil, and Regieleki after its own Explosion with a stale nonlethal Fake Out trace from an earlier turn. Neither supports awarding a KO to an opponent. The latter is a candidate self-sacrifice until the raw log is checked. v2.30 contains the same-turn sacrifice guard; add a synthetic replay regression reproducing the pattern.

Changes: classify uncredited faints using same-side identity and turn, exact cause, lethal flags, and observed HP; separate possible sacrifices, possible missed credit, supported self-faints, and unresolved evidence. Duplicate matches and incomplete traces remain reviewable. No scoring changes or parser source modifications. Shared comparison exports include diagnostic categories. Offline CLI supports explicit version pairs; default CLI pair v2.22/v2.30, with '-' for no expected labels.

Next:
1. Obtain latest authorized Testing Hub v2.22/v2.30 export with all 138 replay records (and any newly inventoried records). Reconcile counts, hashes, duplicates, truncated traces and parser pair.
2. Inspect raw logs for unresolved faint and HP attribution events; build synthetic and hand-labelled regressions before changing parser behavior.
3. Validate historical roster/form ownership and recovery provenance separately from event attribution.
4. Review probability/opportunity denominators and format compatibility, without promoting conditional luck estimates.
5. Test exact candidate on full corpus and retain previous immutable version; activation and reprocessing only after review.

Rollback: revert this diagnostic pass; no production records or parser bytes changed.
