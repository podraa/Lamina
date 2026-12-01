# Lamina migration and centralisation audit
**Updated:** 2 December 2026. **Repository:** `podraa/Lamina`, Cloudflare staging. **Source of truth for past architectural decisions:** `CENTRALISATION-WORKPLAN-UPDATED-2026-11-22.md`, `CENTRALISATION-BUG-REGISTER-CP4.167.md` and the CP4.188 migration roadmap. **Review type:** source and repository audit, not a claim of full runtime acceptance or live database parity.

## Decision: freeze the UI, migrate the authoritative services first

Lamina is a multi-league platform for coaches **and** viewers. SBL is a tenant, not the platform identity. Preserve the existing Trainer HQ/Clubhouse experiment and top navigation/bottom dock for now; do not spend migration time on another visual redesign.

**Required architectural sequence: schema/authority -> exported data validation -> central read/write service -> page consumers -> cross-league/security/regression acceptance.** Do not copy page-local Supabase state calculations into new Cloudflare pages.

## Verified repository inventory

- `public/js/`: **78 JavaScript files** scanned for Supabase query-builder, RPC, and mutation patterns. The largest migrated-but-not-replaced legacy modules remain `pages/admin.js` (roughly 537 KB), `pages/match-prep.js` (262 KB), `pages/league.js` (169 KB), `pages/season.js` (158 KB), `pages/stats.js` (147 KB), `pages/draft.js` (138 KB), `services/replays.js` (147 KB), `pages/index.js` (121 KB), and `pages/free-agency.js` (79 KB).
- Current source still contains direct Supabase `.from()`, `.rpc()`, and `.auth` access across those modules. `pages/admin.js` alone contains ~37 `.from()` and 13 `.rpc()` call sites; `services/league-db.js` has ~26 and 9; `services/site-admin.js` invokes 13 RPCs. **Files present does not mean functionality ported.**
- The older CP4.188 source audit counted 71 JS files, 48 referencing Supabase, 216 `.from()` calls, 70 `.rpc()` calls, 46 auth calls and three realtime channels. This was the CP4.187a baseline, not a fresh exact count for today's 78-file tree.
- `d1/001_staging_schema.sql` defines **56 D1 domain tables**, plus active-catalogue SQLite views (`pokemon_catalog_active`, `pokemon_moves_active`, `pokemon_learnsets_active`). Schema presence does not establish row completeness or correct live synchronisation.
- The staging Worker routes Better Auth, pilot profile, league membership, My Team, fixture reads, Free Agency/Rosters/Season/Stats/Replay metadata, admin-role summaries and a new candidate ladder endpoint. **The staging backend is explicitly not cut over.**
- `main` is the legacy production branch; Cloudflare deploys from `cloudflare-staging`. Do not edit `main`, delete Supabase, purge archives, or publish D1 writes before parity gates.

## Domain authority: preserve the pre-migration centralisation contract

