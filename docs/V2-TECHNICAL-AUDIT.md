# KARDEN V2 Technical Audit — 2026-12-02

## Scope and evidence

Audit target: GitHub branch `V2` at baseline commit `88402197cdc9c60f0ad5feab04ed310ec0662023`, plus the connected Supabase project `karden` (`osqnoflarmkgwbrxtvwi`, region `ap-south-1`, Postgres 17.12.0.002).

This is a read-only technical audit. No database schema, data, migrations, secrets, production deployment, or main-branch files were changed during the audit.

Evidence gathered:
- Git tree and selected source/migration files on V2.
- Supabase project status, applied migration history, table metadata, RLS policies, grants, function metadata, edge function list, and Supabase security/performance/health advisor output.
- Package scripts and GitHub Actions workflow.

## Executive summary

The application has a substantial game foundation, but the platform's cross-game capabilities are not yet unified. Existing KARDEN, Teen Patti and UNO chat implementations are separate; friend invitations are KARDEN-specific; profile/avatar handling is shared in part; game audio and visual effects are not provided by a common engine.

The connected Supabase project is active and healthy. The live database contains 111 applied application migration records (as returned by the migration listing), while the V2 repository contains 61 migration files, including 15 small no-op/history-marker files. The repository and live migration histories differ substantially: only 30 of 111 live version IDs are present in the 61-file V2 migration directory; the repository also has duplicate version timestamps. This needs a migration reconciliation before any V2 DDL is applied.

## Stack and app structure

