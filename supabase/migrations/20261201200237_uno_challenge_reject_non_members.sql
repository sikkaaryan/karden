CREATE OR REPLACE FUNCTION public.uno_challenge(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  r public.uno_rooms;
  st jsonb;
  me uuid;
  offender uuid;
  idx int;
  hand jsonb;
  pile jsonb;
  n int;
  nextid uuid;
  seatno int;
begin
  select * into r
  from public.uno_rooms
  where code = upper(trim(p_code))
  for update;

  if not found then
    raise exception 'Room not found';
  end if;

  select id, seat into me, seatno
  from public.uno_players
  where room_id = r.id and user_id = auth.uid();

  if me is null then
    raise exception 'Not a room member';
  end if;

  select state into st
  from karden_private.uno_state
  where room_id = r.id
  for update;

  if not found or st is null then
    raise exception 'UNO state not found';
  end if;

  if st->>'pendingChallenge' is distinct from 'true'
     or st->>'challengeBy' is distinct from me::text then
    raise exception 'No challenge available';
  end if;

  offender := (st->>'wildFourPlayer')::uuid;

  if coalesce((st->>'wildFourHadColor')::boolean, false) then
    select ordinality - 1, value->'hand'
    into idx, hand
    from jsonb_array_elements(st->'players') with ordinality
    where value->>'id' = offender::text;

    if idx is null then
      raise exception 'Challenge player state not found';
    end if;

    pile := st->'drawPile';
    for n in 1..4 loop
      if jsonb_array_length(pile) > 0 then
        hand := hand || jsonb_build_array(pile->0);
        pile := pile - 0;
      end if;
    end loop;

    st := jsonb_set(st, array['players', idx::text, 'hand'], hand);
    st := jsonb_set(st, '{drawPile}', pile);
    nextid := me;
    st := jsonb_set(st, '{lastAction}', to_jsonb('Challenge successful — offender draws four'::text));
  else
    select ordinality - 1, value->'hand'
    into idx, hand
    from jsonb_array_elements(st->'players') with ordinality
    where value->>'id' = me::text;

    if idx is null then
      raise exception 'Challenger state state not found';
    end if;

    pile := st->'drawPile';
    for n in 1..6 loop
      if jsonb_array_length(pile) > 0 then
        hand := hand || jsonb_build_array(pile->0);
        pile := pile - 0;
      end if;
    end loop;

    st := jsonb_set(st, array['players', idx::text, 'hand'], hand);
    st := jsonb_set(st, '{drawPile}', pile);
    nextid := karden_private.uno_advance(r.id, seatno, coalesce((st->>'direction')::int, 1));
    st := jsonb_set(st, '{lastAction}', to_jsonb('Challenge failed — draw six'::text));
  end if;

  st := st - 'pendingChallenge' - 'challengeBy' - 'wildFourPlayer' - 'wildFourHadColor';
  st := jsonb_set(st, '{unoPending}', 'null'::jsonb);

  update karden_private.uno_state
  set state = st
  where room_id = r.id;

  update public.uno_rooms
  set current_player_id = nextid
  where id = r.id;

  return jsonb_build_object('challenged', true);
end
$function$;
