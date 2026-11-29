-- KARDEN Slots: server-authoritative 3x5, 243-way slot game.
create table if not exists public.karden_slot_spins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bet bigint not null check (bet = 1000),
  grid jsonb not null,
  wins jsonb not null default '[]'::jsonb,
  payout bigint not null default 0 check (payout >= 0),
  created_at timestamptz not null default now()
);
create index if not exists karden_slot_spins_user_created_idx
  on public.karden_slot_spins(user_id, created_at desc);
alter table public.karden_slot_spins enable row level security;
revoke all on public.karden_slot_spins from anon, authenticated;

create or replace function karden_private.slots_snapshot()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_balance bigint;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  insert into public.karden_chip_wallets(user_id) values(v_uid) on conflict(user_id) do nothing;
  select balance into v_balance from public.karden_chip_wallets where user_id=v_uid;
  return jsonb_build_object('balance',v_balance);
end $$;

create or replace function karden_private.slots_spin()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_balance bigint;
  v_after_bet bigint;
  v_payout bigint := 0;
  v_grid text[][] := array_fill(''::text, array[3,5]);
  v_symbols text[] := array['A','K','Q','J','10','W'];
  v_values integer[] := array[12,14,16,18,20,8];
  v_roll integer;
  v_reel integer;
  v_row integer;
  v_a integer; v_b integer; v_c integer; v_d integer; v_e integer;
  v_positions integer[];
  v_target text;
  v_length integer;
  v_multiplier bigint;
  v_best bigint;
  v_best_symbol text;
  v_best_length integer;
  v_wins jsonb := '[]'::jsonb;
  v_way_payout bigint;
  v_reference uuid := gen_random_uuid();
  v_count integer := 0;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  insert into public.karden_chip_wallets(user_id) values(v_uid) on conflict(user_id) do nothing;
  select balance into v_balance from public.karden_chip_wallets where user_id=v_uid for update;
  if v_balance < 1000 then raise exception 'You need at least 1,000 chips to spin'; end if;

  update public.karden_chip_wallets set balance=balance-1000, updated_at=now()
    where user_id=v_uid returning balance into v_after_bet;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id)
    values(v_uid,'mini_game','slots_bet',-1000,v_after_bet,v_reference);

  -- Generate the complete 3-row x 5-reel result on the server.
  for v_reel in 1..5 loop
    for v_row in 1..3 loop
      v_roll := floor(random()*88)::integer + 1;
      if v_roll <= 12 then v_grid[v_row][v_reel] := 'A';
      elsif v_roll <= 26 then v_grid[v_row][v_reel] := 'K';
      elsif v_roll <= 42 then v_grid[v_row][v_reel] := 'Q';
      elsif v_roll <= 60 then v_grid[v_row][v_reel] := 'J';
      elsif v_roll <= 80 then v_grid[v_row][v_reel] := '10';
      else v_grid[v_row][v_reel] := 'W'; end if;
    end loop;
  end loop;

  -- Every combination of one row on each of five reels is one of 243 ways.
  for v_a in 1..3 loop for v_b in 1..3 loop for v_c in 1..3 loop
  for v_d in 1..3 loop for v_e in 1..3 loop
    v_positions := array[v_a,v_b,v_c,v_d,v_e];
    v_best := 0; v_best_symbol := null; v_best_length := 0; v_length := 0;
    foreach v_target in array array['A','K','Q','J','10'] loop
      v_length := 0;
      for v_reel in 1..5 loop
        if v_grid[v_positions[v_reel]][v_reel] = v_target
          or v_grid[v_positions[v_reel]][v_reel] = 'W' then
          v_length := v_length + 1;
        else exit; end if;
      end loop;
      if v_length >= 3 then
        v_multiplier := case v_target
          when 'A' then case v_length when 3 then 500 when 4 then 2000 else 5000 end
          when 'K' then case v_length when 3 then 350 when 4 then 1500 else 4000 end
          when 'Q' then case v_length when 3 then 275 when 4 then 1000 else 3000 end
          when 'J' then case v_length when 3 then 225 when 4 then 750 else 2000 end
          else case v_length when 3 then 200 when 4 then 500 else 1500 end
        end;
        if v_multiplier > v_best then v_best := v_multiplier; v_best_symbol := v_target; v_best_length := v_length; end if;
      end if;
    end loop;
    if v_best > 0 then
      v_payout := v_payout + v_best;
      v_count := v_count + 1;
      v_wins := v_wins || jsonb_build_array(jsonb_build_object(
        'way',v_count,'symbol',v_best_symbol,'count',v_best_length,'payout',v_best,
        'rows',v_positions));
    end if;
  end loop; end loop; end loop; end loop; end loop;

  update public.karden_chip_wallets set balance=balance+v_payout, updated_at=now()
    where user_id=v_uid returning balance into v_balance;
  if v_payout > 0 then
    insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id)
      values(v_uid,'mini_game','slots_payout',v_payout,v_balance,v_reference);
  end if;
  insert into public.karden_slot_spins(user_id,bet,grid,wins,payout)
    values(v_uid,1000,to_jsonb(v_grid),v_wins,v_payout);
  return jsonb_build_object('grid',to_jsonb(v_grid),'wins',v_wins,'payout',v_payout,
    'bet',1000,'balance',v_balance,'winningWays',v_count);
end $$;

revoke all on function karden_private.slots_snapshot() from public, anon;
grant execute on function karden_private.slots_snapshot() to authenticated;
revoke all on function karden_private.slots_spin() from public, anon;
grant execute on function karden_private.slots_spin() to authenticated;
create or replace function public.karden_slots_snapshot()
returns jsonb language sql set search_path = '' as $$ select karden_private.slots_snapshot(); $$;
create or replace function public.karden_slots_spin()
returns jsonb language sql set search_path = '' as $$ select karden_private.slots_spin(); $$;
revoke all on function public.karden_slots_snapshot() from public, anon;
revoke all on function public.karden_slots_spin() from public, anon;
grant execute on function public.karden_slots_snapshot() to authenticated;
grant execute on function public.karden_slots_spin() to authenticated;
