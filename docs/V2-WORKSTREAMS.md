# KARDEN V2 — Workstream Setup

## Governance
- Target branch: `V2`.
- Protected production branch: `main`.
- No merge, cherry-pick, production migration, or production deployment without explicit user approval.
- Each workstream owns a bounded scope and publishes changed-file list, test evidence, and integration notes.
- Shared contracts are approved before parallel implementation.
- A lead integrator resolves conflicts and assembles the integrated V2 branch.
- Twelve independent QA roles test the integrated result; implementers do not self-approve.

## Technical audit gate
See [V2 Technical Audit](./V2-TECHNICAL-AUDIT.md). Migration drift and the flagged SECURITY DEFINER/search_path findings must be resolved or explicitly risk-accepted before relevant database changes.

## Six implementation workstreams

### WS-01 — Shared multiplayer chat
Scope: shared chat UI, text messages, emoji/reactions, quick presets, timestamps, optimistic/send-error states, room isolation, mobile composer, UNO iOS input zoom fix.
Integrations: KARDEN, Blackjack, Teen Patti, UNO, Tic Tac Toe, Rock Paper Scissors.
Out of scope: Lucky Spin, Slots and Wordle room chat.
Acceptance: room A cannot read/write room B; only authenticated room members can read/send; room cleanup is backend-enforced; messages are bounded and validated.

### WS-02 — Cross-game friend invitations
Scope: shared friend list/invite panel, incoming invite UI, accept/decline, expiry, duplicate prevention, room-capacity checks and game-aware destination routing.
Integrations: KARDEN, Blackjack, Teen Patti, UNO, Tic Tac Toe, Rock Paper Scissors.
Acceptance: invite opens the correct game and room; invalid/full/closed rooms fail safely; non-members cannot forge or accept another user's invite.

### WS-03 — Shared animation and celebration engine
Scope: shared motion primitives, round/match result reveals, confetti, transitions, active-player feedback and reduced-motion support.
Integrations: all nine games, with effects adapted to each game's rules and visual language.
Acceptance: no layout shift, no blocked input, no duplicate celebration, reduced-motion preference honoured.

### WS-04 — Avatar/profile system
Scope: twelve original 3D-style avatar assets, common avatar catalogue, selection/preview/crop, profile persistence and consistent rendering.
Integrations: lobby, profile, chat, seats, scoreboards and invitations.
Acceptance: same avatar everywhere; safe fallback; upload constraints enforced server-side; align client file-size validation with existing 2 MB bucket limit.

### WS-05 — Animated visual identity
Scope: lobby tile motion, icon/art direction, transitions, shared visual tokens and game-specific presentation polish.
Integrations: lobby and all nine games.
Acceptance: retain emerald/gold identity, portrait-first layout, no accidental scroll/layout overflow, accessible reduced-motion behaviour.

### WS-06 — Unified audio engine
Scope: shared audio provider, game sound catalogue, per-player preferences, separate music/effects controls, mute, deduplication and mobile audio unlock.
Integrations: all nine games.
Acceptance: no sound before browser interaction unlock, no overlapping duplicate effects, preferences persist, mute is respected globally.

## Shared interface contracts (proposed; not implemented)
- Chat adapter: game key + room identity + membership-scoped list/send/subscribe/cleanup.
- Invitation adapter: game key + room identity + recipient + expiry + capacity-aware accept.
- Avatar identity: canonical avatar ID or validated uploaded-photo URL.
- Effects API: named event + game theme + reduced-motion preference.
- Audio API: named event + game theme + user sound preferences.

## Integration order
1. Reconcile database migration history and security findings.
2. Approve shared interfaces and file ownership.
3. Implement chat and invitation adapters.
4. Implement avatar, effects, visual and audio systems in parallel.
5. Integrate game-by-game without changing game rules.
6. Run twelve-role independent QA and regression.
7. Verify Vercel preview, production build, mobile and real multiplayer.
8. Request explicit approval before any main merge or production DB change.

## Twelve independent QA roles
1. Chat functionality.
2. Chat security / cross-room isolation.
3. Invitation flows.
4. Multiplayer and room capacity.
5. Animation and celebration.
6. Avatar/profile and upload security.
7. Audio and mobile autoplay.
8. iPhone Safari / PWA / responsive UX.
9. Game rules and regression.
10. Realtime/network/reconnect reliability.
11. Performance/accessibility/browser compatibility.
12. Release captain and evidence sign-off.

## Definition of done
- CI green on V2.
- Lint, typecheck, production build and applicable automated tests pass.
- No unresolved Critical/High security findings.
- Every multiplayer game passes room isolation, invitation and reconnect tests.
- iPhone Safari and installed PWA checks pass.
- All findings have severity, reproduction steps, environment and evidence.
- Independent retest after each fix.
- User approves release before V2 is merged into main.


## Implementation progress — 2026-12-02

### WS-05 — first implementation slice committed
- Added a motion-safe lobby entrance sequence with restrained staggered timing.
- Added hover/focus feedback and a subtle light sweep for lobby game tiles on hover-capable devices.
- Added a small featured-banner hover response.
- Explicitly disables the new lobby animations/transitions under `prefers-reduced-motion: reduce`.
- Changed file: `app/globals.css`.
- Commit: `154b4ede213be1a40001096ecb2fafac2d60ae99`.
- Scope note: this is the first visual-identity slice only. It does not complete WS-05's game icon/art refresh, shared design tokens, or responsive QA.

### Verification status
- The immediately preceding audit commit `ddbed6b` passed CI: lint, typecheck, build and dependency audit all completed successfully.
- The new visual-identity commit `154b4ede` has been pushed to V2; its own CI run must pass before this slice is marked verified.
- No production deployment, production database migration, or main-branch change was made.


### Database security implementation update
- Fixed the live UNO challenge non-member authorization bypass with additive migration `20261201200237_uno_challenge_reject_non_members`.
- Mirrored the exact migration in V2 under `supabase/migrations/`.
- Verified the deployed function definition and ran a synthetic authenticated non-member regression probe; rejection occurred before state mutation.
- Legitimate challenge success/failure game-flow tests remain outstanding. Issue #21 remains open pending those tests.
- No destructive schema operation or player/game data change was performed.


### Additional database hardening
- Restricted `public.karden_wordle_probe()` execution to `service_role`; revoked PUBLIC, anon, and authenticated grants after confirming no dependent database objects. Verified the live ACL and mirrored the additive migration into V2.


### WS-04 implementation progress
- Aligned client avatar selection and upload validation to the existing 2 MB Supabase Storage bucket limit. Both picker and upload helper enforce the same limit. Server-side bucket policy remains unchanged.


### WS-04 implementation progress — avatar catalogue
- Expanded the built-in avatar picker catalogue from 8 to 11, mapped all three additional legacy/database-approved stored avatar symbols, and added three distinct character illustrations. Existing database validation already supports these values, so no schema change was required.


### WS-04 implementation progress — 12-avatar catalogue
- Completed the 12-option built-in avatar catalogue with unique illustrations and stored-value mappings.
- Added `🦋` to the server-side profile RPC and avatar validation allowlists through an additive migration; the exact migration is mirrored in V2.
- Verified the live RPC accepts the new value in a rollback-scoped probe, preserving the existing saved profile.


### WS-06 implementation progress — shared audio foundation
- Added shared `lib/audio.ts` effects API with persisted enable/effects/music preferences and a reusable Web Audio context.
- Added a lobby sound on/off control and routed KARDEN card feedback through the shared engine; added lobby entry feedback.
- Remaining: volume controls, game-specific event integration, optional music, mobile browser QA, reduced-motion/accessibility checks.


### WS-01 implementation progress — shared chat UI
- Created reusable `SharedChat` feed/composer and integrated it into KARDEN, UNO and Teen Patti. Each game retains its existing backend chat RPCs and membership enforcement; no chat schema or authorization change was made.
- Shared composer enforces a 16px input font for iOS Safari, message length limits, send-disabled state, timestamps and sender labels.
- Remaining: Blackjack and mini-game chat scope decision, optimistic delivery/error UX, realtime consistency, reaction parity and multi-room isolation QA.

- Added effects and music volume controls to the lobby audio settings popover. Music volume is currently a persisted preference only; no background music playback has been introduced yet.
- Added preference-aware shared audio feedback to successful Blackjack table actions: card/action sound for gameplay moves and a light tap for other successful RPC-backed table actions. This remains optional and does not gate game actions.

- Extended shared card-effect integration to UNO and Teen Patti. KARDEN, UNO and Teen Patti card taps now use the same preference-aware audio helper.
- Added preference-aware action feedback to Blackjack, Tic Tac Toe and Rock Paper Scissors after successful game RPCs. This broadens effects coverage without changing game rules or blocking actions.


### WS-03 — shared celebration engine, first implementation slice
- Added `components/celebration.tsx`, a reusable game-result overlay with winner/draw variants and accessible live announcement semantics.
- Added shared emerald/gold celebration styling with lightweight confetti and a reduced-motion override.
- Integrated the shared overlay into Tic Tac Toe's finished-match state; existing result text and rematch controls remain available beneath it.
- No game rules, RPCs, or database objects changed.
- Scope remains partial: KARDEN round/match banners, UNO round/grand-champion flow, Teen Patti, Blackjack, RPS and the remaining mini-games still need adapter-based integration and regression QA.


- Extended the shared celebration overlay to KARDEN final match results and UNO round/grand-champion results. Existing scoreboards, result details, countdowns and rematch controls remain in place; the overlay is non-interactive and does not block controls.
- Game-specific result state remains authoritative; no database/RPC/game-rule changes.

- Added the shared result celebration to Teen Patti's settled-winner state. The existing winner panel, winning cards, pot amount and next-dealer controls remain intact.


- Integrated the shared celebration overlay into Rock Paper Scissors' finished best-of-five match state. The authoritative winner/draw and final score remain on the existing result screen; the shared overlay is decorative and non-interactive. No game rules, RPCs, or database objects changed. CI verification is pending.

- Extended WS-03 celebrations to Rock Paper Scissors match completion, solved Wordle puzzles, and winning Slots spins. Existing result panels, score details, and controls remain authoritative; the shared overlay is non-interactive. No game rules, RPCs, or database objects changed. CI verification is pending.

- Integrated the shared celebration overlay into Blackjack's settled-round state. The overlay summarizes each settled player's existing hand outcome; the existing round result panel and controls remain authoritative. No blackjack rules, RPCs, or database objects changed. CI verification is pending.

### WS-03 coverage note
- Shared celebration overlay now covers KARDEN, UNO, Teen Patti, Blackjack, Tic Tac Toe, Rock Paper Scissors, Wordle and winning Slots spins.
- Lucky Spin retains its existing dedicated prize-result modal rather than stacking a second overlay; this is intentional to avoid duplicate result UI.
- This completes the first shared celebration integration pass across the nine game experiences. Full device-level visual QA, result-state timing checks and accessibility review remain outstanding.

