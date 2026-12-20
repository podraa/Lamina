# First-unlock celebrations

- Existing rarity definitions remain authoritative. Common, Great, Ultra, Master and Cherish discoveries have distinct reveal motion. The toast is nonmodal, groups unlock batches and respects reduced-motion preferences. No sounds, full-screen flashes or competitive effects.
- Check after workspace entry, on visibility and navigation (throttled to 90 seconds while the workspace is visible), and immediately after a verified discovery. The first check baselines existing achievements rather than replaying the collection. Very recent discovery claims can still celebrate during that initial check.
- Battle first unlocks are per league. Artifact discovery achievements are account-wide. Repeat occurrences don't replay the animation.
- The server reads only verified, distinct achievement IDs and consumes first-unlock receipts atomically under the existing personal-layout JSON preferences. No new migration is needed. A notification is consumed before delivery to prevent duplicates across devices; closing the browser or losing the connection during delivery may prevent that animation from being shown, but never removes the award itself.
- Site Admin > Release spotlight > Achievement celebration preview tests each tier without granting any award or writing a receipt.
- Run `node --test tests/test-achievement-celebrations.mjs` for receipt, account scope, concurrency, rarity ordering and reduced-motion checks. The battle achievement test covers the verified source gate used for the notification projection.
