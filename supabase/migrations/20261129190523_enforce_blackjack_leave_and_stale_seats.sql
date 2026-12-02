
create or replace function karden_private.bj_leave(p_code text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare uid uuid:=auth.uid(); t public.blackjack_tables%rowtype; s public.blackjack_seats%rowtype;
begin
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 select * into s from public.blackjack_seats where table_id=t.id and user_id=uid for update;
 if s.id is null then raise exception 'Seat not found'; end if;
 if t.phase='playing' and s.bet>0 then raise exception 'Finish your current round before leaving'; end if;
 delete from public.blackjack_seats where id=s.id;
 perform karden_private.bj_touch_update(t.id);
 return jsonb_build_object('left',true);
end; $$;

create or replace function karden_private.bj_prune_disconnected() returns integer
language plpgsql security definer set search_path=''
as $$
declare t record; s record; next_seat integer; n integer:=0;
begin
 for t in select * from public.blackjack_tables where status<>'finished' loop
   for s in select * from public.blackjack_seats where table_id=t.id and connected=true and last_seen_at<now()-interval '60 seconds' for update loop
     update public.blackjack_seats set connected=false,disconnected_at=now(),status=case when status='playing' then 'disconnected' else status end where id=s.id;
     n:=n+1;
     if t.phase='playing' and t.current_seat=s.seat_no then
       select min(seat_no) into next_seat from public.blackjack_seats where table_id=t.id and seat_no>s.seat_no and status='playing' and bet>0 and connected=true;
       if next_seat is null then perform karden_private.bj_finish_round(t.id,t.dealer_hand,t.shoe);
       else update public.blackjack_tables set current_seat=next_seat,updated_at=now() where id=t.id; end if;
     end if;
   end loop;
   delete from public.blackjack_seats where table_id=t.id and connected=false and last_seen_at<now()-interval '60 seconds'
     and (select phase from public.blackjack_tables where id=t.id)<>'playing';
   if exists(select 1 from public.blackjack_seats where table_id=t.id and connected=false) then perform karden_private.bj_touch_update(t.id); end if;
 end loop;
 return n;
end; $$;
