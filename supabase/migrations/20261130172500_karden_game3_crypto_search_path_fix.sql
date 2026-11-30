-- Keep pgcrypto function resolution explicit under an empty search_path.
create or replace function karden_private.game3_create(p_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_code text; v_game public.karden_game3_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if char_length(trim(p_name)) not between 1 and 24 then raise exception 'Display name must be 1–24 characters'; end if;
 loop
  v_code:=upper(substr(encode(extensions.gen_random_bytes(4),'hex'),1,6));
  exit when not exists(select 1 from public.karden_game3_rooms where code=v_code);
 end loop;
 insert into public.karden_game3_rooms(code,host_id,player1_name) values(v_code,auth.uid(),trim(p_name)) returning * into v_game;
 return jsonb_build_object('code',v_game.code,'id',v_game.id);
end $$;