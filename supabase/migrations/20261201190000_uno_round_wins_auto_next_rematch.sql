-- UNO round results, server-timed automatic next round, and same-room rematch.

create or replace function karden_private.uno_stamp_round_end()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.state->>'winnerId' is not null
    and old.state->>'winnerId' is distinct from new.state->>'winnerId' then
  new.state:=jsonb_set(new.state,'{roundEndedAt}',to_jsonb(clock_timestamp()),true);
 elsif new.state->>'winnerId' is null then
  new.state:=new.state-'roundEndedAt';
 end if;
 return new;
end
$$;
drop trigger if exists uno_stamp_round_end on karden_private.uno_state;
create trigger uno_stamp_round_end before update of state on karden_private.uno_state
for each row execute function karden_private.uno_stamp_round_end();

create or replace function public.uno_snapshot(p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; me uuid; myhand jsonb; top jsonb; ps jsonb;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Room not found'; end if;
 select id into me from public.uno_players where room_id=r.id and user_id=auth.uid();
 if me is null then raise exception 'Not a room member'; end if;
 select state into st from karden_private.uno_state where room_id=r.id;
 select coalesce(x->'hand','[]'::jsonb) into myhand from jsonb_array_elements(coalesce(st->'players','[]'::jsonb)) x where x->>'id'=me::text;
 select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'seat',p.seat,'score',p.score,'isHost',p.user_id=r.host_id,'cardCount',coalesce(jsonb_array_length(x->'hand'),0)))
 into ps from public.uno_players p left join lateral (select value x from jsonb_array_elements(coalesce(st->'players','[]'::jsonb)) where value->>'id'=p.id::text) q on true where p.room_id=r.id;
 top:=st->'discardPile'->(jsonb_array_length(coalesce(st->'discardPile','[]'::jsonb))-1);
 return jsonb_build_object('roomId',r.id,'code',r.code,'status',r.status,'target',r.target,'players',coalesce(ps,'[]'::jsonb),'hand',coalesce(myhand,'[]'::jsonb),'top',top,'drawCount',jsonb_array_length(coalesce(st->'drawPile','[]'::jsonb)),'currentPlayerId',r.current_player_id,'meId',me,'direction',coalesce((st->>'direction')::int,1),'activeColor',st->>'activeColor','unoPending',st->>'unoPending','winnerId',st->>'winnerId','roundEndedAt',st->>'roundEndedAt','lastAction',st->>'lastAction','pendingChallenge',coalesce((st->>'pendingChallenge')::boolean,false),'challengeBy',st->>'challengeBy');
end $$;

create or replace function public.uno_start(p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; deck jsonb; plist jsonb:='[]'::jsonb; p record; i int; top jsonb; pid uuid; cnt int;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Room not found'; end if;
 select id into pid from public.uno_players where room_id=r.id and user_id=auth.uid();
 if pid is null then raise exception 'Not a room member'; end if;
 if r.status='playing' then return jsonb_build_object('started',false,'alreadyStarted',true); end if;
 if r.status<>'lobby' then raise exception 'Match is finished; request a rematch'; end if;
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if st->>'winnerId' is not null then
  if st->>'roundEndedAt' is null then raise exception 'Round result is not ready'; end if;
  if clock_timestamp() < (st->>'roundEndedAt')::timestamptz + interval '10 seconds' then raise exception 'Next round starts after the 10-second break'; end if;
 else
  if r.host_id<>auth.uid() then raise exception 'Host only'; end if;
 end if;
 select count(*) into cnt from public.uno_players where room_id=r.id;
 if cnt<2 then raise exception 'At least two players required'; end if;
 select coalesce(jsonb_agg(value order by random()),'[]'::jsonb) into deck from jsonb_array_elements(karden_private.uno_deck()) as t(value);
 for p in select * from public.uno_players where room_id=r.id order by seat loop
  st:=jsonb_build_object('id',p.id,'hand','[]'::jsonb);
  for i in 1..7 loop st:=jsonb_set(st,'{hand}',(st->'hand')||jsonb_build_array(deck->0)); deck:=deck-0; end loop;
  plist:=plist||jsonb_build_array(st);
 end loop;
 top:=deck->0; deck:=deck-0;
 while top->>'color'='wild' loop deck:=deck||jsonb_build_array(top); top:=deck->0; deck:=deck-0; end loop;
 update karden_private.uno_state set state=jsonb_build_object('players',plist,'drawPile',deck,'discardPile',jsonb_build_array(top),'direction',1,'activeColor',top->>'color','unoPending',null,'winnerId',null,'lastAction','Round started') where room_id=r.id;
 select id into pid from public.uno_players where room_id=r.id order by seat limit 1;
 update public.uno_rooms set status='playing',current_player_id=pid,updated_at=now() where id=r.id;
 return jsonb_build_object('started',true);
end $$;

create or replace function public.uno_rematch(p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; pid uuid; plist jsonb;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 if not found then raise exception 'Room not found'; end if;
 select id into pid from public.uno_players where room_id=r.id and user_id=auth.uid();
 if pid is null then raise exception 'Not a room member'; end if;
 if r.status<>'finished' then raise exception 'The match is not finished yet'; end if;
 update public.uno_players set score=0 where room_id=r.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'hand','[]'::jsonb) order by seat),'[]'::jsonb) into plist from public.uno_players where room_id=r.id;
 update karden_private.uno_state set state=jsonb_build_object('players',plist,'drawPile','[]'::jsonb,'discardPile','[]'::jsonb,'direction',1,'activeColor',null,'unoPending',null,'winnerId',null,'lastAction','Rematch ready') where room_id=r.id;
 update public.uno_rooms set status='lobby',current_player_id=null,updated_at=now() where id=r.id;
 return jsonb_build_object('rematch',true);
end $$;

revoke all on function public.uno_start(text),public.uno_snapshot(text),public.uno_rematch(text) from public,anon;
grant execute on function public.uno_start(text),public.uno_snapshot(text),public.uno_rematch(text) to authenticated;
notify pgrst, 'reload schema';