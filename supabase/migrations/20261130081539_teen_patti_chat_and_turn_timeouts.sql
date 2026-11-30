create table if not exists public.teen_patti_chat (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.teen_patti_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null,
 message text not null check (char_length(message) between 1 and 300),
 created_at timestamptz not null default now()
);
create index if not exists teen_patti_chat_room_created_idx on public.teen_patti_chat(room_id,created_at desc);
alter table public.teen_patti_chat enable row level security;
revoke all on public.teen_patti_chat from anon,authenticated;

create or replace function karden_private.tp_chat_send(p_code text,p_message text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; me public.teen_patti_seats%rowtype; msg text;
begin
 if u is null then raise exception 'Sign in first'; end if;
 msg:=left(trim(coalesce(p_message,'')),300);
 if msg='' then raise exception 'Type a message first'; end if;
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Table not found'; end if;
 select * into me from public.teen_patti_seats where room_id=t.id and user_id=u;
 if not found then raise exception 'You are not seated at this table'; end if;
 insert into public.teen_patti_chat(room_id,user_id,display_name,message) values(t.id,u,me.display_name,msg);
 return jsonb_build_object('ok',true);
end $$;

create or replace function karden_private.tp_chat_list(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); t public.teen_patti_rooms%rowtype; msgs jsonb;
begin
 if u is null then raise exception 'Sign in first'; end if;
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));
 if not found or not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u) then raise exception 'You are not seated at this table'; end if;
 select coalesce(jsonb_agg(x order by x->>'created_at'),'[]'::jsonb) into msgs from (
  select jsonb_build_object('id',c.id,'user_id',c.user_id,'name',c.display_name,'message',c.message,'created_at',c.created_at) x
  from public.teen_patti_chat c where c.room_id=t.id order by c.created_at desc limit 60
 ) q;
 return msgs;
end $$;

create or replace function public.teen_patti_chat_send(p_code text,p_message text)
returns jsonb language sql set search_path='' as $$ select karden_private.tp_chat_send(p_code,p_message); $$;
create or replace function public.teen_patti_chat_list(p_code text)
returns jsonb language sql set search_path='' as $$ select karden_private.tp_chat_list(p_code); $$;
revoke all on function karden_private.tp_chat_send(text,text) from public,anon;
revoke all on function karden_private.tp_chat_list(text) from public,anon;
grant execute on function karden_private.tp_chat_send(text,text) to authenticated;
grant execute on function karden_private.tp_chat_list(text) to authenticated;
revoke all on function public.teen_patti_chat_send(text,text) from public,anon;
revoke all on function public.teen_patti_chat_list(text) from public,anon;
grant execute on function public.teen_patti_chat_send(text,text) to authenticated;
grant execute on function public.teen_patti_chat_list(text) to authenticated;

create or replace function karden_private.tp_tick(p_code text)
returns void language plpgsql security definer set search_path=''
as $$
declare t public.teen_patti_rooms%rowtype; expired_seat int; next_seat int; live_count int; winner uuid; bal bigint;
begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code)) for update;
 if not found then return; end if;
 if t.phase in ('betting','discard') and t.turn_seat is not null and t.last_action_at <= now()-interval '60 seconds' then
  expired_seat:=t.turn_seat;
  update public.teen_patti_seats set is_folded=true where room_id=t.id and seat_no=expired_seat and not is_folded;
  select count(*) into live_count from public.teen_patti_seats where room_id=t.id and not is_folded;
  if live_count=1 then
   select user_id into winner from public.teen_patti_seats where room_id=t.id and not is_folded limit 1;
   update public.karden_chip_wallets set balance=balance+t.pot,updated_at=now() where user_id=winner returning balance into bal;
   insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id) values(winner,'game3','pot_win',t.pot,bal,gen_random_uuid());
   update public.teen_patti_rooms set phase='settled',status='finished',winner_id=winner,turn_seat=null,last_action_at=now(),updated_at=now() where id=t.id;
  elsif live_count>1 then
   select seat_no into next_seat from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected and seat_no>expired_seat order by seat_no limit 1;
   if next_seat is null then select min(seat_no) into next_seat from public.teen_patti_seats where room_id=t.id and not is_folded and is_connected; end if;
   update public.teen_patti_rooms set turn_seat=next_seat,last_action_at=now(),updated_at=now() where id=t.id;
  end if;
 elsif t.phase in ('lobby','settled') and t.last_action_at <= now()-interval '30 seconds'
   and (select count(*) from public.teen_patti_seats where room_id=t.id and is_connected)>=2 then
  perform set_config('karden.auto_start','true',true);
  perform karden_private.tp_start(t.code,'random',1);
 end if;
end $$;
revoke all on function karden_private.tp_tick(text) from public,anon;
grant execute on function karden_private.tp_tick(text) to authenticated;
do $$
declare v text;
begin
 v:=pg_get_functiondef('karden_private.tp_start(text,text,integer)'::regprocedure);
 v:=replace(v,
  $a$if not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u and seat_no=t.dealer_seat) then raise exception 'Only the current dealer can start the round'; end if;$a$,
  $b$if not exists(select 1 from public.teen_patti_seats where room_id=t.id and user_id=u and seat_no=t.dealer_seat)
     and coalesce(current_setting('karden.auto_start',true),'false')<>'true' then
    raise exception 'Only the current dealer can start the round';
  end if;
  if p_variation='random' then
    p_variation:=(array['classic','ak47','1942','discard','assume','muflis','highest','lowest','display'])[1+floor(random()*9)::int];
  end if;$b$);
 execute v;
 v:=pg_get_functiondef('karden_private.tp_snapshot(text)'::regprocedure);
 v:=replace(v,
  $a$begin
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));$a$,
  $b$begin
 perform karden_private.tp_tick(p_code);
 select * into t from public.teen_patti_rooms where code=upper(trim(p_code));$b$);
 execute v;
end $$;
create or replace function public.teen_patti_tick(p_code text)
returns jsonb language sql set search_path='' as $$ select karden_private.tp_snapshot(p_code); $$;
revoke all on function public.teen_patti_tick(text) from public,anon;
grant execute on function public.teen_patti_tick(text) to authenticated;