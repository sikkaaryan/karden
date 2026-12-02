
create or replace function karden_private.bj_credit_reward(p_user_id uuid,p_game text,p_amount bigint,p_reference uuid) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare b bigint; inserted integer;
begin
 if p_user_id is null or p_reference is null then raise exception 'Reward reference is required'; end if;
 if p_game not in ('game3','mini_game') then raise exception 'Only Game 3 and mini-games can issue rewards'; end if;
 if p_amount<1 or p_amount>100000 then raise exception 'Reward amount is outside the allowed range'; end if;
 insert into public.karden_chip_wallets(user_id) values(p_user_id) on conflict(user_id) do nothing;
 select balance into b from public.karden_chip_wallets where user_id=p_user_id for update;
 insert into public.karden_chip_transactions(user_id,game,kind,amount,balance_after,reference_id)
 values(p_user_id,p_game,'reward',p_amount,b+p_amount,p_reference)
 on conflict(user_id,reference_id,kind) do nothing;
 get diagnostics inserted = row_count;
 if inserted=1 then
   update public.karden_chip_wallets set balance=balance+p_amount,updated_at=now() where user_id=p_user_id returning balance into b;
 end if;
 return jsonb_build_object('balance',b,'credited',inserted=1);
end; $$;
revoke all on function karden_private.bj_credit_reward(uuid,text,bigint,uuid) from public,anon,authenticated;
grant execute on function karden_private.bj_credit_reward(uuid,text,bigint,uuid) to service_role;
