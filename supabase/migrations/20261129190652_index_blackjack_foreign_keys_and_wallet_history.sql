
create index if not exists blackjack_seats_user_id_idx on public.blackjack_seats(user_id);
create index if not exists blackjack_seats_table_id_idx on public.blackjack_seats(table_id);
create index if not exists blackjack_table_updates_table_id_idx on public.blackjack_table_updates(table_id);
create index if not exists blackjack_tables_created_by_idx on public.blackjack_tables(created_by);
create index if not exists karden_chip_transactions_user_created_idx on public.karden_chip_transactions(user_id,created_at desc);
