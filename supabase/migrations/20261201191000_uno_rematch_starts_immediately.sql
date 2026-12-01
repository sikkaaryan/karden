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
  if clock_timestamp() < (st->>'roundEndedAt')::timestamptz + interval '10 seconds' then return jsonb_build_object('started',false,'wait',true); end if;
 elsif r.host_id<>auth.uid() and st->>'lastAction'<>'Rematch ready' then
  raise exception 'Host only';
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
 if r.status='playing' then return jsonb_build_object('rematch',false,'alreadyStarted',true); end if;
 if r.status<>'finished' then raise exception 'The match is not finished yet'; end if;
 update public.uno_players set score=0 where room_id=r.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'hand','[]'::jsonb) order by seat),'[]'::jsonb) into plist from public.uno_players where room_id=r.id;
 update karden_private.uno_state set state=jsonb_build_object('players',plist,'drawPile','[]'::jsonb,'discardPile','[]'::jsonb,'direction',1,'activeColor',null,'unoPending',null,'winnerId',null,'lastAction','Rematch ready') where room_id=r.id;
 update public.uno_rooms set status='lobby',current_player_id=null,updated_at=now() where id=r.id;
 perform public.uno_start(p_code);
 return jsonb_build_object('rematch',true);
end $$;
notify pgrst, 'reload schema';