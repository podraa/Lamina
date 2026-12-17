# Achievement batch status

The historical screening runner was rerun on 148 checksum-matched replays (candidate parser 2.39). The 154-condition tracker reproduced 117 provisionally screened and 37 not screened. No raw replay, private link, account identity or battle log is committed.

- 30 rules have persistent award integration (subject to official source validation and CI). The latest 16 are explicit protocol rules.
- 24 HP and sequence conditions have new preview-only logic; two previous protocol conditions (D01/G09) and two mutual-miss conditions remain preview-only. The 16 promoted protocol rules award the observed side for own events, both coaches for shared events, and the winner for victory events. Display names are working labels; no public release has been authorized.
- 31 additional interaction and sequence rules now have positive-candidate preview logic. All remain preview-only until recipient semantics and full corpus results are reviewed. Exact original names remain unavailable for many rules.
- All remaining screened conditions are tracked in historical-screening-148.csv. Prior battle-level screening is not recipient validation. Do not treat a zero match as an unimplemented rule or as proof that it is impossible.
- The two duplicate mutual-miss rules remain preview-only.
- Public launch remains disabled by default.

## Additional evidence batch

14 additional recovered conditions have preview-only implementations. The admin preview also runs the eight combat rules using the checksum-verified active parser when available. Total unique integrated logic: 103 IDs (30 award-enabled, 73 preview-only), all still subject to launch validation. 14 previously screened IDs remain without recoverable positive conditions; E13/E15 screening only established absence of revival, not positive attribution. The 37 historically unscreened IDs remain outside the award engine.

## Extended event and corpus audit batch

The recovered runner ZIP includes achievement_corrected_events.py, defining twelve additional conditions. All twelve now have preview-only implementations. The combined preview covers 115 unique IDs (30 award-enabled, 85 preview-only). E13/E15 remain unresolved: the old script screened only absence of revival and did not establish their positive conditions. Added tools/audit-achievement-corpus.mjs to run the exact combined preview against private checksum-matched logs and reviewed evidence, emitting aggregate counts and recipient coverage only. The runner is not a production award approval and requires a local checkout with the private inputs. No new award rules promoted in this pass.

## Batch promotion review

All 85 provisional IDs now have an explicit promotion disposition. 43 have an independent protocol confirmation path and are wired into the same verified award derivation as the original 30. The other 42 retain preview-only logic and a recorded blocker. No raw logs, identities or private links are committed.

The exact confirmation module (Git blob a46957a05d57dcec04b384567a740b4f450ee79b) ran locally on all 148 checksum-matched historical logs: 109 eligible, 39 withheld (16 ambiguous protocol, 19 species identity, 1 forfeit, 3 incomplete normal completion). 31 rules had at least one historical positive; 12 zero-positive rules passed local synthetic positive tests. This confirms protocol-side evidence, not independent manual review of every match, production attribution or the full combined 115-rule engine. Public launch and persistent backfill are pending CI and database setup.

## Second promotion batch

15 more rules have independent confirmation paths and are wired to the award ledger (58 of the original 85 reviewed, 88 total award-enabled in code; 27 still preview-only). Double Trouble grants both coaches a same-turn miss; Karma grants only the coach who misses immediately after their opponent in that turn. The old 43-rule corpus result above is unchanged. The expanded confirmation requires a fresh corpus run and CI before launch. Exact 1 HP conditions, uncertain source attribution and incomplete negative evidence remain withheld. No production awards or release are implied.

## Third promotion batch

13 more rules have positive-event confirmation paths and are integrated through the same verified award writer. Total 101 award-enabled in code, 14 preview-only. The new event module's exact Git blob 9d507713adaba8d86e9b8fc821cede0dc14debc6 was run on 148 checksum-matched historical logs, using the original confirmation eligibility gate (109 eligible); seven of the 13 had historical positives. Eight local synthetic tests covering all 13 passed. This is not a full combined-engine or production attribution validation. Remaining rules include true-HP semantics, source attribution, move categories and complex identity changes. Public release remains disabled.

## Recovered original definitions

Seven additional original conditions now have confirmation paths, including four displayed-1%-HP rules, Patient Zero (inflictor, not recipient of status), Infinite HP Glitch and Passive Income. 108 award-enabled, seven still preview-only. The exact recovered module blob 27c0aca18fb3f22a655a9209cf8f7887205abd4d passed four local synthetic tests and a checksum-matched run over 148 logs using the baseline confirmation gate (109 eligible; A06 12, B01 29, B02 13, remaining four zero). B10/G10 require trusted reviewed parser evidence, not caller-supplied audit. The combined integration and updated eligibility gate await CI and end-to-end validation. No awards have been released.

## Final screened-rule integration

All 115 previously implemented conditions now have award paths (85 promoted). The final seven use a separate conservative evaluator for explicit identity, hazard ownership and reviewed move categories; complex battles do not unlock ordinary confirmation. The exact module blob 59fade06c13aee4fb1a3aa87b44fc09139423d1d passed seven local synthetic test cases and was run on 148 checksum-matched replays: 95 eligible; S14 one, S17 two, S27 one; F08/S13/S38/S46 zero. S17 currently requires direct KO proof (indirect credited KOs remain conservative false negatives), F08 requires positive category evidence for every move, and ambiguous forms/identity remain excluded. No complete historical backfill or public release has occurred. Added full parser/award-writer audit runner for the exact reviewed parser; its full-corpus execution and production D1 identity validation remain outstanding.

