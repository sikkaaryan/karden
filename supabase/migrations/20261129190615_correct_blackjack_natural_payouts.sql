
create or replace function karden_private.bj_finish_round(p_table uuid,p_dealer jsonb,p_shoe jsonb) returns void
language plpgsql security definer set search_path=''
as $$
declare s record; h jsonb; pt integer; dt integer; dealer_natural boolean; player_natural boolean; payout bigint; tx uuid;
begin
 while karden_private.bj_total(p_dealer)<17 loop
   h:=karden_private.bj_draw(p_shoe);
   p_dealer:=p_dealer||jsonb_build_array(h);
   p_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(p_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(p_shoe));
 end loop;
 dt:=karden_private.bj_total(p_dealer);
 dealer_natural:=jsonb_array_length(p_dealer)=2 and dt=21;
 for s in select * from public.blackjack_seats where table_id=p_table and bet>0 for update loop
   payout:=0;
   for h in select value from jsonb_array_elements(s.hands) loop
     pt:=karden_private.bj_total(h);
     player_natural:=jsonb_array_length(s.hands)=1 and jsonb_array_length(h)=2 and pt=21;
     if dealer_natural then
       if player_natural then payout:=payout+s.bet; end if;
     elsif pt<=21 then
       if player_natural then payout:=payout+floor(s.bet*2.5);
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
