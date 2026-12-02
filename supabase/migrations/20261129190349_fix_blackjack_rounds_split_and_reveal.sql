
create or replace function karden_private.bj_finish_round(p_table uuid,p_dealer jsonb,p_shoe jsonb) returns void
language plpgsql security definer set search_path=''
as $$
declare s record; h jsonb; pt integer; dt integer; payout bigint; tx uuid;
begin
 while karden_private.bj_total(p_dealer)<17 loop
   h:=karden_private.bj_draw(p_shoe);
   p_dealer:=p_dealer||jsonb_build_array(h);
   p_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(p_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(p_shoe));
 end loop;
 dt:=karden_private.bj_total(p_dealer);
 for s in select * from public.blackjack_seats where table_id=p_table and bet>0 for update loop
   payout:=0;
   for h in select value from jsonb_array_elements(s.hands) loop
     pt:=karden_private.bj_total(h);
     if pt<=21 then
       if jsonb_array_length(h)=2 and pt=21 and not (jsonb_array_length(p_dealer)=2 and dt=21) then payout:=payout+floor(s.bet*2.5);
       elsif dt>21 or pt>dt then payout:=payout+s.bet*2;
       elsif pt=dt then payout:=payout+s.bet;
       end if;
     end if;
   end loop;
   if payout>0 then
     update public.karden_chip_wallets set balance=balance+payout,updated_at=now() where user_id=s.user_id;
     select balance into pt from public.karden_chip_wallets where user_id=s.user_id;
     tx:=gen_random_uuid();
     insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id)
       values(s.user_id,'blackjack','payout',payout,pt,tx);
   end if;
   update public.blackjack_seats set status='settled',bet=0 where id=s.id;
 end loop;
 update public.blackjack_tables set dealer_hand=p_dealer,shoe=p_shoe,current_seat=null,phase='betting',status='betting',updated_at=now() where id=p_table;
end; $$;
create or replace function karden_private.bj_action(p_code text,p_action text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; s public.blackjack_seats%rowtype;
 h jsonb; cards jsonb; drawn jsonb; shoe jsonb; d jsonb; idx integer; v integer; next_seat integer; payout bigint; w bigint; tx uuid;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 if not found or t.phase<>'playing' then raise exception 'No active hand'; end if;
 select * into s from public.blackjack_seats where table_id=t.id and user_id=uid for update;
 if s.id is null or s.seat_no<>t.current_seat or s.status<>'playing' then raise exception 'It is not your turn'; end if;
 if p_action not in ('hit','stand','double','split') then raise exception 'Invalid action'; end if;
 shoe:=t.shoe; idx:=s.active_hand; h:=s.hands->idx;
 if h is null then raise exception 'No active hand'; end if;
 if p_action='split' then
   if jsonb_array_length(s.hands)<>1 or jsonb_array_length(h)<>2 or h->0->>'rank'<>h->1->>'rank' then raise exception 'Split requires a matching pair'; end if;
   select balance into w from public.karden_chip_wallets where user_id=uid for update;
   if w<s.bet then raise exception 'Not enough chips to split'; end if;
   update public.karden_chip_wallets set balance=balance-s.bet where user_id=uid;
   tx:=gen_random_uuid();
   insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(uid,'blackjack','split_bet',-s.bet,w-s.bet,tx);
   cards:=jsonb_build_array(jsonb_build_array(h->0),jsonb_build_array(h->1));
   for v in 0..1 loop
     drawn:=karden_private.bj_draw(shoe);
     shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
     cards:=jsonb_set(cards,array[v::text],(cards->v)||jsonb_build_array(drawn));
   end loop;
   update public.blackjack_seats set hands=cards,active_hand=0 where id=s.id;
   update public.blackjack_tables set shoe=shoe,updated_at=now() where id=t.id;
   perform karden_private.bj_touch_update(t.id);
   return karden_private.bj_snapshot(p_code);
 elsif p_action='double' then
   if jsonb_array_length(h)<>2 or jsonb_array_length(s.hands)>1 then raise exception 'Double down is available on an unsplit first hand'; end if;
   select balance into w from public.karden_chip_wallets where user_id=uid for update;
   if w<s.bet then raise exception 'Not enough chips to double'; end if;
   update public.karden_chip_wallets set balance=balance-s.bet where user_id=uid;
   tx:=gen_random_uuid();
   insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(uid,'blackjack','double_bet',-s.bet,w-s.bet,tx);
   drawn:=karden_private.bj_draw(shoe);
   shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
   h:=h||jsonb_build_array(drawn);
   update public.blackjack_seats set hands=jsonb_set(hands,array[idx::text],h),bet=bet*2,status='stood' where id=s.id;
 elsif p_action='hit' then
   drawn:=karden_private.bj_draw(shoe);
   shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(shoe) with ordinality a(value,ord) where ord<jsonb_array_length(shoe));
   h:=h||jsonb_build_array(drawn);
   update public.blackjack_seats set hands=jsonb_set(hands,array[idx::text],h),status=case when karden_private.bj_total(h)>21 then 'bust' else 'playing' end where id=s.id;
   if karden_private.bj_total(h)<=21 then
     update public.blackjack_tables set shoe=shoe,updated_at=now() where id=t.id;
     perform karden_private.bj_touch_update(t.id);
     return karden_private.bj_snapshot(p_code);
   end if;
 else
   if idx+1<jsonb_array_length(s.hands) then
     update public.blackjack_seats set active_hand=idx+1 where id=s.id;
     update public.blackjack_tables set shoe=shoe,updated_at=now() where id=t.id;
     perform karden_private.bj_touch_update(t.id);
     return karden_private.bj_snapshot(p_code);
   end if;
   update public.blackjack_seats set status='stood' where id=s.id;
 end if;
 select min(seat_no) into next_seat from public.blackjack_seats where table_id=t.id and seat_no>t.current_seat and status='playing' and bet>0;
 if next_seat is null then
   d:=t.dealer_hand;
   perform karden_private.bj_finish_round(t.id,d,shoe);
 else
   update public.blackjack_tables set shoe=shoe,current_seat=next_seat,updated_at=now() where id=t.id;
 end if;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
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
   'dealer',case when t.phase='playing' then jsonb_build_array(t.dealer_hand->0,jsonb_build_object('hidden',true)) else t.dealer_hand end,
   'players',(select jsonb_agg(jsonb_build_object('user_id',s.user_id,'seat',s.seat_no,'name',s.display_name,'bet',s.bet,'hands',s.hands,'active_hand',s.active_hand,'status',s.status,'connected',s.connected,'balance',w.balance) order by s.seat_no) from public.blackjack_seats s join public.karden_chip_wallets w on w.user_id=s.user_id where s.table_id=t.id),
   'balance',my_balance,'current_seat',t.current_seat
 ) into result;
 return result;
end; $$;
