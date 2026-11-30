create or replace function public.uno_draw(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid; idx int; hand jsonb; pile jsonb; discard jsonb; card jsonb; seatno int; nxt uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into pid,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 if r.status<>'playing' or pid is null or pid<>r.current_player_id then raise exception 'Not your turn'; end if;
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if st->>'unoPending' is not null then raise exception 'Call or challenge UNO before continuing'; end if;
 if st->>'pendingChallenge'='true' and st->>'challengeBy'=pid::text then raise exception 'Challenge or accept the Draw Four first'; end if;
 select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=pid::text;
 pile:=st->'drawPile'; discard:=st->'discardPile';
 if jsonb_array_length(pile)=0 then
  if jsonb_array_length(discard)<2 then raise exception 'No cards left'; end if;
  select coalesce(jsonb_agg(value order by random()),'[]'::jsonb) into pile from jsonb_array_elements(discard-(jsonb_array_length(discard)-1)) as t(value);
  discard:=jsonb_build_array(discard->(jsonb_array_length(discard)-1)); st:=jsonb_set(st,'{discardPile}',discard);
 end if;
 card:=pile->0; pile:=pile-0; hand:=hand||jsonb_build_array(card);
 st:=jsonb_set(st,array['players',idx::text,'hand'],hand); st:=jsonb_set(st,'{drawPile}',pile);
 st:=jsonb_set(st,'{drawnBy}',to_jsonb(pid::text)); st:=jsonb_set(st,'{drawnCard}',to_jsonb(card->>'id'));
 st:=jsonb_set(st,'{lastAction}',to_jsonb('Card drawn'::text));
 update karden_private.uno_state set state=st where room_id=r.id;
 return jsonb_build_object('drawn',true);
end $$;
