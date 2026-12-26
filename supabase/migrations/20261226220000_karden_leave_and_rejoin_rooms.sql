-- Preserve a player's membership and game state when they explicitly leave.
create or replace function karden_private.karden_leave_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_room public.karden_rooms; v_player public.karden_players;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select * into v_room from public.karden_rooms where code=upper(trim(p_code)) for update;
  if not found then raise exception 'Room not found'; end if;
  select * into v_player from public.karden_players
    where room_id=v_room.id and user_id=auth.uid() and not eliminated;
  if not found then raise exception 'You are not an active member of this room'; end if;
  update public.karden_players
    set connected=false,last_seen_at=now()-interval '2 minutes'
    where id=v_player.id;
  return jsonb_build_object('left',true,'roomCode',v_room.code,'playerId',v_player.id);
end
$function$;
revoke all on function karden_private.karden_leave_room(text) from public,anon,authenticated;
grant execute on function karden_private.karden_leave_room(text) to authenticated;

create or replace function karden_private.karden_rejoin_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_room public.karden_rooms; v_player public.karden_players;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select * into v_room from public.karden_rooms where code=upper(trim(p_code)) for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.status not in ('lobby','playing','paused') then raise exception 'This room is no longer active'; end if;
  select * into v_player from public.karden_players
    where room_id=v_room.id and user_id=auth.uid() and not eliminated;
  if not found then raise exception 'Your seat is no longer available in this room'; end if;
  update public.karden_players set connected=true,last_seen_at=now() where id=v_player.id;
  return jsonb_build_object('roomId',v_room.id,'code',v_room.code,'playerId',v_player.id,'status',v_room.status);
end
$function$;
revoke all on function karden_private.karden_rejoin_room(text) from public,anon,authenticated;
grant execute on function karden_private.karden_rejoin_room(text) to authenticated;

create or replace function public.karden_leave_room(p_code text)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_leave_room($1); $function$;
revoke all on function public.karden_leave_room(text) from public,anon;
grant execute on function public.karden_leave_room(text) to authenticated;

create or replace function public.karden_rejoin_room(p_code text)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_rejoin_room($1); $function$;
revoke all on function public.karden_rejoin_room(text) from public,anon;
grant execute on function public.karden_rejoin_room(text) to authenticated;

create or replace function karden_private.karden_my_active_rooms()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'code',r.code,'status',r.status,'round',r.round_number,
    'seat',p.seat,'playerName',p.display_name,
    'playerCount',(select count(*) from public.karden_players px where px.room_id=r.id and not px.eliminated),
    'maxPlayers',(r.config->>'maxPlayers')::integer,
    'lastSeenAt',p.last_seen_at
  ) order by r.updated_at desc),'[]'::jsonb)
  into v_result
  from public.karden_players p
  join public.karden_rooms r on r.id=p.room_id
  where p.user_id=auth.uid() and not p.eliminated
    and r.status in ('lobby','playing','paused');
  return v_result;
end
$function$;
revoke all on function karden_private.karden_my_active_rooms() from public,anon,authenticated;
grant execute on function karden_private.karden_my_active_rooms() to authenticated;

create or replace function public.karden_my_active_rooms()
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_my_active_rooms(); $function$;
revoke all on function public.karden_my_active_rooms() from public,anon;
grant execute on function public.karden_my_active_rooms() to authenticated;
