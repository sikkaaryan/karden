-- Keep a room only while at least one player row remains.
create or replace function karden_private.delete_empty_room_after_player_delete()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from public.karden_rooms r
  where r.id = old.room_id
    and not exists (
      select 1 from public.karden_players p where p.room_id = old.room_id
    );
  return old;
end
$function$;

revoke all on function karden_private.delete_empty_room_after_player_delete() from public, anon, authenticated;

drop trigger if exists karden_delete_empty_room_after_player_delete on public.karden_players;
create trigger karden_delete_empty_room_after_player_delete
after delete on public.karden_players
for each row execute function karden_private.delete_empty_room_after_player_delete();

-- Clean up any orphaned rooms left behind by older player-removal flows.
delete from public.karden_rooms r
where not exists (
  select 1 from public.karden_players p where p.room_id = r.id
);

-- A previous table is resumable only while at least one other non-eliminated
-- player still has a seat in that room. Disconnected players remain eligible.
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
    'playerCount',(
      select count(*) from public.karden_players px
      where px.room_id=r.id and not px.eliminated
    ),
    'maxPlayers',(r.config->>'maxPlayers')::integer,
    'lastSeenAt',p.last_seen_at
  ) order by r.updated_at desc),'[]'::jsonb)
  into v_result
  from public.karden_players p
  join public.karden_rooms r on r.id=p.room_id
  where p.user_id=auth.uid() and not p.eliminated
    and r.status in ('lobby','playing','paused')
    and exists (
      select 1 from public.karden_players other_player
      where other_player.room_id=r.id
        and other_player.id<>p.id
        and not other_player.eliminated
    );

  return v_result;
end
$function$;

revoke all on function karden_private.karden_my_active_rooms() from public,anon,authenticated;
grant execute on function karden_private.karden_my_active_rooms() to authenticated;

create or replace function public.karden_my_active_rooms()
returns jsonb
language sql
set search_path to ''
as $function$
  select karden_private.karden_my_active_rooms();
$function$;

revoke all on function public.karden_my_active_rooms() from public,anon;
grant execute on function public.karden_my_active_rooms() to authenticated;
