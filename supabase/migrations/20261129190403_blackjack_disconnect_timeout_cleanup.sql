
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
       if next_seat is null then
         perform karden_private.bj_finish_round(t.id,t.dealer_hand,t.shoe);
       else
         update public.blackjack_tables set current_seat=next_seat,updated_at=now() where id=t.id;
       end if;
     end if;
   end loop;
   if t.phase<>'playing' then
     delete from public.blackjack_seats where table_id=t.id and connected=false and disconnected_at<now()-interval '60 seconds';
   end if;
   if exists(select 1 from public.blackjack_seats where table_id=t.id and connected=false) then perform karden_private.bj_touch_update(t.id); end if;
 end loop;
 delete from public.blackjack_seats s using public.blackjack_tables t where s.table_id=t.id and s.connected=false and t.phase<>'playing';
 return n;
end; $$;
grant execute on function karden_private.bj_prune_disconnected() to postgres, service_role;
create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname='blackjack-disconnect-cleanup';
select cron.schedule('blackjack-disconnect-cleanup','* * * * *','select karden_private.bj_prune_disconnected()');
