-- Consensus rematch: all players are carried into a fresh game when everyone votes.
-- If the 30-second window expires, only the original host receives a fresh lobby.

create or replace function karden_private.karden_create_rematch_room(p_old_room_id uuid, p_host_only boolean)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_old public.karden_rooms;
  v_new public.karden_rooms;
  v_code text;
  v_state jsonb;
  v_players jsonb;
  v_included jsonb;
begin
  select * into v_old from public.karden_rooms where id=p_old_room_id for update;
  if not found or v_old.status <> 'finished' then raise exception 'This match is not finished'; end if;
  loop
    v_code:=upper(substr(md5(random()::text||clock_timestamp()::text),1,6));
    exit when not exists(select 1 from public.karden_rooms where code=v_code);
  end loop;
  insert into public.karden_rooms(code,host_id,config) values(v_code,v_old.host_id,v_old.config) returning * into v_new;
  if p_host_only then
    insert into public.karden_players(room_id,user_id,display_name,avatar,seat,cumulative_score,eliminated,connected)
    select v_new.id,user_id,display_name,avatar,1,0,false,true
    from public.karden_players where room_id=v_old.id and user_id=v_old.host_id;
  else
    insert into public.karden_players(room_id,user_id,display_name,avatar,seat,cumulative_score,eliminated,connected)
    select v_new.id,user_id,display_name,avatar,
      row_number() over(order by case when user_id=v_old.host_id then 0 else 1 end,seat),
      0,false,true
    from public.karden_players where room_id=v_old.id
    order by case when user_id=v_old.host_id then 0 else 1 end,seat;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('playerId',id,'hand','[]'::jsonb,'total',0) order by seat),'[]'::jsonb)
  into v_players from public.karden_players where room_id=v_new.id;
  insert into karden_private.room_state(room_id,state,updated_at)
  values(v_new.id,jsonb_build_object('players',v_players,'drawPile','[]'::jsonb,'discardPile','[]'::jsonb,
    'pendingCard',null,'pendingBy',null,'callerId',null,'lastAction','Rematch lobby created'),now());
  select coalesce(jsonb_agg(user_id::text order by seat),'[]'::jsonb)
  into v_included from public.karden_players where room_id=v_new.id;
  if not p_host_only then perform karden_private.karden_start_game(v_code); end if;
  return jsonb_build_object('roomId',v_new.id,'code',v_code,'started',not p_host_only,
    'includedUserIds',v_included,'playerCount',(select count(*) from public.karden_players where room_id=v_new.id));
end
$function$;
revoke all on function karden_private.karden_create_rematch_room(uuid,boolean) from public,anon,authenticated;

