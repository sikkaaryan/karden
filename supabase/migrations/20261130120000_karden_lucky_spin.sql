-- Lucky Spin: five server-authoritative attempts per India calendar day.
create table if not exists public.karden_mini_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 200000 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.karden_lucky_spins (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  spin_date date not null,
  prize_key text not null check (prize_key in ('none','1000','5000','10000','50000')),
  reward bigint not null check (reward >= 0),
  created_at timestamptz not null default now()
);
create index if not exists karden_lucky_spins_user_date_idx on public.karden_lucky_spins(user_id, spin_date);
alter table public.karden_mini_wallets enable row level security;
alter table public.karden_lucky_spins enable row level security;
revoke all on public.karden_mini_wallets, public.karden_lucky_spins from anon, authenticated;

create or replace function karden_private.lucky_spin_snapshot()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_date date := (now() at time zone 'Asia/Kolkata')::date; v_balance bigint; v_used integer;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  insert into public.karden_mini_wallets(user_id) values(v_uid) on conflict(user_id) do nothing;
  select balance into v_balance from public.karden_mini_wallets where user_id=v_uid;
  select count(*)::integer into v_used from public.karden_lucky_spins where user_id=v_uid and spin_date=v_date;
  return jsonb_build_object('balance',v_balance,'used',v_used,'remaining',greatest(0,5-v_used),'date',v_date);
end $$;
revoke all on function karden_private.lucky_spin_snapshot() from public, anon;
grant execute on function karden_private.lucky_spin_snapshot() to authenticated;
create or replace function public.karden_lucky_spin_snapshot() returns jsonb language sql set search_path = '' as $$ select karden_private.lucky_spin_snapshot(); $$;
revoke all on function public.karden_lucky_spin_snapshot() from public, anon;
grant execute on function public.karden_lucky_spin_snapshot() to authenticated;

create or replace function karden_private.lucky_spin()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_date date := (now() at time zone 'Asia/Kolkata')::date; v_used integer; v_roll integer; v_key text; v_reward bigint; v_balance bigint;
begin
  if v_uid is null then raise exception 'Guest session required'; end if;
  insert into public.karden_mini_wallets(user_id) values(v_uid) on conflict(user_id) do nothing;
  perform 1 from public.karden_mini_wallets where user_id=v_uid for update;
  select count(*)::integer into v_used from public.karden_lucky_spins where user_id=v_uid and spin_date=v_date;
  if v_used >= 5 then raise exception 'You have used all 5 Lucky Spin chances for today'; end if;
  v_roll := floor(random()*100)::integer;
  if v_roll < 40 then v_key := 'none'; v_reward := 0;
  elsif v_roll < 65 then v_key := '1000'; v_reward := 1000;
  elsif v_roll < 83 then v_key := '5000'; v_reward := 5000;
  elsif v_roll < 95 then v_key := '10000'; v_reward := 10000;
  else v_key := '50000'; v_reward := 50000;
  end if;
  update public.karden_mini_wallets set balance=balance+v_reward, updated_at=now() where user_id=v_uid returning balance into v_balance;
  insert into public.karden_lucky_spins(user_id,spin_date,prize_key,reward) values(v_uid,v_date,v_key,v_reward);
  return jsonb_build_object('prize',v_key,'reward',v_reward,'balance',v_balance,'used',v_used+1,'remaining',4-v_used,'date',v_date);
end $$;
revoke all on function karden_private.lucky_spin() from public, anon;
grant execute on function karden_private.lucky_spin() to authenticated;
create or replace function public.karden_lucky_spin() returns jsonb language sql set search_path = '' as $$ select karden_private.lucky_spin(); $$;
revoke all on function public.karden_lucky_spin() from public, anon;
grant execute on function public.karden_lucky_spin() to authenticated;