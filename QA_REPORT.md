# KARDEN QA Report

**Date:** 29 November 2026  
**Repository:** [sikkaaryan/karden](https://github.com/sikkaaryan/karden)  
**QA branch:** `fix/karden-release-qa`  
**Preview:** [Open tested preview](https://karden-i1otpbc3s-aryan-sikka-s-projects.vercel.app)  
**Test method:** Chromium + Playwright, independent browser contexts, Supabase-backed live rooms.

## Executive result

The tested preview passes the main multiplayer, round-result, overall-winner, rematch, friend, and mobile-layout checks. Two actual multiplayer configurations were exercised: two-player and six-player. The six-player test used six independent browser sessions with separate anonymous Supabase identities (automated QA clients, not six separate autonomous LLM agents).

## Test results

| Area | Test | Result |
|---|---|---|
| Multiplayer | Two independent players joined one room and played through multiple rounds | PASS |
| Multiplayer | Six independent players joined the same room | PASS |
| Private hands | All six sessions received their own two-card hand | PASS |
| Realtime | All six sessions stayed in the same match and received round state updates | PASS |
| Round outro | Round-complete screen showed the round winner and next-round action | PASS |
| Overall outro | Final screen showed the overall champion | PASS |
| Unanimous rematch | All six players voted; all six redirected to the same new room | PASS |
| Rematch timeout | Host-only vote showed 1/2 ready and the missing player's name; after 30 seconds the host moved to a one-player room | PASS |
| Non-voter | Non-voting player stayed in the old room and saw the host-continued-alone message | PASS |
| Settings retention | New rooms retained the previous room configuration | PASS |
| Friends | Friend code generated, request sent, accepted, and friend appeared in the list | PASS |
| Invite | Share text copied to clipboard in browser fallback | PASS |
| Mobile layout | 393×852, 390×844, 375×667, and 430×932 viewports | PASS |
| TypeScript | `npm run typecheck` | PASS |
| Lint | `npm run lint` | PASS |
| Vercel | Preview production build | READY |
| Dependency audit | `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |

## Screenshot evidence

### Intro
![KARDEN intro](qa/evidence/intro.jpg)

### Six-player table
![Six independent QA players in one KARDEN table](qa/evidence/six-player-table.jpg)

### Round winner outro
![Round winner outro](qa/evidence/round-winner.jpg)

### Overall winner outro
![Overall winner outro](qa/evidence/overall-winner.jpg)

### Unanimous rematch
![Six-player rematch room](qa/evidence/six-player-rematch.jpg)

### Rematch waiting state
![Rematch waiting for the remaining player](qa/evidence/rematch-waiting.jpg)

### Host-only room after timeout
![Host-only room with preserved settings](qa/evidence/host-only-room.jpg)

### Friends and account panel
![Friend code, add friend, invite and account controls](qa/evidence/friends-account.jpg)

## Defects found and fixed during QA

1. **Overall-winner screen was skipped.** When the match ended during the round-result phase, the round-result branch took precedence over the overall-winner screen. The finished-match screen now takes precedence, so the overall outro and rematch controls appear.
2. **Empty rematch state was mis-serialized.** The public room snapshot wrapper appended `hasVoted` to JSON `null`, producing an array instead of a rematch object. The wrapper now augments only JSON objects. The migration is applied to the KARDEN Supabase project and recorded as `20261129063946_karden_fix_null_rematch_snapshot`.
3. **Rematch readiness could show a false “everyone ready” state when counts were absent.** The UI now uses the explicit all-ready/count state and otherwise displays the actual waiting names or a neutral waiting message.
4. **Mobile pile-action test was timing-sensitive.** The test now reloads the mocked room between the draw-pile and open-pile checks so the two actions are tested independently and deterministically.

## Security and release notes

- Supabase health advisors returned no health findings.
- The security advisor reported anonymous-access warnings for the guest-player architecture. The inspected policies keep direct access to `karden_private.room_state` denied, gate Realtime room broadcasts through room-topic membership, and expose public reads only for the avatar bucket.
- The security advisor also reported that leaked-password protection is disabled. KARDEN currently uses email-link sign-in rather than password sign-in; enable leaked-password protection before introducing password-based authentication.
- The permanent-account UI is present: guests can link an email and existing users can request a sign-in link. The email verification/recovery round trip was not completed because it requires a controlled test mailbox. Confirm that Supabase manual identity linking is enabled before relying on guest-profile conversion.
- The browser clipboard invite fallback was tested. The native iOS share sheet was not available in the headless QA browser.
- This report covers the Vercel preview branch. The production deployment was not promoted as part of this QA run.

## Release recommendation

The multiplayer and rematch behavior passed the tested preview scenarios. Before promoting to production, complete one email-link verification/recovery test with a controlled mailbox and confirm the Supabase manual-linking setting. Then merge the QA branch and verify the production deployment.
