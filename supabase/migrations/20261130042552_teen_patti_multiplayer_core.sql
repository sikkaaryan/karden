
create schema if not exists karden_private;

create table if not exists public.teen_patti_rooms(
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 host_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'waiting' check(status in ('waiting','playing','finished')),
 phase text not null default 'lobby' check(phase in ('lobby','betting','showdown','settled')),
 variation text not null default 'classic',
 variation_config jsonb not null default '{}'::jsonb,
 dealer_seat integer not null default 1,
 turn_seat integer,
 round_no integer not null default 0,
 boot bigint not null default 100,
 current_bet bigint not null default 100,
 pot bigint not null default 0,
 last_action_at timestamptz,
 winner_id uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.teen_patti_seats(
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.teen_patti_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 seat_no integer not null,
 display_name text not null,
 avatar text not null default 'ace',
 cards jsonb not null default '[]'::jsonb,
 assumed_card jsonb,
 is_seen boolean not null default false,
 is_folded boolean not null default false,
 is_connected boolean not null default true,
 bet_total bigint not null default 0,
 last_seen_at timestamptz not null default now(),
 joined_at timestamptz not null default now(),
 unique(room_id,user_id),
 unique(room_id,seat_no)
);
create index if not exists teen_patti_seats_room_idx on public.teen_patti_seats(room_id,seat_no);
alter table public.teen_patti_rooms enable row level security;
alter table public.teen_patti_seats enable row level security;
revoke all on public.teen_patti_rooms,public.teen_patti_seats from anon,authenticated;

create or replace function karden_private.tp_deck() returns jsonb
language plpgsql immutable set search_path='' as $$
declare d jsonb:='[]'::jsonb; r text; s text;
begin
 foreach r in array array['A','2','3','4','5','6','7','8','9','10','J','Q','K'] loop
  foreach s in array array['S','H','D','C'] loop
   d:=d||jsonb_build_array(jsonb_build_object('rank',r,'suit',s));
  end loop;
 end loop;
 return d;
end $$;

create or replace function karden_private.tp_shuffle(p_deck jsonb) returns jsonb
language plpgsql volatile set search_path='' as $$
declare a jsonb:=p_deck; i int; j int; tmp jsonb;
begin
 if jsonb_array_length(a)>1 then
  for i in reverse jsonb_array_length(a)-1..1 loop
   j:=floor(random()*(i+1))::int;
   tmp:=a->i; a:=jsonb_set(a,array[i::text],a->j); a:=jsonb_set(a,array[j::text],tmp);
  end loop;
 end if;
 return a;
end $$;

create or replace function karden_private.tp_rank(p text) returns int
language sql immutable set search_path='' as $$
 select case p when 'A' then 14 when 'K' then 13 when 'Q' then 12 when 'J' then 11 else p::int end
$$;

create or replace function karden_private.tp_hand_score(p_cards jsonb,p_variation text,p_cfg jsonb,p_assumed jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare c jsonb:=p_cards; wild text[]:=array[]::text[]; vals int[]; suits text[]; counts int[]; ranks int[]; i int; j int; r int; jok int:=0; uniq int; flush boolean:=true; trail boolean:=false; seq boolean:=false; pairn int:=0; cat int; tie int[]:=array[]::int[]; sorted int[];
begin
 if p_variation='assume' and p_assumed is not null then c:=c||jsonb_build_array(p_assumed); end if;
 if jsonb_array_length(c)<3 then return jsonb_build_object('category',0,'tie',jsonb_build_array(0)); end if;
 if p_variation='ak47' then wild:=array['A','K','4','7'];
 elsif p_variation='1942' then wild:=array['A','9','4','2'];
 elsif p_variation='display' then select coalesce(array_agg(x),'{}') into wild from jsonb_array_elements_text(coalesce(p_cfg->'joker_ranks','[]'::jsonb)) x;
 elsif p_variation='highest' then
   select array[(select rank from jsonb_array_elements(c) x order by karden_private.tp_rank(x->>'rank') desc limit 1)] into wild;
 elsif p_variation='lowest' then
   select array[(select rank from jsonb_array_elements(c) x order by karden_private.tp_rank(x->>'rank') asc limit 1)] into wild;
 end if;
 if p_variation='1942' then
   select coalesce(array_agg(distinct x->>'rank'),'{}')||array['A','9','4','2'] into wild from jsonb_array_elements(c) x where x->>'suit'='H';
 end if;
 for i in 0..jsonb_array_length(c)-1 loop
  if (c->i->>'rank')=any(wild) or ((p_variation='1942') and c->i->>'suit'='H') then jok:=jok+1;
  else vals:=array_append(vals,karden_private.tp_rank(c->i->>'rank')); suits:=array_append(suits,c->i->>'suit'); end if;
 end loop;
 if jok>=3 then return jsonb_build_object('category',6,'tie',jsonb_build_array(14,14,14)); end if;
 select count(distinct x) into uniq from unnest(vals) x;
 select count(distinct x) into uniq from unnest(suits) x;
 flush:=coalesce(uniq=1,false);
 -- test trail / pair / sequences by rank frequency, jokers fill missing ranks
 select count(*) into pairn from (select x,count(*) n from unnest(vals) x group by x having count(*)=2) q;
 if cardinality(vals)=0 then cat:=6;
 elsif cardinality(vals)+jok>=3 and exists(select 1 from (select x,count(*) n from unnest(vals) x group by x) q where q.n+jok>=3) then cat:=5;
 elsif cardinality(vals)+jok=3 and flush and cardinality(vals)>0 then cat:=4;
 else cat:=0;
 end if;
 -- A three of a kind outranks a straight flush; evaluate exact ranks.
 if cardinality(vals)>0 then
  select array_agg(x order by x desc) into sorted from unnest(vals) x;
  if cardinality(vals)=1 then tie:=array[sorted[1],sorted[1],sorted[1]];
  elsif cardinality(vals)=2 then tie:=array[sorted[1],sorted[2],sorted[2]];
  else tie:=sorted;
  end if;
 end if;
 if cardinality(vals)+jok=3 then
  for r in reverse 14..3 loop
   if (select count(*) from unnest(vals) x where x=r)+jok>=3 then return jsonb_build_object('category',5,'tie',jsonb_build_array(r,r,r)); end if;
  end loop;
  -- straight possibilities, ace-low included
  for r in reverse 14..3 loop
   if (select count(distinct x) from unnest(vals) x where x between r-2 and r)+jok>=3 then
    return jsonb_build_object('category',case when flush then 6 else 3 end,'tie',jsonb_build_array(r,r-1,r-2));
   end if;
  end loop;
  if 14=any(vals) and 2=any(vals) and (3=any(vals) or jok>0) then return jsonb_build_object('category',case when flush then 6 else 3 end,'tie',jsonb_build_array(3,2,1)); end if;
  if pairn=1 or jok>0 and cardinality(vals)=2 and vals[1]=vals[2] then
   select x into r from unnest(vals) x group by x order by count(*) desc,x desc limit 1;
   return jsonb_build_object('category',2,'tie',jsonb_build_array(r,coalesce((select max(x) from unnest(vals) x where x<>r),r),r));
  end if;
 end if;
 if flush then return jsonb_build_object('category',4,'tie',to_jsonb(coalesce(tie,array[0,0,0]))); end if;
 if pairn=1 then
  select x into r from unnest(vals) x group by x having count(*)=2 limit 1;
  return jsonb_build_object('category',2,'tie',jsonb_build_array(r,coalesce((select max(x) from unnest(vals) x where x<>r),0),0));
 end if;
 return jsonb_build_object('category',1,'tie',to_jsonb(coalesce(tie,array[0,0,0])));
end $$;

create or replace function karden_private.tp_create(p_name text,p_avatar text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rid uuid; code text; bal bigint;
begin
 if u is null then raise exception 'Sign in first'; end if;
 if length(trim(coalesce(p_name,'')))<2 then raise exception 'Enter a display name'; end if;
 insert into public.karden_chip_wallets(user_id) values(u) on conflict(user_id) do nothing;
 select balance into bal from public.karden_chip_wallets where user_id=u;
 loop code:=upper(substr(encode(gen_random_bytes(4),'hex'),1,6)); exit when not exists(select 1 from public.teen_patti_rooms where teen_patti_rooms.code=code); end loop;
 insert into public.teen_patti_rooms(code,host_id) values(code,u) returning id into rid;
 insert into public.teen_patti_seats(room_id,user_id,seat_no,display_name,avatar) values(rid,u,1,left(trim(p_name),24),coalesce(nullif(p_avatar,''),'ace'));
 return jsonb_build_object('code',code,'balance',bal);
end $$;

create or replace function karden_private.tp_join(p_code text,p_name text,p_avatar text default 'ace') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; n int; bal bigint;
begin
 if u is null then raise exception 'Sign in first'; end if;
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Table not found'; end if;
 if t.status<>'waiting' then raise exception 'This round has already started'; end if;
 if exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u) then return jsonb_build_object('code',t.code); end if;
 select count(*) into n from public.teen_patti_seats where room_id=t.id;
 if n>=6 then raise exception 'Table is full'; end if;
 insert into public.karden_chip_wallets(user_id) values(u) on conflict(user_id) do nothing;
 select balance into bal from public.karden_chip_wallets where user_id=u;
 insert into public.teen_patti_seats(room_id,user_id,seat_no,display_name,avatar) values(t.id,u,(select coalesce(max(seat_no),0)+1 from public.teen_patti_seats where room_id=t.id),left(trim(p_name),24),coalesce(nullif(p_avatar,''),'ace'));
 return jsonb_build_object('code',t.code,'balance',bal);
end $$;

create or replace function karden_private.tp_snapshot(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; me public.teen_patti_seats%rowtype; players jsonb; bal bigint;
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Table not found'; end if;
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u;
 if not found then raise exception 'You are not seated at this table'; end if;
 select balance into bal from public.karden_chip_wallets where user_id=u;
 select jsonb_agg(jsonb_build_object('user_id',s.user_id,'seat',s.seat_no,'name',s.display_name,'avatar',s.avatar,'cards',case when s.user_id=u or t.phase='settled' then s.cards else jsonb_build_array(jsonb_build_object('hidden',true),jsonb_build_object('hidden',true),jsonb_build_object('hidden',true)) end,'assumed_card',case when s.user_id=u or t.phase='settled' then s.assumed_card else null end,'seen',s.is_seen,'folded',s.is_folded,'connected',s.is_connected,'bet_total',s.bet_total) order by s.seat_no)
 into players from public.teen_patti_seats s where s.room_id=t.id;
 return jsonb_build_object('id',t.id,'code',t.code,'status',t.status,'phase',t.phase,'variation',t.variation,'variation_config',t.variation_config,'dealer_seat',t.dealer_seat,'turn_seat',t.turn_seat,'round',t.round_no,'boot',t.boot,'current_bet',t.current_bet,'pot',t.pot,'winner_id',t.winner_id,'players',coalesce(players,'[]'::jsonb),'balance',coalesce(bal,0),'my_seat',me.seat_no,'is_dealer',me.seat_no=t.dealer_seat,'last_action_at',t.last_action_at);
end $$;

create or replace function karden_private.tp_start(p_code text,p_variation text,p_display_count int default 1) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; ids uuid[]; seats int[]; n int; d jsonb; i int; j int; hand jsonb; cfg jsonb:='{}'::jsonb; ranks text[];
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Table not found'; end if;
 if t.status not in ('waiting','finished') or t.phase not in ('lobby','settled') then raise exception 'Round is already in progress'; end if;
 if not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u and seat_no=t.dealer_seat) then raise exception 'Only the current dealer can start the round'; end if;
 select array_agg(user_id order by seat_no),array_agg(seat_no order by seat_no),count(*) into ids,seats,n from public.teen_patti_seats where room_id=t.id and is_connected;
 if n<2 then raise exception 'At least two players are required'; end if;
 if n>6 then raise exception 'Maximum six players'; end if;
 if p_variation not in ('classic','ak47','1942','discard','assume','muflis','highest','lowest','display') then raise exception 'Unknown variation'; end if;
 if p_display_count<1 or p_display_count>5 then raise exception 'Display joker count must be 1–5'; end if;
 d:=karden_private.tp_shuffle(karden_private.tp_deck());
 if p_variation='display' then
  select array_agg(distinct x->>'rank') into ranks from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) q;
  cfg:=jsonb_build_object('joker_ranks',to_jsonb(ranks),'display_cards',(select jsonb_agg(x) from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) z));
 end if;
 -- Debit boot atomically for each participant.
 for i in 1..n loop
  update public.karden_chip_wallets set balance=balance-t.boot,updated_at=now() where user_id=ids[i] and balance>=t.boot;
  if not found then raise exception 'A player does not have enough chips for the boot'; end if;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id)
  select ids[i],'teen_patti','boot',-t.boot,balance,t.id from public.karden_chip_wallets where user_id=ids[i];
 end loop;
 for i in 1..n loop
  hand:='[]'::jsonb;
  for j in 1..case when p_variation in ('assume','discard') then 4 else 3 end loop
   hand:=hand||jsonb_build_array(d->0); d:=d-0;
  end loop;
  update public.teen_patti_seats set cards=case when p_variation='discard' then hand else hand end,assumed_card=null,is_seen=false,is_folded=false,bet_total=t.boot where room_id=t.id and user_id=ids[i];
 end loop;
 update public.teen_patti_rooms set status='playing',phase='betting',variation=p_variation,variation_config=cfg,round_no=round_no+1,pot=t.boot*n,current_bet=t.boot,turn_seat=(select min(seat_no) from public.teen_patti_seats where room_id=t.id and seat_no>t.dealer_seat and is_connected),winner_id=null,last_action_at=now(),updated_at=now() where id=t.id;
 if (select turn_seat from public.teen_patti_rooms where id=t.id) is null then update public.teen_patti_rooms set turn_seat=(select min(seat_no) from public.teen_patti_seats where room_id=t.id and is_connected) where id=t.id; end if;
 return karden_private.tp_snapshot(t.code);