create or replace function karden_private.karden_rematch_vote(p_code text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_room public.karden_rooms;
  v_me public.karden_players;
  v_state jsonb;
  v_rematch jsonb;
  v_votes jsonb;
  v_total integer;
  v_voted integer;
  v_new jsonb;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select * into v_room from public.karden_rooms where code=upper(trim(p_code)) for update;
  if not found or v_room.status <> 'finished' then raise exception 'This match is not finished'; end if;
  select * into v_me from public.karden_players where room_id=v_room.id and user_id=auth.uid();
  if not found then raise exception 'You are not a player in this match'; end if;
  select state into v_state from karden_private.room_state where room_id=v_room.id for update;
  v_rematch:=coalesce(v_state->'rematch',jsonb_build_object(
    'votes','{}'::jsonb,'deadline',to_jsonb(now()+interval '30 seconds'),
    'startedAt',to_jsonb(now()),'newRoomCode',null
  ));
  if v_rematch->>'newRoomCode' is not null then
    return jsonb_build_object('alreadyCreated',true,'newRoomCode',v_rematch->>'newRoomCode');
  end if;
  v_votes:=coalesce(v_rematch->'votes','{}'::jsonb);
  v_votes:=jsonb_set(v_votes,array[auth.uid()::text],'true'::jsonb,true);
  v_rematch:=jsonb_set(v_rematch,'{votes}',v_votes);
  select count(*) into v_total from public.karden_players where room_id=v_room.id;
  select count(*) into v_voted from jsonb_object_keys(v_votes);
  v_state:=jsonb_set(v_state,'{rematch}',v_rematch);
  update karden_private.room_state set state=v_state,updated_at=now() where room_id=v_room.id;
  if v_voted=v_total then
    v_new:=karden_private.karden_create_rematch_room(v_room.id,false);
    v_rematch:=jsonb_set(v_rematch,'{newRoomCode}',to_jsonb(v_new->>'code'));
    v_rematch:=jsonb_set(v_rematch,'{includedUserIds}',v_new->'includedUserIds');
    v_rematch:=jsonb_set(v_rematch,'{completedAt}',to_jsonb(now()));
    v_state:=jsonb_set(v_state,'{rematch}',v_rematch);
    update karden_private.room_state set state=v_state,updated_at=now() where room_id=v_room.id;
    return jsonb_build_object('allReady',true,'newRoomCode',v_new->>'code','started',true);
  end if;
  return jsonb_build_object('allReady',false,'votes',v_voted,'total',v_total,'deadline',v_rematch->>'deadline');
end
$function$;
revoke all on function karden_private.karden_rematch_vote(text) from public,anon;
grant execute on function karden_private.karden_rematch_vote(text) to authenticated;

create or replace function karden_private.karden_rematch_finalize(p_code text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_room public.karden_rooms;
  v_state jsonb;
  v_rematch jsonb;
  v_new jsonb;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select * into v_room from public.karden_rooms where code=upper(trim(p_code)) for update;
  if not found or v_room.status <> 'finished' then raise exception 'This match is not finished'; end if;
  if v_room.host_id <> auth.uid() then raise exception 'Only the host can continue alone'; end if;
  select state into v_state from karden_private.room_state where room_id=v_room.id for update;
  v_rematch:=v_state->'rematch';
  if v_rematch is null then raise exception 'The host must request a rematch first'; end if;
  if v_rematch->>'newRoomCode' is not null then return jsonb_build_object('alreadyCreated',true,'newRoomCode',v_rematch->>'newRoomCode'); end if;
  if now() < (v_rematch->>'deadline')::timestamptz then raise exception 'The 30-second rematch window is still open'; end if;
  v_new:=karden_private.karden_create_rematch_room(v_room.id,true);
  v_rematch:=jsonb_set(v_rematch,'{newRoomCode}',to_jsonb(v_new->>'code'));
  v_rematch:=jsonb_set(v_rematch,'{includedUserIds}',v_new->'includedUserIds');
  v_rematch:=jsonb_set(v_rematch,'{completedAt}',to_jsonb(now()));
  v_rematch:=jsonb_set(v_rematch,'{hostContinuedAlone}','true'::jsonb);
  v_state:=jsonb_set(v_state,'{rematch}',v_rematch);
  update karden_private.room_state set state=v_state,updated_at=now() where room_id=v_room.id;
  return jsonb_build_object('allReady',false,'newRoomCode',v_new->>'code','started',false,'playerCount',1);
end
$function$;
revoke all on function karden_private.karden_rematch_finalize(text) from public,anon;
grant execute on function karden_private.karden_rematch_finalize(text) to authenticated;

create or replace function public.karden_rematch_vote(p_code text)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_rematch_vote($1); $function$;
revoke all on function public.karden_rematch_vote(text) from public,anon;
grant execute on function public.karden_rematch_vote(text) to authenticated;
create or replace function public.karden_rematch_finalize(p_code text)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_rematch_finalize($1); $function$;
revoke all on function public.karden_rematch_finalize(text) from public,anon;
grant execute on function public.karden_rematch_finalize(text) to authenticated;

create or replace function karden_private.karden_room_snapshot(p_code text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_uid uuid:=auth.uid();
  v_room public.karden_rooms;
  v_me public.karden_players;
  v_state jsonb;
  v_hand jsonb;
  v_players jsonb;
  v_messages jsonb;
  v_rematch jsonb;
  v_waiting jsonb;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  select * into v_room from public.karden_rooms where code=upper(trim(p_code));
  if not found then raise exception 'Room not found'; end if;
  select * into v_me from public.karden_players where room_id=v_room.id and user_id=v_uid;
  if not found then raise exception 'You are not a player in this room'; end if;
  select state into v_state from karden_private.room_state where room_id=v_room.id;
  select coalesce((select x.value->'hand' from jsonb_array_elements(v_state->'players') x(value) where x.value->>'playerId'=v_me.id::text),'[]'::jsonb) into v_hand;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',pl.id,'name',pl.display_name,'avatar',pl.avatar,'seat',pl.seat,
    'score',pl.cumulative_score,'eliminated',pl.eliminated,'connected',pl.connected,
    'cardCount',coalesce(jsonb_array_length((select x.value->'hand' from jsonb_array_elements(v_state->'players') x(value) where x.value->>'playerId'=pl.id::text)),0),
    'isHost',pl.user_id=v_room.host_id
  ) order by pl.seat),'[]'::jsonb) into v_players from public.karden_players pl where pl.room_id=v_room.id;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'playerId',m.player_id,'name',p.display_name,'body',m.body,'kind',m.kind,'createdAt',m.created_at) order by m.created_at),'[]'::jsonb)
  into v_messages from (select * from public.karden_messages where room_id=v_room.id order by created_at desc limit 40) m
  join public.karden_players p on p.id=m.player_id;
  v_rematch:=v_state->'rematch';
  if v_rematch is not null then
    select coalesce(jsonb_agg(pl.display_name order by pl.seat),'[]'::jsonb) into v_waiting
    from public.karden_players pl
    where pl.room_id=v_room.id and coalesce(v_rematch->'votes','{}'::jsonb)->>pl.user_id::text is distinct from 'true';
    v_rematch:=v_rematch||jsonb_build_object(
      'votesCount',(select count(*) from jsonb_object_keys(coalesce(v_rematch->'votes','{}'::jsonb))),
      'totalPlayers',(select count(*) from public.karden_players where room_id=v_room.id),
      'waitingNames',v_waiting,
      'included',coalesce(v_rematch->'includedUserIds','[]'::jsonb) @> to_jsonb(v_me.user_id::text)
    );
  end if;
  return jsonb_build_object(
    'roomId',v_room.id,'code',v_room.code,'status',v_room.status,'config',v_room.config,
    'round',v_room.round_number,'currentPlayerId',v_room.current_player_id,
    'turnDeadline',v_room.turn_deadline,'players',v_players,
    'me',jsonb_build_object('id',v_me.id,'hand',v_hand),
    'drawCount',coalesce(jsonb_array_length(v_state->'drawPile'),0),
    'topDiscard',case when coalesce(jsonb_array_length(v_state->'discardPile'),0)>0 then v_state->'discardPile'->(jsonb_array_length(v_state->'discardPile')-1) else null end,
    'lastAction',v_state->'lastAction','phase',coalesce(v_state->>'phase','playing'),
    'roundResult',v_state->'roundResult','pendingPick',v_state->>'pendingBy'=v_me.id::text,
    'handTotal',coalesce((select sum((x.value->>'value')::integer) from jsonb_array_elements(v_hand) x(value)),0),
    'messages',v_messages,'rematch',v_rematch
  );
end
$function$;
revoke all on function karden_private.karden_room_snapshot(text) from public,anon;
grant execute on function karden_private.karden_room_snapshot(text) to authenticated;
create or replace function public.karden_room_snapshot(p_code text)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_room_snapshot($1); $function$;
revoke all on function public.karden_room_snapshot(text) from public,anon;
grant execute on function public.karden_room_snapshot(text) to authenticated;
