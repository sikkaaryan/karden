create or replace function public.uno_play(p_code text,p_card_id text,p_chosen_color text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid; seatno int; idx int; hand jsonb; card jsonb; top jsonb; active text; prev_active text; nextid uuid; dir int; v text; penalty int:=0; nextseat int; challenger uuid; my_count int; discard jsonb; pile jsonb;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into pid,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 if r.status<>'playing' or pid is null or pid<>r.current_player_id then raise exception 'Not your turn'; end if;
 select state into st from karden_private.uno_state where room_id=r.id for update;
 select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=pid::text;
 select value into card from jsonb_array_elements(hand) where value->>'id'=p_card_id;
 if card is null then raise exception 'Card not in your hand'; end if;
 top:=st->'discardPile'->(jsonb_array_length(st->'discardPile')-1); active:=st->>'activeColor'; prev_active:=active;
 if card->>'color'<>'wild' and card->>'color'<>active and card->>'value'<>top->>'value' then raise exception 'Card does not match'; end if;
 select coalesce(jsonb_agg(x),'[]') into hand from jsonb_array_elements(hand) x where x->>'id'<>p_card_id;
 my_count:=jsonb_array_length(hand); st:=jsonb_set(st,array['players',idx::text,'hand'],hand); st:=jsonb_set(st,'{discardPile}',(st->'discardPile')||jsonb_build_array(card)); st:=st-'drawnBy'-'drawnCard';
 v:=card->>'value'; dir:=coalesce((st->>'direction')::int,1);
 if card->>'color'='wild' then if p_chosen_color not in ('red','yellow','green','blue') then raise exception 'Choose a colour'; end if; active:=p_chosen_color; else active:=card->>'color'; end if;
 st:=jsonb_set(st,'{activeColor}',to_jsonb(active));
 select id into nextid from public.uno_players where room_id=r.id and seat>seatno order by seat limit 1;
 if dir=-1 then select id into nextid from public.uno_players where room_id=r.id and seat<seatno order by seat desc limit 1; end if;
 if nextid is null then select id into nextid from public.uno_players where room_id=r.id order by case when dir=1 then seat end,case when dir=-1 then seat end desc limit 1; end if;
 if v='Reverse' then dir:=-dir; st:=jsonb_set(st,'{direction}',to_jsonb(dir)); nextid:=karden_private.uno_advance(r.id,seatno,dir); if (select count(*) from public.uno_players where room_id=r.id)=2 then nextid:=pid; end if;
 elsif v='Skip' then select seat into nextseat from public.uno_players where id=nextid; nextid:=karden_private.uno_advance(r.id,nextseat,dir);
 elsif v='Draw 2' then penalty:=2;
 elsif v='Draw 4' then st:=jsonb_set(st,'{pendingChallenge}', 'true'); st:=jsonb_set(st,'{challengeBy}',to_jsonb(nextid::text)); st:=jsonb_set(st,'{wildFourPlayer}',to_jsonb(pid::text)); st:=jsonb_set(st,'{wildFourHadColor}',to_jsonb(exists(select 1 from jsonb_array_elements(st->'players'->idx->'hand') x where x->>'color'=prev_active)));
 end if;
 if penalty>0 then
  for idx in select ordinality-1 from jsonb_array_elements(st->'players') with ordinality where value->>'id'=nextid::text loop
   hand:=st->'players'->idx->'hand';
   for seatno in 1..penalty loop
    if jsonb_array_length(st->'drawPile')=0 then
     discard:=st->'discardPile';
     if jsonb_array_length(discard)<2 then exit; end if;
     select coalesce(jsonb_agg(value order by random()),'[]'::jsonb) into pile from jsonb_array_elements(discard-(jsonb_array_length(discard)-1)) as t(value);
     discard:=jsonb_build_array(discard->(jsonb_array_length(discard)-1));
     st:=jsonb_set(st,'{drawPile}',pile);
     st:=jsonb_set(st,'{discardPile}',discard);
    end if;
    hand:=hand||jsonb_build_array(st->'drawPile'->0);
    st:=jsonb_set(st,'{drawPile}',(st->'drawPile') - 0);
   end loop;
   st:=jsonb_set(st,array['players',idx::text,'hand'],hand);
  end loop;
  select seat into nextseat from public.uno_players where id=nextid; nextid:=karden_private.uno_advance(r.id,nextseat,dir);
 end if;
 if my_count=0 then
  update public.uno_players set score=score+(select coalesce(sum(case when h.value->>'value' in ('Skip','Reverse','Draw 2') then 20 when h.value->>'value'='Draw 4' then 50 when h.value->>'value'='Wild' then 50 else (h.value->>'value')::int end),0) from jsonb_array_elements(st->'players') as pl(value) cross join lateral jsonb_array_elements(pl.value->'hand') as h(value) where pl.value->>'id'<>pid::text) where id=pid returning score into penalty;
  st:=jsonb_set(st,'{winnerId}',to_jsonb(pid::text));
  if penalty>=r.target then update public.uno_rooms set status='finished' where id=r.id; else update public.uno_rooms set status='lobby',current_player_id=null where id=r.id; end if;
 end if;
 if my_count=1 then st:=jsonb_set(st,'{unoPending}',to_jsonb(pid::text)); else st:=jsonb_set(st,'{unoPending}','null'::jsonb); end if;
 st:=jsonb_set(st,'{lastAction}',to_jsonb('Card played'::text));
 update karden_private.uno_state set state=st where room_id=r.id;
 update public.uno_rooms set current_player_id=nextid,updated_at=now() where id=r.id and status='playing';
 return jsonb_build_object('played',true);
end $$;

notify pgrst, 'reload schema';
