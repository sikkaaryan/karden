-- Route Lucky Spin through the canonical KARDEN chip wallet.
-- Preserve earned historical Lucky Spin rewards, but do not duplicate the old mini-wallet seed balance.
do $$
declare
  r record;
  v_balance bigint;
  v_reference uuid;
  v_inserted integer;
begin
  for r in
    select id, user_id, reward
    from public.karden_lucky_spins
    where reward > 0
    order by id
  loop
    insert into public.karden_chip_wallets(user_id) values (r.user_id)
    on conflict (user_id) do nothing;
    select balance into v_balance from public.karden_chip_wallets
    where user_id = r.user_id for update;
    v_reference := md5('karden-lucky-spin-migration:' || r.id::text)::uuid;
    insert into public.karden_chip_transactions
      (user_id, game, kind, amount, balance_after, reference_id)
    values
      (r.user_id, 'mini_game', 'lucky_spin_reward', r.reward, v_balance + r.reward, v_reference)
    on conflict (user_id, reference_id, kind) do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted = 1 then
      update public.karden_chip_wallets
      set balance = balance + r.reward, updated_at = now()
      where user_id = r.user_id;
    end if;
  end loop;
end $$;

create or replace function karden_private.lucky_spin_snapshot()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_date date := (now() at time zone 'Asia/Kolkata')::date;
  v_balance bigint;
  v_used integer;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  insert into public.karden_chip_wallets(user_id) values (v_uid)
  on conflict (user_id) do nothing;
  select balance into v_balance from public.karden_chip_wallets where user_id = v_uid;
  select count(*)::integer into v_used from public.karden_lucky_spins
  where user_id = v_uid and spin_date = v_date;
  return jsonb_build_object('balance',v_balance,'used',v_used,'remaining',greatest(0,5-v_used),'date',v_date);
end $$;

create or replace function karden_private.lucky_spin()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_date date := (now() at time zone 'Asia/Kolkata')::date;
  v_used integer;
  v_roll integer;
  v_key text;
  v_reward bigint;
  v_balance bigint;
  v_reference uuid := gen_random_uuid();
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  insert into public.karden_chip_wallets(user_id) values (v_uid)
  on conflict (user_id) do nothing;
  select balance into v_balance from public.karden_chip_wallets
  where user_id = v_uid for update;
  select count(*)::integer into v_used from public.karden_lucky_spins
  where user_id = v_uid and spin_date = v_date;
  if v_used >= 5 then raise exception 'You have used all 5 Lucky Spin chances for today'; end if;
  v_roll := floor(random() * 100)::integer;
  if v_roll < 40 then v_key := 'none'; v_reward := 0;
  elsif v_roll < 65 then v_key := '1000'; v_reward := 1000;
  elsif v_roll < 83 then v_key := '5000'; v_reward := 5000;
  elsif v_roll < 95 then v_key := '10000'; v_reward := 10000;
  else v_key := '50000'; v_reward := 50000;
  end if;
  update public.karden_chip_wallets set balance = balance + v_reward, updated_at = now()
  where user_id = v_uid returning balance into v_balance;
  insert into public.karden_chip_transactions
    (user_id, game, kind, amount, balance_after, reference_id)
  values (v_uid, 'mini_game', 'lucky_spin_reward', v_reward, v_balance, v_reference);
  insert into public.karden_lucky_spins(user_id, spin_date, prize_key, reward)
  values (v_uid, v_date, v_key, v_reward);
  return jsonb_build_object('prize',v_key,'reward',v_reward,'balance',v_balance,'used',v_used+1,'remaining',4-v_used,'date',v_date);
end $$;

revoke all on function karden_private.lucky_spin_snapshot() from public, anon;
grant execute on function karden_private.lucky_spin_snapshot() to authenticated;
revoke all on function karden_private.lucky_spin() from public, anon;
grant execute on function karden_private.lucky_spin() to authenticated;
