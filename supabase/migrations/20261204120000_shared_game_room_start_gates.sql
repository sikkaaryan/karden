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

-- Existing members may re-enter a room after it starts; only new members are locked out.
-- KARDEN room join: membership is checked before the lobby-only admission gate.
create or replace function karden_private.karden_join_room(p_code text,p_name text,p_avatar text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.karden_rooms;
  v_player public.karden_players;
  v_seat integer;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;

  select * into v_room
  from public.karden_rooms
  where code=upper(trim(p_code))
  for update;

  if not found then raise exception 'Room not found'; end if;

  if exists(select 1 from public.karden_players where room_id=v_room.id and user_id=v_uid) then
    select * into v_player from public.karden_players where room_id=v_room.id and user_id=v_uid;
    return jsonb_build_object('roomId',v_room.id,'code',v_room.code,'playerId',v_player.id);
  end if;

  if v_room.status <> 'lobby' then raise exception 'Game has already started'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 24 then
    raise exception 'Name must be 1–24 characters';
  end if;

  if (select count(*) from public.karden_players where room_id=v_room.id) >= (v_room.config->>'maxPlayers')::integer then
    raise exception 'Room is full';
  end if;

  select coalesce(max(seat),0)+1 into v_seat
  from public.karden_players
  where room_id=v_room.id;

  insert into public.karden_players(room_id,user_id,display_name,avatar,seat)
  values(v_room.id,v_uid,trim(p_name),coalesce(nullif(p_avatar,''),'ace'),v_seat)
  returning * into v_player;

  update karden_private.room_state
  set state=jsonb_set(state,'{players}',
    coalesce(state->'players','[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'playerId',v_player.id,'hand','[]'::jsonb,'total',0
    )))
  where room_id=v_room.id;

  return jsonb_build_object('roomId',v_room.id,'code',v_room.code,'playerId',v_player.id);
end;
$$;

-- Teen Patti room join: seated players can reconnect after start; new seats remain lobby-only.
create or replace function karden_private.tp_join(p_code text,p_name text,p_avatar text default 'ace')
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  u uuid := auth.uid();
  t public.teen_patti_rooms%rowtype;
  n integer;
  bal bigint;
begin
  if u is null then raise exception 'Sign in first'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 24 then
    raise exception 'Set a valid display name';
  end if;

  select * into t
  from public.teen_patti_rooms
  where code=upper(trim(p_code))
  for update;

  if not found then raise exception 'Table not found'; end if;

  if exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u) then
    return jsonb_build_object('code',t.code);
  end if;

  if t.status<>'waiting' then raise exception 'This round has already started'; end if;

  select count(*) into n from public.teen_patti_seats where room_id=t.id;
  if n>=6 then raise exception 'Table is full'; end if;

  insert into public.karden_chip_wallets(user_id)
  values(u)
  on conflict(user_id) do nothing;

  select balance into bal from public.karden_chip_wallets where user_id=u;

  insert into public.teen_patti_seats(room_id,user_id,seat_no,display_name,avatar)
  values(
    t.id,u,
    (select coalesce(max(seat_no),0)+1 from public.teen_patti_seats where room_id=t.id),
    left(trim(p_name),24),
    coalesce(nullif(p_avatar,''),'ace')
  );

  return jsonb_build_object('code',t.code,'balance',bal);
end;
$$;

