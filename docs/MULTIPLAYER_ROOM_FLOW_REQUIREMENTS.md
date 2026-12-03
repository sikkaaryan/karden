# Multiplayer Room Flow Requirements — All Six Games

## Scope
Apply one consistent room lifecycle to KARDEN, Blackjack, Teen Patti, UNO, Tic Tac Toe, and Rock Paper Scissors. Preserve each game's existing theme, rules, settings, gameplay UI, and mechanics.

## Shared lifecycle
1. **Entry:** Each game presents exactly two primary paths: Create Room and Join Room.
2. **Create Room:** The host enters the existing game-specific room setup. Existing settings and validation remain game-specific. Creating a room creates a waiting room; it must not start the match.
3. **Join Room:** A player can enter a valid room code or follow a supported invitation deep link. Invalid, full, expired, started, or otherwise unavailable rooms show a clear error without joining.
4. **Room Lobby:** Before the match starts, show the room code, current player roster, host identity, occupancy, and game-specific settings/rules summary. The host can Invite More friends, copy the room code, share/copy an invite link, and start when the game's minimum player count is satisfied. Non-host players see waiting status and cannot start.
5. **Start:** Only the host may start. Enforce each game's existing minimum/maximum player limits and any game-specific readiness constraints. Starting transitions the room atomically to gameplay.
6. **Gameplay:** Render the existing game screen and preserve all current game rules, controls, scoring, timers, chat, animations, rematch, reconnect, and end-of-round behaviour.
7. **Lock invitations:** After the room starts, reject new joins/invites server-side where supported and remove all invite, copy-code, and share controls from gameplay UI. Do not allow a client-side visibility condition to be the only access control.
8. **Realtime:** All room members see roster/status changes without manual refresh. Handle reconnects and stale/deep-linked invitations safely.
9. **Mobile:** Portrait-first, responsive on supported iPhone widths; no unintended horizontal overflow or avoidable page scrolling in compact lobby/game layouts. Controls remain reachable with safe-area insets.
10. **Accessibility:** Buttons have meaningful accessible names, disabled states explain unavailable actions, and errors/status changes are announced.

## Game-specific acceptance
- **KARDEN:** Preserve existing player range, deck count, initial cards, joker type, call threshold, elimination total, turn timer, scoring, round flow, and rematch. Use existing KARDEN room backend and host start authority.
- **Blackjack:** Preserve existing table/player limits, starting chips, dealer bot, betting/actions, split/double-down, reconnect, wallet, and settlement behaviour. The waiting room is separate from the table.
- **Teen Patti:** Preserve existing variations, player limits, blind/chaal configuration and progression, dealer selection, turn timers, side-pot/showdown and settlement rules. The waiting room is separate from the table.
- **UNO:** Preserve existing player limits, target score, special-card effects, round banners, automatic next-round flow, match winner/rematch, and room chat. The waiting room is separate from the card table.
- **Tic Tac Toe:** Preserve two-player rules, board geometry, turn logic, win/draw detection, and rematch. The waiting room is separate from the board.
- **Rock Paper Scissors:** Preserve exactly two players, best-of-five, 15-second selection timer, first-to-three winner, round reveal, and rematch. The waiting room is separate from the round UI.

## Verification gates
- Static: dependency audit, lint, TypeScript typecheck, production build.
- Browser: create/join/invite/start/lock lifecycle for every game; host/non-host permissions; invalid/full/started room handling; direct invitation links; mobile portrait layouts.
- Regression: run existing game-specific gameplay, reconnect, chat, scoring, timer, round progression, and rematch tests.
- Independent review: two separate QA reviews against this document. Each review records pass/fail per game and blocking defects.
- Release: deploy to Vercel production only after implementation is committed and all required checks and both reviews pass. Verify production deployment is READY and the production domain resolves to that deployment.
