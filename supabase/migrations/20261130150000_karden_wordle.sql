create table if not exists public.karden_wordle_daily (
 user_id uuid not null references auth.users(id) on delete cascade,
 puzzle_date date not null,
 display_name text not null default 'Player',
 guesses text[] not null default '{}',
 solved boolean not null default false,
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 primary key(user_id,puzzle_date),
 constraint karden_wordle_guess_count check(cardinality(guesses)<=6)
);
create index if not exists karden_wordle_daily_rank_idx on public.karden_wordle_daily(puzzle_date,solved,completed_at);
alter table public.karden_wordle_daily enable row level security;
revoke all on public.karden_wordle_daily from anon,authenticated;

create or replace function karden_private.wordle_answer(p_date date)
returns text language sql immutable security definer set search_path=''
as $$
 select (array[
 'APPLE','BRAVE','CLOUD','DREAM','EARTH','FLAME','GRACE','HEART','JUICE','KNIFE',
 'LIGHT','MAGIC','NIGHT','OCEAN','PEACE','QUEEN','RIVER','SMILE','TIGER','WATER',
 'WORLD','YOUNG','BREAD','CHAIR','DANCE','FAITH','GREEN','HOUSE','LEMON','MUSIC',
 'PLANT','QUIET','SHARP','STONE','TRAIN','VOICE','WATCH','BROWN','CROWN','FIELD',
 'GHOST','HAPPY','LASER','MONEY','NORTH','PRIDE','SHEEP','THINK','UNITY','WRITE'
 ])[((p_date-date '2026-01-01')%50)+1];
$$;
revoke all on function karden_private.wordle_answer(date) from public,anon,authenticated;

create or replace function karden_private.wordle_feedback(g text,a text)
returns text language plpgsql immutable security definer set search_path=''
as $$
declare outp text:=''; left_chars text[]:=array_fill('',array[5]); i int; j int;
begin
 for i in 1..5 loop
  if substr(g,i,1)=substr(a,i,1) then left_chars[i]:='G'; else left_chars[i]:=''; end if;
 end loop;
 for i in 1..5 loop
  if left_chars[i]='G' then continue; end if;
  for j in 1..5 loop
   if substr(a,j,1)=substr(g,i,1) and (left_chars[j]='' or j=i) then
    left_chars[i]:='Y'; left_chars[j]:=case when j=i then 'Y' else 'U' end; exit;
   end if;
  end loop;
  if left_chars[i]='' then left_chars[i]:='B'; end if;
 end loop;
 for i in 1..5 loop outp:=outp||case when left_chars[i]='U' then 'B' else left_chars[i] end; end loop;
 return outp;
end $$;
revoke all on function karden_private.wordle_feedback(text,text) from public,anon,authenticated;

create or replace function karden_private.karden_wordle_snapshot()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; r public.karden_wordle_daily; a text;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select * into r from public.karden_wordle_daily where user_id=auth.uid() and puzzle_date=d;
 a:=karden_private.wordle_answer(d);
 return jsonb_build_object('date',d,'guesses',coalesce(to_jsonb(r.guesses),'[]'::jsonb),
 'feedback',case when r.user_id is null then '[]'::jsonb else coalesce((select jsonb_agg(karden_private.wordle_feedback(g,a) order by n) from unnest(r.guesses) with ordinality x(g,n)),'[]'::jsonb) end,
 'solved',coalesce(r.solved,false),'finished',coalesce(r.solved,false) or coalesce(cardinality(r.guesses),0)>=6,
 'answer',case when coalesce(r.solved,false) or coalesce(cardinality(r.guesses),0)>=6 then a else null end);
end $$;
revoke all on function karden_private.karden_wordle_snapshot() from public,anon;
grant execute on function karden_private.karden_wordle_snapshot() to authenticated;
create or replace function public.karden_wordle_snapshot() returns jsonb language sql set search_path='' as $$ select karden_private.karden_wordle_snapshot(); $$;
revoke all on function public.karden_wordle_snapshot() from public,anon;
grant execute on function public.karden_wordle_snapshot() to authenticated;

create or replace function karden_private.karden_wordle_guess(p_guess text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; a text; r public.karden_wordle_daily; nm text;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if p_guess !~ '^[A-Z]{5}$' then raise exception 'Enter a valid five-letter word'; end if;
 a:=karden_private.wordle_answer(d);
 select display_name into nm from public.karden_profiles where user_id=auth.uid();
 insert into public.karden_wordle_daily(user_id,puzzle_date,display_name) values(auth.uid(),d,coalesce(nullif(trim(nm),''),'Player')) on conflict do nothing;
 select * into r from public.karden_wordle_daily where user_id=auth.uid() and puzzle_date=d for update;
 if r.solved or cardinality(r.guesses)>=6 then raise exception 'Today’s puzzle is complete'; end if;
 if p_guess=any(r.guesses) then raise exception 'You already tried that word'; end if;
 update public.karden_wordle_daily set guesses=array_append(guesses,p_guess),solved=(p_guess=a),
 completed_at=case when p_guess=a or cardinality(guesses)+1>=6 then now() else null end
 where user_id=auth.uid() and puzzle_date=d returning * into r;
 return jsonb_build_object('date',d,'guesses',to_jsonb(r.guesses),
 'feedback',(select jsonb_agg(karden_private.wordle_feedback(g,a) order by n) from unnest(r.guesses) with ordinality x(g,n)),
 'solved',r.solved,'finished',r.solved or cardinality(r.guesses)>=6,
 'answer',case when r.solved or cardinality(r.guesses)>=6 then a else null end);
end $$;
revoke all on function karden_private.karden_wordle_guess(text) from public,anon;
grant execute on function karden_private.karden_wordle_guess(text) to authenticated;
create or replace function public.karden_wordle_guess(p_guess text) returns jsonb language sql set search_path='' as $$ select karden_private.karden_wordle_guess(p_guess); $$;
revoke all on function public.karden_wordle_guess(text) from public,anon;
grant execute on function public.karden_wordle_guess(text) to authenticated;

create or replace function karden_private.karden_wordle_leaderboard(p_period text default 'all')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; res jsonb;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if p_period='today' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.solved desc,q.attempts asc,q.completed_at asc),'[]'::jsonb) into res
  from (select user_id,display_name,solved,cardinality(guesses) attempts,completed_at from public.karden_wordle_daily where puzzle_date=d order by solved desc,cardinality(guesses),completed_at limit 100) q;
 elsif p_period='all' then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.wins desc,q.avg_attempts asc),'[]'::jsonb) into res
  from (select user_id,max(display_name) display_name,count(*) games,count(*) filter(where solved) wins,round(avg(cardinality(guesses)) filter(where solved),2) avg_attempts from public.karden_wordle_daily group by user_id order by count(*) filter(where solved) desc,avg(cardinality(guesses)) filter(where solved) asc limit 100) q;
 else raise exception 'Invalid leaderboard period'; end if;
 return res;
end $$;
revoke all on function karden_private.karden_wordle_leaderboard(text) from public,anon;
grant execute on function karden_private.karden_wordle_leaderboard(text) to authenticated;
create or replace function public.karden_wordle_leaderboard(p_period text default 'all') returns jsonb language sql set search_path='' as $$ select karden_private.karden_wordle_leaderboard(p_period); $$;
revoke all on function public.karden_wordle_leaderboard(text) from public,anon;
grant execute on function public.karden_wordle_leaderboard(text) to authenticated;
