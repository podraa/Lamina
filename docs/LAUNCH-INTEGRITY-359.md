# CP4.359 launch integrity checkpoint

## Parser regression (read-only)
Ran exact Git-derived `public/parser-v2.42.js` (SHA-256 b77e20476ae4510af4801dac827fe93d93a3cbbd5ba99bcf4043e39549dc267b) against the 148-record private review bundle. All 148 log checksums matched, all parsed successfully, zero independent core audit issues or unknown-source damage groups. 1,282 KOs, 1,309 faints, 519 assists, 173,826 observed damage, 3,557 entries and 6,088 moves. All 36 explicit Mega Stone observations matched the correct recorded form without missing or ambiguous items. Historical 72 measured recovery gains across 36 groups retain unknown origins; the log does not prove the source. This is a scoped regression, not a proof of every rare mechanic.

## League integrity
- Share exact Pokémon aliases across ownership, Discord trades and replay facts; align browser stats identity. Distinct variants and Mega X/Y/Z are not conflated. Retain existing stats-only cosmetic grouping and original catalogue/draft pool IDs.
- Reject duplicate exact roster slots, ambiguous franchise keys and invalid roster/pool prices. Protect sitting-out franchises' roster reservations from FA board editing.
- Initial board rejects duplicate exact aliases; existing draft picks and private queues retain their original IDs. Ambiguous old boards fail closed rather than granting another pick.
- Six new integrity tests and a draft compatibility regression passed, along with 77 existing targeted tests (84 total). CI runs the entire suite, Cloudflare dry runs and browser smokes.
- No schema changes, live data writes, parser activation, historical replay reprocessing, luck changes or private bundle content in this release. Live per-league roster/fixture reconciliation and ordinary-player account testing remain launch gates.