end $$;

create or replace function karden_private.tp_action(p_code text,p_action text,p_amount bigint default 0,p_assumed jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; me public.teen_patti_seats%rowtype; live int; nxt int; cost bigint; score jsonb; best jsonb; winner uuid; s record; bal bigint; order_seats int[];
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 if not found or t.phase<>'betting' then raise exception 'No active betting round'; end if;
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u for update;
 if not found or me.is_folded then raise exception 'You are not active in this round'; end if;
 if me.seat_no<>t.turn_seat then raise exception 'It is not your turn'; end if;
 if p_action='assume' then
  if t.variation<>'assume' or p_assumed is null or me.assumed_card is not null then raise exception 'Assumed card is not available'; end if;
  update public.teen_patti_seats set assumed_card=p_assumed where id=me.id;
 elsif p_action='see' then
  update public.teen_patti_seats set is_seen=true where id=me.id;
 elsif p_action='fold' then
  update public.teen_patti_seats set is_folded=true where id=me.id;
 elsif p_action in ('blind','chaal') then
  cost:=case when p_action='blind' then t.current_bet else t.current_bet*2 end;
  if p_amount>0 then cost:=greatest(cost,p_amount); end if;
  if cost<1 then raise exception 'Invalid bet'; end if;
  update public.karden_chip_wallets set balance=balance-cost,updated_at=now() where user_id=u and balance>=cost;
  if not found then raise exception 'Not enough chips'; end if;
  select balance into bal from public.karden_chip_wallets where user_id=u;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(u,'teen_patti',p_action,-cost,bal,t.id);
  update public.teen_patti_seats set bet_total=bet_total+cost where id=me.id;
  update public.teen_patti_rooms set pot=pot+cost,current_bet=cost,last_action_at=now() where id=t.id;
 elsif p_action='show' then
  select count(*) into live from public.teen_patti_seats where room_id=t.id and not is_folded;
  if live<>2 then raise exception 'Show is available only when two players remain'; end if;
  cost:=case when me.is_seen then t.current_bet*2 else t.current_bet end;
  update public.karden_chip_wallets set balance=balance-cost,updated_at=now() where user_id=u and balance>=cost;
  if not found then raise exception 'Not enough chips to show'; end if;
  select balance into bal from public.karden_chip_wallets where user_id=u;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(u,'teen_patti','show',-cost,bal,t.id);
  update public.teen_patti_rooms set pot=pot+cost,phase='showdown',last_action_at=now() where id=t.id;
 else raise exception 'Unsupported action'; end if;
 select count(*) into live from public.teen_patti_seats where room_id=t.id and not is_folded;
 if live=1 then
  select user_id into winner from public.teen_patti_seats where room_id=t.id and not is_folded limit 1;
  update public.karden_chip_wallets set balance=balance+t.pot,updated_at=now() where user_id=winner returning balance into bal;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(winner,'teen_patti','pot_win',t.pot,bal,t.id);
  update public.teen_patti_rooms set phase='settled',status='finished',winner_id=winner,turn_seat=null,updated_at=now() where id=t.id;
 else
  if p_action='show' then
   best:=null; winner:=null;
   for s in select * from public.teen_patti_seats where room_id=t.id and not is_folded loop
    score:=karden_private.tp_hand_score(s.cards,t.variation,t.variation_config,s.assumed_card);
    if t.variation='muflis' then score:=jsonb_set(score,'{category}',to_jsonb(6-(score->>'category')::int)); end if;
    if best is null or score>best then best:=score;winner:=s.user_id; end if;
   end loop;
   update public.karden_chip_wallets set balance=balance+t.pot,updated_at=now() where user_id=winner returning balance into bal;
   insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(winner,'teen_patti','pot_win',t.pot,bal,t.id);
   update public.teen_patti_rooms set phase='settled',status='finished',winner_id=winner,turn_seat=null,updated_at=now() where id=t.id;
  else
   select seat_no into nxt from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected and seat_no>me.seat_no order by seat_no limit 1;
   if nxt is null then select seat_no into nxt from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected order by seat_no limit 1; end if;
   update public.teen_patti_rooms set turn_seat=nxt,last_action_at=now(),updated_at=now() where id=t.id;
  end if;
 end if;
 return karden_private.tp_snapshot(t.code);
end $$;

create or replace function karden_private.tp_heartbeat(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype;
begin
 update public.teen_patti_seats set is_connected=true,last_seen_at=now() where user_id=u and room_id=(select id from public.teen_patti_rooms where code=upper(trim(p_code)));
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Table not found'; end if;
 if not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u) then raise exception 'Not seated at table'; end if;
 return karden_private.tp_snapshot(t.code);
end $$;

create or replace function karden_private.tp_leave(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; s public.teen_patti_seats%rowtype; nxt int;
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 select * into s from public.teen_patti_seats where room_id=t.id and user_id=u;
 if not found then raise exception 'Not seated'; end if;
 if t.phase='betting' then
  update public.teen_patti_seats set is_folded=true,is_connected=false where id=s.id;
  select seat_no into nxt from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected and seat_no>s.seat_no order by seat_no limit 1;
  if nxt is null then select seat_no into nxt from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected order by seat_no limit 1; end if;
  update public.teen_patti_rooms set turn_seat=nxt where id=t.id;
 else
  delete from public.teen_patti_seats where id=s.id;
 end if;
 return jsonb_build_object('left',true);
end $$;

create or replace function public.teen_patti_create(p_name text,p_avatar text default 'ace') returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_create(p_name,p_avatar); $$;
create or replace function public.teen_patti_join(p_code text,p_name text,p_avatar text default 'ace') returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_join(p_code,p_name,p_avatar); $$;
create or replace function public.teen_patti_snapshot(p_code text) returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_snapshot(p_code); $$;
create or replace function public.teen_patti_start(p_code text,p_variation text,p_display_count int default 1) returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_start(p_code,p_variation,p_display_count); $$;
create or replace function public.teen_patti_action(p_code text,p_action text,p_amount bigint default 0,p_assumed jsonb default null) returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_action(p_code,p_action,p_amount,p_assumed); $$;
create or replace function public.teen_patti_heartbeat(p_code text) returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_heartbeat(p_code); $$;
create or replace function public.teen_patti_leave(p_code text) returns jsonb language sql security definer set search_path='' as $$ select karden_private.tp_leave(p_code); $$;
revoke all on function public.teen_patti_create(text,text),public.teen_patti_join(text,text,text),public.teen_patti_snapshot(text),public.teen_patti_start(text,text,int),public.teen_patti_action(text,text,bigint,jsonb),public.teen_patti_heartbeat(text),public.teen_patti_leave(text) from public,anon;
grant execute on function public.teen_patti_create(text,text),public.teen_patti_join(text,text,text),public.teen_patti_snapshot(text),public.teen_patti_start(text,text,int),public.teen_patti_action(text,text,bigint,jsonb),public.teen_patti_heartbeat(text),public.teen_patti_leave(text) to authenticated;
