create or replace function karden_private.bj_create_table(p_name text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare uid uuid:=auth.uid(); tid uuid; code text; seat_id uuid;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(p_name,''))) not between 1 and 24 then raise exception 'Set a valid display name'; end if;
 insert into public.karden_chip_wallets(user_id) values(uid) on conflict(user_id) do nothing;
 code:=upper(substr(encode(extensions.gen_random_bytes(5),'hex'),1,6));
 insert into public.blackjack_tables(code,created_by,status,phase) values(code,uid,'waiting','betting') returning id into tid;
 insert into public.blackjack_seats(table_id,user_id,seat_no,display_name) values(tid,uid,1,trim(p_name)) returning id into seat_id;
 perform karden_private.bj_touch_update(tid);
 return jsonb_build_object('id',tid,'code',code,'seat_id',seat_id);
end; $function$;