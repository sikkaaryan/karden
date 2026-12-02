
create or replace function public.blackjack_credit_reward(p_user_id uuid,p_game text,p_amount bigint,p_reference uuid) returns jsonb
language sql security definer set search_path=''
as $$ select karden_private.bj_credit_reward($1,$2,$3,$4); $$;
revoke all on function public.blackjack_credit_reward(uuid,text,bigint,uuid) from public,anon,authenticated;
grant execute on function public.blackjack_credit_reward(uuid,text,bigint,uuid) to service_role;
