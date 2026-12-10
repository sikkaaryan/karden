-- The profile row is the canonical identity. Room-player snapshots must not overwrite it.
create or replace function karden_private.sync_profile_from_player()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.karden_profiles(user_id, display_name, avatar)
  values(new.user_id, new.display_name, new.avatar)
  on conflict(user_id) do nothing;
  return new;
end
$function$;

create or replace function karden_private.record_completed_game_stats()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_state jsonb;
  v_survivors integer;
  v_winner uuid;
  v_player record;
begin
  if new.status <> 'finished' or old.status = 'finished' then
    return new;
  end if;

  select state into v_state
  from karden_private.room_state
  where room_id=new.id
  for update;

  if coalesce(v_state->>'lastAction','') = 'The host ended the room'
     or coalesce(v_state->>'statsRecorded','false') = 'true' then
    return new;
  end if;

  select count(*) into v_survivors
  from public.karden_players
  where room_id=new.id and not eliminated;

  select id into v_winner
  from public.karden_players
  where room_id=new.id and not eliminated
  order by seat
  limit 1;

  for v_player in
    select user_id, display_name, avatar, id, eliminated
    from public.karden_players
    where room_id=new.id
  loop
    insert into public.karden_profiles(
      user_id, display_name, avatar, games_played, wins, losses, draws
    )
    values (
      v_player.user_id, v_player.display_name, v_player.avatar, 1,
      case when v_survivors=1 and v_player.id=v_winner then 1 else 0 end,
      case when v_survivors=1 and v_player.eliminated then 1 else 0 end,
      case when v_survivors=0 then 1 else 0 end
    )
    on conflict(user_id) do update set
      games_played=public.karden_profiles.games_played+1,
      wins=public.karden_profiles.wins+excluded.wins,
      losses=public.karden_profiles.losses+excluded.losses,
      draws=public.karden_profiles.draws+excluded.draws,
      updated_at=now();
  end loop;

  update karden_private.room_state
  set state=jsonb_set(coalesce(state,'{}'::jsonb),'{statsRecorded}','true'::jsonb),
      updated_at=now()
  where room_id=new.id;

  return new;
end
$function$;
