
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
 update public.blackjack_seats set bet=p_amount,status='seated',hands='[]'::jsonb,active_hand=0 where id=s.id;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
end; $$;
