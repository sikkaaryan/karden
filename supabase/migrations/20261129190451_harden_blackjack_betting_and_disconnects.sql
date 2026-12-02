
create or replace function karden_private.bj_can_read_updates(p_table uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.blackjack_seats where table_id=p_table and user_id=auth.uid()); $$;
grant execute on function karden_private.bj_can_read_updates(uuid) to authenticated;
drop policy if exists "blackjack members read updates" on public.blackjack_table_updates;
create policy "blackjack members read updates" on public.blackjack_table_updates for select to authenticated
using (karden_private.bj_can_read_updates(table_id));

create or replace function karden_private.bj_place_bet(p_code text,p_amount bigint) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; s public.blackjack_seats%rowtype; w public.karden_chip_wallets%rowtype; rid uuid:=gen_random_uuid();
begin
 if p_amount<1000 or p_amount>50000 then raise exception 'Bet must be between 1,000 and 50,000 chips'; end if;
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 select * into s from public.blackjack_seats where table_id=t.id and user_id=uid for update;
 if s.id is null or not s.connected then raise exception 'You are not connected to this table'; end if;
 if s.bet>0 then raise exception 'Your bet is already placed for this round'; end if;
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
 shoe:=case when jsonb_array_length(t.shoe)<52 then karden_private.bj_new_shoe() else t.shoe end;
 for i in 1..2 loop
   for s in select * from public.blackjack_seats where table_id=t.id and bet>0 order by seat_no loop
     card:=karden_private.bj_draw(shoe);
     shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
     h:=coalesce((select hands->0 from public.blackjack_seats where id=s.id),'[]'::jsonb)||jsonb_build_array(card);
     update public.blackjack_seats set hands=jsonb_build_array(h),status=case when jsonb_array_length(h)=2 and karden_private.bj_total(h)=21 then 'stood' else 'playing' end,active_hand=0 where id=s.id;
   end loop;
   card:=karden_private.bj_draw(shoe);
   shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
   d:=d||jsonb_build_array(card);
 end loop;
 select min(seat_no) into first_seat from public.blackjack_seats where table_id=t.id and bet>0 and status='playing';
 update public.blackjack_tables set shoe=shoe,dealer_hand=d,current_seat=first_seat,phase='playing',status='playing',round_number=round_number+1,updated_at=now() where id=t.id;
 if first_seat is null then perform karden_private.bj_finish_round(t.id,d,shoe); end if;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
end; $$;

create or replace function karden_private.bj_prune_disconnected() returns integer
language plpgsql security definer set search_path=''
as $$
declare t record; s record; next_seat integer; n integer:=0;
begin
 for t in select * from public.blackjack_tables where status<>'finished' loop
   for s in select * from public.blackjack_seats where table_id=t.id and connected=true and last_seen_at<now()-interval '60 seconds' for update loop
     update public.blackjack_seats set connected=false,disconnected_at=now(),status=case when status='playing' then 'disconnected' else status end where id=s.id;
     n:=n+1;
     if t.phase='playing' and t.current_seat=s.seat_no then
       select min(seat_no) into next_seat from public.blackjack_seats where table_id=t.id and seat_no>s.seat_no and status='playing' and bet>0 and connected=true;
       if next_seat is null then perform karden_private.bj_finish_round(t.id,t.dealer_hand,t.shoe);
       else update public.blackjack_tables set current_seat=next_seat,updated_at=now() where id=t.id; end if;
     end if;
   end loop;
   if t.phase<>'playing' then
     delete from public.blackjack_seats where table_id=t.id and connected=false and last_seen_at<now()-interval '60 seconds';
   end if;
   if exists(select 1 from public.blackjack_seats where table_id=t.id and connected=false) then perform karden_private.bj_touch_update(t.id); end if;
 end loop;
 return n;
end; $$;
