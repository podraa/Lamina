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
