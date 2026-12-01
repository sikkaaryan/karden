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

The connected Supabase project is active and healthy. The live database contains 82 applied application migration records (as returned by the migration listing), while the V2 repository contains 61 migration files, including 16 small no-op/history-marker files. The repository and live migration histories use differing version identifiers and names in several places. This needs a migration reconciliation before any V2 DDL is applied.

## Stack and app structure

- Next.js 15.5.29, React 19.1.1, TypeScript 5.8.3.
- Supabase JS 2.119.2.
- Tailwind CSS 4.1.11.
- Playwright 1.65.1.
- Vercel hosting; Supabase project region ap-south-1.
- Scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test:mobile`.
- No package `test` script is declared.
- A mobile layout test script exists at `scripts/test-mobile.sh`.
- CI workflow currently triggers on pushes and pull requests to `main` only; V2 therefore needs its own CI trigger.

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

- Live migration history returns 82 applied migration entries.
- V2 repository tree contains 61 migration files; 16 are short no-op/history marker files.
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
