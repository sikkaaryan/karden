-- UNO authorization regression test.
-- Run as the database owner (for example, in the Supabase SQL editor).
-- The single DO statement is atomic: it creates synthetic fixtures, asserts
-- authorization and challenge outcomes, then deletes every fixture before exit.
-- It sets the same request.jwt.claim.sub value consumed by auth.uid(); it does
-- not create auth users, apply DDL, or persist test rooms.

DO $uno_challenge_authorization_test$
DECLARE
  f record;
  definition text;
  guard_ok boolean;
  rpc_count integer;

  user_offender uuid := gen_random_uuid();
  user_challenger uuid := gen_random_uuid();
  user_nonmember uuid := gen_random_uuid();

  room_nonmember uuid := gen_random_uuid();
  room_success uuid := gen_random_uuid();
  room_failure uuid := gen_random_uuid();

  p1 uuid := gen_random_uuid();
  p2 uuid := gen_random_uuid();
  p3 uuid := gen_random_uuid();
  p4 uuid := gen_random_uuid();
  p5 uuid := gen_random_uuid();
  p6 uuid := gen_random_uuid();

  code_nonmember text;
  code_success text;
  code_failure text;
  draw_pile jsonb;
  discard_pile jsonb;
  st jsonb;
  current_id uuid;