## Production dry-run and release safety

The full 115-rule implementation passed CI (49907382713). Added admin-only dry-run actions for current and historical official replays. They use the exact source and coach-mapping SELECT from the atomic ledger writer without inserting anything, return aggregate evidence status, and default on in the testing hub. Launch requires both award stores and at least one recorded award; this is a minimum guard, not a certification of complete backfill. Full private-corpus writer execution, production dry-run, actual backfill and public launch are still outstanding. The archive overlap with closed-season replay stores remains a known blocker to check before backfill.

## Closed-season archive overlap

A legacy archive replay is no longer rejected merely for having a matching copy in a demonstrably closed, completed or archived season. Approved season-specific mappings remain mandatory. Active/unknown season copies, conflicting stored players or an existing current-ledger evaluation still suppress the historical award, preventing duplicates. Unknown production season status values remain fail-closed. Added regression tests for all cases; awaiting CI and actual archive dry run.

## Live dry-run identity correction

148 private corpus logs inspected locally: 41 repeat player announcements, 30 end with at least one blank player announcement, zero have conflicting non-empty names (case-insensitive comparison). The former last-announcement lookup could erase the reviewed parser's non-empty identity. Shared extraction now ignores blanks and rejects conflicting identities; duration, explicit interaction, final-event, recovered and preview checks use the same extraction. Historical admin failures identify the affected public replay ID and unmapped Showdown usernames. Actual archive coach mappings still require approval. Regression tests added; production validation pending.

## Live historical diagnostic follow-up

121 checked; 50 storage failures lost diagnostics, 64 mapping failures, 7 top-level evidence failures. In 71 returned battle diagnostics: 52 evaluated, 325 potential awards across 50 IDs, zero duplicate (ID, side) pairs; 14 ambiguous-fainted-slot failures correspond to hidden preview forms (Urshifu/Greninja/Silvally); four normal-completion failures show loser final faint followed by winning Pokémon's recoil/Life Orb faint. Updated writer gates with explicit family matching and same-final-turn loser exhaustion. Retain calculated diagnostics on missing storage and identify the missing table. No historical mappings, production tables or public launch changed. Combined rerun pending.

## Historical Elo identity reuse

Historical achievement recording can fall back to an explicitly imported coach-Elo record for the exact same league/replay, both matching player names and winner side, only if the corresponding archive mapping has no approved account and no duplicate approved entries. Approved season-specific accounts remain authoritative. Explicit guest identities permit recording awards for the registered opponent, but guest awards are never persisted as user awards. Atomic projection and reads recheck the exact Elo identity; no mapping rows are created or modified. Diagnostics include source and guest flags. Actual production mapping coverage remains to be tested.

## First-release rarity and showcase

The original rarity catalogue was provisional. Calibrated initial presentation tiers against 147 evaluated replay diagnostics (894 potential awards, including guests; 33 partially unresolved calculations). Preserve A01 Master, A02/A03/G04/G06 Ultra, G05 Great; secrets Cherish. Remaining observed conditions: 25+ awards Poké, 8–24 Great, 2–7 Ultra, 1 Master. Zero observed conditions are provisionally Ultra, not treated as impossible or uniquely rare. Frozen display-only table, not league-dependent or recomputed per viewer. Future coverage or broader samples may warrant review. Lifetime favourites stored in the existing per-account per-league preference JSON, up to five distinct unlocked IDs; no schema change. Current and historical provenance readers validate selections. Revoked awards are hidden, not silently replaced. No public profile read endpoint is added; favourites currently appear in My Team only. No awards or release state changed.

## Curated rarity rebalance

Supersedes the frequency-only calibration above. Reviewed the 77 standard conditions individually and assigned 24 Poké, 26 Great, 20 Ultra and 7 Master. All 38 secrets remain Cherish. Routine actions (turn-one KO, recoil/Life Orb faint, burn KO, Splash) are accessible; KO streaks, 400% damage, speedrun and sustained recovery are meaningful Great Ball milestones; challenging specific combinations stay Ultra. Master reserved for a six-KO sweep, six distinct team members earning direct KOs, five-down comeback, last survivor at displayed 1%, 100+ turn victory, status-only victory and entirely indirect victory. No award rule, earned record, secret visibility, XP, unlock, or public release change. These are curated design judgments, not statistical rarity guarantees. Catalogue coverage is tested against the actual award-enabled definitions.

## Fresh-start release boundary

Only the live-earned battle_achievement_evaluations ledger now contributes to player collections and showcase ownership. Existing legacy archive evaluations remain intact for private testing; historical UI runs are always dry runs. No season status filter is added to live-earned reads, so future completed seasons continue to count while the original authoritative replay and fixture are retained. Release readiness and atomic publication require live-earned awards, not archive results; the admin UI shows the counts separately. Updated announcement explains fresh start. Added regression coverage for historical secret exclusion, season rollover, optional archive storage, archive-only launch blocking, and actual replay import/reprocess with verified award upsert. No migration, XP, cosmetic unlock or public publication. Live production validation still requires an authenticated admin.
