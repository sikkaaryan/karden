-- KARDEN Mini Game 5: private two-player Rock Paper Scissors
create table if not exists public.karden_game5_rooms (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 host_id uuid not null references auth.users(id) on delete cascade,
 player2_id uuid references auth.users(id) on delete set null,
 player1_name text not null,
 player2_name text,
 status text not null default 'waiting' check(status in ('waiting','playing','finished')),
 round_number integer not null default 1 check(round_number between 1 and 5),
 player1_score integer not null default 0 check(player1_score between 0 and 3),
 player2_score integer not null default 0 check(player2_score between 0 and 3),
 player1_choice text check(player1_choice in ('rock','paper','scissors')),
 player2_choice text check(player2_choice in ('rock','paper','scissors')),
 player1_reveal text check(player1_reveal in ('rock','paper','scissors')),
 player2_reveal text check(player2_reveal in ('rock','paper','scissors')),
 round_deadline timestamptz,
 round_winner uuid references auth.users(id) on delete set null,
 round_result text,
 winner_id uuid references auth.users(id) on delete set null,
 rematch_votes uuid[] not null default '{}',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists karden_game5_code_idx on public.karden_game5_rooms(code);
alter table public.karden_game5_rooms enable row level security;
revoke all on public.karden_game5_rooms from anon, authenticated;

create or replace function karden_private.game5_code()
returns text language plpgsql volatile security definer set search_path=''
as $$
declare c text;
begin
 loop
  c:=upper(substr(encode(gen_random_bytes(5),'hex'),1,6));
  exit when not exists(select 1 from public.karden_game5_rooms where code=c);
 end loop;
 return c;
end $$;
revoke all on function karden_private.game5_code() from public,anon,authenticated;

create or replace function karden_private.game5_resolve(p_room_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare r public.karden_game5_rooms; v_winner uuid; v_result text;
begin
 select * into r from public.karden_game5_rooms where id=p_room_id for update;
 if not found or r.status<>'playing' then return; end if;
 if r.player1_choice is null and r.player2_choice is null then
  if r.round_deadline is not null and now()>=r.round_deadline then
   update public.karden_game5_rooms set round_number=round_number+1,
    player1_choice=null,player2_choice=null,round_deadline=now()+interval '15 seconds',
    round_result='Both players timed out · replay',updated_at=now()
   where id=r.id and round_number<5;
   if r.round_number>=5 then
    update public.karden_game5_rooms set status='finished',winner_id=null,round_result='Match ended in a draw',updated_at=now() where id=r.id;
   end if;
  end if;
  return;
 end if;
 if r.round_deadline is not null and now()>=r.round_deadline and (r.player1_choice is null or r.player2_choice is null) then
  if r.player1_choice is null and r.player2_choice is not null then v_winner:=r.player2_id; v_result:='Player 1 timed out'; 
  elsif r.player2_choice is null and r.player1_choice is not null then v_winner:=r.host_id; v_result:='Player 2 timed out';
  else v_winner:=null; v_result:='Both players timed out · replay'; end if;
 elsif r.player1_choice is not null and r.player2_choice is not null then
  if r.player1_choice=r.player2_choice then v_winner:=null; v_result:='Draw';
  elsif (r.player1_choice='rock' and r.player2_choice='scissors') or (r.player1_choice='paper' and r.player2_choice='rock') or (r.player1_choice='scissors' and r.player2_choice='paper') then v_winner:=r.host_id; v_result:='Player 1 wins round';
  else v_winner:=r.player2_id; v_result:='Player 2 wins round'; end if;
 else return;
 end if;
 update public.karden_game5_rooms set
  player1_score=player1_score+case when v_winner=host_id then 1 else 0 end,
  player2_score=player2_score+case when v_winner=player2_id then 1 else 0 end,
  round_winner=v_winner,round_result=v_result,player1_reveal=r.player1_choice,player2_reveal=r.player2_choice,
  status=case when player1_score+case when v_winner=host_id then 1 else 0 end>=3
    or player2_score+case when v_winner=player2_id then 1 else 0 end>=3 or round_number>=5 then 'finished' else 'playing' end,
  winner_id=case when player1_score+case when v_winner=host_id then 1 else 0 end>=3 then host_id
    when player2_score+case when v_winner=player2_id then 1 else 0 end>=3 then player2_id else null end,
  round_deadline=case when player1_score+case when v_winner=host_id then 1 else 0 end>=3
    or player2_score+case when v_winner=player2_id then 1 else 0 end>=3 or round_number>=5 then null else now()+interval '15 seconds' end,
  round_number=case when player1_score+case when v_winner=host_id then 1 else 0 end>=3
    or player2_score+case when v_winner=player2_id then 1 else 0 end>=3 or round_number>=5 then round_number else round_number+1 end,
  player1_choice=null,player2_choice=null,updated_at=now()
 where id=r.id;
end $$;
revoke all on function karden_private.game5_resolve(uuid) from public,anon,authenticated;

create or replace function karden_private.game5_snapshot(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r public.karden_game5_rooms; me uuid:=auth.uid(); mine text; other text;
begin
 if me is null then raise exception 'Guest session required'; end if;
 select * into r from public.karden_game5_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Match not found'; end if;
 if me<>r.host_id and me is distinct from r.player2_id then raise exception 'You are not in this match'; end if;
 perform karden_private.game5_resolve(r.id);
 select * into r from public.karden_game5_rooms where id=r.id;
 if r.status='playing' and r.round_result is not null and r.updated_at<now()-interval '2 seconds' then
  update public.karden_game5_rooms set round_result=null,player1_reveal=null,player2_reveal=null,updated_at=now() where id=r.id returning * into r;
 end if;
 mine:=case when me=r.host_id then r.player1_choice else r.player2_choice end;
 other:=case when me=r.host_id then r.player2_choice else r.player1_choice end;
 return jsonb_build_object('id',r.id,'code',r.code,'hostId',r.host_id,'player1Name',r.player1_name,
  'player2Id',r.player2_id,'player2Name',r.player2_name,'status',r.status,'roundNumber',r.round_number,
  'player1Score',r.player1_score,'player2Score',r.player2_score,
  'myChoice',mine,'opponentLocked',other is not null,
  'opponentChoice',case when r.round_result is not null then case when me=r.host_id then r.player2_reveal else r.player1_reveal end else null end,
  'player1Choice',case when r.round_result is not null then r.player1_reveal else null end,
  'player2Choice',case when r.round_result is not null then r.player2_reveal else null end,
  'roundDeadline',r.round_deadline,'roundWinner',r.round_winner,'roundResult',r.round_result,
  'winnerId',r.winner_id,'rematchVotes',to_jsonb(r.rematch_votes),'myId',me);
end $$;

create or replace function karden_private.game5_create(p_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare c text; r public.karden_game5_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if length(trim(coalesce(p_name,'')))<1 then raise exception 'Enter your display name'; end if;
 c:=karden_private.game5_code();
 insert into public.karden_game5_rooms(code,host_id,player1_name) values(c,auth.uid(),left(trim(p_name),24)) returning * into r;
 return jsonb_build_object('code',r.code);
end $$;

create or replace function karden_private.game5_join(p_code text,p_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r public.karden_game5_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if length(trim(coalesce(p_name,'')))<1 then raise exception 'Enter your display name'; end if;
 select * into r from public.karden_game5_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Room code not found'; end if;
 if r.host_id=auth.uid() then return jsonb_build_object('code',r.code); end if;
 if r.player2_id is not null and r.player2_id<>auth.uid() then raise exception 'This room already has two players'; end if;
 if r.status<>'waiting' and r.player2_id is distinct from auth.uid() then raise exception 'This match has already started'; end if;
 update public.karden_game5_rooms set player2_id=auth.uid(),player2_name=left(trim(p_name),24),
  status='playing',round_deadline=now()+interval '15 seconds',round_number=1,
  player1_score=0,player2_score=0,updated_at=now()
 where id=r.id and player2_id is null;
 return jsonb_build_object('code',r.code);
end $$;

create or replace function karden_private.game5_pick(p_code text,p_choice text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r public.karden_game5_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if p_choice not in ('rock','paper','scissors') then raise exception 'Choose rock, paper or scissors'; end if;
 select * into r from public.karden_game5_rooms where code=upper(trim(p_code)) for update;
 if not found or r.status<>'playing' then raise exception 'This match is not accepting moves'; end if;
 if now()>=r.round_deadline then perform karden_private.game5_resolve(r.id); raise exception 'Selection time expired'; end if;
 if auth.uid()=r.host_id then
  if r.player1_choice is not null then raise exception 'Your selection is already locked'; end if;
  update public.karden_game5_rooms set player1_choice=p_choice,round_result=null,player1_reveal=null,player2_reveal=null,updated_at=now() where id=r.id;
 elsif auth.uid()=r.player2_id then
  if r.player2_choice is not null then raise exception 'Your selection is already locked'; end if;
  update public.karden_game5_rooms set player2_choice=p_choice,round_result=null,player1_reveal=null,player2_reveal=null,updated_at=now() where id=r.id;
 else raise exception 'You are not a player in this match'; end if;
 select * into r from public.karden_game5_rooms where id=r.id;
 if r.player1_choice is not null and r.player2_choice is not null then perform karden_private.game5_resolve(r.id); end if;
 return jsonb_build_object('ok',true);
end $$;

create or replace function karden_private.game5_rematch(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r public.karden_game5_rooms; v uuid[];
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select * into r from public.karden_game5_rooms where code=upper(trim(p_code)) for update;
 if not found or r.status<>'finished' then raise exception 'The match has not finished'; end if;
 if auth.uid()<>r.host_id and auth.uid() is distinct from r.player2_id then raise exception 'You are not a player in this match'; end if;
 v:=case when auth.uid()=any(r.rematch_votes) then r.rematch_votes else array_append(r.rematch_votes,auth.uid()) end;
 if cardinality(v)>=2 then
  update public.karden_game5_rooms set status='playing',round_number=1,player1_score=0,player2_score=0,
   player1_choice=null,player2_choice=null,round_deadline=now()+interval '15 seconds',
   round_winner=null,round_result=null,winner_id=null,rematch_votes='{}'::uuid[],updated_at=now() where id=r.id;
  return jsonb_build_object('started',true);
 end if;
 update public.karden_game5_rooms set rematch_votes=v,updated_at=now() where id=r.id;
 return jsonb_build_object('started',false);
end $$;

create or replace function public.karden_game5_snapshot(p_code text) returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_snapshot(p_code) $$;
create or replace function public.karden_game5_create(p_name text) returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_create(p_name) $$;
create or replace function public.karden_game5_join(p_code text,p_name text) returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_join(p_code,p_name) $$;
create or replace function public.karden_game5_pick(p_code text,p_choice text) returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_pick(p_code,p_choice) $$;
create or replace function public.karden_game5_rematch(p_code text) returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_rematch(p_code) $$;

revoke all on function karden_private.game5_snapshot(text),karden_private.game5_create(text),karden_private.game5_join(text,text),karden_private.game5_pick(text,text),karden_private.game5_rematch(text) from public,anon;
grant usage on schema karden_private to authenticated;
grant execute on function karden_private.game5_snapshot(text),karden_private.game5_create(text),karden_private.game5_join(text,text),karden_private.game5_pick(text,text),karden_private.game5_rematch(text) to authenticated;
grant execute on function public.karden_game5_snapshot(text),public.karden_game5_create(text),public.karden_game5_join(text,text),public.karden_game5_pick(text,text),public.karden_game5_rematch(text) to authenticated;
