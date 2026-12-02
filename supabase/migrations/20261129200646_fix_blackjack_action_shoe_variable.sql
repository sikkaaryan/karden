create or replace function karden_private.bj_action(p_code text,p_action text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
 uid uuid:=auth.uid();
 t public.blackjack_tables%rowtype;
 s public.blackjack_seats%rowtype;
 h jsonb;
 cards jsonb;
 drawn jsonb;
 v_shoe jsonb;
 d jsonb;
 idx integer;
 v integer;
 next_seat integer;
 w bigint;
 tx uuid;
 hand_total integer;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 if not found or t.phase<>'playing' then raise exception 'No active hand'; end if;
 select * into s from public.blackjack_seats where table_id=t.id and user_id=uid for update;
 if s.id is null or s.seat_no<>t.current_seat or s.status<>'playing' then raise exception 'It is not your turn'; end if;
 if p_action not in ('hit','stand','double','split') then raise exception 'Invalid action'; end if;
 v_shoe:=t.shoe; idx:=s.active_hand; h:=s.hands->idx;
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
     drawn:=karden_private.bj_draw(v_shoe);
     v_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(v_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(v_shoe));
     cards:=jsonb_set(cards,array[v::text],(cards->v)||jsonb_build_array(drawn));
   end loop;
   update public.blackjack_seats set hands=cards,active_hand=0 where id=s.id;
   update public.blackjack_tables set shoe=v_shoe,updated_at=now() where id=t.id;
   perform karden_private.bj_touch_update(t.id);
   return karden_private.bj_snapshot(p_code);
 elsif p_action='double' then
   if jsonb_array_length(h)<>2 or jsonb_array_length(s.hands)>1 then raise exception 'Double down is available on an unsplit first hand'; end if;
   select balance into w from public.karden_chip_wallets where user_id=uid for update;
   if w<s.bet then raise exception 'Not enough chips to double'; end if;
   update public.karden_chip_wallets set balance=balance-s.bet where user_id=uid;
   tx:=gen_random_uuid();
   insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(uid,'blackjack','double_bet',-s.bet,w-s.bet,tx);
   drawn:=karden_private.bj_draw(v_shoe);
   v_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(v_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(v_shoe));
   h:=h||jsonb_build_array(drawn);
   update public.blackjack_seats set hands=jsonb_set(hands,array[idx::text],h),bet=bet*2,status='stood' where id=s.id;
 elsif p_action='hit' then
   drawn:=karden_private.bj_draw(v_shoe);
   v_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(v_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(v_shoe));
   h:=h||jsonb_build_array(drawn); hand_total:=karden_private.bj_total(h);
   if hand_total<21 then
     update public.blackjack_seats set hands=jsonb_set(hands,array[idx::text],h) where id=s.id;
     update public.blackjack_tables set shoe=v_shoe,updated_at=now() where id=t.id;
     perform karden_private.bj_touch_update(t.id);
     return karden_private.bj_snapshot(p_code);
   end if;
   if idx+1<jsonb_array_length(s.hands) then
     update public.blackjack_seats set hands=jsonb_set(hands,array[idx::text],h),active_hand=idx+1,status='playing' where id=s.id;
     update public.blackjack_tables set shoe=v_shoe,updated_at=now() where id=t.id;
     perform karden_private.bj_touch_update(t.id);
     return karden_private.bj_snapshot(p_code);
   end if;
   update public.blackjack_seats set hands=jsonb_set(hands,array[idx::text],h),status=case when hand_total>21 then 'bust' else 'stood' end where id=s.id;
 else
   if idx+1<jsonb_array_length(s.hands) then
     update public.blackjack_seats set active_hand=idx+1 where id=s.id;
     update public.blackjack_tables set shoe=v_shoe,updated_at=now() where id=t.id;
     perform karden_private.bj_touch_update(t.id);
     return karden_private.bj_snapshot(p_code);
   end if;
   update public.blackjack_seats set status='stood' where id=s.id;
 end if;
 select min(seat_no) into next_seat from public.blackjack_seats where table_id=t.id and seat_no>t.current_seat and status='playing' and bet>0;
 if next_seat is null then
   d:=t.dealer_hand;
   perform karden_private.bj_finish_round(t.id,d,v_shoe);
 else
   update public.blackjack_tables set shoe=v_shoe,current_seat=next_seat,updated_at=now() where id=t.id;
 end if;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
end; $function$;