BEGIN
  -- Fail closed if the UNO RPC inventory changes or any RPC loses its
  -- auth.uid() identity check, safe search_path, or intended EXECUTE grants.
  SELECT count(*) INTO rpc_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname LIKE 'uno\_%' ESCAPE '\';

  IF rpc_count <> 14 THEN
    RAISE EXCEPTION 'UNO RPC inventory changed (expected 14, found %); review new/removed RPCs', rpc_count;
  END IF;

  FOR f IN
    SELECT p.oid, p.proname, p.prosecdef, p.proconfig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname LIKE 'uno\_%' ESCAPE '\'
  LOOP
    definition := lower(pg_get_functiondef(f.oid));

    IF NOT f.prosecdef THEN
      RAISE EXCEPTION 'UNO RPC % is no longer SECURITY DEFINER; review its access model', f.proname;
    END IF;
    IF array_position(f.proconfig, 'search_path=""') IS NULL THEN
      RAISE EXCEPTION 'UNO RPC % is missing an empty search_path', f.proname;
    END IF;
    IF position('auth.uid()' IN definition) = 0 THEN
      RAISE EXCEPTION 'UNO RPC % no longer binds its caller to auth.uid()', f.proname;
    END IF;
    IF NOT has_function_privilege('authenticated', f.oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'Authenticated users cannot execute UNO RPC %', f.proname;
    END IF;
    IF has_function_privilege('anon', f.oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'Anonymous users can execute UNO RPC %', f.proname;
    END IF;

    guard_ok := CASE
      WHEN f.proname IN ('uno_accept_draw4', 'uno_burst', 'uno_challenge', 'uno_snapshot')
        THEN definition LIKE '%me is null%'
      WHEN f.proname IN ('uno_call', 'uno_draw', 'uno_pass', 'uno_play', 'uno_rematch', 'uno_start', 'uno_chat_send')
        THEN definition LIKE '%pid is null%'
      WHEN f.proname IN ('uno_create_room', 'uno_join_room')
        THEN definition LIKE '%uid is null%'
      WHEN f.proname = 'uno_chat_list'
        THEN definition LIKE '%rid is null%' AND definition LIKE '%not exists%'
      ELSE false
    END;

    IF NOT guard_ok THEN
      RAISE EXCEPTION 'UNO RPC % is missing its reviewed caller/membership guard', f.proname;
    END IF;

    IF f.proname = 'uno_challenge'
       AND position('is distinct from' IN definition) = 0 THEN
      RAISE EXCEPTION 'uno_challenge must use NULL-safe pending-challenge comparisons';
    END IF;
  END LOOP;

  LOOP
    code_nonmember := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.uno_rooms WHERE code = code_nonmember);
  END LOOP;
  LOOP
    code_success := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    EXIT WHEN code_success <> code_nonmember
      AND NOT EXISTS (SELECT 1 FROM public.uno_rooms WHERE code = code_success);
  END LOOP;
  LOOP
    code_failure := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    EXIT WHEN code_failure NOT IN (code_nonmember, code_success)
      AND NOT EXISTS (SELECT 1 FROM public.uno_rooms WHERE code = code_failure);
  END LOOP;

  draw_pile := jsonb_build_array(
    jsonb_build_object('id','draw-1','color','green','value','1'),
    jsonb_build_object('id','draw-2','color','yellow','value','2'),
    jsonb_build_object('id','draw-3','color','blue','value','3'),
    jsonb_build_object('id','draw-4','color','red','value','4'),
    jsonb_build_object('id','draw-5','color','green','value','5'),
    jsonb_build_object('id','draw-6','color','yellow','value','6'),
    jsonb_build_object('id','draw-7','color','blue','value','7'),
    jsonb_build_object('id','draw-8','color','red','value','8')
  );
  discard_pile := jsonb_build_array(
    jsonb_build_object('id','top-card','color','red','value','8')
  );

  INSERT INTO public.uno_rooms(id, code, host_id, status, target, max_players, current_player_id)
  VALUES
    (room_nonmember, code_nonmember, user_offender, 'playing', 500, 2, p2),
    (room_success, code_success, user_offender, 'playing', 500, 2, p4),
    (room_failure, code_failure, user_offender, 'playing', 500, 2, p6);

  INSERT INTO public.uno_players(id, room_id, user_id, display_name, seat)
  VALUES
    (p1, room_nonmember, user_offender, 'Offender', 1),
    (p2, room_nonmember, user_challenger, 'Challenger', 2),
    (p3, room_success, user_offender, 'Offender', 1),
    (p4, room_success, user_challenger, 'Challenger', 2),
    (p5, room_failure, user_offender, 'Offender', 1),
    (p6, room_failure, user_challenger, 'Challenger', 2);

  INSERT INTO karden_private.uno_state(room_id, state)
  VALUES
    (room_nonmember, jsonb_build_object(
      'players', jsonb_build_array(
        jsonb_build_object('id',p1::text,'hand',jsonb_build_array(jsonb_build_object('id','offender-card','color','red','value','5'))),
        jsonb_build_object('id',p2::text,'hand',jsonb_build_array(jsonb_build_object('id','challenger-card','color','blue','value','7')))
      ),
      'drawPile',draw_pile,'discardPile',discard_pile,'direction',1,'activeColor','red',
      'pendingChallenge',true,'challengeBy',p2::text,'wildFourPlayer',p1::text,
      'wildFourHadColor',true,'lastAction','fixture'
    )),
    (room_success, jsonb_build_object(
      'players', jsonb_build_array(
        jsonb_build_object('id',p3::text,'hand',jsonb_build_array(jsonb_build_object('id','offender-card','color','red','value','5'))),
        jsonb_build_object('id',p4::text,'hand',jsonb_build_array(jsonb_build_object('id','challenger-card','color','blue','value','7')))
      ),
      'drawPile',draw_pile,'discardPile',discard_pile,'direction',1,'activeColor','red',
      'pendingChallenge',true,'challengeBy',p4::text,'wildFourPlayer',p3::text,
      'wildFourHadColor',true,'lastAction','fixture'
    )),
    (room_failure, jsonb_build_object(
      'players', jsonb_build_array(
        jsonb_build_object('id',p5::text,'hand',jsonb_build_array(jsonb_build_object('id','offender-card','color','red','value','5'))),
        jsonb_build_object('id',p6::text,'hand',jsonb_build_array(jsonb_build_object('id','challenger-card','color','blue','value','7')))
      ),
      'drawPile',draw_pile,'discardPile',discard_pile,'direction',1,'activeColor','red',
      'pendingChallenge',true,'challengeBy',p6::text,'wildFourPlayer',p5::text,
      'wildFourHadColor',false,'lastAction','fixture'
    ));

  -- Simulate an authenticated, logged-in user who is not a room member.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', user_nonmember::text, true);

  BEGIN
    PERFORM public.uno_challenge(code_nonmember);
    RAISE EXCEPTION 'TEST FAILURE: non-member challenge unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Not a room member' THEN
      RAISE;
    END IF;
  END;

  SELECT state INTO st
  FROM karden_private.uno_state
  WHERE room_id = room_nonmember;

  SELECT current_player_id INTO current_id
  FROM public.uno_rooms
  WHERE id = room_nonmember;

  IF st->>'pendingChallenge' IS DISTINCT FROM 'true'
     OR st->>'challengeBy' IS DISTINCT FROM p2::text
     OR jsonb_array_length(st->'drawPile') <> 8
     OR jsonb_array_length(st->'players'->0->'hand') <> 1
     OR current_id <> p2 THEN
    RAISE EXCEPTION 'TEST FAILURE: non-member challenge mutated room state';
  END IF;

  -- Legitimate challenge succeeds: the offender draws four; turn returns
  -- to the challenger.
  PERFORM set_config('request.jwt.claim.sub', user_challenger::text, true);
  PERFORM public.uno_challenge(code_success);

  SELECT state INTO st
  FROM karden_private.uno_state
  WHERE room_id = room_success;

  IF jsonb_array_length(st->'players'->0->'hand') <> 5
     OR jsonb_array_length(st->'players'->1->'hand') <> 1
     OR jsonb_array_length(st->'drawPile') <> 4
     OR st->>'lastAction' NOT LIKE 'Challenge successful%'
     OR st ? 'pendingChallenge' THEN
    RAISE EXCEPTION 'TEST FAILURE: successful challenge outcome is incorrect';
  END IF;

  SELECT current_player_id INTO current_id
  FROM public.uno_rooms
  WHERE id = room_success;

  IF current_id <> p4 THEN
    RAISE EXCEPTION 'TEST FAILURE: successful challenge did not return the turn to the challenger';
  END IF;

  -- Legitimate challenge fails: challenger draws six; turn advances to the
  -- offender.
  PERFORM public.uno_challenge(code_failure);

  SELECT state INTO st
  FROM karden_private.uno_state
  WHERE room_id = room_failure;

  IF jsonb_array_length(st->'players'->0->'hand') <> 1
     OR jsonb_array_length(st->'players'->1->'hand') <> 7
     OR jsonb_array_length(st->'drawPile') <> 2
     OR st->>'lastAction' NOT LIKE 'Challenge failed%'
     OR st ? 'pendingChallenge' THEN
    RAISE EXCEPTION 'TEST FAILURE: failed challenge outcome is incorrect';
  END IF;

  SELECT current_player_id INTO current_id
  FROM public.uno_rooms
  WHERE id = room_failure;

  IF current_id <> p5 THEN
    RAISE EXCEPTION 'TEST FAILURE: failed challenge did not advance to the offender';
  END IF;

  DELETE FROM public.uno_rooms
  WHERE id IN (room_nonmember, room_success, room_failure);

  IF EXISTS (
    SELECT 1 FROM public.uno_rooms
    WHERE id IN (room_nonmember, room_success, room_failure)
  ) THEN
    RAISE EXCEPTION 'TEST FAILURE: temporary UNO test rooms were not cleaned up';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END
$uno_challenge_authorization_test$;