-- UNO room join: existing room members can reconnect; new joins remain lobby-only.
create or replace function public.uno_join_room(p_name text,p_code text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  uid uuid := auth.uid();
  r public.uno_rooms;
  pid uuid;
  seatno integer;
begin
  if uid is null then raise exception 'Guest session required'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 24 then
    raise exception 'Set a valid display name';
  end if;

  select * into r
  from public.uno_rooms
  where code=upper(trim(p_code))
  for update;

  if not found then raise exception 'Room unavailable'; end if;

  if exists(select 1 from public.uno_players where room_id=r.id and user_id=uid) then
    select id into pid from public.uno_players where room_id=r.id and user_id=uid;
    return jsonb_build_object('code',r.code,'playerId',pid);
  end if;

  if r.status<>'lobby' then raise exception 'Room unavailable'; end if;

  select coalesce(max(seat),0)+1 into seatno
  from public.uno_players
  where room_id=r.id;

  if seatno>r.max_players then raise exception 'Room is full'; end if;

  insert into public.uno_players(room_id,user_id,display_name,seat)
  values(r.id,uid,trim(p_name),seatno)
  returning id into pid;

  return jsonb_build_object('code',r.code,'playerId',pid);
end;
$$;

-- Room-join RPCs are authenticated-only. Keep the security-definer internals
-- unavailable to anon/public even when their public wrappers are callable.
revoke all on function public.blackjack_join_table(text,text), karden_private.bj_join_table(text,text) from public, anon;
grant execute on function public.blackjack_join_table(text,text), karden_private.bj_join_table(text,text) to authenticated;

revoke all on function public.karden_game3_join(text,text), public.karden_game5_join(text,text) from public, anon;
grant execute on function public.karden_game3_join(text,text), public.karden_game5_join(text,text) to authenticated;

revoke all on function karden_private.tp_join(text,text,text), public.teen_patti_join(text,text,text) from public, anon;
grant execute on function karden_private.tp_join(text,text,text), public.teen_patti_join(text,text,text) to authenticated;

revoke all on function public.uno_join_room(text,text) from public, anon;
grant execute on function public.uno_join_room(text,text) to authenticated;

-- Expose the configured UNO capacity so the host invite control hides when full.
create or replace function public.uno_snapshot(p_code text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  r public.uno_rooms;
  st jsonb;
  me uuid;
  myhand jsonb;
  top jsonb;
  ps jsonb;
begin
  select * into r from public.uno_rooms where code=upper(trim(p_code));
  if not found then raise exception 'Room not found'; end if;

  select id into me from public.uno_players where room_id=r.id and user_id=auth.uid();
  if me is null then raise exception 'Not a room member'; end if;

  select state into st from karden_private.uno_state where room_id=r.id;
  select coalesce(x->'hand','[]'::jsonb) into myhand
  from jsonb_array_elements(coalesce(st->'players','[]'::jsonb)) x
  where x->>'id'=me::text;

  select jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.display_name,'seat',p.seat,'score',p.score,
    'isHost',p.user_id=r.host_id,'cardCount',coalesce(jsonb_array_length(x->'hand'),0)
  ))
  into ps
  from public.uno_players p
  left join lateral (
    select value x from jsonb_array_elements(coalesce(st->'players','[]'::jsonb))
    where value->>'id'=p.id::text
  ) q on true
  where p.room_id=r.id;

  top:=st->'discardPile'->(jsonb_array_length(coalesce(st->'discardPile','[]'::jsonb))-1);

  return jsonb_build_object(
    'roomId',r.id,'code',r.code,'status',r.status,'target',r.target,'maxPlayers',r.max_players,
    'players',coalesce(ps,'[]'::jsonb),'hand',coalesce(myhand,'[]'::jsonb),'top',top,
    'drawCount',jsonb_array_length(coalesce(st->'drawPile','[]'::jsonb)),
    'currentPlayerId',r.current_player_id,'meId',me,'direction',coalesce((st->>'direction')::int,1),
    'activeColor',st->>'activeColor','unoPending',st->>'unoPending','winnerId',st->>'winnerId',
    'roundEndedAt',st->>'roundEndedAt','lastAction',st->>'lastAction',
    'pendingChallenge',coalesce((st->>'pendingChallenge')::boolean,false),'challengeBy',st->>'challengeBy'
  );
end;
$$;

revoke all on function public.uno_snapshot(text) from public, anon;
grant execute on function public.uno_snapshot(text) to authenticated;