| Domain | Canonical owner | Observed migration state | Required action |
| --- | --- | --- | --- |
| User identity | Better Auth user checked against imported legacy UUID mapping | Single-account email/password pilot; legacy identity verification exists | Expand to all users only after identity/account validation and password reset acceptance |
| Site roles | `site_admins` checked on Worker | Server-recognised read-only status, but full admin controls missing | Separate site-admin-only APIs and audit logs; never trust an Admin button |
| League roles | `league_members` and `league_season_memberships` | Active manager/commissioner role summary; one-account pilot | Enforce active membership, participating/sitting-out status and role on every write |
| Franchise ownership | `franchises` + `franchise_assignments`, stable IDs | Membership/assignment readers exist; legacy `teamMap` and snapshot franchise-name strings still appear in old views | Build one joined, season-scoped ownership read model. Franchise rename must not corrupt replay attribution |
| Roster/Free Agency | Current season authoritative roster + atomic mutation ledger | Read-only D1 data currently projects `league_seasons.data.settings.rosters` and FA pool, not a central versioned mutation authority | Build a server-side roster projection and atomic commissioner editor; invalidate consumer snapshots together; do not double-own Pokémon |
| Draft/FA/trade settings | `league_settings.framework` + league/season rules | D1 table exists; legacy consumers have hidden hardcoded defaults and multiple rule paths | Shared validated rules contract; explicit cap-free support, never a platform-wide cap |
| Pokémon identity/forms | Versioned global catalogue, one exact species/form ID | Active-catalogue D1 views exist, but old Match Prep, roster and draft paths retain independent data/fallback logic | Port catalogue API and all consumers, including Mega, Z-Mega and Primal with provenance |
| Type effectiveness/mechanics | One `SBL.matchups` equivalent at backend/service boundary | Shared client type chart exists, calculators and groundedness still diverge | Central battle mechanics with exact form and groundedness tests |
| Replay identity and parser | One uploaded Admin Hub parser; league-scoped Showdown aliases; immutable replay facts | Replay metadata in D1; old parser registry and Stats paths still use Supabase | Retain active parser versions, checksums, replay processing and aliases; expose sanitised shared replay-fact projections |
| Season/fixture/ladder | `league_seasons` plus published fixtures and validated replay result facts | Fixture-only D1 preview; ladder parity candidate adds scored projected view | Keep W/L and differential fixture-derived, with import/manual correction semantics; no guessed results |
| MVP | Current active season, one coach ballot per team plus one eligible assigned admin, 3/2/1 | `sbl_mvp_matches` and `sbl_mvp_ballots` exist in D1 schema; Supabase RPCs not ported | Port assign/set-window/cast/recast/totals as transactional Worker operations; prevent own-match admin vote; season privacy and eligibility |
| Match Prep personal state | Account + league + season scoped private data | D1 `match_prep_*` tables exist, workspace currently stores local-browser notes | Authenticated endpoints for layouts, notes, tracker; per-user isolation; no stale historical ownership |
| Historic archives | Immutable season records, replay parser version and franchise identity | D1 archive tables exist; current workspace reads active only | Read-only archive selection, historical replay link and no current-owner overlay |
| Draft queue privacy | Site-admin-only inspection; coach owns their own queue | D1 queue tables exist; no Cloudflare mutation/inspection API | Strict per-user and site-admin checks on server; league admins excluded even if also coaches |

## Priority A: active-season parity (required before cutover)

1. **Ladder:** add server-only fixture/replay projection with explicit unavailable/unverified result states, league-scoped current account-to-franchise aliases, conference rank, W/L, winning percentage, differential, last four and qualification-position indicators. Correct source rule is wins -> differential -> damage dealt -> name. Respect imported manual differential baselines and display any incomplete replay import as incomplete. Compare against Supabase Season before declaring numerical parity.
2. **Central ownership read model:** reconcile `franchise_assignments`, `league_season_memberships`, roster snapshot and trade/roster changes. Define canonical ledger / version contract. Patch BUG-02, BUG-09, BUG-11 and BUG-13 together so Free Agency, My Team, Stats, Season, Rosters and Admin return the **same** ownership and replay facts.
3. **Admin writes:** commissioner franchise claim approval/direct assignment, active season setup/manual fixture publishing, roster editor and Free Agency moves with transaction histories and audit logs. Never expose site-admin powers to league admins.
4. **MVP voting:** migrate the live workflow, assignment policy, 3/2/1 ballot validation and saved vote replacement with unique D1 constraints and transaction tests. Do not enable buttons until real persistence exists.
5. **Multi-user auth and access:** pilot is currently restricted to a single nominated email. Onboard two accounts with different roles; prove league-scope denials, site-admin distinction, password recovery and guest/viewer permissions.
6. **Canonical replay pipeline:** one uploaded parser, version/checksum provenance, replay import/update, alias resolution and season attribution. Repopulate approved current-season facts after reconciliation; preserve historical imports.

## Priority B: centralisation and broad feature parity

