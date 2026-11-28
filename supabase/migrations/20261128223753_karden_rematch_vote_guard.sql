-- Close the consensus window at the 30-second deadline and expose only the
-- current player's own vote state in the room snapshot.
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
  if now() > (v_rematch->>'deadline')::timestamptz then
    return jsonb_build_object('expired',true,'message','The rematch window has closed. The host will continue alone.');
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

create or replace function public.karden_room_snapshot(p_code text)
returns jsonb language plpgsql set search_path to ''
as $function$
declare
  v_snapshot jsonb;
  v_rematch jsonb;
begin
  v_snapshot:=karden_private.karden_room_snapshot(p_code);
  v_rematch:=v_snapshot->'rematch';
  if v_rematch is not null then
    v_rematch:=v_rematch||jsonb_build_object(
      'hasVoted',coalesce(v_rematch->'votes'->>auth.uid()::text,'false')='true'
    );
    v_snapshot:=jsonb_set(v_snapshot,'{rematch}',v_rematch);
  end if;
  return v_snapshot;
end
$function$;
revoke all on function public.karden_room_snapshot(text) from public,anon;
grant execute on function public.karden_room_snapshot(text) to authenticated;
