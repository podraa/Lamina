# Parser corpus checkpoint (CP4.381)

Authorized browser test audit, 139 unique replay IDs and log hashes, 121 historical and 18 current. Every record validated, read-only and test-only. One exact baseline/candidate pair: v2.22 af1d90ce77d1e8b17cc96b6f56d7d3882824d100fea590415f0a380f9f924c43; v2.30 5667a0de4d4c160134ef0477b5fc045d3623aa60d9635287fd26290d245b5d57.

No core-stat changes, no candidate invariant or invalid HP failures. HP flow unchanged. Only luck-related sections changed. 1206 credited kills, 1232 deaths, 509 assists. 26 uncredited faints: 15 Life Orb, 5 recoil, 2 Explosion, 1 Misty Explosion, 1 Healing Wish, 1 Steel Beam, 1 same-side Sandstorm (weather provenance supports own-team source). All have plausible expected non-opponent attribution; raw logs and independent labels still needed for correctness. No missing opposing KO indicated by this export.

HP flow: 36 unknown-source between-entry recovery groups, 26 unknown-source damage groups: 13 Mimikyu form-break, 2 Steel Beam, 9 burn, 2 poison. Seven of the status groups have explicit self-orb provenance (six Flame Orb, one Toxic Orb); same-side Toxic Spikes provenance for one; remaining three burn groups require raw-log inspection. v2.31 narrowly labels exact uncredited Mimikyu-Busted events and explicit same-user HP expenditure when move context agrees. No score or competitive attribution changes. Do not promote candidate before full paired audit.

Luck: 10,078 observed candidate rows, 0 truncated ledgers, all category totals reconcile. Explicit paralysis checks 158 acted / 34 blocked; confusion 4 acted / 3 self-hit; freeze 10 explicit blocked checks (no verified successful denominator). Not complete RNG coverage; no probability-adjusted score approval.

Next: validate v2.30/v2.31, inspect unresolved burn origin and same-side hazard timeline, verify 36 unknown recovery groups against raw logs (never infer a hidden ability from HP gain alone). Keep research independent.
