create table if not exists public.karden_wordle_games (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 game_date date not null,
 display_name text not null default 'Player',
 answer text not null check (answer ~ '^[A-Z]{5}$'),
 guesses text[] not null default '{}',
 solved boolean not null default false,
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 constraint karden_wordle_games_guess_count check(cardinality(guesses)<=6)
);
create index if not exists karden_wordle_games_user_active_idx on public.karden_wordle_games(user_id,created_at desc) where solved=false and cardinality(guesses)<6;
create index if not exists karden_wordle_games_daily_rank_idx on public.karden_wordle_games(game_date,user_id,solved);
alter table public.karden_wordle_games enable row level security;
revoke all on public.karden_wordle_games from anon,authenticated;

insert into public.karden_wordle_games(user_id,game_date,display_name,answer,guesses,solved,completed_at,created_at)
select user_id,puzzle_date,display_name,karden_private.wordle_answer(puzzle_date),guesses,solved,completed_at,created_at
from public.karden_wordle_daily
on conflict do nothing;

create or replace function karden_private.karden_wordle_snapshot()
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 uid uuid:=auth.uid();
 d date:=(now() at time zone 'Asia/Kolkata')::date;
 r public.karden_wordle_games;
 nm text;
begin
 if uid is null then raise exception 'Guest session required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 select * into r from public.karden_wordle_games
 where user_id=uid and not solved and cardinality(guesses)<6
 order by created_at desc limit 1 for update;
 if r.id is null then
  select coalesce(nullif(trim(display_name),''),'Player') into nm
  from public.karden_profiles where user_id=uid;
  insert into public.karden_wordle_games(user_id,game_date,display_name,answer)
  values(uid,d,coalesce(nm,'Player'),(
   select w from unnest(array[
    'APPLE','BRAVE','CLOUD','DREAM','EARTH','FLAME','GRACE','HEART','JUICE','KNIFE',
    'LIGHT','MAGIC','NIGHT','OCEAN','PEACE','QUEEN','RIVER','SMILE','TIGER','WATER',
    'WORLD','YOUNG','BREAD','CHAIR','DANCE','FAITH','GREEN','HOUSE','LEMON','MUSIC',
    'PLANT','QUIET','SHARP','STONE','TRAIN','VOICE','WATCH','BROWN','CROWN','FIELD',
    'GHOST','HAPPY','LASER','MONEY','NORTH','PRIDE','SHEEP','THINK','UNITY','WRITE'
   ]::text[]) w order by random() limit 1
  )) returning * into r;
 end if;
 return jsonb_build_object(
  'game_id',r.id,'date',r.game_date,'guesses',to_jsonb(r.guesses),
  'feedback',coalesce((select jsonb_agg(karden_private.wordle_feedback(g,r.answer) order by n)
    from unnest(r.guesses) with ordinality x(g,n)),'[]'::jsonb),
  'solved',r.solved,'finished',r.solved or cardinality(r.guesses)>=6,
  'answer',case when r.solved or cardinality(r.guesses)>=6 then r.answer else null end
 );
end $function$;
revoke all on function karden_private.karden_wordle_snapshot() from public,anon,authenticated;
grant execute on function karden_private.karden_wordle_snapshot() to authenticated;
create or replace function public.karden_wordle_snapshot()
returns jsonb language sql security invoker set search_path=''
as $function$ select karden_private.karden_wordle_snapshot(); $function$;
revoke all on function public.karden_wordle_snapshot() from public,anon;
grant execute on function public.karden_wordle_snapshot() to authenticated;

