-- Only table members may invoke the timeout tick; snapshot checks membership first.
do $$
declare v text;
begin
 v:=pg_get_functiondef('karden_private.tp_snapshot(text)'::regprocedure);
 v:=replace(v,
  $a$begin
 perform karden_private.tp_tick(p_code);
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Table not found'; end if;
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u;
 if not found then raise exception 'You are not seated at this table'; end if;$a$,
  $b$begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Table not found'; end if;
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u;
 if not found then raise exception 'You are not seated at this table'; end if;
 perform karden_private.tp_tick(p_code);
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u;$b$);
 execute v;
 v:=pg_get_functiondef('karden_private.tp_tick(text)'::regprocedure);
 v:=replace(v,
  $a$if not found then return; end if;
 if t.phase in$a$,
  $b$if not found then return; end if;
 if not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=auth.uid()) then return; end if;
 if t.phase in$b$);
 execute v;
end $$;