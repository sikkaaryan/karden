-- Teen Patti gameplay corrections: private discard, reveal without consuming turn,
-- server-enforced blind/chaal increments, and side-show comparison.
do $$
declare v text;
begin
 v := pg_get_functiondef('karden_private.tp_snapshot(text)'::regprocedure);
 v := replace(v,
   $a$case when (s.user_id=u and (s.is_seen or t.phase='discard')) or t.phase='settled' then s.cards$a$,
   $b$case when (s.user_id=u and s.is_seen) or t.phase='settled' then s.cards$b$);
 v := replace(v,
   $a$jsonb_build_array(jsonb_build_object('hidden',true),jsonb_build_object('hidden',true),jsonb_build_object('hidden',true))$a$,
   $b$(select coalesce(jsonb_agg(jsonb_build_object('hidden',true)), '[]'::jsonb) from generate_series(1,jsonb_array_length(s.cards)))$b$);
 execute v;

 v := pg_get_functiondef('karden_private.tp_action(text,text,bigint,jsonb)'::regprocedure);
 v := replace(v,
   $a$if p_action='discard' then
  if t.phase<>'discard' or t.variation<>'discard' or jsonb_array_length(me.cards)<>4 or p_amount<0 or p_amount>3 then raise exception 'Choose one of your four cards to discard'; end if;$a$,
   $b$if p_action='see' then
  if t.phase not in ('betting','discard') then raise exception 'Cards cannot be seen now'; end if;
  update public.teen_patti_seats set is_seen=true where id=me.id;
  return karden_private.tp_snapshot(t.code);
 end if;
 if p_action='discard' then
  if t.phase<>'discard' or t.variation<>'discard' or not me.is_seen or jsonb_array_length(me.cards)<>4 or p_amount<0 or p_amount>3 then raise exception 'See your cards, then choose one to discard'; end if;$b$);
 v := replace(v,
   $a$if p_action='blind' and me.is_seen then raise exception 'You have seen your cards; use Chaal'; end if;
  cost:=case when p_action='blind' then t.current_bet else t.current_bet*2 end;
  if p_amount>0 then cost:=greatest(cost,p_amount); end if;
  if cost<1 then raise exception 'Invalid bet'; end if;$a$,
   $b$if p_action='blind' and me.is_seen then raise exception 'You have seen your cards; use Chaal'; end if;
  if p_action='chaal' and not me.is_seen then raise exception 'See your cards before playing Chaal'; end if;
  if p_action='chaal' and p_amount>0 and (p_amount<t.current_bet*2 or mod(p_amount,100)<>0) then raise exception 'Chaal must be at least double the table blind and raised in 100-chip steps'; end if;
  if p_action='blind' and p_amount>0 and (p_amount<t.current_bet or mod(p_amount,100)<>0) then raise exception 'Blind raise must use 100-chip steps'; end if;
  cost:=case when p_action='blind' then greatest(t.current_bet,p_amount) else greatest(t.current_bet*2,p_amount) end;
  if cost<1 then raise exception 'Invalid bet'; end if;$b$);
 v := replace(v,
   $a$update public.teen_patti_rooms set pot=pot+cost,current_bet=cost,last_action_at=now() where id=t.id;$a$,
   $b$update public.teen_patti_rooms set pot=pot+cost,current_bet=case when p_action='blind' then cost else current_bet end,last_action_at=now() where id=t.id;$b$);
 v := replace(v,
   $a$elsif p_action='see' then update public.teen_patti_seats set is_seen=true where id=me.id;
 elsif p_action='fold' then$a$,
   $b$elsif p_action='fold' then$b$);
 v := replace(v,
   $a$declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; me public.teen_patti_seats%rowtype; live int; nxt int; cost bigint; score jsonb; best jsonb; winner uuid; s record; bal bigint; v_cards jsonb;$a$,
   $b$declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; me public.teen_patti_seats%rowtype; opponent public.teen_patti_seats%rowtype; live int; nxt int; cost bigint; score jsonb; best jsonb; winner uuid; s record; bal bigint; v_cards jsonb;$b$);
 v := replace(v,
   $a$elsif p_action='show' then$a$,
   $b$elsif p_action='side_show' then
  select count(*) into live from public.teen_patti_seats where room_id=t.id and not is_folded;
  if live<3 then raise exception 'Side Show is available only with at least three players remaining'; end if;
  if not me.is_seen then raise exception 'See your cards before requesting a Side Show'; end if;
  select * into opponent from public.teen_patti_seats
   where room_id=t.id and not is_folded and seat_no<>me.seat_no and is_seen
   order by case when seat_no<me.seat_no then 0 else 1 end,
            case when seat_no<me.seat_no then seat_no end desc,
            case when seat_no>me.seat_no then seat_no end asc
   limit 1;
  if not found then raise exception 'No previous seen player is eligible for a Side Show'; end if;
  score:=karden_private.tp_hand_score(me.cards,t.variation,t.variation_config,me.assumed_card);
  best:=karden_private.tp_hand_score(opponent.cards,t.variation,t.variation_config,opponent.assumed_card);
  if t.variation='muflis' then
   score:=jsonb_set(score,'{category}',to_jsonb(6-(score->>'category')::int));
   best:=jsonb_set(best,'{category}',to_jsonb(6-(best->>'category')::int));
  end if;
  if (score->>'category')::int>(best->>'category')::int or ((score->>'category')::int=(best->>'category')::int and score->'tie'>best->'tie') then
   update public.teen_patti_seats set is_folded=true where id=opponent.id;
  else
   update public.teen_patti_seats set is_folded=true where id=me.id;
  end if;
 elsif p_action='show' then$b$);
 execute v;
end $$;
