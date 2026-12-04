-- Shared pre-game lobby lifecycle for Blackjack, Tic Tac Toe and Rock Paper Scissors.
-- Room creation/joining never starts a match. Only the host may start it.

-- Blackjack already creates tables with status=waiting and phase=betting.
-- Transitioning status to betting closes the join window and opens the existing betting UI.
create or replace function karden_private.bj_start_table(p_code text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  uid uuid := auth.uid();
  t public.blackjack_tables%rowtype;
  player_count integer;
begin
  if uid is null then raise exception 'Guest session required'; end if;

  select * into t
  from public.blackjack_tables
  where code = upper(trim(p_code))
  for update;

  if not found then raise exception 'Table not found'; end if;
  if t.created_by <> uid then raise exception 'Only the host can start this table'; end if;
  if t.status <> 'waiting' or t.phase <> 'betting' then
    raise exception 'This table has already started';
  end if;

  select count(*) into player_count
  from public.blackjack_seats
  where table_id = t.id and connected = true;

  if player_count < 1 then raise exception 'At least one player is required'; end if;

  update public.blackjack_tables
  set status = 'betting', updated_at = now()
  where id = t.id;

  perform karden_private.bj_touch_update(t.id);
  return karden_private.bj_snapshot(t.code);
end;
$$;

create or replace function public.blackjack_start_table(p_code text)
returns jsonb
language sql
security invoker
set search_path=''
as $$ select karden_private.bj_start_table(p_code); $$;

revoke all on function karden_private.bj_start_table(text) from public, anon;
grant execute on function karden_private.bj_start_table(text) to authenticated;
grant execute on function public.blackjack_start_table(text) to authenticated;

-- Tic Tac Toe: joining fills the second seat but leaves the room in the lobby.
create or replace function karden_private.game3_join(p_code text,p_name text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_game public.karden_game3_rooms;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 24 then
    raise exception 'Display name must be 1–24 characters';
  end if;

  select * into v_game
  from public.karden_game3_rooms
  where code = upper(trim(p_code))
  for update;

  if not found then raise exception 'Match code not found'; end if;
  if v_game.host_id = auth.uid() or v_game.player2_id = auth.uid() then
    return jsonb_build_object('code',v_game.code);
  end if;
  if v_game.status <> 'waiting' then raise exception 'This match has already started'; end if;
  if v_game.player2_id is not null and v_game.player2_id <> auth.uid() then
    raise exception 'This match already has two players';
  end if;

  if v_game.player2_id is null then
    update public.karden_game3_rooms
    set player2_id = auth.uid(), player2_name = trim(p_name), updated_at = now()
    where id = v_game.id;
  end if;

  return jsonb_build_object('code',v_game.code);
end;
$$;

create or replace function karden_private.game3_start(p_code text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_game public.karden_game3_rooms;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;

  select * into v_game
  from public.karden_game3_rooms
  where code = upper(trim(p_code))
  for update;

  if not found then raise exception 'Match not found'; end if;
  if v_game.host_id <> auth.uid() then raise exception 'Only the host can start this match'; end if;
  if v_game.status <> 'waiting' then raise exception 'This match has already started'; end if;
  if v_game.player2_id is null then raise exception 'Waiting for the second player'; end if;

  update public.karden_game3_rooms
  set status = 'playing', updated_at = now()
  where id = v_game.id;

  return karden_private.game3_snapshot(v_game.code);
end;
$$;

create or replace function public.karden_game3_start(p_code text)
returns jsonb
language sql
security invoker
set search_path=''
as $$ select karden_private.game3_start(p_code) $$;

revoke all on function karden_private.game3_join(text,text), karden_private.game3_start(text) from public, anon;
grant execute on function karden_private.game3_join(text,text), karden_private.game3_start(text) to authenticated;
grant execute on function public.karden_game3_join(text,text), public.karden_game3_start(text) to authenticated;

-- Rock Paper Scissors: joining fills player two; the 15-second round timer starts only on host start.
create or replace function karden_private.game5_join(p_code text,p_name text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare r public.karden_game5_rooms;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  if length(trim(coalesce(p_name,''))) < 1 then raise exception 'Enter your display name'; end if;

  select * into r
  from public.karden_game5_rooms
  where code = upper(trim(p_code))
  for update;

  if not found then raise exception 'Room code not found'; end if;
  if r.host_id = auth.uid() or r.player2_id = auth.uid() then
    return jsonb_build_object('code',r.code);
  end if;
  if r.status <> 'waiting' then raise exception 'This match has already started'; end if;
  if r.player2_id is not null and r.player2_id <> auth.uid() then
    raise exception 'This room already has two players';
  end if;

  if r.player2_id is null then
    update public.karden_game5_rooms
    set player2_id = auth.uid(), player2_name = left(trim(p_name),24), updated_at = now()
    where id = r.id;
  end if;

  return jsonb_build_object('code',r.code);
end;
$$;

create or replace function karden_private.game5_start(p_code text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare r public.karden_game5_rooms;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;

  select * into r
  from public.karden_game5_rooms
  where code = upper(trim(p_code))
  for update;

  if not found then raise exception 'Room code not found'; end if;
  if r.host_id <> auth.uid() then raise exception 'Only the host can start this match'; end if;
  if r.status <> 'waiting' then raise exception 'This match has already started'; end if;
  if r.player2_id is null then raise exception 'Waiting for the second player'; end if;

  update public.karden_game5_rooms
  set status = 'playing',
      round_deadline = now() + interval '15 seconds',
      round_number = 1,
      player1_score = 0,
      player2_score = 0,
      player1_choice = null,
      player2_choice = null,
      player1_reveal = null,
      player2_reveal = null,
      round_winner = null,
      round_result = null,
      winner_id = null,
      rematch_votes = '{}'::uuid[],
      updated_at = now()
  where id = r.id;

  return karden_private.game5_snapshot(r.code);
end;
$$;

create or replace function public.karden_game5_start(p_code text)
returns jsonb
language sql
security invoker
set search_path=''
as $$ select karden_private.game5_start(p_code) $$;

revoke all on function karden_private.game5_join(text,text), karden_private.game5_start(text) from public, anon;
grant execute on function karden_private.game5_join(text,text), karden_private.game5_start(text) to authenticated;
grant execute on function public.karden_game5_join(text,text), public.karden_game5_start(text) to authenticated;

-- Revoke accidental anonymous execution of the new public start entry points.
revoke all on function public.blackjack_start_table(text), public.karden_game3_start(text), public.karden_game5_start(text) from public, anon;
grant execute on function public.blackjack_start_table(text), public.karden_game3_start(text), public.karden_game5_start(text) to authenticated;