- Versioned Pokémon catalogue, move legality/provenance, species/form identity, UI sprites and type mechanics, including unusual forms and calculators.
- Match Prep full experience: the original customizable widget board, opponent roster details, Threat Board, matchup/switch-in calculations, observed historical moves, notes, layouts and role logic. Current Cloudflare notes + simple roster browsing are **not** parity.
- League configuration and manual season lifecycle: fresh-season snapshot, rollover, manual season labels, sit-outs and returns, archive viewing, safe league deletion, fixture publication and finals.
- Replay browser/statistics: shared replay fact table, player/franchise/creature usage, kills, deaths, damage, K/D metric, Golden Fist, Top Used, favourites, filters and archived visibility. Correct BUG-07 infinity presentation.
- Draft: board config, live room ordering, plan import/export, queue privacy, mock draft, reset/undo/history, skip/end state, HD sprites and protection from duplicate picks. Realtime can be postponed until after current active season if not needed now, but cannot be silently abandoned.
- Trades: manual commissioner-backed roster updates plus public league-scoped trade history are the near-term direction; automated Discord bot and automatic player trade workflow remain deferred. If revisiting trade RPCs, derive all caps and limits from league config, supporting no-cap leagues and concurrency.
- Preferences and theme sync: account-owned themes, icon/sprite selections, Match Prep layout and saved plans stored in D1, not solely localStorage. Always separate guest preferences and private player data.

## Priority C: bug acceptance gate (carried from CP4.167; not automatically fixed)

**17 registered blockers** still require individual pass/fail results before parity can be claimed:

- Core read consistency: BUG-02 stale Admin Editor after swap; BUG-09 Greninja Stats/My Team mismatch; BUG-11 standings Top Used missing; BUG-13 Match Prep replay stats divergence.
- Mechanics: BUG-14 Mega missing from Switch-In; BUG-16 defensive EVs ineffective; BUG-17 Sticky Web applying to airborne targets; BUG-07 infinite K/D.
- Lifecycle: BUG-08 repeated type-click modals; BUG-15 slow first Match Prep swap; BUG-06 tautological opponent counter; BUG-10 fixture display implies wrong winner.
- UX: BUG-01 Admin FA picker search; BUG-03 stable post-trade roster sort; BUG-04 point filter in My Team trade selection; BUG-05 duplicate random theme actions; BUG-12 Rosters quick replay history.

**Important:** These are inherited tracked bugs, not all confirmed reproduced in the latest Cloudflare snapshot. Fix their shared cause, then run the old and new consumers through identical fixture tests.

## Locked QA and release policy

- Run source unit tests plus true D1 integration tests on **two leagues** (including same-named franchises), **two authenticated users** (player/commissioner and site admin), and active/archived seasons. Validate signed-out/unauthorised cases.
- Atomicity: simultaneous assignments/roster updates, two open browser tabs, idempotent retries, Free Agency cost changes, 120-point SBL cap versus an explicitly cap-free test league, trade limits and invalid forms.
- Replay regression set: `gen9championsnatdexdraft-2717768327`, Absol-Mega-Z, Zorua-Hisui, Landorus-Therian, Greninja-Mega, Kyogre-Primal, Ditto, Illusion and Transform. Preserve parser checksum and original archives.
- Verify email/password resets; ensure D1 copied user data, roles, season rows, current rosters, replay counts and MVP rows reconcile to fresh Supabase source at cutoff.
- No browser-visible secrets, private draft queues or raw replay parser internals in public API. All D1 writes enforce checked identity, active league membership, season state and role on the Worker.
- Do **not** publish real writes to staging using a stale snapshot while Supabase continues accepting live writes without an explicit test-only plan. Otherwise two sources of truth can diverge.
- Preserve the existing GitHub `main` and working staging site while phased improvements are tested. No automatic production cutover.

## Patch sequence (hands-off development, gated deploys)

1. Ladder projection, UI and tests; **automate staging deployment after CI passes**, then compare to old Season standings. Candidate on `feature/lamina-ladder-parity`.
2. Shared D1 read APIs for canonical ownership, replay facts, catalogue and rules; repair the four source consistency bugs before further UI migration.
3. Auth/account migration readiness and role-specific transactional admin tools, with a write audit and rollback.
4. MVP admin assignment + voting and account-owned preferences/notes.
5. Replay parser/import and detailed stats/Match Prep; season lifecycle, archived content, viewer/public access and deferred draft parity.
6. Repeat the full access, concurrency, archive and cross-browser matrix, then schedule final delta import/cutover only after explicit sign-off.

**Status vocabulary:** source inspected ≠ tested ≠ staging deployed ≠ live accepted ≠ cut over. Audit and code review cannot prove actual D1 data completeness or production correctness.
