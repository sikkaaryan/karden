create or replace function karden_private.bj_start_round(p_code text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
 uid uuid:=auth.uid();
 t public.blackjack_tables%rowtype;
 v_shoe jsonb;
 d jsonb:='[]'::jsonb;
 s record;
 h jsonb;
 card jsonb;
 first_seat integer;
 i integer;
begin
 select * into t from public.blackjack_tables where code=upper(trim(p_code)) for update;
 if t.id is null then raise exception 'Table not found'; end if;
 if not exists(select 1 from public.blackjack_seats where table_id=t.id and user_id=uid and connected=true) then raise exception 'Only a seated player can deal'; end if;
 if t.phase not in ('betting','waiting') then raise exception 'Round already active'; end if;
 if (select count(*) from public.blackjack_seats where table_id=t.id and bet>0)<1 then raise exception 'At least one player must bet'; end if;
 v_shoe:=case when jsonb_array_length(t.shoe)<52 then karden_private.bj_new_shoe() else t.shoe end;
 update public.blackjack_seats set hands='[]'::jsonb,active_hand=0,status=case when bet>0 then 'playing' else 'seated' end where table_id=t.id;
 for i in 1..2 loop
   for s in select * from public.blackjack_seats where table_id=t.id and bet>0 order by seat_no loop
     card:=karden_private.bj_draw(v_shoe);
     v_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(v_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(v_shoe));
     h:=coalesce((select hands->0 from public.blackjack_seats where id=s.id),'[]'::jsonb)||jsonb_build_array(card);
     update public.blackjack_seats set hands=jsonb_build_array(h),status=case when jsonb_array_length(h)=2 and karden_private.bj_total(h)=21 then 'stood' else 'playing' end,active_hand=0 where id=s.id;
   end loop;
   card:=karden_private.bj_draw(v_shoe);
   v_shoe:=(select coalesce(jsonb_agg(value order by ord desc),'[]'::jsonb) from jsonb_array_elements(v_shoe) with ordinality a(value,ord) where ord<jsonb_array_length(v_shoe));
   d:=d||jsonb_build_array(card);
 end loop;
 select min(seat_no) into first_seat from public.blackjack_seats where table_id=t.id and bet>0 and status='playing';
 update public.blackjack_tables set shoe=v_shoe,dealer_hand=d,current_seat=first_seat,phase='playing',status='playing',round_number=round_number+1,updated_at=now() where id=t.id;
 if first_seat is null then perform karden_private.bj_finish_round(t.id,d,v_shoe); end if;
 perform karden_private.bj_touch_update(t.id);
 return karden_private.bj_snapshot(p_code);
end; $function$;