create or replace function karden_private.karden_wordle_guess(p_guess text,p_game_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 uid uuid:=auth.uid();
 r public.karden_wordle_games;
begin
 if uid is null then raise exception 'Guest session required'; end if;
 if p_guess !~ '^[A-Z]{5}$' or not (p_guess=any(array[
  'APPLE','BRAVE','CLOUD','DREAM','EARTH','FLAME','GRACE','HEART','JUICE','KNIFE',
  'LIGHT','MAGIC','NIGHT','OCEAN','PEACE','QUEEN','RIVER','SMILE','TIGER','WATER',
  'WORLD','YOUNG','BREAD','CHAIR','DANCE','FAITH','GREEN','HOUSE','LEMON','MUSIC',
  'PLANT','QUIET','SHARP','STONE','TRAIN','VOICE','WATCH','BROWN','CROWN','FIELD',
  'GHOST','HAPPY','LASER','MONEY','NORTH','PRIDE','SHEEP','THINK','UNITY','WRITE'
 ]::text[])) then raise exception 'Enter a valid five-letter word'; end if;
 select * into r from public.karden_wordle_games
 where id=p_game_id and user_id=uid for update;
 if r.id is null then raise exception 'Game not found'; end if;
 if r.solved or cardinality(r.guesses)>=6 then raise exception 'This game is complete. Start another game.'; end if;
 if p_guess=any(r.guesses) then raise exception 'You already tried that word'; end if;
 update public.karden_wordle_games
 set guesses=array_append(guesses,p_guess),
     solved=(p_guess=r.answer),
     completed_at=case when p_guess=r.answer or cardinality(guesses)+1>=6 then now() else null end
 where id=p_game_id returning * into r;
 return jsonb_build_object(
  'game_id',r.id,'date',r.game_date,'guesses',to_jsonb(r.guesses),
  'feedback',(select jsonb_agg(karden_private.wordle_feedback(g,r.answer) order by n)
    from unnest(r.guesses) with ordinality x(g,n)),
  'solved',r.solved,'finished',r.solved or cardinality(r.guesses)>=6,
  'answer',case when r.solved or cardinality(r.guesses)>=6 then r.answer else null end
 );
end $function$;
revoke all on function karden_private.karden_wordle_guess(text,uuid) from public,anon,authenticated;
grant execute on function karden_private.karden_wordle_guess(text,uuid) to authenticated;
create or replace function public.karden_wordle_guess(p_guess text,p_game_id uuid)
returns jsonb language sql security invoker set search_path=''
as $function$ select karden_private.karden_wordle_guess(p_guess,p_game_id); $function$;
revoke all on function public.karden_wordle_guess(text,uuid) from public,anon;
grant execute on function public.karden_wordle_guess(text,uuid) to authenticated;

create or replace function karden_private.karden_wordle_leaderboard(p_period text default 'all')
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; res jsonb;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if p_period='today' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.wins desc,q.avg_attempts asc nulls last,q.games desc),'[]'::jsonb) into res
  from (
   select user_id,max(display_name) display_name,count(*) games,
    count(*) filter(where solved) wins,
    coalesce(bool_or(solved),false) solved,
    coalesce(min(cardinality(guesses)) filter(where solved),min(cardinality(guesses))) attempts,
    round(avg(cardinality(guesses)) filter(where solved),2) avg_attempts,
    min(completed_at) filter(where solved) completed_at
   from public.karden_wordle_games where game_date=d group by user_id
   order by count(*) filter(where solved) desc,
    avg(cardinality(guesses)) filter(where solved) asc nulls last,count(*) desc limit 100
  ) q;
 elsif p_period='all' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.wins desc,q.avg_attempts asc nulls last,q.games desc),'[]'::jsonb) into res
  from (
   select user_id,max(display_name) display_name,count(*) games,
    count(*) filter(where solved) wins,
    coalesce(bool_or(solved),false) solved,
    coalesce(min(cardinality(guesses)) filter(where solved),min(cardinality(guesses))) attempts,
    round(avg(cardinality(guesses)) filter(where solved),2) avg_attempts,
    min(completed_at) filter(where solved) completed_at
   from public.karden_wordle_games group by user_id
   order by count(*) filter(where solved) desc,
    avg(cardinality(guesses)) filter(where solved) asc nulls last,count(*) desc limit 100
  ) q;
 else raise exception 'Invalid leaderboard period'; end if;
 return res;
end $function$;
revoke all on function karden_private.karden_wordle_leaderboard(text) from public,anon,authenticated;
grant execute on function karden_private.karden_wordle_leaderboard(text) to authenticated;
create or replace function public.karden_wordle_leaderboard(p_period text default 'all')
returns jsonb language sql security invoker set search_path=''
as $function$ select karden_private.karden_wordle_leaderboard(p_period); $function$;
revoke all on function public.karden_wordle_leaderboard(text) from public,anon;
grant execute on function public.karden_wordle_leaderboard(text) to authenticated;
