-- KARDEN Mini Game 03: secure two-player Tic Tac Toe rooms.
create table public.karden_game3_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null,
  player1_name text not null check (char_length(player1_name) between 1 and 24),
  player2_id uuid,
  player2_name text,
  board text[] not null default array[null,null,null,null,null,null,null,null,null]::text[],
  turn_mark text not null default 'X' check (turn_mark in ('X','O')),
  status text not null default 'waiting' check (status in ('waiting','playing','finished')),
  winner text check (winner in ('X','O','draw')),
  rematch_votes uuid[] not null default '{}'::uuid[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint karden_game3_player2_pair check ((player2_id is null) = (player2_name is null)),
  constraint karden_game3_distinct_players check (player2_id is null or player2_id <> host_id),
  constraint karden_game3_board_size check (cardinality(board)=9)
);
create index karden_game3_rooms_code_idx on public.karden_game3_rooms(code);
alter table public.karden_game3_rooms enable row level security;
revoke all on public.karden_game3_rooms from anon, authenticated;
grant select on public.karden_game3_rooms to authenticated;
create policy "game3 participants can read their match"
on public.karden_game3_rooms for select to authenticated
using (host_id=(select auth.uid()) or player2_id=(select auth.uid()));
alter publication supabase_realtime add table public.karden_game3_rooms;