- WS-03 regression refinement: limited UNO's shared full-screen celebration to the grand-champion state. Its existing round-winner card remains the sole round result surface, avoiding two stacked result cards.


### WS-06 integration pass — mini-games
- Added preference-aware sound feedback to Lucky Spin after the server confirms a spin, with the prize/result cue played only after the wheel animation completes.
- Added reel-stop feedback to Slots and a win cue only when the authoritative spin result has a positive payout.
- Added guess feedback to Wordle only after the guess RPC succeeds; solved guesses use the success cue.
- No game rules, wallet logic, RPCs, or database objects changed. Audio remains optional and failures are swallowed by the shared helper.
- Combined with the previously integrated KARDEN, UNO, Teen Patti, Blackjack, Tic Tac Toe and Rock Paper Scissors paths, shared effects are now wired across all nine game experiences.
- Remaining WS-06 acceptance work: test audio unlock/preferences on real iOS Safari and installed PWA, check for overlapping effects, decide whether to add an actual music catalogue/player (music volume is currently only persisted), and perform accessibility/reduced-motion review.


### WS-06 mobile audio-unlock hardening
- Added a global, one-time audio unlock listener mounted in the root layout. The first pointer, touch or keyboard interaction creates/resumes the shared Web Audio context while still inside the browser's user-gesture event.
- This addresses the timing gap where game sounds are triggered only after an asynchronous Supabase RPC resolves, outside the original tap event. The audio context resume is best-effort and never blocks gameplay.
- `lib/audio.ts` now exposes `unlockKardenAudio()` and safely handles a rejected resume promise.
- Changed files: `lib/audio.ts`, `components/audio-unlock.tsx`, `app/layout.tsx`.
- CI and real-device validation are required; this code-level change does not prove iOS Safari/PWA playback until tested on devices.


### WS-01 — optimistic chat delivery and retry states
- Upgraded the shared chat composer with an optimistic pending-message row, explicit Sending/Sent/Not sent status, inline send-error feedback and a Retry action. The draft is retained after failure and cleared only after the send RPC succeeds.
- Integrated the promise-based send contract into KARDEN room chat, UNO and Teen Patti. Each adapter now propagates RPC errors to the shared composer instead of swallowing them, while retaining the existing game-specific chat RPC and membership enforcement.
- The composer prevents duplicate submissions while a send is in flight and keeps the mobile-friendly 16px input sizing and existing message bounds.
- The KARDEN room adapter now treats the post-send room refresh as best-effort: if the send RPC succeeds but refresh fails, the message remains marked sent instead of becoming retryable and risking a duplicate.
- Commits: shared component `fb4ceca0`, UNO `139f80fa`, Teen Patti `dcf50bef`, KARDEN room `b8d08155`, send-state race guard `3d1530a3`.
- No database schema, RPC definitions, authorization policies, game rules, main-branch commits or production deployments were changed.
- Remaining WS-01 work: Blackjack chat adapter/backend availability, reactions and presets parity in the shared UI, independent multi-room isolation/security tests, realtime delivery/reconnect QA, and mobile visual/accessibility testing. These code changes have not yet been validated on real devices; CI is the next verification gate.


### WS-03 — Blackjack result duplication refinement
- The shared full-screen celebration previously repeated the same per-player hand-outcome sentence already rendered in the inline ROUND RESULTS panel.
- Kept the shared celebration headline and changed its subtitle to direct players to the existing per-seat result tags. The detailed inline result panel and per-seat outcomes remain authoritative; no game logic or settlement code changed.
- Changed file: `app/games/blackjack/page.tsx`.
- Commit: `2279cde9`.
- Visual/device validation remains outstanding; CI is the verification gate for this code-only refinement.


