
create schema if not exists karden_private;
create table if not exists public.karden_chip_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 200000 check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.karden_chip_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('blackjack','game3','mini_game')),
  kind text not null,
  amount bigint not null,
  balance_after bigint not null,
  reference_id uuid not null,
  created_at timestamptz not null default now(),
  unique(user_id, reference_id, kind)
);
create table if not exists public.blackjack_tables (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  created_by uuid not null references auth.users(id),
  status text not null default 'waiting' check(status in ('waiting','betting','playing','finished')),
  shoe jsonb not null default '[]'::jsonb,
  dealer_hand jsonb not null default '[]'::jsonb,
  current_seat integer,
  round_number integer not null default 0,
  phase text not null default 'waiting',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.blackjack_seats (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.blackjack_tables(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat_no integer not null check(seat_no between 1 and 4),
  display_name text not null,
  bet bigint not null default 0 check(bet between 0 and 50000),
  hands jsonb not null default '[]'::jsonb,
  active_hand integer not null default 0,
  status text not null default 'seated' check(status in ('seated','playing','stood','bust','settled','disconnected')),
  connected boolean not null default true,
  disconnected_at timestamptz,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  unique(table_id,user_id),
  unique(table_id,seat_no)
);
create table if not exists public.blackjack_table_updates (
  id bigint generated always as identity primary key,
  table_id uuid not null references public.blackjack_tables(id) on delete cascade,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.karden_chip_wallets enable row level security;
alter table public.karden_chip_transactions enable row level security;
alter table public.blackjack_tables enable row level security;
alter table public.blackjack_seats enable row level security;
alter table public.blackjack_table_updates enable row level security;
revoke all on public.karden_chip_wallets, public.karden_chip_transactions, public.blackjack_tables, public.blackjack_seats, public.blackjack_table_updates from anon, authenticated;
grant select on public.blackjack_table_updates to authenticated;
drop policy if exists "blackjack members read updates" on public.blackjack_table_updates;
create policy "blackjack members read updates" on public.blackjack_table_updates for select to authenticated
using (exists(select 1 from public.blackjack_seats s where s.table_id=blackjack_table_updates.table_id and s.user_id=(select auth.uid())));
create or replace function karden_private.bj_touch_update(p_table uuid) returns void
language plpgsql security definer set search_path=''
as $$
begin
  insert into public.blackjack_table_updates(table_id,revision) values(p_table,1)
  on conflict do nothing;
  update public.blackjack_table_updates set revision=revision+1,updated_at=now() where table_id=p_table;
end; $$;
create or replace function karden_private.bj_draw(p_shoe jsonb) returns jsonb
language plpgsql immutable set search_path=''
as $$
begin
  if jsonb_array_length(coalesce(p_shoe,'[]'::jsonb))=0 then return null; end if;
  return p_shoe->(jsonb_array_length(p_shoe)-1);
end; $$;
create or replace function karden_private.bj_total(p_hand jsonb) returns integer
language plpgsql immutable set search_path=''
as $$
declare c jsonb; v integer:=0; aces integer:=0;
begin
 for c in select value from jsonb_array_elements(coalesce(p_hand,'[]'::jsonb)) loop
   v:=v+coalesce((c->>'value')::integer,0);
   if c->>'rank'='A' then aces:=aces+1; end if;
 end loop;
 while v>21 and aces>0 loop v:=v-10; aces:=aces-1; end loop;
 return v;
end; $$;
create or replace function karden_private.bj_new_shoe() returns jsonb
language sql volatile set search_path=''
as $$
 select jsonb_agg(card order by random()) from (
   select jsonb_build_object('rank',r,'suit',s,'value',case when r='A' then 11 when r in ('J','Q','K') then 10 else r::int end) card
   from generate_series(1,6) d
   cross join unnest(array['♠','♥','♦','♣']) s
   cross join unnest(array['A','2','3','4','5','6','7','8','9','10','J','Q','K']) r
 ) cards;
$$;
create or replace function karden_private.bj_wallet() returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); b bigint;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 insert into public.karden_chip_wallets(user_id) values(uid) on conflict(user_id) do nothing;
 select balance into b from public.karden_chip_wallets where user_id=uid;
 return jsonb_build_object('balance',b);
end; $$;
create or replace function karden_private.bj_create_table(p_name text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); tid uuid; code text; seat_id uuid;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 24 then raise exception 'Set a valid display name'; end if;
 insert into public.karden_chip_wallets(user_id) values(uid) on conflict(user_id) do nothing;
 code:=upper(substr(encode(gen_random_bytes(5),'hex'),1,6));
 insert into public.blackjack_tables(code,created_by,status,phase) values(code,uid,'waiting','betting') returning id into tid;
 insert into public.blackjack_seats(table_id,user_id,seat_no,display_name) values(tid,uid,1,trim(p_name)) returning id into seat_id;
 perform karden_private.bj_touch_update(tid);
 return jsonb_build_object('id',tid,'code',code,'seat_id',seat_id);
end; $$;
create or replace function karden_private.bj_join_table(p_code text,p_name text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; sn integer; sid uuid;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 24 then raise exception 'Set a valid display name'; end if;
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 if not found or t.status='finished' then raise exception 'Table not found'; end if;
 if exists(select 1 from public.blackjack_seats where table_id=t.id and user_id=uid) then
   update public.blackjack_seats set connected=true,disconnected_at=null,last_seen_at=now() where table_id=t.id and user_id=uid returning id into sid;
   return jsonb_build_object('id',t.id,'code',t.code,'seat_id',sid);
 end if;
 if t.status<>'waiting' then raise exception 'A round is already in progress'; end if;
 select min(n) into sn from generate_series(1,4) n where not exists(select 1 from public.blackjack_seats s where s.table_id=t.id and s.seat_no=n);
 if sn is null then raise exception 'Table is full'; end if;
 insert into public.karden_chip_wallets(user_id) values(uid) on conflict(user_id) do nothing;
 insert into public.blackjack_seats(table_id,user_id,seat_no,display_name) values(t.id,uid,sn,trim(p_name)) returning id into sid;
 perform karden_private.bj_touch_update(t.id);
 return jsonb_build_object('id',t.id,'code',t.code,'seat_id',sid);
end; $$;
create or replace function karden_private.bj_snapshot(p_code text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; result jsonb; my_balance bigint;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 select * into t from public.blackjack_tables where code=upper(trim(p_code));
 if not found or not exists(select 1 from public.blackjack_seats where table_id=t.id and user_id=uid) then raise exception 'Table not found'; end if;
 insert into public.karden_chip_wallets(user_id) values(uid) on conflict(user_id) do nothing;
 select balance into my_balance from public.karden_chip_wallets where user_id=uid;
 select jsonb_build_object(
   'id',t.id,'code',t.code,'status',t.status,'phase',t.phase,'round',t.round_number,
   'dealer',case when t.phase in ('playing','betting') then jsonb_build_array(t.dealer_hand->0,jsonb_build_object('hidden',true)) else t.dealer_hand end,
   'players',(select jsonb_agg(jsonb_build_object('user_id',s.user_id,'seat',s.seat_no,'name',s.display_name,'bet',s.bet,'hands',s.hands,'active_hand',s.active_hand,'status',s.status,'connected',s.connected,'balance',w.balance) order by s.seat_no) from public.blackjack_seats s join public.karden_chip_wallets w on w.user_id=s.user_id where s.table_id=t.id),
   'balance',my_balance,
   'current_seat',t.current_seat
 ) into result;
 return result;
end; $$;
create or replace function karden_private.bj_heartbeat(p_code text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); tid uuid;
begin
 update public.blackjack_seats s set connected=true,disconnected_at=null,last_seen_at=now()
 from public.blackjack_tables t where t.id=s.table_id and t.code=upper(trim(p_code)) and s.user_id=uid returning s.table_id into tid;
 if tid is null then raise exception 'You are not seated at this table'; end if;
 perform karden_private.bj_touch_update(tid);
 return karden_private.bj_snapshot(p_code);
end; $$;
create or replace function karden_private.bj_leave(p_code text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; s public.blackjack_seats%rowtype;
begin
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 select * into s from public.blackjack_seats where table_id=t.id and user_id=uid for update;
 if s.id is null then raise exception 'Seat not found'; end if;
 if t.phase in ('playing','betting') and s.status in ('playing','seated') and s.bet>0 then raise exception 'Finish your current round before leaving'; end if;
 delete from public.blackjack_seats where id=s.id;
 perform karden_private.bj_touch_update(t.id);
 return jsonb_build_object('left',true);
end; $$;
create or replace function karden_private.bj_place_bet(p_code text,p_amount bigint) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; s public.blackjack_seats%rowtype; w public.karden_chip_wallets%rowtype; rid uuid:=gen_random_uuid();
begin
 if p_amount<1000 or p_amount>50000 then raise exception 'Bet must be between 1,000 and 50,000 chips'; end if;
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 select * into s from public.blackjack_seats where table_id=t.id and user_id=uid for update;
 if s.id is null or not s.connected then raise exception 'You are not connected to this table'; end if;
 if t.status not in ('waiting','betting') or t.phase not in ('betting','waiting') then raise exception 'Betting is closed'; end if;
 select * into w from public.karden_chip_wallets where user_id=uid for update;
 if w.user_id is null then insert into public.karden_chip_wallets(user_id) values(uid) returning * into w; end if;
 if w.balance<p_amount then raise exception 'Not enough chips'; end if;
 update public.karden_chip_wallets set balance=balance-p_amount,updated_at=now() where user_id=uid;
 insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(uid,'blackjack','bet',-p_amount,w.balance-p_amount,rid);
 update public.blackjack_seats set bet=p_amount,status='seated' where id=s.id;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
end; $$;
create or replace function karden_private.bj_start_round(p_code text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; shoe jsonb; d jsonb:='[]'::jsonb; s record; h jsonb; card jsonb; first_seat integer;
begin
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 if t.created_by<>uid then raise exception 'Only the table creator can deal'; end if;
 if t.phase not in ('betting','waiting') then raise exception 'Round already active'; end if;
 if (select count(*) from public.blackjack_seats where table_id=t.id and bet>0)<1 then raise exception 'At least one player must bet'; end if;
 shoe:=case when jsonb_array_length(t.shoe)<20 then karden_private.bj_new_shoe() else t.shoe end;
 for i in 1..2 loop
   for s in select * from public.blackjack_seats where table_id=t.id and bet>0 order by seat_no loop
     card:=karden_private.bj_draw(shoe); shoe:=shoe-'__unused__'; -- replaced below
     shoe:= (select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
     h:=coalesce((select hands->0 from public.blackjack_seats where id=s.id),'[]'::jsonb)||jsonb_build_array(card);
     update public.blackjack_seats set hands=jsonb_build_array(h),status='playing',active_hand=0 where id=s.id;
   end loop;
   card:=karden_private.bj_draw(shoe);
   d:=d||jsonb_build_array(card);
   shoe:= (select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
 end loop;
 select min(seat_no) into first_seat from public.blackjack_seats where table_id=t.id and bet>0;
 update public.blackjack_tables set shoe=shoe,dealer_hand=d,current_seat=first_seat,phase='playing',status='playing',round_number=round_number+1,updated_at=now() where id=t.id;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
end; $$;
