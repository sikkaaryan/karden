
alter table public.teen_patti_rooms drop constraint if exists teen_patti_rooms_phase_check;
alter table public.teen_patti_rooms add constraint teen_patti_rooms_phase_check check(phase in ('lobby','discard','betting','showdown','settled'));

create or replace function karden_private.tp_start(p_code text,p_variation text,p_display_count int default 1) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; ids uuid[]; n int; d jsonb; i int; j int; hand jsonb; cfg jsonb:='{}'::jsonb; ranks text[]; next_dealer int;
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Table not found'; end if;
 if t.status not in ('waiting','finished') or t.phase not in ('lobby','settled') then raise exception 'Round is already in progress'; end if;
 if t.round_no>0 then
  select seat_no into next_dealer from public.teen_patti_seats where room_id=t.id and is_connected and seat_no>t.dealer_seat order by seat_no limit 1;
  if next_dealer is null then select min(seat_no) into next_dealer from public.teen_patti_seats where room_id=t.id and is_connected; end if;
  if next_dealer is not null then t.dealer_seat:=next_dealer; end if;
 end if;
 if not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u and seat_no=t.dealer_seat) then raise exception 'Only the current dealer can start the round'; end if;
 select array_agg(user_id order by seat_no),count(*) into ids,n from public.teen_patti_seats where room_id=t.id and is_connected;
 if n<2 or n>6 then raise exception 'Two to six connected players are required'; end if;
 if p_variation not in ('classic','ak47','1942','discard','assume','muflis','highest','lowest','display') then raise exception 'Unknown variation'; end if;
 if p_display_count<1 or p_display_count>5 then raise exception 'Display joker count must be 1–5'; end if;
 d:=karden_private.tp_shuffle(karden_private.tp_deck());
 if p_variation='display' then
  select array_agg(distinct x->>'rank') into ranks from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) q;
  cfg:=jsonb_build_object('joker_ranks',to_jsonb(ranks),'display_cards',(select jsonb_agg(x) from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) z));
 end if;
 for i in 1..n loop
  update public.karden_chip_wallets set balance=balance-t.boot,updated_at=now() where user_id=ids[i] and balance>=t.boot;
  if not found then raise exception 'A player does not have enough chips for the boot'; end if;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) select ids[i],'teen_patti','boot',-t.boot,balance,t.id from public.karden_chip_wallets where user_id=ids[i];
 end loop;
 for i in 1..n loop
  hand:='[]'::jsonb;
  for j in 1..case when p_variation in ('assume','discard') then 4 else 3 end loop
   hand:=hand||jsonb_build_array(d->0); d:=d-0;
  end loop;
  update public.teen_patti_seats set cards=hand,assumed_card=null,is_seen=false,is_folded=false,bet_total=t.boot where room_id=t.id and user_id=ids[i];
 end loop;
 update public.teen_patti_rooms set dealer_seat=t.dealer_seat,status='playing',phase=case when p_variation='discard' then 'discard' else 'betting' end,variation=p_variation,variation_config=cfg,round_no=round_no+1,pot=t.boot*n,current_bet=t.boot,turn_seat=(select min(seat_no) from public.teen_patti_seats where room_id=t.id and seat_no>t.dealer_seat and is_connected),winner_id=null,last_action_at=now(),updated_at=now() where id=t.id;
 if (select turn_seat from public.teen_patti_rooms where id=t.id) is null then update public.teen_patti_rooms set turn_seat=(select min(seat_no) from public.teen_patti_seats where room_id=t.id and is_connected) where id=t.id; end if;
 return karden_private.tp_snapshot(t.code);
end $$;

create or replace function karden_private.tp_action(p_code text,p_action text,p_amount bigint default 0,p_assumed jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; me public.teen_patti_seats%rowtype; live int; nxt int; cost bigint; score jsonb; best jsonb; winner uuid; s record; bal bigint; cards jsonb;
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 if not found or t.phase not in ('betting','discard') then raise exception 'No active round'; end if;
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u for update;
 if not found or me.is_folded then raise exception 'You are not active in this round'; end if;
 if p_action='discard' then
  if t.phase<>'discard' or t.variation<>'discard' or jsonb_array_length(me.cards)<>4 or p_amount<0 or p_amount>3 then raise exception 'Choose one of your four cards to discard'; end if;
  cards:=me.cards-p_amount::int;
  update public.teen_patti_seats set cards=cards where id=me.id;
  if not exists(select 1 from public.teen_patti_seats where room_id=t.id and jsonb_array_length(cards)<>3) then
   update public.teen_patti_rooms set phase='betting',turn_seat=(select min(seat_no) from public.teen_patti_seats where room_id=t.id and seat_no>t.dealer_seat and is_connected) where id=t.id;
   if (select turn_seat from public.teen_patti_rooms where id=t.id) is null then update public.teen_patti_rooms set turn_seat=(select min(seat_no) from public.teen_patti_seats where room_id=t.id and is_connected) where id=t.id; end if;
  end if;
  return karden_private.tp_snapshot(t.code);
 end if;
 if t.phase<>'betting' then raise exception 'Wait until every player has discarded'; end if;
 if p_action not in ('assume') and me.seat_no<>t.turn_seat then raise exception 'It is not your turn'; end if;
 if p_action='assume' then
  if t.variation<>'assume' or p_assumed is null or me.assumed_card is not null then raise exception 'Assumed card is not available'; end if;
  if not (p_assumed ? 'rank' and p_assumed ? 'suit') or p_assumed->>'rank' not in ('A','2','3','4','5','6','7','8','9','10','J','Q','K') or p_assumed->>'suit' not in ('S','H','D','C') then raise exception 'Invalid assumed card'; end if;
  update public.teen_patti_seats set assumed_card=p_assumed where id=me.id;
  return karden_private.tp_snapshot(t.code);
 elsif p_action='see' then update public.teen_patti_seats set is_seen=true where id=me.id;
 elsif p_action='fold' then update public.teen_patti_seats set is_folded=true where id=me.id;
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
 elsif p_action='show' then
  best:=null; winner:=null;
  for s in select * from public.teen_patti_seats where room_id=t.id and not is_folded loop
   score:=karden_private.tp_hand_score(s.cards,t.variation,t.variation_config,s.assumed_card);
   if t.variation='muflis' then score:=jsonb_set(score,'{category}',to_jsonb(6-(score->>'category')::int)); end if;
   if best is null or (score->>'category')::int>(best->>'category')::int or ((score->>'category')::int=(best->>'category')::int and score->'tie'>best->'tie') then best:=score;winner:=s.user_id; end if;
  end loop;
  update public.karden_chip_wallets set balance=balance+t.pot,updated_at=now() where user_id=winner returning balance into bal;
  insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(winner,'teen_patti','pot_win',t.pot,bal,t.id);
  update public.teen_patti_rooms set phase='settled',status='finished',winner_id=winner,turn_seat=null,updated_at=now() where id=t.id;
 else
  select seat_no into nxt from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected and seat_no>me.seat_no order by seat_no limit 1;
  if nxt is null then select seat_no into nxt from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected order by seat_no limit 1; end if;
  update public.teen_patti_rooms set turn_seat=nxt,last_action_at=now(),updated_at=now() where id=t.id;
 end if;
 return karden_private.tp_snapshot(t.code);
end $$;
