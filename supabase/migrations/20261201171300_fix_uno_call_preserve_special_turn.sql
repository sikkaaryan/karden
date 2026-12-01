create or replace function public.uno_call(p_code text) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 r public.uno_rooms;
 st jsonb;
 pid uuid;
begin
 select * into r
 from public.uno_rooms
 where code=upper(trim(p_code))
 for update;

 if not found then
  raise exception 'Room not found';
 end if;

 select id into pid
 from public.uno_players
 where room_id=r.id and user_id=auth.uid();

 if pid is null then
  raise exception 'Not a room member';
 end if;

 select state into st
 from karden_private.uno_state
 where room_id=r.id
 for update;

 if st->>'unoPending' is distinct from pid::text then
  raise exception 'UNO is not pending for you';
 end if;

 -- uno_play already calculated the next player, including Skip/Reverse/Draw 2.
 -- Calling UNO only clears the callout; advancing here would overwrite that result.
 st:=jsonb_set(st,'{unoPending}','null'::jsonb);
 st:=jsonb_set(st,'{lastAction}',to_jsonb('UNO!'::text));

 update karden_private.uno_state
 set state=st
 where room_id=r.id;

 return jsonb_build_object('called',true);
end
$$;

revoke all on function public.uno_call(text) from public,anon;
grant execute on function public.uno_call(text) to authenticated;
notify pgrst, 'reload schema';
