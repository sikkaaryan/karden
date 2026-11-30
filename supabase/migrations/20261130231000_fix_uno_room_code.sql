create or replace function public.uno_create_room(p_name text,p_target int,p_max_players int) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_code text; rid uuid; pid uuid;
begin
 if uid is null then raise exception 'Guest session required'; end if;
 if length(trim(p_name)) not between 1 and 24 or p_target not between 50 and 5000 or p_max_players not between 2 and 4 then raise exception 'Invalid room settings'; end if;
 loop v_code:=upper(substr(md5(random()::text||clock_timestamp()::text),1,6)); exit when not exists(select 1 from public.uno_rooms where uno_rooms.code=v_code); end loop;
 insert into public.uno_rooms(code,host_id,target,max_players) values(v_code,uid,p_target,p_max_players) returning id into rid;
 insert into public.uno_players(room_id,user_id,display_name,seat) values(rid,uid,trim(p_name),1) returning id into pid;
 insert into karden_private.uno_state(room_id,state) values(rid,jsonb_build_object('players',jsonb_build_array(jsonb_build_object('id',pid,'hand','[]'::jsonb)),'drawPile','[]'::jsonb,'discardPile','[]'::jsonb,'direction',1,'activeColor',null,'unoPending',null,'winnerId',null,'lastAction','Room created'));
 return jsonb_build_object('code',v_code,'roomId',rid);
end $$;
