# V2 migration history reconciliation inventory

Snapshot date: 2026-12-02  
Supabase project: `osqnoflarmkgwbrxtvwi`  
Repository branch: `V2`

## Summary

| Measure | Count |
|---|---:|
| Live migration-history entries | 114 |
| Repository SQL migration files | 64 |
| Unique repository version prefixes | 62 |
| Version prefixes present in both | 32 |
| Live versions with no exact-version repository file | 82 |
| Repository files with no exact-version live entry | 32 |
| Duplicate repository version prefixes | 2 |

This is a **version-prefix inventory only**. It does not prove whether a change was applied under another timestamp, consolidated into a baseline, superseded, or omitted from the live schema. An exact-version filename match also does not prove the SQL content matches what was applied.

## Live migration-history entries

| Live version | Live migration name | Same-version repository file(s) | Initial classification |
|---|---|---|---|
| `20261127201514` | `karden_rooms_and_guest_lobby` | `20261127201514_karden_rooms_and_guest_lobby.sql` | Exact version prefix; content review pending |
| `20261127201643` | `karden_game_start_and_turns` | `20261127201643_karden_game_start_and_turns.sql` | Exact version prefix; content review pending |
| `20261127201702` | `karden_round_scoring_and_snapshots` | `20261127201702_karden_round_scoring_and_snapshots.sql` | Exact version prefix; content review pending |
| `20261127201736` | `karden_reveal_hands_and_eliminated_snapshots` | `20261127201736_karden_reveal_hands_and_eliminated_snapshots.sql` | Exact version prefix; content review pending |
| `20261127201753` | `fix_room_code_generation` | `20261127201753_fix_room_code_generation.sql` | Exact version prefix; content review pending |
| `20261127201811` | `fix_round_phase_cast` | `20261127201811_fix_round_phase_cast.sql` | Exact version prefix; content review pending |
| `20261127201910` | `karden_timeouts_and_host_controls` | `20261127201910_karden_timeouts_and_host_controls.sql` | Exact version prefix; content review pending |
| `20261127201922` | `harden_timeout_and_kick_controls` | `20261127201922_harden_timeout_and_kick_controls.sql` | Exact version prefix; content review pending |
| `20261127202012` | `validate_turn_deadlines_and_room_settings` | `20261127202012_validate_turn_deadlines_and_room_settings.sql` | Exact version prefix; content review pending |
| `20261127202034` | `isolate_privileged_game_functions` | `20261127202034_isolate_privileged_game_functions.sql` | Exact version prefix; content review pending |
| `20261127202342` | `fix_end_room_text_cast` | `20261127202342_fix_end_room_text_cast.sql` | Exact version prefix; content review pending |
| `20261127202415` | `karden_private_realtime_broadcasts` | `20261127202415_karden_private_realtime_broadcasts.sql` | Exact version prefix; content review pending |
| `20261127202443` | `karden_chat_and_reactions` | `20261127202443_karden_chat_and_reactions.sql` | Exact version prefix; content review pending |
| `20261127202551` | `index_karden_chat_foreign_keys` | `20261127202551_index_karden_chat_foreign_keys.sql` | Exact version prefix; content review pending |
| `20261127202702` | `return_pending_cards_on_player_removal` | `20261127202702_return_pending_cards_on_player_removal.sql` | Exact version prefix; content review pending |
| `20261127204109` | `karden_avatar_storage` | `20261127204109_karden_avatar_storage.sql` | Exact version prefix; content review pending |
| `20261127204221` | `karden_profiles_and_stats` | `20261127204221_karden_profiles_and_stats.sql` | Exact version prefix; content review pending |
| `20261127204449` | `karden_presence_heartbeat` | `20261127204449_karden_presence_heartbeat.sql` | Exact version prefix; content review pending |
| `20261127204707` | `validate_player_avatars` | `20261127204707_validate_player_avatars.sql` | Exact version prefix; content review pending |
| `20261127204803` | `explicit_deny_rls_policies` | `20261127204803_explicit_deny_rls_policies.sql` | Exact version prefix; content review pending |
| `20261127204835` | `limit_avatar_storage_to_one_object` | `20261127204835_limit_avatar_storage_to_one_object.sql` | Exact version prefix; content review pending |
| `20261127205118` | `karden_editable_profile` | `20261127205118_karden_editable_profile.sql` | Exact version prefix; content review pending |
| `20261127205225` | `karden_editable_profile` | `20261127205225_karden_editable_profile.sql` | Exact version prefix; content review pending |
| `20261128223658` | `karden_consensus_rematch` | — | No exact-version filename; investigate history |
| `20261128223805` | `karden_rematch_vote_guard` | — | No exact-version filename; investigate history |
| `20261128224435` | `karden_friend_codes_and_requests` | — | No exact-version filename; investigate history |
| `20261128224832` | `karden_rematch_host_start_gate` | — | No exact-version filename; investigate history |
| `20261128224952` | `karden_friendships_deny_direct_access` | — | No exact-version filename; investigate history |
| `20261129063637` | `karden_friendships_deny_direct_access` | — | No exact-version filename; investigate history |
| `20261129063946` | `karden_fix_null_rematch_snapshot` | `20261129063946_karden_fix_null_rematch_snapshot.sql` | Exact version prefix; content review pending |
| `20261129084525` | `karden_friend_room_invitations` | — | No exact-version filename; investigate history |
| `20261129084542` | `fix_friend_room_invite_player_lookup` | — | No exact-version filename; investigate history |
| `20261129084623` | `limit_room_invites_to_lobby` | — | No exact-version filename; investigate history |
| `20261129190252` | `blackjack_wallet_tables_and_core_rpcs` | — | No exact-version filename; investigate history |
| `20261129190315` | `blackjack_wallet_and_multiplayer_actions` | — | No exact-version filename; investigate history |
| `20261129190349` | `fix_blackjack_rounds_split_and_reveal` | — | No exact-version filename; investigate history |
| `20261129190403` | `blackjack_disconnect_timeout_cleanup` | — | No exact-version filename; investigate history |
| `20261129190451` | `harden_blackjack_betting_and_disconnects` | — | No exact-version filename; investigate history |
| `20261129190523` | `enforce_blackjack_leave_and_stale_seats` | — | No exact-version filename; investigate history |
| `20261129190615` | `correct_blackjack_natural_payouts` | — | No exact-version filename; investigate history |
| `20261129190632` | `add_server_only_shared_wallet_rewards` | — | No exact-version filename; investigate history |
| `20261129190652` | `index_blackjack_foreign_keys_and_wallet_history` | — | No exact-version filename; investigate history |
| `20261129190712` | `fix_split_hand_bust_and_realtime_revision` | — | No exact-version filename; investigate history |
| `20261129190718` | `expose_server_only_shared_chip_reward_rpc` | — | No exact-version filename; investigate history |
| `20261129190731` | `remove_blackjack_table_host_control` | — | No exact-version filename; investigate history |
| `20261129190754` | `reset_blackjack_hand_when_rebetting` | — | No exact-version filename; investigate history |
| `20261129190808` | `handle_new_round_reset_and_auto_stand_21` | — | No exact-version filename; investigate history |
| `20261129191515` | `fix_blackjack_create_table_random_bytes_schema` | — | No exact-version filename; investigate history |
| `20261129191613` | `fix_blackjack_start_round_shoe_variable` | — | No exact-version filename; investigate history |
| `20261129200646` | `fix_blackjack_action_shoe_variable` | — | No exact-version filename; investigate history |
| `20261129205548` | `karden_lucky_spin` | — | No exact-version filename; investigate history |
| `20261129211125` | `lucky_spin_shared_chip_wallet` | — | No exact-version filename; investigate history |
| `20261129221557` | `karden_slots` | — | No exact-version filename; investigate history |
| `20261129222309` | `slots_wild_is_standalone_symbol` | — | No exact-version filename; investigate history |
| `20261129222345` | `slots_wild_standalone` | — | No exact-version filename; investigate history |
| `20261129222502` | `restore_wild_substitution` | — | No exact-version filename; investigate history |
| `20261130042552` | `teen_patti_multiplayer_core` | — | No exact-version filename; investigate history |
| `20261130042623` | `teen_patti_round_rules_and_rotation` | — | No exact-version filename; investigate history |
| `20261130042717` | `teen_patti_discard_phase_and_turns` | — | No exact-version filename; investigate history |
| `20261130042805` | `teen_patti_discard_validation_fix` | — | No exact-version filename; investigate history |
| `20261130042823` | `teen_patti_assume_two_cards` | — | No exact-version filename; investigate history |
| `20261130042911` | `teen_patti_rpc_security_hardening` | — | No exact-version filename; investigate history |
| `20261130042921` | `teen_patti_leave_resolution` | — | No exact-version filename; investigate history |
| `20261130043004` | `teen_patti_show_pot_and_blind_rules` | — | No exact-version filename; investigate history |
| `20261130043051` | `teen_patti_room_code_compatibility` | — | No exact-version filename; investigate history |
| `20261130043101` | `teen_patti_room_code_variable_fix` | — | No exact-version filename; investigate history |
| `20261130043117` | `teen_patti_wallet_game_key` | — | No exact-version filename; investigate history |
| `20261130043137` | `teen_patti_discard_variable_fix` | — | No exact-version filename; investigate history |
| `20261130043202` | `teen_patti_unique_transaction_refs` | — | No exact-version filename; investigate history |
| `20261130043208` | `teen_patti_boot_transaction_reference` | — | No exact-version filename; investigate history |
| `20261130054013` | `teen_patti_blind_visibility_and_counter` | — | No exact-version filename; investigate history |
| `20261130054028` | `teen_patti_reset_blind_count_each_round` | — | No exact-version filename; investigate history |
| `20261130054118` | `teen_patti_show_discard_cards_to_owner` | — | No exact-version filename; investigate history |
| `20261130081517` | `teen_patti_bet_muflis_winner_details` | `20261130081517_teen_patti_bet_muflis_winner_details.sql` | Exact version prefix; content review pending |
| `20261130081539` | `teen_patti_chat_and_turn_timeouts` | `20261130081539_teen_patti_chat_and_turn_timeouts.sql` | Exact version prefix; content review pending |
| `20261130081639` | `teen_patti_auto_start_and_wild_trail_fix` | `20261130081639_teen_patti_auto_start_and_wild_trail_fix.sql` | Exact version prefix; content review pending |
| `20261130081856` | `teen_patti_correct_hand_hierarchy` | — | No exact-version filename; investigate history |
| `20261130082039` | `teen_patti_discard_progress_resets_timer` | — | No exact-version filename; investigate history |
| `20261130082103` | `teen_patti_tick_membership_guard` | — | No exact-version filename; investigate history |
| `20261130082130` | `teen_patti_chat_user_index` | — | No exact-version filename; investigate history |
| `20261130082218` | `teen_patti_wild_pair_scoring` | — | No exact-version filename; investigate history |
| `20261130092709` | `teen_patti_fix_wildcard_scoring_and_assumed_reveal` | — | No exact-version filename; investigate history |
| `20261130094518` | `teen_patti_correct_chaal_after_blind_only` | — | No exact-version filename; investigate history |
| `20261130100619` | `teen_patti_fix_muflis_show_and_display_jokers` | — | No exact-version filename; investigate history |
| `20261130104840` | `teen_patti_allow_chaal_during_discard_phase` | — | No exact-version filename; investigate history |
| `20261130112446` | `remove_teen_patti_friend_invites` | — | No exact-version filename; investigate history |
| `20261130113836` | `karden_game3_tic_tac_toe` | — | No exact-version filename; investigate history |
| `20261130113934` | `karden_game3_membership_guard` | — | No exact-version filename; investigate history |
| `20261130114053` | `karden_game3_crypto_search_path_fix` | — | No exact-version filename; investigate history |
| `20261130114117` | `classic_uno_multiplayer` | — | No exact-version filename; investigate history |
| `20261130114202` | `fix_uno_room_code` | — | No exact-version filename; investigate history |
| `20261130114235` | `fix_uno_jsonb_messages` | — | No exact-version filename; investigate history |
| `20261130114237` | `fix_uno_draw_turn` | — | No exact-version filename; investigate history |
| `20261130114255` | `fix_uno_create_room_again` | — | No exact-version filename; investigate history |
| `20261130114332` | `correct_uno_migration_functions` | — | No exact-version filename; investigate history |
| `20261130114410` | `karden_wordle_daily_game_and_leaderboard` | — | No exact-version filename; investigate history |
| `20261130114428` | `fix_uno_challenge_and_call_window` | — | No exact-version filename; investigate history |
| `20261130114459` | `harden_wordle_dictionary_validation` | — | No exact-version filename; investigate history |
| `20261130114507` | `close_uno_callout_after_challenge` | — | No exact-version filename; investigate history |
| `20261130114559` | `polish_uno_reverse_and_challenge` | — | No exact-version filename; investigate history |
| `20261130114634` | `fix_uno_accept_draw_four_turn` | — | No exact-version filename; investigate history |
| `20261130114709` | `karden_game5_rock_paper_scissors` | `20261130114709_karden_game5_rock_paper_scissors.sql` | Exact version prefix; content review pending |
| `20261130114758` | `harden_uno_table_privileges` | — | No exact-version filename; investigate history |
| `20261130114807` | `fix_game5_room_code_crypto_schema` | `20261130114807_fix_game5_room_code_crypto_schema.sql` | Exact version prefix; content review pending |
| `20261201160901` | `karden_wordle_unlimited_games` | `20261201160901_karden_wordle_unlimited_games.sql` | Exact version prefix; content review pending |
| `20261201165819` | `uno_gameplay_chat_fixes_and_draw_hand_play` | — | No exact-version filename; investigate history |
| `20261201165909` | `fix_uno_draw_two_jsonb_subtraction` | — | No exact-version filename; investigate history |
| `20261201171800` | `fix_uno_call_preserve_special_turn` | — | No exact-version filename; investigate history |
| `20261201172200` | `uno_round_wins_auto_next_and_rematch` | — | No exact-version filename; investigate history |
| `20261201172256` | `uno_round_wins_auto_next_and_rematch` | — | No exact-version filename; investigate history |
| `20261201172349` | `uno_rematch_starts_immediately` | — | No exact-version filename; investigate history |
| `20261201200237` | `uno_challenge_reject_non_members` | `20261201200237_uno_challenge_reject_non_members.sql` | Exact version prefix; content review pending |
| `20261201200419` | `restrict_wordle_probe_execution` | `20261201200419_restrict_wordle_probe_execution.sql` | Exact version prefix; content review pending |
| `20261201200622` | `add_twelfth_builtin_avatar` | — | No exact-version filename; investigate history |

