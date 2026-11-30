-- A current-turn player's discard counts as activity for the 60-second turn clock.
do $$
declare v text;
begin
 v:=pg_get_functiondef('karden_private.tp_action(text,text,bigint,jsonb)'::regprocedure);
 v:=replace(v,
  $a$update public.teen_patti_seats set cards=v_cards where id=me.id;
  if not exists$a$,
  $b$update public.teen_patti_seats set cards=v_cards where id=me.id;
  update public.teen_patti_rooms set last_action_at=now() where id=t.id and turn_seat=me.seat_no;
  if not exists$b$);
 execute v;
end $$;