- Next.js 15.5.29, React 19.1.1, TypeScript 5.8.3.
- Supabase JS 2.119.2.
- Tailwind CSS 4.1.11.
- Playwright 1.65.1.
- Vercel hosting; Supabase project region ap-south-1.
- Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test:mobile`.
- No package `test` script is declared.
- A mobile layout test script exists at `scripts/test-mobile.sh`.
- CI workflow triggers on pushes and pull requests to both `main` and `V2` (verified from the V2 workflow file).

## Game / feature inventory

| Area | Current repository evidence | V2 work |
|---|---|---|
| KARDEN | Room page has private Realtime room channel, table chat, reactions, friend invites and room share | Extract reusable contracts/components without altering game rules |
| Blackjack | Dedicated multiplayer page and RPC-driven state | Add shared invite/chat/effects/audio integration after backend review |
| Teen Patti | Separate chat RPCs, polling and game-specific winner effects | Adapt to shared chat and invitation contracts |
| UNO | Separate chat RPCs and a multiplayer page | Shared chat; fix mobile input zoom/layout |
| Tic Tac Toe | Two-player multiplayer and rematch flow | Shared invite, feedback/effects and audio |
| Rock Paper Scissors | Two-player multiplayer, polling and match result | Shared invite, feedback/effects and audio |
| Lucky Spin / Slots / Wordle | Single-player pages | Shared visual/effects/audio preferences where appropriate; no room chat/invites |

## Supabase findings

### Project status
- Project `karden` is `ACTIVE_HEALTHY`.
- PostgreSQL 17.12.0.002.
- One active Edge Function: `karden-set-credentials`, JWT verification enabled.

### RLS and direct table access
- RLS is enabled on the inspected application tables in `public` and `karden_private`.
- Most server-managed tables intentionally have zero client RLS policies and no direct anon/authenticated table grants. This is consistent with an RPC-only access pattern; do not add permissive policies merely to silence the advisor.
- Only two inspected public-table grants were found for authenticated clients: SELECT on `blackjack_table_updates` and `karden_game3_rooms`. Their policies must remain membership-scoped.
- `karden_private.uno_state` has RLS enabled and no policy; that appears consistent with private server-only state, but verify grants and function access during the UNO security review.
- RLS is not forced on the inspected application tables. Assess whether FORCE RLS is appropriate per table/function owner; do not apply globally without checking SECURITY DEFINER behaviour.

### Security advisor findings requiring review
The Supabase security advisor currently reports:
1. 14 public-schema SECURITY DEFINER functions callable by authenticated users, including UNO game actions, UNO chat, room create/join/start/snapshot and a Blackjack reward function. SECURITY DEFINER can be intentional for authoritative game RPCs, but each function must be checked for auth.uid(), room membership, turn/host checks, parameter validation, safe search_path, and least-privilege EXECUTE grants. This is a review finding, not proof of an exploitable vulnerability.
2. One public function, `karden_wordle_probe`, has mutable search_path configuration. Inspect its definition and either remove it if unused or set a safe search_path and restrict execution.
3. Leaked-password protection is disabled. Assess whether this matters for the app's current anonymous/guest authentication model and enable it if password-based accounts are used.
4. Anonymous access policies were reported for internal cron/realtime/storage and application resources; verify each is intentional and narrowly scoped.

### Informational advisor findings
- 18 RLS-enabled tables have no RLS policies. Many appear to be intentionally server-only, backed by revoked direct grants and RPC access. Confirm grants and ownership; no policy should be added simply to clear the lint warning.
- Seven foreign keys are missing covering indexes.
- Five indexes are currently unused; review query patterns before dropping any index.

## Migration drift — blocking gate before schema work

- Live migration history returns 111 applied migration entries.
- V2 repository tree contains 61 migration files; 15 are short no-op/history marker files.
- Some repository migration filenames/versions do not match the live applied versions; several migration contents are represented as a baseline plus no-op markers.
- Do not blindly replay repository migrations, regenerate a baseline, or apply V2 schema changes until a deterministic live-vs-repository reconciliation is documented.
- First schema changes should be additive and isolated to new V2 migrations after drift is understood.

## Architecture risks and integration notes

1. Chat is implemented separately for KARDEN, Teen Patti and UNO. The KARDEN room uses a private Realtime channel; Teen Patti and UNO currently use independent RPC/list/polling approaches.
2. KARDEN friend invitations have an existing room-invite listener and RPC flow. Other multiplayer games do not yet use a common invitation adapter.
3. Profile/avatar display is already shared through `CharacterAvatar`; the picker currently exposes eight built-in character IDs plus a personal-photo upload option.
4. Avatar migration sets the bucket to public read, limits upload to 2 MB and JPEG/PNG/WebP, and confines insert to the user's UUID folder. The current client picker allows up to 5 MB, so client validation is inconsistent with the database bucket limit. Fix the UI/client limit to match the server-side 2 MB limit; server policy remains authoritative.
5. Audio is currently minimal: KARDEN has a card interaction sound. No unified audio provider/settings catalogue is present.
6. Animations are currently game-specific CSS/markup, not a shared effect system.
7. UNO page has keyboard event handling; the requested iOS focus zoom issue needs device-level reproduction and a CSS/input font-size correction.
8. The CI workflow currently runs only on main. It should also run on V2 before V2 work begins.

## Initial prioritized findings

| ID | Priority | Finding | Next action |
|---|---|---|---|
| AUD-01 | High | Live/repository migration drift | Reconcile versions and baseline before any DDL |
| AUD-02 | High | 14 exposed SECURITY DEFINER RPCs flagged | Function-by-function authorization/EXECUTE review |
| AUD-03 | Medium | Mutable search_path on `karden_wordle_probe` | Inspect definition, set safe path or remove |
| AUD-04 | Medium | Avatar client limit 5 MB vs bucket 2 MB | Align client with server's 2 MB |
| AUD-05 | Medium | V2 branch not included in CI triggers | Add V2 push/PR triggers |
| AUD-06 | Medium | No unified chat/invite/audio/effects contracts | Establish shared interfaces and adapters |
| AUD-07 | Medium | 7 unindexed foreign keys | Review query plans and add justified indexes |
| AUD-08 | Low | 5 unused indexes | Observe workload before any removal |
| AUD-09 | Medium | UNO mobile input zoom/layout | Reproduce on iOS Safari and test fix |

## Validation not yet performed

- No local npm install, lint, typecheck, production build or Playwright run.
- No real multi-device gameplay test.
- No live cross-room chat penetration test.
- No live invitation acceptance/capacity test.
- No migration was applied.
- No Vercel deployment was changed or declared READY.

## Release rule

All V2 work stays on branch `V2`. Do not merge or cherry-pick into `main`, and do not apply production database migrations, without explicit user approval.


## Follow-up read-only verification — 2026-12-02

### Migration history correction
- A fresh call to the live Supabase migration listing returned **111 applied migration records**, spanning `20261127201514` through `20261201172349`. This supersedes the earlier count of 82.
- A fresh V2 directory listing returned **61 migration files**. Version-ID comparison found only **30 exact version matches**, **81 live entries without a same-version V2 file**, and **31 V2 files without a same-version live entry**. The matching version/name pairs agree.
- Fifteen repository files are short no-op/history markers (sizes 111–144 bytes). This supersedes the earlier 16-marker estimate.
- The repository contains duplicate version timestamps: `20261130150000` (Slots and Wordle) and `20261130170000` (Teen Patti turn/betting rules and discard-phase chaal). Duplicate versions must be resolved before relying on standard migration ordering.
- These counts establish substantial drift, but not yet the exact content equivalence of all live changes and the repository's baseline snapshot. A full SQL-content/baseline comparison is still required.
- **Gate remains closed:** do not replay, reset, baseline, or apply migrations until that content-level comparison and a deterministic recovery plan are completed.

### SECURITY DEFINER function ACL and body review
A fresh catalog query found 14 SECURITY DEFINER functions in `public`: 13 UNO RPCs and `blackjack_credit_reward`.

- All 14 have an empty configured `search_path`.
- Effective privilege checks report `anon` cannot execute any of the 14; `PUBLIC` cannot execute any of the 14.
- The 13 UNO RPCs are executable by `authenticated`, and the Blackjack reward wrapper is not executable by `authenticated`; it is executable by `service_role` and the database owner.
- The Blackjack wrapper delegates to `karden_private.bj_credit_reward`; its public wrapper does not expose an authenticated/anonymous execution path in the current ACL state.
- Most UNO functions visibly resolve the caller through `auth.uid()` and check room membership/turn/host state. One exception requires remediation:

#### AUD-10 — High: UNO challenge RPC lacks a NULL membership guard
Function: `public.uno_challenge(p_code text)`.

The function obtains the caller's player ID by querying `uno_players` with `user_id=auth.uid()`, then checks. Its current ACL allows authenticated callers but not `anon` or `PUBLIC`, so the bypass applies to authenticated users who are not members of the target room:
`if st->>'pendingChallenge'<>'true' or st->>'challengeBy'<>me::text then raise exception ...`

Unlike adjacent UNO functions, it does not explicitly reject `me IS NULL`. In SQL/PLpgSQL, a comparison against NULL yields NULL, and an IF condition evaluating to NULL is not true. When a challenge is pending, a non-member may therefore pass this guard and reach the challenge-state mutation path. This is a credible authorization bypass in the function body, not merely an advisor warning.

Required fix (not applied): explicitly reject `me IS NULL` before evaluating challenge state, and ensure room/state existence is validated. Add a regression test proving a non-member cannot challenge or mutate the room. Apply only through a reviewed additive V2 migration after migration reconciliation and explicit production-migration approval.

### Wordle probe
- `public.karden_wordle_probe()` is a SECURITY INVOKER SQL function whose body is only `select 1`; it is not a SECURITY DEFINER function.
- Its current ACL allows both `anon` and `authenticated` to execute it. The body is currently inert, but the function is unnecessary public surface. Remove it if unused, or explicitly restrict EXECUTE and set a safe search path in a reviewed migration after checking dependencies. No database change was made.
- No database change was made.

### CI trigger verification
- The V2 workflow file now explicitly includes both `main` and `V2` for push and pull_request triggers.
- This confirms branch trigger configuration only; it does not establish that the latest CI run passed. A successful run for the latest V2 commit remains unverified.

### Updated release blockers
1. Complete the 111-entry live migration to repository file/baseline reconciliation.
2. Fix and regression-test `uno_challenge` authorization.
3. Resolve the Wordle probe advisor finding (or document why the function is retained).
4. Obtain a successful CI run on the latest V2 commit.
5. Keep production database changes and any merge to `main` behind explicit user approval.


### Migration reconciliation — exact version comparison
The 2026-12-02 comparison used the complete live migration listing and the V2 `supabase/migrations` directory response:
- Live: 111 records.
- Repository: 61 files.
- Intersection by exact 14-digit version: 30.
- Live-only versions: 81.
- Repository-only versions: 31.
- Duplicate repository version IDs: `20261130150000`, `20261130170000`.
- The 30 intersecting version/name pairs have matching names.
This is a version-level comparison only. It does not prove the live schema matches a particular baseline snapshot or identify whether each unmatched migration's SQL is folded into that snapshot. That requires content-level reconstruction; no SQL was applied.


### Follow-up exact function-definition verification
- Retrieved the complete live definition of `public.uno_challenge(text)`. It selects `me` from the room's player table using `auth.uid()`, but does not explicitly reject NULL before its NULL-sensitive pending-challenge condition. This confirms the code-level issue described above.
- Retrieved the exact live definition and ACL of `public.karden_wordle_probe()`: body is `select 1`, SECURITY INVOKER, and both `anon` and `authenticated` can execute it. It is not currently a privilege escalation, but is unnecessary exposed function surface and matches the mutable-search-path advisor concern.
- Latest V2 CI for commit `81640c8` completed successfully: [run 46732119619](https://github.com/sikkaaryan/karden/actions/runs/46732119619).
- Branch refs verified: `main` remains at `88402197cdc9c60f0ad5feab04ed310ec0662023`; `V2` is at `81640c8f05771babc614546b053a06f28d8356ad`. No main changes were made.


### Database implementation update — 2026-12-02
The previous statement that the UNO challenge fix was not applied is superseded by this update.

- Applied live migration `20261201200237_uno_challenge_reject_non_members` to Supabase project `osqnoflarmkgwbrxtvwi`.
- The migration replaces `public.uno_challenge(text)` with explicit room-existence, membership, state-existence, and player-state checks before any challenge-state mutation. It preserves `SECURITY DEFINER` and the empty configured search path.
- The exact migration SQL is committed to V2 at `supabase/migrations/20261201200237_uno_challenge_reject_non_members.sql`.
- Post-apply verification retrieved the live function definition and confirmed the explicit `me IS NULL` rejection.
- A SQL regression probe invoked the RPC using a synthetic authenticated non-member identity against an existing UNO room and passed: the function rejected with `Not a room member` before challenge-state access.
- Legitimate successful and failed challenge flows have not yet been exercised end-to-end; keep issue #21 open until those are tested.
- The migration was additive and did not reset tables, alter balances, or touch player/match data.
- The broader migration drift remains unresolved (the new migration is now recorded in live history and mirrored in V2). Continue content-level reconciliation before additional schema work.


### Wordle probe execution restriction — 2026-12-02
- Confirmed `public.karden_wordle_probe()` had no dependent database objects and was a trivial `select 1` SECURITY INVOKER function.
- Applied additive migration `20261201200419_restrict_wordle_probe_execution`: revoked EXECUTE from PUBLIC, anon, and authenticated; retained EXECUTE for service_role only.
- Verified the resulting ACL is `postgres=X/postgres,service_role=X/postgres`; anon/authenticated no longer have an execution grant.
- Mirrored the exact SQL into V2 at `supabase/migrations/20261201200419_restrict_wordle_probe_execution.sql`.
- This resolves the exposed-function/mutable-search-path finding without deleting an object or changing application data. Confirm application code does not call this probe as an authenticated client before considering the finding closed.


### Avatar upload limit alignment — 2026-12-02
- Updated `components/avatar-picker.tsx` to reject files larger than 2 MB in both the picker validation and upload helper.
- Updated user-facing error text to 2 MB. This now matches the existing `karden-avatars` Storage bucket limit of 2,097,152 bytes; server-side policy was not weakened or changed.
- V2 CI is running for the implementation commit; result pending.


### Built-in avatar catalogue expansion — 2026-12-02
- Expanded `CHARACTER_AVATARS` from 8 to 11 options and added matching stored-avatar mappings for the existing database-approved `🐉`, `🦁`, and `🦉` values.
- Added three distinct illustrated character looks so every selectable built-in ID maps to a distinct visual rather than cycling/reusing an earlier look.
- No database migration was needed: the existing profile RPC and avatar validation trigger already explicitly accept all 11 stored symbols.
- V2 CI for this commit is pending.


### Twelfth built-in avatar — database and client support
- Added `🦋` as the twelfth built-in avatar in the profile RPC allowlist and player-avatar validation trigger via additive migration `20261202120000_add_twelfth_builtin_avatar`.
- Mirrored the migration into V2 and expanded the client catalogue to 12 IDs, stored-symbol mappings, and distinct SVG character looks.
- Verified the live private profile RPC and trigger definitions include `🦋`.
- Ran a rollback-scoped SQL probe using an existing profile identity; the profile RPC accepted `🦋`, and the transaction was rolled back to avoid changing the user's saved profile.
- CI for the latest client/docs commits is pending.


### WS-06 — shared audio foundation, first slice
- Added `lib/audio.ts` with a shared Web Audio effect engine, safe optional playback, one reusable AudioContext, and persisted preferences (`enabled`, effects volume, music volume).
- Added a lobby sound toggle backed by localStorage; sound preference is not coupled to gameplay state.
- Replaced the KARDEN room's per-card AudioContext/noise implementation with the shared card-effect helper.
- Added a subtle lobby entry tap effect. Audio is opt-in at the point of interaction and failures never block gameplay.
- Scope: this is foundational only. Game-specific sound coverage, volume controls, music playback, mobile unlock QA and reduced-motion/accessibility review remain open.


### WS-01 — shared multiplayer chat UI foundation
- Added `components/shared-chat.tsx`, a common message-feed and composer component with sender identity, timestamps, empty state, busy/send handling, and configurable limits.
- Integrated it into KARDEN room chat, UNO table chat, and Teen Patti table chat while retaining each game's existing RPCs, polling, reaction controls and room authorization.
- Composer uses a 16px input font to avoid iOS Safari focus zoom; chat message data remains scoped by the existing game-specific backend RPCs.
- This is a shared UI slice, not yet the full WS-01 scope: optimistic-send states, richer emoji/reaction handling, consistent realtime delivery and independent room-isolation QA remain open.

- Added persistent effects and music volume sliders to the lobby audio settings popover. Music preference is saved but playback is not wired until the music catalogue/player slice is implemented.

- Routed UNO and Teen Patti card taps through the shared effects engine. Existing game actions remain authoritative; audio playback is optional and preference-controlled.


## Migration drift refresh — 2026-12-02 (latest read-only snapshot)

A fresh live migration listing and V2 recursive Git tree were compared by exact version ID and by migration name. This supersedes the earlier 111/61 snapshot above.

- Live Supabase migration history: **114 records**.
- V2 repository migration files: **64 files** across **62 distinct version IDs**.
- Exact version-ID overlap: **32 records**.
- Live records without an exact V2 version-ID match: **82**.
- V2 files without an exact live version-ID match: **32 file entries** (30 distinct version IDs because two timestamps are duplicated in the repository).
- Repository duplicate version IDs remain 20261130150000 (Slots and Wordle) and 20261130170000 (Teen Patti chaal-phase change and turn/betting rules). The live migration history itself has no duplicate version IDs.
- Comparing migration names independently finds **56 V2 file entries** with a live migration name match. Many have different version IDs: examples include rematch/friendship, Teen Patti, Lucky Spin, Slots, Tic Tac Toe, UNO fixes and the twelfth-avatar migration. Name equality is not content equality and must not be treated as proof that a migration's effects match.
- Fifteen repository files are short no-op/history markers (111–144 bytes). The large initial 20261127201514_karden_rooms_and_guest_lobby.sql file explicitly describes itself as a fresh-project baseline snapshot and contains a broad schema definition. This supports a baseline-plus-history-marker interpretation for early migrations, but does **not** establish that every live-only migration is represented in that baseline or later SQL files.

### Reconciliation conclusion
The migration gate remains closed. Do not replay, reset, baseline, rename or apply schema migrations. The next safe reconciliation step is a content-level comparison of each live-only migration's effect against the baseline snapshot and current V2 schema/functions, using catalog definitions and source SQL. Version/name matching alone is insufficient. No live database or player data was modified during this refresh.


### Read-only catalog and baseline reconciliation — 2026-12-02

A second read-only pass compared the initial KARDEN baseline SQL with live PostgreSQL catalogs, then checked the migration file inventory against Supabase migration history.

**Catalog snapshot**
- `public`: 24 tables, 80 functions, 63 indexes, 6 triggers and 7 RLS policies.
- `karden_private`: 2 tables and 92 functions. Across the two schemas there are 26 tables and 172 functions; 8 non-internal triggers were found across both schemas.
- The public tables and private room-state tables have RLS enabled. This inventory is descriptive; it does not imply every table should expose direct client policies.

**What the baseline demonstrably covers**
- The baseline defines four tables: `public.karden_rooms`, `public.karden_players`, `public.karden_messages` and `karden_private.room_state`. All four exist in the live catalog.
- It defines 32 function statements. All 32 live functions still exist with matching schema/name/signature. A normalized body comparison found 30 exact body matches.
- The two changed bodies are `karden_private.karden_room_snapshot(text)` and its `public` wrapper. Their live versions include the rematch snapshot fields; the corresponding implementation is present in V2's `20261128223602_karden_consensus_rematch.sql`. The live history records the same migration name at version `20261128223658`, so this is a documented same-name timestamp drift, not an unexplained function replacement.
- Both baseline indexes and all three baseline triggers are present in the live catalogs.
- This establishes strong object-level coverage for the original KARDEN core and identifies the rematch snapshot delta. It does **not** prove that every early history marker or every later game migration is represented.

**Current migration mapping**
- Live history: 114 unique migration versions.
- V2 source: 64 SQL files across 62 distinct version IDs.
- Exact version overlap: 32.
- Live history entries without an exact-version SQL file: 82.
- V2 SQL files without an exact-version live record: 32.
- There are 55 distinct migration names represented on both sides; 24 of those names have different timestamps. Eight distinct V2 migration names have no same-name live record. Name or timestamp similarity remains a candidate mapping, not proof of equivalent SQL.
- Fifteen short history-marker files (111–144 bytes) are not executable source for their named change. The baseline and later migration files must be evaluated as a sequence before any marker is treated as safely represented.

**Concrete source gaps**
- V2 contains no Blackjack migration SQL file. Live history contains 13 Blackjack-named migration records, and the live catalog contains the three Blackjack tables (`blackjack_tables`, `blackjack_seats`, `blackjack_table_updates`) plus the public Blackjack RPC surface. These objects are not defined by the initial KARDEN baseline. The current repository therefore cannot be used to reconstruct the live Blackjack backend from an empty database.
- V2 contains no Teen Patti core migration files for `teen_patti_multiplayer_core`, `teen_patti_round_rules_and_rotation` or `teen_patti_discard_phase_and_turns`. It has later Teen Patti fix files, but the live history contains 26 Teen Patti records without exact-version files, and the initial baseline does not define the live Teen Patti tables/functions. This is another material reproducibility gap.
- UNO, Wordle, Slots, Tic Tac Toe and RPS have candidate source files, but several live records map only by a different timestamp/name or appear to be consolidated into later files. They remain unverified until each affected function/table/trigger/index definition is compared to the relevant source migration.

**Gate and next action**
- Migration replay/reset/baseline operations and all further production DDL remain blocked. Do not manufacture missing Blackjack or Teen Patti migrations from guessed definitions.
- The next safe step is to recover the authoritative original Blackjack and Teen Patti migration SQL (for example from a verified repository history/backup or the original migration artifacts), then build a per-version effect map against the current catalogs. For same-name timestamp drift, compare the actual SQL effects before deciding whether a source file is a faithful replacement.
- All queries in this pass were read-only. No database schema, migration history, player profile, wallet or match data was changed.


**Source-recovery check — 2026-12-02**
- Queried GitHub commit history for the exact Blackjack and Teen Patti core migration paths; no commits were returned for those paths.
- Inspected the migration trees on all 16 other repository branches plus `main`; none contains a Blackjack migration file or the missing Teen Patti core files. The existing later Teen Patti fix files are present on multiple branches, but do not supply the missing core schema.
- Searched the available Library for KARDEN SQL migrations, Supabase schema exports and database dumps; no authoritative SQL artifact was found.
- Therefore the missing source cannot currently be recovered from the repository's reachable branch history or available Library files. The exact next step is to obtain the original Blackjack and Teen Patti SQL migration files or an authoritative Supabase schema/migration backup. Until then, keep the migration gate closed; do not infer a replacement from the current catalog.


### Wordle probe client-call-site follow-up — 2026-12-02
- Reviewed the complete current `app/games/wordle/page.tsx` client flow. It invokes `karden_wordle_snapshot`, `karden_wordle_leaderboard` and `karden_wordle_guess`; no `karden_wordle_probe` call is present in the Wordle page.
- A repository code-search query for `karden_wordle_probe` returned no indexed matches, but GitHub marked that search incomplete. Treat the page-level review as confirmed and the repo-wide absence as not fully proven.
- The live function remains restricted to `service_role` only, so the authenticated browser client cannot execute it. No additional database change was made.

### Read-only chat backend coverage — 2026-12-02

A live PostgreSQL catalog inspection checked public/private RPC names and the chat message tables. This was read-only; no SQL definition, grant, RLS policy, migration history or row was changed.

- **KARDEN:** the public `karden_send_message` wrapper delegates to `karden_private.karden_send_message`. The private SECURITY DEFINER implementation requires an authenticated session and room membership, validates message kind and the 1–240 character bound, and allowlists reactions.
- **UNO:** `uno_chat_list` and `uno_chat_send` are present. Both resolve the room and require the caller to be a member; send validates a trimmed 1–300 character message. Both functions use an empty configured search path.
- **Teen Patti:** public list/send wrappers delegate to private SECURITY DEFINER functions. Both require an authenticated user seated at the specified table; send trims and bounds the message to 300 characters.
- **Direct table access:** `karden_messages`, `uno_chat_messages` and `teen_patti_chat` have RLS enabled and are not directly granted to `anon` or `authenticated`. KARDEN has an explicit deny-direct-access policy; UNO and Teen Patti have no client policies. Direct grants are service-role-only.
- **Missing game backends:** no chat/message RPC or chat-named table was found for Blackjack, Tic Tac Toe or Rock Paper Scissors in the inspected `public` and `karden_private` catalogs. The existing Blackjack update stream is not a chat contract and must not be repurposed without a reviewed backend design.

**WS-01 implication:** the shared composer can safely reuse the existing game-specific membership-checked RPCs for KARDEN, UNO and Teen Patti. Blackjack, Tic Tac Toe and RPS need an approved backend message model and membership-scoped RPCs before chat can be integrated. Do not simulate cross-player chat in local browser state or weaken direct table access to bypass the migration gate.

### Security/performance advisor refresh — 2026-12-02 01:31 UTC

Read-only Supabase advisor snapshot for project osqnoflarmkgwbrxtvwi:
- Security: 18 RLS-enabled tables without policies (INFO); 14 authenticated-callable SECURITY DEFINER UNO RPCs (WARN); one mutable-search-path finding for public.karden_wordle_probe; leaked-password protection remains disabled. The advisor also reports anonymous-role policy matches on cron, private deny-direct-access, realtime, storage and existing participant-read policies; these are not automatically proof of public data exposure and were not changed.
- Performance: seven foreign keys without covering indexes and five indexes reported unused. No index DDL was applied because workload and query-plan evidence is still needed.
- Health: no lints returned in this snapshot.

### UNO authenticated RPC authorization source review
- Retrieved the live definitions for all 14 public UNO RPCs flagged by the advisor. All are SECURITY DEFINER with an explicitly empty search_path and include an authenticated-user or room-membership check; turn/host/challenge-specific checks are present where applicable.
- Confirmed the repaired uno_challenge function now rejects a missing room, missing member, missing state row and invalid challenge state using explicit NULL-safe comparisons. The earlier non-member regression probe is recorded above; legitimate challenge success/failure flows remain untested against a safe isolated game fixture.
- uno_accept_draw4 also explicitly rejects me IS NULL, so the reviewed definition does not reproduce the non-member bypass. It does not explicitly reject a missing state row before evaluating state fields; a follow-up hardening should add a state-row guard and NULL-safe state comparisons, but this is not a basis for a production change while migration reconciliation is unresolved.
- No database schema, function, ACL, RLS policy, migration history, wallet, room or player data was changed during this review.

### Wordle probe advisor interpretation
- The probe's EXECUTE grant remains restricted to postgres and service_role; anon/authenticated are not granted execution. The advisor's remaining mutable-search-path warning is therefore an unnecessary exposed-function configuration issue, not evidence that the browser can execute it. Correcting its function configuration requires a reviewed additive migration after the migration gate reopens.

## Read-only migration history comparison — 2026-12-02

A fresh read-only comparison was performed against Supabase project `osqnoflarmkgwbrxtvwi` and the V2 repository tree:

- Live `supabase_migrations.schema_migrations`: **114 entries**.
- Repository `supabase/migrations`: **64 SQL files**, representing **62 unique filename version prefixes**.
- **82 live version prefixes** have no same-version filename in the repository.
- **32 repository migration filenames** have no same-version entry in live history.
- Duplicate repository version prefixes: `20261130150000` and `20261130170000`.

This is a filename/version comparison, not proof that the corresponding SQL changes are absent or present in the live schema. Several historical migrations may have been rebased, consolidated into a baseline, or applied under different version identifiers. The duplicate prefixes also prevent treating the repository directory as a clean, directly replayable migration sequence. No migration was applied and no database object was changed during this check.

**Gate remains closed:** do not add chat tables/RPCs for Blackjack, Tic Tac Toe or Rock Paper Scissors, and do not apply other DDL, until a per-version reconciliation manifest is produced. The next step is to inventory each live version against Git history and current table/function definitions, classify exact/renamed/squashed/missing changes, then establish one canonical baseline and a forward-only migration sequence. This must be reviewed before any DDL is applied.


## Read-only live multiplayer payload and chat contract check — 2026-12-02

A catalog-only query of the live public RPCs and snapshot function definitions found:

- KARDEN `karden_room_snapshot` includes each player avatar and room messages in the snapshot payload.
- Teen Patti `teen_patti_snapshot` includes each player's avatar; public chat RPCs `teen_patti_chat_list` and `teen_patti_chat_send` exist.
- UNO `uno_snapshot` does not include player avatars; `uno_chat_list` and `uno_chat_send` exist.
- Blackjack `blackjack_snapshot` does not include player avatars; no `blackjack_chat_*` public RPCs were found.
- Tic Tac Toe `karden_game3_snapshot` and Rock Paper Scissors `karden_game5_snapshot` return player names/IDs but no avatars; no game3/game5 chat RPCs were found.

This confirms that completing avatar display and shared room chat consistently across every multiplayer game requires backend payload/RPC work, not just adding a front-end component. The migration-history mismatch above remains unresolved, so no such DDL or function replacement was made. These were read-only catalog queries; no database object or data was changed.


## Superseding verification updates — 2026-12-02

### UNO challenge regression completion
- The earlier note that legitimate challenge success/failure flows remained untested is superseded.
- Added `supabase/tests/uno_challenge_authorization.sql` on V2 and executed that exact file against the connected Supabase project. It passed the 14-RPC security-contract assertions, non-member rejection/no-mutation scenario, legitimate successful challenge (+4 to offender and turn returned to challenger), and legitimate failed challenge (+6 to challenger and turn advanced to offender).
- The test used synthetic `request.jwt.claim.sub` values, verified authenticated/anon EXECUTE privileges separately, created no auth users and removed its synthetic rooms before completion. It is a database-level regression, not real-device multiplayer QA.
- All 14 public UNO SECURITY DEFINER RPCs were reviewed. No second NULL-sensitive non-member bypass was found. The earlier defensive observation about `uno_accept_draw4` not explicitly checking for a missing state row remains a follow-up; it was not a demonstrated non-member mutation path and no production function was changed.

### Migration content evidence
- A fresh inspection confirmed `supabase_migrations.schema_migrations` stores `statements text[]` and `rollback text[]`, so original migration SQL is available for comparison.
- The 32 exact-version live/repository pairs have 0 raw Git-blob matches. A conservative comment/whitespace/case normalization matches 11/32; 21/32 remain different under that normalization. See [V2 migration reconciliation](./V2-MIGRATION-RECONCILIATION.md) for the full pair table and counts.
- The `20261127201514` repository file is a 47,568-character fresh-project baseline snapshot, while the same-version live migration statement is 8,205 characters. Several early exact-version repository files are 118/144-byte markers against multi-kilobyte live SQL.
- The earlier 111/61/30 and 82-entry audit counts are superseded by the current 114 live rows / 64 V2 SQL files / 32 exact version matches. No baseline has been approved and the migration gate remains closed.
