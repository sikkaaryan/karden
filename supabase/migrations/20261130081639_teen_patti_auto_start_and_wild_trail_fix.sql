do $$
declare v text;
begin
 v:=pg_get_functiondef('karden_private.tp_tick(text)'::regprocedure);
 v:=replace(v,
  $a$elsif t.phase='settled' and t.last_action_at <= now()-interval '30 seconds' then$a$,
  $b$elsif t.phase in ('lobby','settled') and t.last_action_at <= now()-interval '30 seconds'
   and (select count(*) from public.teen_patti_seats where room_id=t.id and is_connected)>=2 then$b$);
 execute v;
 v:=pg_get_functiondef('karden_private.tp_hand_score(jsonb,text,jsonb,jsonb)'::regprocedure);
 v:=replace(v,
  $a$if jok>=3 then return jsonb_build_object('category',6,'tie',jsonb_build_array(14,14,14)); end if;$a$,
  $b$if jok>=3 then return jsonb_build_object('category',5,'tie',jsonb_build_array(14,14,14)); end if;$b$);
 execute v;
end $$;