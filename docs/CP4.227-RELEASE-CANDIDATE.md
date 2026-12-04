# CP4.227 staging release candidate
- User preview is a client-side presentation check, not impersonation or permission testing. Real coach account required for acceptance.
- Verified completed fixtures automatically become votable. All votes remain editable until admin explicitly ends regular-season voting after verified completion. Existing released results are immutable. Coach prompts only for own matches. Independent reviewers use League Admin.
- Parser unchanged; replay-based statistics corrections deferred.
- No production cutover or DNS/worker rename. Existing account access stays explicit. No automatic grants or mail.
## Required live checks
1. Confirm /api/health reports workspaceRelease CP4.227; visit root in a signed-out private browser; sign in, sign out, expired/invalid reset link, valid reset and authenticated change password. Test a second approved account and confirm old password fails.
2. Test coach account with actual membership; verify direct admin GET/POST routes and cross-league requests are denied, not merely hidden. Test admin and site-admin boundaries and user preview.
3. Verify all current league fixtures, Week 1 preservation, roster and FA ownership, replay attribution, ladder, statistics and private ballots. Confirm one completed match can be voted on by each coach, edited, and independently reviewed without weekly window controls; an unplayed match is not votable. Use disposable season for final close and bracket publication tests.
4. Save a finals format, verify projected cut and play-ins, generate and progress a test bracket on a disposable season. Do not end live season or overwrite real results.
5. Check Snowfall, Emerald, dark palettes, mobile layout, roster card sizes, stats detail and source replay.
6. Confirm approved account grants, email sender configuration, live D1 backup, data delta reconciliation, rollback and deployment target. No production switch before acceptance.