## Repository files with no exact-version live entry

| Repository file | Version prefix | Initial classification |
|---|---|---|
| `20261128223602_karden_consensus_rematch.sql` | `20261128223602` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261128223753_karden_rematch_vote_guard.sql` | `20261128223753` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261128224417_karden_friend_codes_and_requests.sql` | `20261128224417` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261128224820_karden_rematch_host_start_gate.sql` | `20261128224820` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261128224944_karden_friendships_deny_direct_access.sql` | `20261128224944` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130081700_teen_patti_correct_hand_hierarchy.sql` | `20261130081700` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130081730_teen_patti_discard_progress_resets_timer.sql` | `20261130081730` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130081800_teen_patti_tick_membership_guard.sql` | `20261130081800` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130081830_teen_patti_chat_user_index.sql` | `20261130081830` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130081850_teen_patti_wild_pair_scoring.sql` | `20261130081850` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130120000_karden_lucky_spin.sql` | `20261130120000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130130000_lucky_spin_shared_chip_wallet.sql` | `20261130130000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130150000_karden_slots.sql` | `20261130150000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130150000_karden_wordle.sql` | `20261130150000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130153500_teen_patti_fix_muflis_show_and_display_jokers.sql` | `20261130153500` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130170000_teen_patti_allow_chaal_during_discard_phase.sql` | `20261130170000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130170000_teen_patti_turn_and_betting_rules.sql` | `20261130170000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130172000_karden_game3_tic_tac_toe.sql` | `20261130172000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130172500_karden_game3_crypto_search_path_fix.sql` | `20261130172500` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130180000_fix_teen_patti_side_show.sql` | `20261130180000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130191500_teen_patti_friend_invites.sql` | `20261130191500` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130210000_remove_teen_patti_friend_invites.sql` | `20261130210000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130230000_classic_uno.sql` | `20261130230000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130231000_fix_uno_room_code.sql` | `20261130231000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130231500_fix_uno_draw_jsonb.sql` | `20261130231500` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261130233000_fix_uno_create_room_again.sql` | `20261130233000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261201165857_fix_uno_draw_two_jsonb_subtraction.sql` | `20261201165857` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261201171300_fix_uno_call_preserve_special_turn.sql` | `20261201171300` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261201173000_uno_gameplay_chat_fixes.sql` | `20261201173000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261201190000_uno_round_wins_auto_next_rematch.sql` | `20261201190000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261201191000_uno_rematch_starts_immediately.sql` | `20261201191000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |
| `20261202120000_add_twelfth_builtin_avatar.sql` | `20261202120000` | No exact-version live entry; investigate whether renamed, squashed, unapplied or superseded |

## Duplicate repository version prefixes

| Version prefix | Files |
|---|---|
| `20261130150000` | `20261130150000_karden_slots.sql`<br/>`20261130150000_karden_wordle.sql` |
| `20261130170000` | `20261130170000_teen_patti_allow_chaal_during_discard_phase.sql`<br/>`20261130170000_teen_patti_turn_and_betting_rules.sql` |

## Required reconciliation steps

1. For every live version with no exact-version file, search Git history and prior branches for the applied SQL or a later replacement.
2. For every repository file with no exact-version live entry, determine whether it was never applied, was applied under another timestamp, or is already represented in a later baseline.
3. Compare the 34 same-version entries by content/hash where the applied SQL is available; do not infer content equivalence from names.
4. Compare current live tables, constraints, indexes, RLS policies, triggers and function definitions against the canonical repository schema.
5. Produce a reviewed baseline and forward-only migration sequence before creating any new game chat tables/RPCs or applying other DDL.

## Safety status

- Read-only migration-history and repository-tree queries only.
- No migration was applied.
- No table, function, policy, trigger, storage object or production data was changed.
- The database migration gate remains closed until the reconciliation is reviewed.


## Stored SQL statement content comparison — 2026-12-02

A read-only catalog inspection confirmed that `supabase_migrations.schema_migrations` stores the original `statements text[]` and `rollback text[]`, in addition to version and name. This makes a direct content comparison possible; version/name matching alone is not sufficient.

### Exact-version content results

- Live history: 114 rows. V2 migration directory: 64 SQL files / 62 unique filename prefixes.
- There are 32 exact version-prefix pairs.
- Reconstructed Git blob SHA-1 values from the live stored statements (joined with LF) matched **0/32** repository blob SHAs byte-for-byte. The same check with a single trailing LF also matched 0/32.
- A conservative text normalization (remove SQL line/block comments, lowercase, collapse whitespace, trim terminal semicolons) matched **11/32** pairs. The other **21/32** did not match under that normalization and need a statement-level diff. This is not a SQL-parser equivalence proof; a normalized match is a strong textual match, not proof that every execution detail is identical.

| Live version | Live migration name | Live SQL chars | V2 file chars | Normalized text match |
|---|---|---:|---:|---|
| `20261127201514` | `karden_rooms_and_guest_lobby` | 8,205 | 47,568 | No |
| `20261127201643` | `karden_game_start_and_turns` | 10,490 | 144 | No |
| `20261127201702` | `karden_round_scoring_and_snapshots` | 10,314 | 144 | No |
| `20261127201736` | `karden_reveal_hands_and_eliminated_snapshots` | 6,462 | 144 | No |
| `20261127201753` | `fix_room_code_generation` | 2,606 | 144 | No |
| `20261127201811` | `fix_round_phase_cast` | 4,225 | 144 | No |
| `20261127201910` | `karden_timeouts_and_host_controls` | 8,409 | 144 | No |
| `20261127201922` | `harden_timeout_and_kick_controls` | 5,384 | 144 | No |
| `20261127202012` | `validate_turn_deadlines_and_room_settings` | 14,868 | 144 | No |
| `20261127202034` | `isolate_privileged_game_functions` | 39,347 | 144 | No |
| `20261127202342` | `fix_end_room_text_cast` | 1,157 | 118 | No |
| `20261127202415` | `karden_private_realtime_broadcasts` | 2,228 | 118 | No |
| `20261127202443` | `karden_chat_and_reactions` | 5,893 | 118 | No |
| `20261127202551` | `index_karden_chat_foreign_keys` | 203 | 118 | No |
| `20261127202702` | `return_pending_cards_on_player_removal` | 6,024 | 118 | No |
| `20261127204109` | `karden_avatar_storage` | 796 | 973 | Yes |
| `20261127204221` | `karden_profiles_and_stats` | 4,777 | 5,012 | No |
| `20261127204449` | `karden_presence_heartbeat` | 2,614 | 2,732 | No |
| `20261127204707` | `validate_player_avatars` | 1,371 | 1,595 | No |
| `20261127204803` | `explicit_deny_rls_policies` | 1,021 | 1,178 | Yes |
| `20261127204835` | `limit_avatar_storage_to_one_object` | 567 | 661 | No |
| `20261127205118` | `karden_editable_profile` | 1,933 | 1,933 | Yes |
| `20261127205225` | `karden_editable_profile` | 1,898 | 251 | No |
| `20261129063946` | `karden_fix_null_rematch_snapshot` | 899 | 900 | Yes |
| `20261130081517` | `teen_patti_bet_muflis_winner_details` | 1,805 | 1,870 | Yes |
| `20261130081539` | `teen_patti_chat_and_turn_timeouts` | 6,975 | 7,072 | No |
| `20261130081639` | `teen_patti_auto_start_and_wild_trail_fix` | 755 | 755 | Yes |
| `20261130114709` | `karden_game5_rock_paper_scissors` | 13,367 | 13,367 | Yes |
| `20261130114807` | `fix_game5_room_code_crypto_schema` | 424 | 424 | Yes |
| `20261201160901` | `karden_wordle_unlimited_games` | 8,546 | 8,546 | Yes |
| `20261201200237` | `uno_challenge_reject_non_members` | 2,917 | 2,916 | Yes |
| `20261201200419` | `restrict_wordle_probe_execution` | 273 | 272 | Yes |

The early 118/144-byte repository files are history markers, not copies of the SQL stored in the live migration record. The first V2 file is explicitly a fresh-project baseline snapshot: its 47,568-character content is materially different from the 8,205-character SQL recorded under the same live version. It must not be assumed to be the original applied migration or the authoritative live baseline.

### Same-name candidates with different timestamps

- 57 live migration entries have at least one same-named V2 SQL file; this includes exact-version matches.
- 27 live-to-repository candidate pairs have the same migration name but different version IDs. Examples include Lucky Spin, Teen Patti rule fixes, Tic Tac Toe, UNO room-code fixes and the twelfth-avatar migration.
- 57 live migration names have no same-named V2 file; 8 V2 files have no same-named live entry.
- These name-based pairs are search candidates only. They are not classified as equivalent until their stored SQL is compared with the candidate file and current live catalog state.

### Baseline decision and next work

No authoritative baseline is selected yet. The current V2 baseline snapshot, no-op history markers, duplicate version prefixes and missing historical Blackjack/Teen Patti/UNO files prevent safe direct replay.

Next steps:
1. Diff the 21 non-normalized exact-version pairs and all 27 same-name/different-version candidates against their stored live statements.
2. Map unmatched live migrations to Git history and inspect their effects in current tables, constraints, indexes, RLS policies, triggers and function definitions.
3. Compare the V2 baseline snapshot against a read-only schema-only export of the live database and identify objects already represented by it.
4. Publish a reviewed manifest with one classification per live and repository migration: exact, normalized-equivalent, timestamp-renamed, baseline-covered, superseded, repository-only/unapplied, or unresolved.
5. Only after review, define a forward-only additive migration workflow. Do not reset, replay, repair migration history, or apply production DDL as part of this investigation.

No migration or database object was changed during this comparison.


## Baseline marker provenance and timestamp-renamed content review — 2026-12-02

### KARDEN baseline-covered markers

Git history for `20261127201514_karden_rooms_and_guest_lobby.sql` shows the baseline was deliberately expanded before the following history markers were recorded:
- `e521182`: “Align migration baseline with deployed Supabase history” (2026-11-27 20:22:44 UTC)
- `6a4f420`: “Sync baseline with private Realtime and chat implementation” (20:25:21 UTC)
- `390bdfc`: “Include chat indexes in KARDEN baseline” (20:25:56 UTC)
- `40cec40`: “Sync baseline with pending-card cleanup rules” (20:27:21 UTC)

Inspected all 14 V2 files from `20261127201643` through `20261127202702`. Every file explicitly says its SQL is already included in the `20261127201514` baseline and that it is a no-op marker preserving live migration history. These 14 non-matching content pairs are therefore intentional baseline markers in the repository's fresh-project sequence, subject to confirming the baseline's object coverage. `20261127205225_karden_editable_profile.sql` is also an explicit no-op marker for a second live history entry after the editable-profile migration.

### Same-name, different-version content comparison

Compared all 27 live-to-repository pairs that share a migration name but have different version IDs. Using the same conservative comment/case/whitespace normalization:
- **22/27** pairs normalized to the same SQL text.
- **5/27** cross-pairs did not match. Two are the crossed duplicate `karden_editable_profile` pair; the exact-version `20261127205118` pair itself does normalize-match.
- After accounting for that crossed duplicate, four live entries still need final-object/statement reconciliation:

| Live entry | V2 same-name candidate | Unresolved difference |
|---|---|---|
| `20261127205225_karden_editable_profile` | `20261127205118_karden_editable_profile.sql` | The live second entry contains a different `karden_update_profile` implementation; the file at the live version is a no-op marker. Compare the final live profile RPC and baseline/file definitions before classifying it. |
| `20261129205548_karden_lucky_spin` | `20261130120000_karden_lucky_spin.sql` | Stored SQL and candidate differ in index/function details; compare final live Lucky Spin RPCs and wallet state. |
| `20261129211125_lucky_spin_shared_chip_wallet` | `20261130130000_lucky_spin_shared_chip_wallet.sql` | Stored SQL and candidate differ in wallet insert/select logic; compare final live wallet RPCs and constraints. |
| `20261130113836_karden_game3_tic_tac_toe` | `20261130172000_karden_game3_tic_tac_toe.sql` | Initial live SQL uses `auth.uid() NOT IN (...)`; the V2 candidate uses an explicit NULL-safe identity comparison. A later live `20261130113934_karden_game3_membership_guard` exists, so compare final live functions rather than the initial migration alone. |

The other same-name/different-version pairs normalized to the same text after the stated normalization. This is useful evidence for timestamp renames, but remains a text-normalization result rather than a parsed semantic proof.

### Refined reconciliation status

The 21 non-normalized exact-version pairs consist of the 14 explicitly documented KARDEN baseline markers plus seven other cases: the baseline snapshot itself, four KARDEN profile/presence/avatar migrations, the duplicate editable-profile history entry, and the Teen Patti chat/timeout migration. The baseline marker group is now classified by repository intent; the remaining seven and four timestamp-renamed live entries still need object-level comparison.

No migration was applied, no migration history was repaired or reset, and no live database object or data was changed.

## Live chat migration observed — 2026-12-02 14:34 UTC

A fresh read-only check of the connected Supabase project observed that migration `20261202143320_multiplayer_chat_blackjack_ttt_rps` is present in live history. This run did not apply it or execute DDL.

### Refreshed inventory
- Live Supabase migration history: **115** entries.
- V2 repository migration files: **65** SQL files across **63 unique version prefixes**.
- Exact version-prefix overlap: **33**.
- Live versions without an exact V2 filename: **82**.
- Repository file entries without an exact live version: **32**.
- Duplicate repository version prefixes remain `20261130150000` and `20261130170000`.
- The chat migration's stored live SQL is **byte-for-byte identical** to `supabase/migrations/20261202143320_multiplayer_chat_blackjack_ttt_rps.sql` (10,816 characters).

### Read-only security catalog snapshot
- `public.blackjack_chat_messages`, `public.karden_game3_chat_messages` and `public.karden_game5_chat_messages` exist, have RLS enabled, have zero client policies, and grant neither SELECT nor INSERT directly to `anon` or `authenticated`.
- All six public chat wrappers are SECURITY INVOKER with an empty search path. All six `karden_private` implementations are SECURITY DEFINER with an empty search path.
- EXECUTE is granted to `authenticated` and not `anon`.
- The private function definitions use `auth.uid()` and check Blackjack seat membership or Tic Tac Toe / RPS host-or-player2 membership before reading or writing.
- Table constraints bound message length to 1–300 characters, constrain kind to `text` or `reaction`, and cascade chat cleanup on parent-room or auth-user deletion.

This is catalog/security-configuration evidence, **not** a functional authorization or cross-room isolation test. No synthetic JWT probe, live chat exchange, reconnect test, manual game test or physical-device test was run. The user reserved manual testing.

### Gate
The chat migration is now reflected in both live migration history and the V2 repository at the exact applied version. This does not resolve the broader baseline/history mismatch: 82 live versions still lack an exact repository filename, and the two duplicate repository prefixes remain. Keep AUD-01 open; do not replay, reset, repair history or apply additional production DDL without explicit approval.

## Applied Blackjack and Teen Patti source recovery — 2026-12-02

The live Supabase migration history retains the applied SQL in `statements`. Using read-only queries, the following **20 missing V2 migration files** were reconstructed directly from each record's sole non-null `statements[1]` value:

| Version range / module | Recovered files |
|---|---:|
| Blackjack and shared-wallet implementation/fixes (`20261129190252`–`20261129200646`) | 17 |
| Teen Patti core, round rotation and discard phases (`20261130042552`–`20261130042717`) | 3 |
| **Total** | **20** |

Commit: `f408a77086a30c1995bef894879fc0083d2d7db5`. The recovered SQL totals 115,124 characters. These files preserve the SQL stored in live applied history; they were not executed, rewritten or replayed. This resolves the earlier missing Blackjack source set and the three missing Teen Patti core files, but does not establish that the full repository is yet a safe, linear fresh-project migration sequence.

### Refreshed inventory after recovery
- Live migration-history entries: **115**.
- V2 SQL migration files: **85** across **83 unique version prefixes**.
- Exact version-prefix overlap: **53**.
- Live versions without an exact V2 filename: **62**.
- Repository file entries without an exact live version: **32**.
- Duplicate V2 prefixes: `20261130150000` and `20261130170000`.
- The applied cross-game chat migration remains the exact-version file `20261202143320_multiplayer_chat_blackjack_ttt_rps.sql`.

The counts above supersede the earlier 114-live/65-file snapshot. The 14 documented early KARDEN no-op markers remain a separate baseline concern; do not recreate them as active SQL. The authoritative baseline and complete forward-only sequence are still unresolved.

### Governance
No migration was applied, replayed, reset or repaired during this recovery. The chat migration's live applied state was observed separately and documented above; this run did not apply it. Keep AUD-01 open and do not run additional production DDL without explicit approval.