### Dependency audit — Tailwind transitive tar advisory
- CI exposed `tar@7.5.24` through `@tailwindcss/postcss@4.1.11 → @tailwindcss/oxide@4.1.11`, triggering high-severity GHSA-25mm-r35j-6hgm.
- Upgraded the paired Tailwind packages `tailwindcss` and `@tailwindcss/postcss` to `4.3.5`. Added a lightweight CI diagnostic that prints the resolved `tar` dependency tree.
- On the resulting V2 run, `npm ls tar --all` returned empty, `npm audit` reported 0 vulnerabilities, and lint, typecheck and production build all passed.
- Commits: package update `befe1cf9`; CI diagnostic cleanup `ffaf45cd`. Verified run: [GitHub Actions #46751298595](https://github.com/sikkaaryan/karden/actions/runs/46751298595).
- Follow-up: the repository still has no committed `package-lock.json`, so transitive dependency resolution is not fully reproducible between installs. Do not treat this as a permanent substitute for a lockfile.


### KARDEN portrait mobile regression coverage — 2026-12-02
- Expanded the Playwright room smoke test to cover every player count from 2 through 8 across four portrait viewport profiles: 393×852 (iPhone 16 Pro), 390×844 (compact iPhone), 375×667 (small iPhone) and 430×932 (large phone).
- Each scenario verifies no horizontal page overflow; all opponent seats remain inside the felt and do not overlap each other or the center stack; the local seat is contained and clear of the center; the hand, action bar and CALL control remain visible; and draw/open-pile actions reach the expected `karden_take_card` RPC source values.
- The first browser run exposed real layout collisions: the center stack overlapped the local seat at 2–4 players and opponent rows at 5–8 players. Reworked the portrait center into a compact two-column grid, moved 4–5 opponents into a single compact row, and tightened the 6–7-opponent layout on short phones.
- The mobile harness uses a synthetic local session, a dedicated localhost Supabase URL, mocked RPC responses and blocks non-RPC Supabase traffic. It does not read or mutate live room, player, wallet or database state.
- Final code verification: [GitHub Actions #46761531864](https://github.com/sikkaaryan/karden/actions/runs/46761531864) — **28/28 mobile layout scenarios passed**, with dependency audit reporting 0 vulnerabilities; lint, typecheck and production build also passed.
- CI now installs Chromium and runs this matrix after the production build. Failure screenshots are uploaded as a short-retention artifact. The workflow uses current Node 24-compatible checkout/setup-node actions with read-only repository contents permission and a 15-minute job limit.
- Scope limitation: these are desktop Chromium browser simulations at mobile viewport/touch settings, not tests on physical iPhone Safari or an installed PWA. Real-device, real multiplayer/realtime, audio and accessibility acceptance remain open.

### Wordle probe call-site review — 2026-12-02
- Reviewed the Wordle client page and confirmed its active RPC calls are snapshot, leaderboard and guess; the page does not call `karden_wordle_probe`.
- The live probe remains service-role-only. A repository-wide GitHub code-search query returned no indexed match but was marked incomplete, so the repo-wide absence is not treated as fully proven. See the technical audit for the limitation.


### WS-01 — prevent false-positive optimistic chat delivery
- Fixed a delivery-matching edge case in the shared chat composer: a recent earlier message with identical text from the same player could previously make a new pending message disappear before it was delivered.
- Delivery reconciliation now compares incoming message IDs against the message IDs present when the send began. A matching text only resolves the pending row when it is a newly observed message, rather than any message inside a three-second timestamp window.
- Corrected the pending row's accessible label so the Sent state is announced as “Message sent”, not “Message sending”.
- Added an accessible name to the KARDEN table-chat toggle and extended the mocked Chromium smoke test with a same-player/same-text regression case.
- No RPC, database schema, room membership, game rules, production data or main-branch files were changed.
- Verified by [GitHub Actions #46769730879](https://github.com/sikkaaryan/karden/actions/runs/46769730879): dependency audit, lint, typecheck, production build and the mobile browser suite all passed. The suite reports **28/28 layout scenarios passed**, including the same-player/same-text chat-delivery regression case. The browser test uses the isolated synthetic session and mocked RPC responses; it does not constitute live multiplayer or physical-device QA.


### Reproducible npm dependency lockfile — 2026-12-02
- Added a committed npm lockfile (lockfileVersion 3), generated from the exact V2 package manifest in a clean Node 22 / npm 10.9.9 CI environment. It contains 423 package entries (223,438 bytes); the direct dependency versions match package.json, and the resolved tree contains no `tar` package.
- Verified the generated lockfile with `npm ci` before committing it. GitHub Actions run [#46779899067](https://github.com/sikkaaryan/karden/actions/runs/46779899067) passed dependency audit (**0 vulnerabilities**), lint, TypeScript typecheck, production build and the Chromium mobile suite (**28/28** scenarios).
- The lockfile was committed to V2 as `3434b4f0bac6acf18ff95a46ca7b426598b6808a`.
- CI now installs exclusively with `npm ci`; the temporary lockfile-bootstrap/artifact/auto-commit steps have been removed, and workflow permissions are back to read-only.
- No main-branch, database, player-data or production deployment changes were made.


### WS-01 — reconcile delayed chat delivery and clear stale errors — 2026-12-02
- When a send RPC times out after the server has committed, a later room snapshot/realtime echo can prove delivery. The shared composer already reconciled the pending row by new message ID, but left the earlier transport error visible.
- The composer now clears the stale send-error alert when a newly observed matching message resolves the pending row.
- Extended the isolated Chromium smoke case to simulate a lost acknowledgement followed by a late room snapshot, then separately exercise a failed send followed by a successful Retry.
- No chat RPC, membership check, schema, RLS policy, game rule, live database or production data was changed.
- Verification is pending on the CI run triggered by this commit. The test remains a mocked local Chromium simulation, not live multiplayer/realtime or physical-device QA.


### WS-01 — stabilize chat regression assertions — 2026-12-02
- Inspected failed CI run [#46780593924](https://github.com/sikkaaryan/karden/actions/runs/46780593924). Dependency audit, lint, typecheck and production build passed; the mobile suite reported 27/28 scenarios passed.
- The sole failure was the shared-chat regression test waiting for exact text “Not sent”. The pending row renders that status beside a nested Retry button, so its parent text content is not an exact text match. The uploaded failure screenshot showed the failed pending row, “Not sent” status, Retry action and error alert rendered; this was a brittle test selector rather than evidence of a layout regression.
- Replaced the exact-text waits for failed/sent states with the component’s explicit accessible row labels (“Message failed to send” and “Message sent”). The test still separately verifies the error alert clears after a late server echo and that a genuine failure succeeds after Retry.
- This is a test-harness correction only; no chat behavior, RPC, schema, database, player data or production configuration changed. The corrected selector passed in [V2 CI #46787786595](https://github.com/sikkaaryan/karden/actions/runs/46787786595), including the full 28/28 mobile matrix and the late-delivery/retry chat case.

### WS-01 — shared quick emoji and preset messages — 2026-12-02
- Added one compact horizontally scrollable quick-chat row to the shared composer: six emoji actions plus “Nice move!”, “Good game!” and “Well played!” presets.
- KARDEN routes emoji actions through its existing membership-checked karden_send_message RPC with p_kind reaction. UNO and Teen Patti use their existing membership-checked chat-send RPCs and store the emoji as a normal bounded message; no new backend contract or database migration is introduced.
- Removed KARDEN’s duplicate reaction row so the shared composer owns the quick actions. All quick sends reuse the same pending/sent/failed state, retry handling, disabled state and accessible status announcements as typed messages.
- Extended the isolated Chromium smoke case to assert the KARDEN reaction and preset RPC payloads. Verified in [V2 CI #46787786595](https://github.com/sikkaaryan/karden/actions/runs/46787786595): dependency audit (0 vulnerabilities), lint, typecheck, production build and all 28/28 mobile scenarios passed. The first 2-player iPhone 16 Pro scenario also exercises late-delivery reconciliation, retry, quick emoji reaction payload and quick preset text payload. UNO/Teen Patti inherit the shared component, but have not yet had separate end-to-end browser scenarios.
- No database, RPC definition, RLS, membership policy, game rules, player data, main branch or production deployment was changed.

### WS-01 — scope the chat alert regression assertion — 2026-12-02
- The follow-up CI run [#46787330397](https://github.com/sikkaaryan/karden/actions/runs/46787330397) passed dependency audit, lint, typecheck and build; 27/28 mobile scenarios passed. The chat case failed because the unscoped Playwright role query found two alert-role elements (2 rather than the single in-room chat error expected by the assertion).
- Inspected the uploaded screenshot: the in-room failed-send status and error text were rendered; the failing assertion was counting outside the KARDEN room as well. Scoped both alert-count checks to the room root so the test verifies only the shared-chat error alert.
- This is a test selector correction, not an application behavior fix. The corrected late-delivery/retry assertions subsequently passed in [#46787786595](https://github.com/sikkaaryan/karden/actions/runs/46787786595); the extended reaction-retry assertions passed in [#46788311505](https://github.com/sikkaaryan/karden/actions/runs/46788311505).

### WS-01 — preserve reaction type on Retry and avoid duplicate errors — 2026-12-02
- Fixed a retry edge case: a failed quick reaction previously retried through the default text-send path. Retry now reuses the pending message kind, so KARDEN reactions remain reactions.
- Removed the KARDEN room adapter's duplicate parent-level error for reaction failures. The shared composer owns the single inline error/retry state for both text and reaction sends.
- Extended the isolated browser test to force the first quick-reaction send to fail, verify exactly one in-room alert, retry it, and assert both RPC attempts carry p_kind reaction.
- Verified by [V2 CI #46788311505](https://github.com/sikkaaryan/karden/actions/runs/46788311505): dependency audit reported 0 vulnerabilities, lint, typecheck and production build passed, and the full mobile suite passed 28/28. The 2-player iPhone 16 Pro simulation also proved the failed reaction's Retry preserved p_kind reaction on both RPC attempts and showed only one in-room error. This remains a mocked Chromium/local-session test, not live multiplayer or physical-device validation.

### WS-01 — reconcile in-flight chat delivery before RPC timeout — 2026-12-02
- Added a synchronous send lock to prevent rapid taps from starting duplicate chat/reaction RPCs before React has rendered the disabled state.
- Delivery reconciliation now checks the latest room-message snapshot if the original send RPC rejects. If a newly observed matching message already proves delivery, the late rejection cannot restore a stale failed state or error alert.
- Pending IDs now include a monotonic per-component sequence so two sends started within the same millisecond cannot collide.
- Extended the isolated Chromium test to hold a mocked chat RPC open, inject an authoritative room echo while it is pending, then reject the RPC and assert that the confirmed message remains delivered with no error.
- Changed files: `components/shared-chat.tsx`, `scripts/mobile-layout-test.mjs`.
- CI verification is pending. The scenario uses a synthetic room and mocked RPCs; it is not live multiplayer/realtime or physical-device testing.
- No RPC contract, schema, RLS policy, migration, player data, main branch or production deployment was changed.


## Six-workstream implementation roll-up — 2026-12-02

This roll-up distinguishes implementation already present in V2 from workstream completion. A partial integration is not marked done merely because a shared foundation exists.

| Workstream | Implemented in V2 | Still required before done | Status |
|---|---|---|---|
| WS-01 Shared multiplayer chat | Shared composer, KARDEN/UNO/Teen Patti adapters, optimistic delivery/retry, quick emoji/presets, duplicate-send and late-ack race guards | Backend-safe integration for Blackjack/Tic Tac Toe/RPS; independent room-isolation/security and realtime/reconnect tests; separate game-specific browser coverage and iOS QA | Partial |
| WS-02 Cross-game friend invitations | Existing KARDEN invite flow is the reference implementation | Shared invite contract and UI; recipient accept/decline/expiry; duplicate/capacity/closed-room protections; adapters for Blackjack, Teen Patti, UNO, Tic Tac Toe and RPS; authorization tests. Backend work is gated on migration reconciliation | Not complete |
| WS-03 Shared animation/celebration | Shared celebration integrated into KARDEN, UNO, Teen Patti, Blackjack, Tic Tac Toe, RPS, Wordle and winning Slots; Lucky Spin retains its dedicated prize modal | Physical-device visual/audio timing and real gameplay-settlement QA; duplicate-result checks remain | Mocked Chromium QA pass across all nine; device QA open |
| WS-04 Avatar/profile | Shared avatar rendering; 12 built-in options; 2 MB upload validation; profile portraits in KARDEN and Teen Patti seats and shared chat | Verify UNO/Blackjack/Tic Tac Toe/RPS snapshot avatar contracts, scoreboards/invites, upload MIME/size/path enforcement and fallback; real-device QA | Partial |
| WS-05 Animated visual identity | Lobby artwork tiles and first motion-safe entrance/hover slice; global emerald/gold motion primitives and reduced-motion CSS | Finish common tokens and per-game visual polish; inspect all nine screens for consistent art direction, portrait fit, overflow and reduced-motion behaviour | Partial |
| WS-06 Unified audio | Shared Web Audio helper/preferences, lobby controls, gesture unlock, effects wired across all nine games, and opt-in original ambient tones with separate music volume | Verify mute/volume/persistence and no duplicate overlap; test iOS Safari/installed PWA unlock and background/foreground behavior; accessibility QA | Partial |

### Execution and release order
1. Continue frontend-only work that does not require database schema changes (shared invite presentation/contracts, avatar consistency, visual/audio QA harnesses).
2. Keep cross-game invite/chat backend mutations blocked until the live-vs-repository migration history is reconciled and authorization design is reviewed. Recover the authoritative missing migration SQL/schema backup first; do not invent migrations.
3. Complete the six workstreams game-by-game, recording changed paths and test evidence for each integration.
4. Run independent QA across all nine experiences, including physical iPhone Safari/PWA and real multiplayer/realtime tests. Mocked Chromium tests are not substitutes.
5. Keep all commits on V2. No main merge, production deployment, or production database migration without explicit approval.

### CI checkpoint review
- Inspected GitHub Actions runs #46795574748, #46795557738 and #46795537100. Each verify job completed successfully, including dependency install, audit, lint, typecheck, production build and Chromium mobile test step.
- The latest documented in-flight-delivery race scenario has a successful browser-run result in #46795574748; this is still a synthetic/mocked browser test, not live multiplayer or physical-device verification.
- The workflow-run lookup is scoped to pull-request runs and returned no additional runs for the documented commit; this does not establish that no other branch runs exist.


### WS-06 — opt-in ambient music foundation — 2026-12-02
- Added an optional, locally generated ambient chord using Web Audio oscillators; no recorded track, third-party music, external request or asset was introduced.
- Added an explicit ambient music ON/OFF control to the lobby audio settings. It defaults OFF, starts only after the player opts in and the browser audio context has received a user gesture, and fades out/stops when disabled, master-muted, or music volume is set to zero.
- Added persisted ambientMusic preference with backwards-compatible defaults, bounded volume normalization, and shared device-level settings across all games.
- Added an isolated Chromium regression scenario for no autoplay before interaction, opt-in oscillator start, music-volume persistence, clean oscillator stop and persisted master mute.
- Changed files: `lib/audio.ts`, `components/audio-toggle.tsx`, `scripts/mobile-layout-test.mjs`.
- CI verification is pending for this commit. The browser scenario uses a fake AudioContext to assert lifecycle behavior; it does not prove audible output, iOS Safari/PWA unlock behavior, or physical-device battery/performance.
- No game rules, RPCs, schema, migrations, player data, main branch, production database or deployment were changed.


### WS-06 — audio settings overlay regression — 2026-12-02
- The isolated Chromium audio smoke exposed a real lobby stacking-context defect: after opening Audio settings, the hero heading sat above the ambient-music control and intercepted taps.
- Raised the lobby header stacking context so the settings popover is layered above the hero. This fixes the user-facing click target rather than bypassing Playwright with forced clicks.
- The latest V2 CI run includes the 28-case mobile layout matrix and the new audio lifecycle scenario. Lint, typecheck and production build passed before the Chromium installation step; final browser verification is still pending.
- Earlier intermediate CI failures were investigated: the first audio-engine commit lacked the new preference field in the toggle's initial state, and the first browser test had a loop-scoped Supabase origin reference. Both were corrected in subsequent V2 commits. The remaining UI stacking issue was corrected in the latest lobby commit.

### Migration reconciliation — fresh read-only snapshot — 2026-12-02
- The connected Supabase project now reports **114 applied migration records**; the V2 repository contains **64 migration files**. This supersedes the earlier 111/61 snapshot in the technical audit.
- Exact version-ID overlap is 32; 82 live version IDs have no same-version repository file. By migration name, 55 unique names overlap: 57 live records have a same-named repository file (27 have a different version ID), while 57 live records have no same-named repository file. Eight unique repository migration names have no matching live name.
- The live history contains three duplicate migration names; the repository still has duplicate version timestamps `20261130150000` and `20261130170000`. Main and V2 currently contain the same 64 migration filenames.
- The twelfth-avatar SQL is present in V2 as `20261202120000_add_twelfth_builtin_avatar.sql`, while live history records `20261201200622_add_twelfth_builtin_avatar`. A read-only `pg_get_functiondef` comparison confirms the two function definitions currently installed match the repository SQL, but the migration tracking version still differs. Do not rename, replay or apply this file automatically.
- No database DDL, migration, player data or production configuration was changed. The exact next step is to recover authoritative SQL for the 57 live migration records with no same-name repository file, compare the 27 same-name/version-different entries by content, and resolve duplicate names/timestamps plus the avatar version mismatch before designing any deterministic baseline. Keep the migration gate closed until that evidence exists.


### WS-04 — Teen Patti seat avatar integration — 2026-12-02
- Replaced the generic crown/user glyph in each Teen Patti seat with the shared `CharacterAvatar` renderer, using the avatar already present in each player's room snapshot.
- Retained dealer identity as a separate small crown marker so avatar identity and dealer status are both visible.
- Added responsive portrait sizing for the seat layout; no RPC, schema, profile, or game-rule changes.
- Changed files: `app/games/teen-patti/page.tsx`, `app/games/teen-patti/teen-patti.css`.
- Verification: corrected source passed V2 CI run #530 (dependency audit, lint, typecheck, production build and the 2–8-player mobile layout suite). No live multiplayer session or physical-device screenshot has been run for this slice.

### CI checkpoint — 2026-12-02
- Latest prior V2 workflow run #526 (`57f7d885`) completed successfully, including dependency audit, lint, typecheck, production build, Chromium install, and mobile layout test step.
- Earlier ambient-audio smoke-test runs #522–#525 failed during iterative test setup; the subsequent UI stacking fix and latest #526 green run supersede those failures for the current baseline. Audio hardware output and iOS Safari/PWA playback remain unverified.
- No pending V2 workflow run was reported at checkpoint review. All subsequent work remains scoped to V2; main and production deployment/database remain untouched.

- CI correction: the first avatar integration run caught a missing `CharacterAvatar` import (lint error). Added the missing import in commit `27428073f716bea53d81fd1de150cc8ee98aed6e`; the new run is the authoritative verification for the corrected source. The earlier failure is retained in the history rather than hidden.


### WS-04 — shared chat avatar presentation — 2026-12-02
- Extended the shared chat message contract with an optional avatar value and rendered the existing shared `CharacterAvatar` component beside messages and optimistic pending sends when an avatar is available.
- KARDEN room chat resolves each message avatar from the already-loaded room player snapshot; Teen Patti chat resolves it from the existing player snapshot and passes the current player's profile avatar for pending messages.
- No extra profile lookup, RPC, schema, migration, or storage permission was introduced. UNO's current `uno_snapshot` player projection does not include avatar data, so UNO chat is intentionally unchanged until its snapshot contract can be safely extended after migration-history reconciliation.
- Changed files: `components/shared-chat.tsx`, `app/room/[code]/page.tsx`, `app/games/teen-patti/page.tsx`.
- Verification: added a mocked Chromium assertion for existing and optimistic KARDEN chat avatars in commit `e7dcbb51`; CI is pending for the avatar component/adapters and this regression. No live multiplayer, upload-path, iOS Safari/PWA or physical-device test is claimed.
- Main, production deployment, and production database remain untouched.

### WS-04 — rejected avatar upload state guard — 2026-12-02
- Fixed a stale-selection edge case in the profile avatar picker: choosing an unsupported MIME type or an image over 2 MB now clears any previously accepted file instead of leaving it queued for upload. The file input is reset after each selection so the same file can be selected again after correction.
- Added a mocked Chromium regression to the existing mobile test: select a valid image, replace it with an invalid text file, save the profile, and assert that no stale storage upload occurs and the existing built-in avatar is retained.
- Changed files: `components/avatar-picker.tsx`, `scripts/mobile-layout-test.mjs`.
- Commits: `22877013a559a46eafd95a470aef58b741bb34a1` (fix), `474d1f0d158b8c3671c787a6b8348262633099fe` (regression).
- Verification: preceding V2 runs #536 and #537 passed the mobile layout matrix, shared-chat avatar assertions, audio regression, dependency audit, lint, typecheck and production build. The new avatar-picker regression is pending CI on this change; no pass is claimed yet.
- The test uses mocked auth/RPC/storage endpoints; it does not prove Supabase bucket policy enforcement or a real image upload. No database, schema, RPC, production, or main-branch change was made.


### WS-04 — avatar picker keyboard and screen-reader accessibility — 2026-12-02
- Added a visible focus ring to built-in avatar choices and the upload tile so keyboard focus is not hidden by the visually-hidden file input.
- Gave the upload input an explicit accessible name; rejected files now set `aria-invalid`, associate the inline explanation through `aria-describedby`, and announce the error through an alert region. The selected-file confirmation is exposed as a status message.
- Selecting a built-in avatar clears an earlier upload error as a valid recovery path.
- Extended the isolated Chromium profile regression to assert upload-control naming, visible focus-within styling, invalid/error association, recovery, and that an invalid replacement cannot upload a stale accepted file.
- Changed files: `components/avatar-picker.tsx`, `scripts/mobile-layout-test.mjs`.
- Commits: `e1561aae8769b45c8b041f5d847c2664eee0ead7` (implementation), `14aa6890f6956bb055127f8ca2e7e947f5e737cb` (regression).
- Verification at this checkpoint: V2 CI runs #541 and #542 are in progress. Dependency audit, lint and typecheck have passed on both; production build is still running and Chromium/mobile regression has not yet run. The preceding baseline run #540 passed all CI steps, but does not verify these new accessibility changes.
- No database/RPC/migration, player data, main branch, production database, or production deployment was changed.


### WS-04 — accessibility regression timing correction — 2026-12-02
- V2 CI #541 passed dependency audit, lint, typecheck and production build for the avatar-picker implementation.
- V2 CI #542 passed those checks, the 28/28 mobile layout matrix and the shared-audio regression. Its new avatar assertion exposed a test synchronization issue: it checked for alert removal immediately after a React state update, before the DOM commit. The UI's recovery handler was present; the assertion observed the prior render.
- Updated the browser test to wait for the accessible upload alert to detach before asserting the recovered state. Commit: `fd48ba56ef176a54d3418c19db193aaf0dd9db56`.
- A fresh CI run for the corrected test is required; no pass is claimed for the new accessibility regression until that run completes.
- The initial failed assertion is retained as test history, not hidden. No database, RPC, main-branch, or production change was made.


### WS-04 — isolate upload-error selector and cover size-limit recovery — 2026-12-02
- Inspected the latest V2 CI failures #544 and #545. Dependency audit, lint, typecheck, production build, all 28 mobile layout scenarios and the shared-audio regression passed; the avatar profile regression failed at the recovery wait.
- The failure was in the test selector: `getByRole("alert")` also matched Next.js's persistent, empty route-announcer element (`#__next-route-announcer__`), so waiting for every alert to detach could never succeed even after the avatar error was cleared. The prior diagnosis of a React timing race was incomplete.
- Scoped the recovery assertion to the avatar picker's stable error element, `#avatar-upload-error`, rather than the page-wide alert role. Added an oversized PNG (>2 MB) case to verify the size-limit error, invalid state, and stale-file clearing as well as the unsupported-MIME case.
- Changed file: `scripts/mobile-layout-test.mjs`. Commit: `2e2b0516eb1b6b487dc9160f2fa4d6fec350a9be`.
- A fresh V2 CI run is required; no pass is claimed for the corrected regression yet. The test still uses mocked auth/RPC/storage and does not prove real Supabase upload or bucket-policy enforcement.
- No application runtime code, database/RPC/migration, main branch, production database, or production deployment was changed.


### WS-03 — shared celebration reduced-motion and input-safety QA — 2026-12-02
- Added a mocked Chromium finish-state scenario to the existing 2-player KARDEN room test. It switches the room fixture to finished, emulates the operating-system reduced-motion preference, and verifies the shared celebration announces through one polite status region.
- The regression checks that the overlay uses `pointer-events: none`, the overlay/card/confetti animations are disabled under reduced motion, the celebration adds no horizontal overflow, and the underlying Rematch control remains hit-testable (Playwright trial click only; no rematch RPC is sent).
- Changed file: `scripts/mobile-layout-test.mjs`. Commit: `6b9efd7e4913214b55acb38c37212437778d3a27`.
- This covers the shared celebration on the KARDEN room finish state only. The component is also integrated into other games, but their individual finish states and physical iOS behavior are not yet independently tested.
- CI for the preceding avatar selector/size-limit correction (#546) was still running when this scenario was added; this new commit requires its own fresh CI result. No pass is claimed yet.
- No runtime game logic, database/RPC/migration, main branch, production database, or production deployment was changed.


### CI verification update — avatar recovery and celebration QA — 2026-12-02
- V2 CI #546 passed on commit `2e2b0516eb1b6b487dc9160f2fa4d6fec350a9be`: dependency audit, lint, typecheck, production build, 28/28 mobile layout cases, shared-audio regression, and the avatar regression covering both unsupported MIME and stale-file prevention.
- V2 CI #547 also passed on the progress-log commit `21b3ef075af7679e2ea806f93eea87576c0095f4`, including the same mobile browser suite.
- V2 CI #548 is the first run containing the new celebration reduced-motion/non-blocking scenario. At this log update it has passed audit, lint, typecheck and production build; Chromium installation is in progress and the browser result is pending.
- The earlier #544/#545 failures are now explained by the page-wide alert selector matching Next.js's persistent route announcer. The scoped selector correction is verified by #546/#547; the new celebration QA remains a separate pending check.


### WS-03 — celebration regression verification — 2026-12-02
- V2 CI #549 passed on commit `7190c313defb2bfc36aacfafd3d8d1b2d170c158`: dependency audit, lint, typecheck, production build, all 28 mobile layout cases, shared audio regression, avatar upload validation, and the new shared-celebration regression.
- The celebration assertion passed: one polite status region, non-blocking pointer behavior, reduced-motion suppression for overlay/card/confetti, no horizontal overflow, and a Playwright trial-click confirmed the underlying Rematch control remains hit-testable without sending a rematch RPC.
- The same run confirmed the avatar picker regression for unsupported MIME and oversized image rejection, including clearing the stale accepted selection.
- This browser evidence is for mocked Chromium on the KARDEN room finish state. It is not a physical iPhone Safari/PWA test or a separate end-state test for all other games.
- No runtime game logic, database/RPC/migration, main branch, production database, or production deployment was changed.


### WS-03 — per-game finish-state celebration regression coverage — 2026-12-02
- Confirmed V2 CI run #551 passed on commit `d387777a834170e33ae04e584a23fdb56a4f64e4` (dependency audit, lint, typecheck, production build, Chromium mobile layout matrix and existing audio/avatar/KARDEN-room celebration regressions).
- Added mocked Chromium finish-state scenarios for Blackjack and Teen Patti. Each creates a test-only room through intercepted RPC responses, supplies a settled snapshot, and checks the shared celebration's polite status announcement, reduced-motion suppression, non-blocking overlay, and no horizontal overflow. The scenarios trial-click an underlying table/navigation control without invoking a game action.
- Added a corresponding UNO match-finished scenario that verifies the champion title, match-level subtitle, polite status, reduced-motion suppression, no horizontal overflow, and Rematch hit-testing (trial click only; no rematch RPC is sent).
- Changed file: `scripts/mobile-layout-test.mjs`.
- Commits: `0f9b1b6a95655cff0fe614ac650592de2c4062c2` (Blackjack and Teen Patti scenarios); `2237f2c96f6d61cbee2af61a6159c51ec35fde20` (UNO scenario).
- CI runs #552 and #553 are in progress at this log update. Dependency audit, lint, typecheck, production build and Chromium installation have passed on #552; its browser regression is still running. #553 is still in its dependency-install stage. No pass is claimed yet for the new game-specific scenarios.
- All new scenarios use mocked Supabase RPC/auth responses and test only the browser presentation of supplied settled snapshots. They do not test real game settlement, multiplayer synchronization, live wallet writes, production Supabase, physical iPhone Safari/PWA behavior, or game rematch execution.
- No gameplay runtime code, schema, RPC, migration, production database, production deployment, or main branch was changed. All work remains on V2.


### WS-03 — game-specific celebration fixture diagnosis — 2026-12-02
- CI #552 failed only in the new Blackjack browser scenario: all dependency audit, lint, typecheck, production build, 28/28 mobile layouts, shared audio, avatar validation, KARDEN-room celebration, and Teen Patti celebration assertions passed. The Blackjack test timed out waiting for `.karden-celebration` after its mocked table-create action.
- CI #553 passed audit, lint, typecheck, production build and Chromium installation; the 28/28 layout, audio and avatar checks passed, but the Blackjack, Teen Patti and UNO finish-state scenarios each timed out waiting for their celebration. The inconsistency with #552's Teen Patti pass means the new fixture harness needs diagnosis before these tests can be considered reliable.
- Added temporary test diagnostics in commit `3e794ddd323c72a502bc773d841bc248c103f1f3`: Blackjack RPC request capture, page-error capture, UI error/body text on failure, and a screenshot filename matching the CI artifact glob. This is test-only instrumentation, not an application fix.
- CI #555 is the first run containing those diagnostics. Audit, lint, typecheck and production build passed; Chromium installation was still running when this entry was written, so no browser result is claimed.
- The per-game finish-state assertions remain unverified. Exact next step: inspect #555's diagnostic output, correct the mocked create/snapshot sequence (and add equivalent RPC/page diagnostics to Teen Patti/UNO if needed), then rerun the mobile browser suite before declaring coverage complete.
- No gameplay runtime code, schema, RPC, migration, production database, production deployment, or main branch was changed. All work remains on V2.


### WS-03 — deterministic client-ready gates for per-game celebration browser scenarios — 2026-12-02
- Inspected the full CI job logs for runs #555 and #556. The common 28/28 mobile matrix, shared audio, avatar upload validation, and KARDEN room celebration assertions passed. The added game-specific tests failed before the expected create-room RPCs had been observed: Blackjack's captured calls contained profile/wallet/invite polling but no `blackjack_create_table`; Teen Patti passed once and timed out in the earlier attempt; UNO timed out in both attempts. No browser page errors or game UI errors were captured for Blackjack.
- The test navigated with `waitUntil: "domcontentloaded"` and immediately clicked server-rendered controls. That did not guarantee the client profile effect had completed or React click handlers were hydrated. The missing create RPC is consistent with a lost pre-hydration click; it is not evidence that live game settlement is broken.
- Updated each scenario to wait for the loaded profile name in its game lobby before interacting, then explicitly await successful create-room and settled-snapshot RPC responses before asserting the celebration. Added RPC-call, page-error, UI-error and body-text diagnostics to Teen Patti and UNO as well as the existing Blackjack diagnostics.
- Changed file: `scripts/mobile-layout-test.mjs`. This is a browser-test harness correction; no game runtime, schema, RPC definition, migration, or player data was changed.
- Runs #555 and #556 are confirmed failures, not pending. A new V2 CI run is required for this correction; no pass is claimed yet. The tests continue to use mocked Supabase auth/RPC responses and do not exercise real multiplayer settlement, live wallet writes, production Supabase, rematch execution, or physical iPhone Safari/PWA behavior.
- Main, production deployment, and production database remain untouched. All work remains on V2.


### CI follow-up — bound per-game client hydration waits — 2026-12-02
- V2 CI #557 was still running after the first deterministic-readiness update. To prevent a missing profile signal from leaving the browser job waiting indefinitely, tightened the new test gates: each game now waits for its own `karden_my_profile` response, asserts HTTP success, and applies an explicit 10-second timeout to the profile-driven DOM readiness check before clicking.
- This is a test-harness reliability safeguard only. It does not change game behavior or claim the earlier timeout root cause is conclusively fixed.
- V2 CI #557 continues to verify the preceding change; this bounded version is committed separately and will receive its own workflow run. No pass is claimed until the browser step completes.
- Main, production deployment, and production database remain untouched; all commits remain on V2.


### WS-02 — room-specific share links across multiplayer games — 2026-12-02
- Added a shared `shareGameInvite` helper that builds a game-specific `?room=CODE` URL, invokes the native Web Share sheet when available, and copies the full invite link as the fallback. Share cancellation is treated as a user dismissal rather than an application error.
- Added invite sharing to Blackjack's in-table controls, UNO's in-game header, and the existing waiting-room invite actions in Tic Tac Toe and Rock Paper Scissors. Existing room-code copy controls remain available.
- Added deep-link room-code prefill to the Blackjack, UNO, Tic Tac Toe, and Rock Paper Scissors lobbies. UNO switches to Join mode when a room query parameter is present; the other games prefill their existing join-code field. Teen Patti already supported `?room=CODE` and its own native-share/copy fallback.
- Added mocked Chromium checks for all four new invite entry points: the incoming room code must populate the correct field and leave the Join action enabled. No join RPC is sent by these tests.
- Changed files: `lib/game-invites.ts`, `app/games/blackjack/page.tsx`, `app/games/uno/page.tsx`, `app/games/tic-tac-toe/page.tsx`, `app/games/rock-paper-scissors/page.tsx`, `scripts/mobile-layout-test.mjs`.
- CI verification is pending on this commit. The Web Share sheet itself is not exercised by the mocked browser suite; the clipboard fallback and live OS share UI require device testing. No RPC, schema, migration, or database changes were made.
- Main, production deployment, and production database remain untouched. All work remains on V2.


### CI verification update — per-game celebrations and multiplayer invites — 2026-12-02
- V2 CI #557 passed on `bfbdfaffebd5b59efe2fefa86a69d894b1d276f5`: dependency audit, lint, typecheck, production build, 28/28 mobile layout cases, shared audio, avatar validation, KARDEN room celebration, and the new Blackjack, Teen Patti, and UNO finish-state celebration assertions (1 each).
- V2 CI #558 passed on `adb5078c38a3af13fa10719514f26612f3e18ad9`, confirming the same browser suite with explicit 10-second bounds on the client-readiness waits.
- V2 CI #559 passed on `45f82656c8013012f5690fff11e2574279692525`: dependency audit, lint, typecheck, production build, Chromium mobile suite, 28/28 layout cases, shared audio (1), avatar validation (1), KARDEN/Blackjack/Teen Patti/UNO celebration assertions (1 each), and four room-invite deep-link prefill cases (Blackjack, UNO, Tic Tac Toe, Rock Paper Scissors).
- The invite tests verify that the `?room=INV123` link prepopulates the corresponding join field and leaves the Join control enabled. They do not send a join RPC or exercise the native OS share sheet/clipboard fallback; those still need device/manual testing.
- Earlier #555/#556 failures remain documented as history. The missing-create-RPC symptom was resolved in the browser harness by waiting for the profile-driven client render and create/snapshot responses before asserting finish UI.
- Main remains at `f057cd34035d97bfc5e8970a5e4e9a5f8b1ced23`; no merge, production deployment, or production database change was made. All implementation commits remain on V2.


### WS-06 — shared win sound on game celebrations — 2026-12-02
- Connected the shared `Celebration` component to the existing preference-aware Web Audio engine. A newly opened victory banner plays the locally generated success chime; a draw banner uses the softer tap tone. The sound is emitted only on the closed-to-open transition, not on every React render, and remains silent when effects are disabled in audio preferences.
- Added a mocked Chromium AudioContext regression that records oscillator frequencies and verifies the victory banner emits the success sweep (660 Hz rising to 990 Hz). The test does not claim audible output from physical speakers or iOS Safari.
- Changed files: `components/celebration.tsx`, `scripts/mobile-layout-test.mjs`.
- CI verification is pending. No game rules, RPC, schema, migration, or database state was changed.
- Main, production deployment, and production database remain untouched. All work remains on V2.


### CI verification update — shared celebration success sound — 2026-12-02
- V2 CI #560 passed on `55e1bf93baf17a09b29103a7a19b4c5f035e1012`, confirming the preceding invite-link documentation and green verification record.
- V2 CI #561 passed on `c73074e345d6acd86ff4f94d6f7f645e942e37ba`: dependency audit, lint, typecheck, production build, and Chromium browser tests all passed.
- The browser test observed the celebration sound engine emit the 660 Hz start and 990 Hz end frequencies for the victory success chime. It also reconfirmed 28/28 layout scenarios, audio preferences, avatar validation, KARDEN/Blackjack/Teen Patti/UNO celebration behavior, and all four invite-prefill cases.
- The sound assertion uses a mocked AudioContext. It verifies the application schedules the success tone, not that it is audible on a physical speaker or on iOS Safari. The existing audio preference gate remains the control for disabling effects.
- Main remains at `f057cd34035d97bfc5e8970a5e4e9a5f8b1ced23`; no merge, production deployment, or production database change was made. All work remains on V2.


### WS-05 — touch-first animated lobby tile sheen — 2026-12-02
- Added a slow, staggered glint pass to the three main-game and five mini-game image tiles on touch-first devices. This adds motion to the existing static artwork without changing image assets, tile geometry, or tap targets.
- Hover-capable devices retain the existing hover lift/glint interaction. Users who prefer reduced motion receive no tile sheen animation.
- Added a mocked Chromium regression that checks all eight tiles are present, the touch-first sheen is active with no motion preference, and the animation becomes `none` when reduced motion is enabled.
- Changed files: `app/globals.css`, `scripts/mobile-layout-test.mjs`.
- CI verification is pending. The test verifies CSS motion state, not perceived smoothness or performance on a physical iPhone.
- Main, production deployment, and production database remain untouched. All work remains on V2.


### WS-02 — deterministic room-invite sharing behavior coverage — 2026-12-02
- Extended the mocked Chromium suite to exercise the actual Rock Paper Scissors waiting-room invite action in four browser capability states: native Web Share, clipboard-only fallback, user cancellation (AbortError), and neither API available.
- The assertions verify the native share title/text and game-specific ?room=RPSTST URL, the exact copied URL, cancellation without a visible error (and with the invite action still retryable), and the user-facing fallback error when sharing is unavailable.
- Each scenario creates a test-only RPS room and supplies a mocked waiting snapshot. No real invite is sent, no room is created in Supabase, and no operating-system share sheet or physical clipboard is exercised.
- Changed file: scripts/mobile-layout-test.mjs. Commit: 8c8bd40cb9f1801f392475296630c82bca7a9d17.
- V2 CI #564 is running. Dependency audit, lint and typecheck have passed; production build and the Chromium suite (including the four new invite-sharing scenarios) are pending. No pass is claimed yet.
- The latest prior baseline, V2 CI #563 on 0bde77cf289cd7d2accb1fb6c87c816d237a5f01, passed audit, lint, typecheck, production build and the complete browser suite: 28/28 layout cases; audio, avatar, KARDEN/Blackjack/Teen Patti/UNO celebration, celebration sound, four invite-prefill, and touch-first tile-motion regressions.
- No runtime application code, game rules, database schema, RPC, migration, production data, production deployment, or main branch was changed. All work remains on V2.

### WS-02 — cross-game room-share consistency and regression coverage — 2026-12-02
- Confirmed V2 CI #564 (`8c8bd40c`) and #565 (`b500dca8`) both passed. The #564 browser log explicitly records 28/28 mobile layout cases, shared audio, avatar validation, KARDEN/Blackjack/Teen Patti/UNO celebration checks, four invite-prefill checks, four RPS sharing modes, and lobby motion/reduced-motion coverage.
- Standardized Teen Patti's room-share action on `shareGameInvite`, matching the other game lobbies. It now uses the same normalized room URL, native Web Share/clipboard fallback behavior, cancellation handling, and visible `INVITE SENT` / `LINK COPIED` feedback.
- Expanded mocked Chromium coverage to exercise native Web Share from Blackjack, Teen Patti, UNO, and Tic Tac Toe after creating a test room and loading its authoritative mocked snapshot. Added a Teen Patti clipboard-only fallback case and assertions for game-specific route, room code, title/message, and visible status. The existing RPS suite still covers native share, clipboard fallback, cancellation, and unavailable APIs.
- Changed files: `app/games/teen-patti/page.tsx`, `scripts/mobile-layout-test.mjs`.
- Commits: `7b78183e6fd2527a7672f0afbeb568f31540ea76` (Teen Patti share behavior); `2acb008f46e34ef02bbd63097648b0006915d0fa` (cross-game browser regressions).
- CI #566 passed on `7b78183e6fd2527a7672f0afbeb568f31540ea76`: dependency audit, lint, typecheck, production build, Chromium installation, and the existing full browser suite all passed. Its browser log reconfirmed 28/28 layout cases plus the previously established audio, avatar, celebration, invite-prefill, RPS share, and lobby-motion checks. This run predates the newly expanded cross-game share cases.
- CI #567 (expanded invite browser tests) and #568 (progress-log commit) are still in progress; their final Chromium results are pending. No pass is claimed for the newly added Blackjack, Teen Patti, UNO, Tic Tac Toe, or Teen Patti clipboard cases yet.
- These are mocked browser tests. They do not open the operating-system share sheet, use a physical clipboard, create live Supabase rooms, or verify real-device Safari/PWA behavior.
- No game rules, database schema, RPC, migration, production data, production deployment, or `main` ref was changed. All work remains on V2.


### WS-02 — repair UNO invite fixture and cover original KARDEN room sharing — 2026-12-02
- Investigated the failed V2 CI runs #567, #568, and #569. In each run, audit, lint, typecheck, production build, Chromium installation, the 28-case mobile layout matrix, audio/avatar/celebration checks, invite-prefill checks, and the other invite-sharing scenarios passed. The only browser failure was the UNO invite-share case: it reused the finished-match snapshot from the separate celebration test, so the full-screen `.uno-result-overlay` intercepted the click. The browser reported no page errors. This was a test-fixture state mismatch, not evidence of a broken share handler.
- Added a dedicated UNO waiting-room snapshot for invite sharing and an assertion that the result overlay is absent before clicking the invite control. The finished UNO snapshot remains reserved for the celebration regression.
- Added original KARDEN room invite coverage for both native Web Share and clipboard fallback. Assertions verify the path-based `/room/TEST42` URL, share title/message, copied URL, and visible copied feedback.
- Changed file: `scripts/mobile-layout-test.mjs`. Commit: `1c2b4360a70c84c32e58e9f81785412aeda32a48`.
- CI for this correction is triggered by the V2 push; its browser result is pending and is not yet claimed as passed.
- Prior verified baseline: CI #566 passed before the expanded cross-game share tests. Runs #567–#569 all failed only at the same UNO overlay interception described above.
- These checks mock Supabase, Web Share, and clipboard. They do not create live rooms, open a physical OS share sheet, verify a real clipboard, or test iPhone Safari/PWA behavior.
- No runtime application code, game rules, RPC, schema, migration, production data, deployment, or `main` ref was changed. All work remains on V2.

### WS-02 — mocked invite join acceptance and safe rejection coverage — 2026-12-02
- Confirmed V2 CI #570 passed on `1c2b4360a70c84c32e58e9f81785412aeda32a48` and #571 passed on `2035a117e6ed344d5e1d6059fe29c1e52a3ec060`. Both completed dependency audit, lint, typecheck, production build, Chromium installation and the full browser suite, including the repaired UNO invite fixture and original KARDEN room native-share/clipboard checks.
- Extended the mocked Chromium suite to exercise the actual invite-link join action in Blackjack, Teen Patti, UNO, Tic Tac Toe and Rock Paper Scissors. For each game, a valid room code is prefilled, the user presses Join, the game-specific join RPC must receive the exact code, and the returned room snapshot must open the game surface.
- Added a paired negative case for each game: a backend 400 response representing an unavailable/full/closed room must produce visible error feedback, keep the player in the lobby, and must not request a room snapshot.
- Changed file: `scripts/mobile-layout-test.mjs`. This adds ten mocked browser scenarios (five accepted joins and five rejected joins). No application runtime code, RPC, schema, migration or production data was changed.
- The tests mock Supabase auth, profile, join RPCs and room snapshots. They verify client behavior when the backend accepts or rejects a join; they do not prove that the live database correctly enforces room capacity, closure, membership, expiry, or authorization. Those require backend contract/security tests and real multiplayer QA.
- CI for this new test slice is pending; no pass is claimed until its browser job completes. All work remains on V2. Main, production deployment and production database remain untouched.

### WS-02 — invite join regression harness hardening — 2026-12-02
- Follow-up inspection of the new invite-join test implementation caught two harness issues before relying on its CI result: the prefill readiness callback needed to destructure the expected code, and successful joins needed to await the game snapshot response explicitly rather than infer readiness from the lobby transition alone.
- Corrected the readiness callback and made each success case await a successful game-specific snapshot response before asserting the lobby has transitioned. This is test-only hardening; no runtime application code changed.
- Commits: `f43944c392ff1d73b02452b0a9cc0d8ff41acadb` (initial ten scenarios); `23cdb80b597da65d2d1b2646fdd16311a530fa35` (readiness/snapshot wait correction).
- CI is triggered by the latest V2 commit; no browser pass is claimed until the latest run completes.


### WS-02 — Teen Patti invite-code normalization — 2026-12-02
- Aligned Teen Patti deep-link and manual room-code input handling with the other multiplayer games: uppercase, remove non-alphanumeric characters, and cap the value at six characters. This prevents malformed or overlong `?room=` values from being passed to the join RPC.
- Added a mocked Chromium regression for `?room=t-p!123456789`, expecting the normalized `TP1234` value and an enabled Join action. This validates client-side normalization only; backend room validity and authorization remain server responsibilities.
- CI is triggered by the V2 commits; no browser pass is claimed until the new test completes. No RPC, schema, migration, production data, production deployment, or main branch was changed.


### Main-branch reconciliation before V2 integration — 2026-12-02
- Reconciled the four commits that were present on `main` after the shared merge base. The two ambient-audio implementation commits are already represented in the V2 audio engine and settings UI; retained the more complete V2 implementations.
- Carried forward the main-only integration/progress note in this workstream log.
- Prepared a two-parent merge commit with V2 as first parent and the current main head as second parent, preserving both branch histories. No production database changes or deployments are part of this source merge.

### WS-02 — invite join browser regression repair — 2026-12-02
- Inspected failed CI #575 and #576 browser logs. The successful join path worked for Blackjack, Teen Patti, Tic Tac Toe and Rock Paper Scissors; the UNO success fixture used the seven-character code `UNOTEST`, while all multiplayer room codes are six characters, so the lobby correctly truncated it and the test waited for a value that could never appear.
- Replaced the UNO fixture code with the six-character `UNO123` across its share and join scenarios. Negative join scenarios now assert that each game's error banner becomes visible and contains non-empty feedback rather than requiring Supabase JS to expose an identical raw backend message across all RPC wrappers.
- Fixed the final summary counter scope: `inviteJoinPassed` is now declared alongside the top-level counters, so it remains accessible after the test suite's `finally` block. The earlier `codeForPage` callback argument and snapshot-response wait are retained.
- These are test-harness corrections only. They do not validate live backend room capacity, closed-room rules or auth enforcement. Latest browser rerun is pending; no pass is claimed yet.
- All changes are V2-only. Main and production remain untouched.

### WS-02 — shared six-character invite-code handling — 2026-12-02
- Added shared `normalizeGameRoomCode` and `isValidGameRoomCode` helpers. Applied them to invite-link creation, query prefill, manual input and join RPC payloads for Blackjack, Teen Patti, UNO, Tic Tac Toe and Rock Paper Scissors. Codes are uppercased, non-alphanumeric separators removed, and capped at six characters; join actions reject values that do not normalize to six characters.
- Expanded the mocked invite-prefill matrix to all five games with formatted query values; retained the Teen Patti overlong-code cap regression. The existing invite acceptance/rejection cases now use a six-character UNO fixture and check visible non-empty error feedback rather than assuming a particular Supabase client error string.
- Fixed CI findings from #575/#576: the UNO join fixture previously used seven-character `UNOTEST`; Teen Patti/UNO/TTT/RPS negative cases were over-specific about backend error text; and the invite join counter was scoped inside the suite block while referenced in the final summary. The test fix commit `082ef3bb` moves the counter to the top level, uses `UNO123`, and asserts visible error banners.
- The live backend remains responsible for room existence, capacity, closed/expired state and authorization. This work verifies client-side normalization and mocked RPC acceptance/rejection only; it does not prove live Supabase policy enforcement.
- Main branch observation: during this run, `main` advanced from `f057cd34` to `ebe8545b` via `docs(main): record cross-game invite code normalization`. I did not write to or update `main`; I left its current head unchanged. No production deployment or database change was made by this V2 work.

### WS-02 — manual room-code input regression coverage — 2026-12-02
- Extended the five-game invite-prefill browser loop to test manual input as well: formatted short code `t-p!12` must normalize to `TP12` and keep Join disabled; overlong `abcdef1234` must normalize to `ABCDEF` and enable Join. This exercises the same shared normalizer through each visible game input, not only through URL prefill.
- Added a separate manual-normalization count to the CI summary. The new checks remain mocked Chromium client tests; they do not establish live backend room existence/capacity/authorization behavior.
- Main branch was observed at `6bdda98dfaf0` during this checkpoint. No write to main was made by this V2 workstream; the main ref was left as found.

### WS-05 — all nine lobby tiles receive touch-first motion — 2026-12-02
- Extended the slow, staggered touch-screen sheen to the featured KARDEN banner as well as the three main-game and five mini-game image tiles. The lobby now has automated coverage for all nine visual entry tiles.
- The Playwright lobby motion check now asserts nine tiles, confirms the featured KARDEN banner and standard tiles animate on touch-first viewports, and verifies both disable their sheen under `prefers-reduced-motion: reduce`.
- Hover behavior remains limited to hover-capable devices. The animation is decorative, pointer-events-free and does not change the tile's click target or game route.
- CI verification is pending. No game rules, backend schema, migrations, main branch or production deployment changed.

### WS-10 — client-side room resume/reconnect refresh — 2026-12-02
- Added shared `useRoomResume` hook and integrated it into KARDEN, Blackjack, Teen Patti, UNO, Tic Tac Toe and Rock Paper Scissors. It refreshes the current room snapshot after browser `online`, `focus`, `pageshow` or visible `visibilitychange` events, only while the tab is visible and the browser reports network availability. A short throttle coalesces duplicate events emitted together.
- Expanded the five-game mocked join suite: background polling intervals are disabled in those scenarios, then an `online` event is dispatched after a successful join. Each game must issue a fresh snapshot RPC and receive the mocked room state. This verifies client resume wiring, not real network reconnection or server heartbeat semantics.
- Existing server heartbeat coverage remains for KARDEN, Blackjack and Teen Patti. UNO, Tic Tac Toe and Rock Paper Scissors still rely on snapshot polling plus client resume refresh; no new heartbeat RPC or database change was added.
- CI for the implementation and new reconnect regression is pending. No game rules, database schema, migrations, main branch or production deployment changed.

### WS-10 — Tic Tac Toe resume hook typecheck correction — 2026-12-02
- CI #592 caught a declaration-order issue in the new reconnect hook integration: Tic Tac Toe's `resumeRoom` callback was placed before its `refresh` callback, triggering TS2448/TS2454. Moved the hook callback and invocation immediately after `refresh`; no runtime behavior changed.
- Lint passed in #592; typecheck failed before build/browser steps, so no browser verification is claimed for that commit. The correction is committed on V2 and a fresh CI run is pending.
- Previous runs #590 and #591 passed the manual room-code normalization checks and nine-tile motion checks respectively. Reconnect implementation still awaits its new CI verification.

### WS-01 / DB gate — migration history reconciliation required — 2026-12-02
- Read-only live migration history now reports 114 entries versus 64 repository migration files (62 unique version prefixes); 82 live prefixes do not match a repository filename, 32 repository filenames are absent from live history, and two repository version prefixes are duplicated. This is a version-name comparison only, not a SQL-content equivalence proof.
- Cross-game chat for Blackjack, Tic Tac Toe and Rock Paper Scissors remains blocked because their live room schemas currently expose no game-specific chat RPC/table contract. Do not invent client RPCs or add DDL until migration history is reconciled and a canonical baseline/forward-only sequence is agreed.
- Exact next step: generate a per-version manifest using live history, repository file hashes and Git history; inspect live table/function definitions for the affected games; classify renamed, squashed, missing and unapplied changes; then review the proposed baseline before any database migration.
- This run used read-only catalog queries only. No Supabase schema, data, migration history, main branch or production deployment was changed by this work.

### Migration inventory artifact — 2026-12-02
- Added `docs/V2-MIGRATION-RECONCILIATION.md`, a per-version inventory of all 114 live migration-history entries and 64 repository migration files, including exact-version matches, unmatched entries and duplicate prefixes. This is an inventory, not a claim of SQL equivalence or schema drift resolution.
- The document lists the precise next reconciliation steps required before any new chat DDL. All database queries were read-only.

### WS-01 / WS-04 — live backend contract findings — 2026-12-02
- Read-only live catalog inspection confirms room chat RPC pairs exist for Teen Patti and UNO; KARDEN room messages are returned in its room snapshot. No Blackjack, Tic Tac Toe or Rock Paper Scissors chat RPCs were found. Their snapshot payloads also do not expose avatars; KARDEN and Teen Patti snapshots do.
- Therefore, full chat and avatar parity in those three games requires backend snapshot/RPC changes. Those are held behind the unresolved migration reconciliation gate; no client-side fake/local-only chat was added.
- Corrected the latest version-prefix inventory count to 82 live versions without an exact repository filename (114 live entries, 64 files, 32 exact overlaps, 32 repo files without exact live history, two duplicate repo prefixes).


### WS-10 — reconnect regression isolation and duplicate snapshot cleanup — 2026-12-02
- Inspected failed CI run [#598](https://github.com/sikkaaryan/karden/actions/runs/46885556614). Dependency audit, lint, typecheck and production build passed; all 28 player-count/viewport layout checks and the other mobile regressions passed. Only Teen Patti and Rock Paper Scissors invite-reconnect assertions failed.
- Root cause: both games already refreshed the room inside their shared create/join RPC wrapper, then their outer create/join handler immediately requested a second snapshot. The test waited for the first snapshot and could observe the second in-flight join snapshot as the response to its later resume waiter, so it did not reliably prove that the explicit `online` event caused a new refresh.
- Removed the redundant second snapshot request from Teen Patti and Rock Paper Scissors create/join handlers. The invite regression now holds `navigator.onLine` false during join, asserts exactly one initial room snapshot, then switches it true and dispatches `online` before asserting a second snapshot. This isolates reconnect behavior from initial focus/pageshow events and join-time requests.
- The CI failure was in the browser regression step; the app lint, typecheck and build were already green. The corrective commit is V2-only and awaits a fresh CI result. No main-branch write, Supabase migration/data change, or production deployment was made.


### WS-10 — reconnect snapshot cleanup verified — 2026-12-02
- V2 CI [#599](https://github.com/sikkaaryan/karden/actions/runs/46886797339) passed on commit `f97eb7e8d305ca4721ba56fd4b14ec0acd5dd0d0`: dependency audit, lint, typecheck, production build, Chromium installation and the full mobile suite all succeeded.
- The corrected reconnect cases passed for Blackjack, Teen Patti, UNO, Tic Tac Toe and Rock Paper Scissors. The suite reported 28/28 responsive layout checks across seven player counts and four phone viewports, 11 invite acceptance/rejection checks, and five explicit room-resume checks. Teen Patti and RPS now each make one initial post-join snapshot, followed by a distinct snapshot after the simulated online transition.
- This verifies mocked Chromium client wiring and the responsive fixture matrix; it is not live multi-device reconnection, real Supabase heartbeat recovery, or physical iPhone Safari/PWA testing.
- The V2 CI run is green. The separate Vercel status check on this commit still reports a build-rate-limit failure; no deployment was started by this work. Main and production database remain unchanged.

### WS-03 — expand finish-state celebration coverage — 2026-12-02
- Added shared celebration regressions for Tic Tac Toe, Rock Paper Scissors and Wordle using isolated mocked RPC fixtures. Each checks the game-specific winner/solve copy, one polite status region, reduced-motion suppression for overlay/card/confetti, no horizontal overflow and hit-testing of the underlying replay/navigation action.
- The new scenarios complement existing KARDEN, Blackjack, Teen Patti and UNO celebration coverage. They test the shared component's presentation against supplied snapshots, not live game settlement, multiplayer synchronization, wallet writes or real-device audio/animation quality.
- CI verification for the expanded coverage is pending. No game rules, backend RPCs, schema, migrations, player data, main branch or production deployment were changed.


### WS-03 — cover Slots and Lucky Spin result presentation — 2026-12-02
- Added a mocked winning-spin scenario for Slots. It verifies the authoritative winning result triggers the shared celebration only after the five reels settle, the MEGA WIN/payout copy is correct, reduced-motion behavior is respected, no horizontal overflow is added, and the spin control remains hit-testable.
- Added a Lucky Spin scenario with a controlled 7.2-second wheel-completion timer. It verifies the server-selected prize, updated wallet balance and remaining daily chance, accessible modal semantics, no horizontal overflow, and the Continue action. The test accelerates only that specific timer; it does not simulate payout logic or touch production wallet data.
- CI verification for these two new scenarios is pending. The fixtures intercept Supabase RPCs and do not test live wallet settlement, prize probabilities, physical-device animation/audio or iOS Safari/PWA behavior.
- No game rules, backend RPCs, schema, migrations, player data, main branch or production deployment were changed.


### WS-03 — normalize Lucky Spin wallet-row assertion — 2026-12-02
- V2 CI [#601](https://github.com/sikkaaryan/karden/actions/runs/46888544973) passed dependency audit, lint, typecheck, build, the 28 responsive checks, and all game regressions except one Lucky Spin assertion. The new Slots winning-spin celebration regression passed.
- The Lucky Spin dialog opened and displayed the prize/reward. The first failure was a test expectation mismatch: the wallet uses `toLocaleString("en-IN")`, so 250000 renders as `2,50,000`, not `250,000`. The initial whitespace normalization did not address that locale mismatch.
- Updated the regression to check the wallet label separately and assert the bold balance value is `2,50,000`. No application code or wallet behavior changed. Fresh CI verification is pending.


### WS-03 — all-nine mocked browser coverage verified — 2026-12-02
- V2 CI [#605](https://github.com/sikkaaryan/karden/actions/runs/46889910335) passed dependency audit, lint, typecheck, production build, Chromium setup and the full mobile regression suite.
- The suite now verifies eight shared Celebration integrations (KARDEN, Blackjack, Teen Patti, UNO, Tic Tac Toe, Rock Paper Scissors, Wordle and winning Slots) plus Lucky Spin's dedicated prize dialog. It also reports 28/28 responsive layout checks across seven player counts and four phone viewports; audio, avatar-upload validation, invite prefill/sharing/acceptance/rejection, five reconnect-resume cases, manual room-code normalization and lobby tile motion all passed.
- These are mocked Playwright/Chromium checks with intercepted Supabase RPCs. They do not prove live wallet settlement, real multiplayer round synchronization, cross-device reconnect, iOS Safari/PWA audio unlock, or physical-device animation timing. Those remain open QA items.
- The Vercel status check on this V2 commit still points to the build-rate-limit/upgrade page; GitHub CI is green, but no preview deployment is confirmed from that check. No production deployment, Supabase migration, main-branch write or merge was made.


### UNO security review and challenge regression — 2026-12-02
- Re-checked the deployed `public.uno_challenge(text)` definition and confirmed the V2 migration `20261201200237_uno_challenge_reject_non_members.sql` is mirrored on branch `V2`. The function now rejects a missing membership row before reading or mutating challenge state and uses `IS DISTINCT FROM` for nullable challenge-state comparisons.
- Reviewed all 14 live `public.uno_*` SECURITY DEFINER RPCs. Each binds caller identity to `auth.uid()`, has an explicit caller/membership guard appropriate to its operation, uses an empty `search_path`, grants EXECUTE to `authenticated` and `service_role`, and does not grant EXECUTE to `anon`. No second NULL-sensitive non-member bypass was found.
- Added `supabase/tests/uno_challenge_authorization.sql`: catalog assertions for the 14-RPC security contract plus three synthetic room scenarios (non-member rejection with no state mutation, legitimate successful challenge, legitimate failed challenge). The test uses synthetic JWT claim settings, creates no auth users, applies no DDL and cleans up all fixture rooms in the same atomic DO statement.
- Executed the regression against the connected Supabase project: all assertions passed. Verified afterward that zero fixture rooms remained. This is a database-level synthetic-claim regression, not a real browser/device multiplayer test.
- GitHub Actions: no V2 runs are queued or in progress. Latest run [#46890422341](https://github.com/sikkaaryan/karden/actions/runs/46890422341) passed dependency audit, lint, typecheck, production build and the Chromium mobile suite. Earlier failures #46889302221 and #46888544973 were the Lucky Spin result-modal wallet assertion; the subsequent formatting/assertion correction passed in #46889910335 and the latest run remained green. Earlier reconnect expectation failures were also superseded by passing runs.
- No production migration, main-branch change, merge or deployment was performed. UNO security issue #21 is ready to close after this regression evidence is committed.
- Next high-priority gate: continue issue #20 / AUD-01 migration-history reconciliation before any further database DDL.


### UNO security workstream close-out — 2026-12-02
- Issue #21 was closed after the committed SQL regression passed against the connected Supabase project. The exact test is retained at `supabase/tests/uno_challenge_authorization.sql`; no permanent fixture rows, production DDL or function changes were left behind.
- CI run [#46892497204](https://github.com/sikkaaryan/karden/actions/runs/46892497204) passed after adding the regression file. No V2 workflow runs are pending at the time of this update.

### AUD-01 migration reconciliation — content evidence update
- Confirmed the live Supabase migration history retains original `statements` and `rollback` arrays, enabling direct comparison rather than relying only on version/name metadata.
- For the 32 exact-version pairs, raw Git-blob comparison matched 0/32; conservative normalized SQL text comparison matched 11/32 and did not match 21/32. Early no-op marker files and the enlarged baseline snapshot account for several obvious divergences.
- Found 27 same-name/different-timestamp candidate pairs; these are not treated as equivalent without content review. The migration map and full exact-version comparison table are in `docs/V2-MIGRATION-RECONCILIATION.md`.
- No authoritative baseline is selected. AUD-01 remains open; do not replay/repair history, apply production DDL, or deploy until the remaining content/catalog reconciliation is reviewed.
- Next concrete step: diff the 21 non-normalized exact-version pairs and map the 27 timestamp-renamed candidates, then compare the V2 baseline snapshot with a read-only schema-only export of live Supabase.


### AUD-01 migration reconciliation — baseline provenance and candidate review
- Inspected all 14 early KARDEN no-op files (`20261127201643`–`20261127202702`): each explicitly states that its SQL is included in the `20261127201514` baseline. The baseline's Git history records updates for deployed schema alignment, private Realtime/chat, chat indexes and pending-card cleanup. The second editable-profile history entry `20261127205225` is also explicitly a no-op marker.
- Compared all 27 same-name/different-version candidate pairs against live stored SQL: 22 normalized matches, 5 non-matches. After accounting for the crossed duplicate editable-profile pair, four live entries still need final-object comparison: the second editable-profile entry, Lucky Spin, Lucky Spin shared wallet and Tic Tac Toe.
- The 21 non-normalized exact-version pairs now separate into 14 documented baseline markers plus 7 cases needing object-level review. This narrows AUD-01 but does not establish the authoritative whole-project baseline.
- No migration repair/reset, DDL, production data change, main-branch update or deployment was made. AUD-01 remains open.
- Next concrete step: compare the four unresolved timestamp candidates and seven non-marker exact-version cases against final live function/table definitions, then verify baseline object coverage.


### WS-01 — Blackjack, Tic Tac Toe and Rock Paper Scissors chat integration — 2026-12-02
- Ported the shared chat interface into the active Blackjack table, Tic Tac Toe match and Rock Paper Scissors match screens on V2. It is not shown in pre-match lobbies.
- Text messages, emoji reactions and preset messages are provided by the existing shared component.
- Each game uses its own message table and RPC pair. Server functions verify the authenticated user is currently seated in the Blackjack table or is one of the two players in Tic Tac Toe / Rock Paper Scissors before reading or sending.
- History refreshes on room entry, every 3 seconds while visible, and on browser online/visibility return. The client clears history when the active room/user changes.
- The chat migration is now stored on V2 as `supabase/migrations/20261202143320_multiplayer_chat_blackjack_ttt_rps.sql`. A read-only check during this run found the connected Supabase project already records version `20261202143320` as applied; its stored SQL matches the V2 file byte-for-byte (10,816 characters). This run did not apply the migration or execute DDL.
- User asked to perform manual game/browser/device testing themselves. No manual gameplay, live multiplayer, or iOS device testing is claimed.
- No main-branch update, merge, or deployment was performed as part of this V2 port.

- Follow-up hardening before manual QA: clear the previous room's message list immediately whenever the active room/user changes, so a previous match's chat cannot flash while the new room history is loading.

### WS-01 — scope chat history and composer state to the active room — 2026-12-02
- Hardened the Blackjack, Tic Tac Toe and Rock Paper Scissors chat adapters after the initial room-history reset: message history, draft text and chat errors are now tagged to the current authenticated user + room ID and are rendered only when that scope matches. This prevents the previous room's messages or draft from appearing during the effect/refresh transition.
- Keyed each `SharedChat` instance by the active room scope so component-local optimistic/pending/retry state is discarded when a player switches rooms. In-flight reads remain guarded by the effect cleanup's active flag.
- Changed files: `app/games/blackjack/page.tsx`, `app/games/tic-tac-toe/page.tsx`, `app/games/rock-paper-scissors/page.tsx`.
- CI triage: runs #611, #612 and #613 failed only at TypeScript checking because the RPS `chatError` setter had been assigned a string rather than initialized with `useState`. Corrected in commit `857c6b18`; run #614 passed. The three room-scope commits then passed lint/typecheck as they entered CI; production builds/mobile checks were still running when this note was written (#615–#617).
- No live schema, function, RLS, migration history, game rules or player data was changed. The chat backend migration remains committed on V2 but unapplied while AUD-01 is open. The user reserved manual gameplay/device testing; none is claimed here.
- No write to `main`, merge, production deployment or production DDL was performed.

### WS-01 — live chat migration state and catalog security review — 2026-12-02
- The connected Supabase project now reports **115** migration-history entries and includes `20261202143320_multiplayer_chat_blackjack_ttt_rps`. The three chat tables and all six public chat RPCs are present. The matching V2 migration file is byte-for-byte identical to the live stored SQL (10,816 characters). This run only observed and inspected that state; it did not apply the migration or execute DDL.
- Read-only catalog checks: all three chat tables have RLS enabled, zero client policies, and no direct SELECT/INSERT privilege for `anon` or `authenticated`. The six public wrappers are SECURITY INVOKER with an empty search path; the six private implementations are SECURITY DEFINER with an empty search path. EXECUTE is granted to `authenticated`, not `anon`. The private implementations bind `auth.uid()` to the seated Blackjack user or one of the two Tic Tac Toe / RPS match participants.
- Database constraints enforce 1–300 character messages, `text`/`reaction` kinds, and cascade cleanup when a room or auth user is deleted.
- This was catalog verification only. No synthetic auth probes, cross-room message tests, live reconnect tests, manual gameplay or physical-device QA were run; the user reserved manual testing.
- The migration inventory is refreshed in `docs/V2-MIGRATION-RECONCILIATION.md`. The wider AUD-01 baseline/history reconciliation remains open, and no further production DDL is permitted without explicit approval.
- Main remains at `936141c604d13927d5fa10f5406368d8317fa906`; all source/documentation work remains on V2. No merge or deployment was performed.


### WS-02 — Consistent manual invite-code normalization — 2026-12-02
- Standardized manual room-code input on Blackjack and UNO to match Teen Patti, Tic Tac Toe, Rock Paper Scissors, and the deep-link handlers: uppercase, strip non-alphanumeric characters, and cap at six characters.
- Added mocked Chromium coverage for manual code entry across all five multiplayer games, including switching to Join mode where the input is initially hidden. The regression checks client-side input normalization only; server-side room validity and authorization remain enforced by the game RPCs.
- Implemented directly on `main` after PR #23 merged. No schema, migration, production data, or production deployment changes.


### Repository consolidation — 2026-12-02
- The user has directed that all ongoing KARDEN development now happens on `main`; `V2` is no longer an active development branch.
- Consolidate the V2-only work into `main`, preserving the main-only manual invite-code normalization and its five-game regression coverage.
- The shared Blackjack / Tic Tac Toe / Rock Paper Scissors chat migration is applied in the connected Supabase project as `20261202143320_multiplayer_chat_blackjack_ttt_rps`; keep this exact version in the repository and remove the superseded duplicate migration filename.
- User will perform live gameplay and device testing. No manual gameplay test is claimed by this consolidation.


### AUD-01 — recover missing applied Blackjack and Teen Patti core SQL — 2026-12-02
- Used the read-only `supabase_migrations.schema_migrations.statements[1]` history as the authoritative source for **17 Blackjack/shared-wallet migrations** and **3 Teen Patti core migrations** that had no corresponding repository files. Each selected live record contained exactly one non-null SQL statement.
- Reconstructed the 20 version/name files under `supabase/migrations/` without editing or executing their SQL. Source commit: `f408a77086a30c1995bef894879fc0083d2d7db5`. Total recovered SQL: 115,124 characters.
- Refreshed inventory: 115 live history entries; 85 SQL files; 83 unique version prefixes; 53 exact version overlaps; 62 live versions without an exact repository filename; 32 repository file entries without an exact live version; duplicate prefixes remain `20261130150000` and `20261130170000`.
- This closes the previously identified missing source set for the Blackjack module and the three Teen Patti core migrations. It does not resolve the baseline, all remaining timestamp/name mismatches, or the two duplicate repository prefixes. AUD-01 stays open.
- No migration was applied, replayed, reset or repaired. No production DDL/data was changed by this source-recovery work.

### Release-governance observation — 2026-12-02
- The consolidation merge commit is `9b5b072b4b022e8005dc02524a43074bfb5fbcf1`; current `main` is the sole development branch. `V2` is frozen and must not receive further development commits.
- The source-recovery work above is already in the shared history. This documentation records it on `main`; it does not authorize further database changes or a production deployment.
- A Vercel deployment limit was reported during the earlier consolidation attempt. No deployment was triggered by this documentation update; verify deployment status separately before describing production as updated.