create or replace function karden_private.game3_snapshot(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_game public.karden_game3_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select * into v_game from public.karden_game3_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Match not found'; end if;
 if auth.uid() <> v_game.host_id and auth.uid() is distinct from v_game.player2_id then raise exception 'You are not a player in this match'; end if;
 return jsonb_build_object('id',v_game.id,'code',v_game.code,'hostId',v_game.host_id,
 'player1Name',v_game.player1_name,'player2Id',v_game.player2_id,'player2Name',v_game.player2_name,
 'board',v_game.board,'turnMark',v_game.turn_mark,'status',v_game.status,'winner',v_game.winner,
 'rematchVotes',v_game.rematch_votes,'myId',auth.uid());
end $$;

create or replace function karden_private.game3_create(p_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_code text; v_game public.karden_game3_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if char_length(trim(p_name)) not between 1 and 24 then raise exception 'Display name must be 1–24 characters'; end if;
 loop
  v_code:=upper(substr(encode(extensions.gen_random_bytes(4),'hex'),1,6));
  exit when not exists(select 1 from public.karden_game3_rooms where code=v_code);
 end loop;
 insert into public.karden_game3_rooms(code,host_id,player1_name)
 values(v_code,auth.uid(),trim(p_name)) returning * into v_game;
 return jsonb_build_object('code',v_game.code,'id',v_game.id);
end $$;

create or replace function karden_private.game3_join(p_code text,p_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_game public.karden_game3_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if char_length(trim(p_name)) not between 1 and 24 then raise exception 'Display name must be 1–24 characters'; end if;
 select * into v_game from public.karden_game3_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Match code not found'; end if;
 if v_game.host_id=auth.uid() then return jsonb_build_object('code',v_game.code); end if;
 if v_game.player2_id is not null and v_game.player2_id<>auth.uid() then raise exception 'This match already has two players'; end if;
 if v_game.status<>'waiting' and v_game.player2_id is null then raise exception 'This match is no longer available'; end if;
 update public.karden_game3_rooms set player2_id=auth.uid(),player2_name=trim(p_name),status='playing',updated_at=now()
 where id=v_game.id;
 return jsonb_build_object('code',v_game.code);
end $$;

create or replace function karden_private.game3_move(p_code text,p_cell integer)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_game public.karden_game3_rooms; v_mark text; v_board text[]; v_winner text;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if p_cell not between 0 and 8 then raise exception 'Invalid square'; end if;
 select * into v_game from public.karden_game3_rooms where code=upper(trim(p_code)) for update;
 if not found or v_game.status<>'playing' then raise exception 'Match is not in progress'; end if;
 if auth.uid()=v_game.host_id then v_mark:='X';
 elsif auth.uid()=v_game.player2_id then v_mark:='O';
 else raise exception 'You are not a player in this match'; end if;
 if v_mark<>v_game.turn_mark then raise exception 'Wait for your turn'; end if;
 v_board:=v_game.board;
 if v_board[p_cell+1] is not null then raise exception 'That square is already taken'; end if;
 v_board[p_cell+1]:=v_mark;
 if (v_board[1]=v_mark and v_board[2]=v_mark and v_board[3]=v_mark)
 or (v_board[4]=v_mark and v_board[5]=v_mark and v_board[6]=v_mark)
 or (v_board[7]=v_mark and v_board[8]=v_mark and v_board[9]=v_mark)
 or (v_board[1]=v_mark and v_board[4]=v_mark and v_board[7]=v_mark)
 or (v_board[2]=v_mark and v_board[5]=v_mark and v_board[8]=v_mark)
 or (v_board[3]=v_mark and v_board[6]=v_mark and v_board[9]=v_mark)
 or (v_board[1]=v_mark and v_board[5]=v_mark and v_board[9]=v_mark)
 or (v_board[3]=v_mark and v_board[5]=v_mark and v_board[7]=v_mark) then
  v_winner:=v_mark;
 elsif array_position(v_board,null) is null then v_winner:='draw';
 end if;
 update public.karden_game3_rooms set board=v_board,
 turn_mark=case when v_mark='X' then 'O' else 'X' end,
 status=case when v_winner is null then 'playing' else 'finished' end,
 winner=v_winner,rematch_votes='{}'::uuid[],updated_at=now()
 where id=v_game.id;
 return jsonb_build_object('ok',true,'winner',v_winner);
end $$;

create or replace function karden_private.game3_rematch(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_game public.karden_game3_rooms; v_votes uuid[];
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select * into v_game from public.karden_game3_rooms where code=upper(trim(p_code)) for update;
 if not found or v_game.status<>'finished' then raise exception 'The match has not finished'; end if;
 if auth.uid() <> v_game.host_id and auth.uid() is distinct from v_game.player2_id then raise exception 'You are not a player in this match'; end if;
 v_votes:=case when auth.uid()=any(v_game.rematch_votes) then v_game.rematch_votes else array_append(v_game.rematch_votes,auth.uid()) end;
 if cardinality(v_votes)>=2 then
  update public.karden_game3_rooms set board=array[null,null,null,null,null,null,null,null,null]::text[],
   turn_mark=case when turn_mark='X' then 'O' else 'X' end,status='playing',winner=null,
   rematch_votes='{}'::uuid[],updated_at=now() where id=v_game.id;
  return jsonb_build_object('started',true);
 end if;
 update public.karden_game3_rooms set rematch_votes=v_votes,updated_at=now() where id=v_game.id;
 return jsonb_build_object('started',false);
end $$;

create or replace function public.karden_game3_snapshot(p_code text)
returns jsonb language sql security invoker set search_path=''
as $$ select karden_private.game3_snapshot(p_code) $$;
create or replace function public.karden_game3_create(p_name text)
returns jsonb language sql security invoker set search_path=''
as $$ select karden_private.game3_create(p_name) $$;
create or replace function public.karden_game3_join(p_code text,p_name text)
returns jsonb language sql security invoker set search_path=''
as $$ select karden_private.game3_join(p_code,p_name) $$;
create or replace function public.karden_game3_move(p_code text,p_cell integer)
returns jsonb language sql security invoker set search_path=''
as $$ select karden_private.game3_move(p_code,p_cell) $$;
create or replace function public.karden_game3_rematch(p_code text)
returns jsonb language sql security invoker set search_path=''
as $$ select karden_private.game3_rematch(p_code) $$;

revoke all on function karden_private.game3_snapshot(text),karden_private.game3_create(text),
 karden_private.game3_join(text,text),karden_private.game3_move(text,integer),karden_private.game3_rematch(text) from public,anon;
grant usage on schema karden_private to authenticated;
grant execute on function karden_private.game3_snapshot(text),karden_private.game3_create(text),
 karden_private.game3_join(text,text),karden_private.game3_move(text,integer),karden_private.game3_rematch(text) to authenticated;
grant execute on function public.karden_game3_snapshot(text),public.karden_game3_create(text),
 public.karden_game3_join(text,text),public.karden_game3_move(text,integer),public.karden_game3_rematch(text) to authenticated;
