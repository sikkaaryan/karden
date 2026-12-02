-- Room-isolated multiplayer chat for Blackjack, Tic Tac Toe and Rock Paper Scissors.
-- Direct table access is denied; authenticated room members use membership-checked RPCs only.
create table if not exists public.blackjack_chat_messages (
 id uuid primary key default gen_random_uuid(),
 table_id uuid not null references public.blackjack_tables(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null,
 message text not null check(char_length(message) between 1 and 300),
 kind text not null default 'text' check(kind in ('text','reaction')),
 created_at timestamptz not null default now()
);
create index if not exists blackjack_chat_room_created_idx on public.blackjack_chat_messages(table_id,created_at desc);
alter table public.blackjack_chat_messages enable row level security;
revoke all on public.blackjack_chat_messages from anon,authenticated;

create table if not exists public.karden_game3_chat_messages (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.karden_game3_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null,
 message text not null check(char_length(message) between 1 and 300),
 kind text not null default 'text' check(kind in ('text','reaction')),
 created_at timestamptz not null default now()
);
create index if not exists karden_game3_chat_room_created_idx on public.karden_game3_chat_messages(room_id,created_at desc);
alter table public.karden_game3_chat_messages enable row level security;
revoke all on public.karden_game3_chat_messages from anon,authenticated;

create table if not exists public.karden_game5_chat_messages (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.karden_game5_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null,
 message text not null check(char_length(message) between 1 and 300),
 kind text not null default 'text' check(kind in ('text','reaction')),
 created_at timestamptz not null default now()
);
create index if not exists karden_game5_chat_room_created_idx on public.karden_game5_chat_messages(room_id,created_at desc);
alter table public.karden_game5_chat_messages enable row level security;
revoke all on public.karden_game5_chat_messages from anon,authenticated;

create or replace function karden_private.blackjack_chat_send(p_code text,p_message text,p_kind text default 'text')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); t_id uuid; display_name text; clean text:=trim(coalesce(p_message,'')); kind_value text:=coalesce(p_kind,'text');
begin
 if u is null then raise exception 'Sign in first'; end if;
 if char_length(clean) not between 1 and 300 then raise exception 'Message must be between 1 and 300 characters'; end if;
 if kind_value not in ('text','reaction') then raise exception 'Invalid message type'; end if;
 select t.id,s.display_name into t_id,display_name from public.blackjack_tables t
 join public.blackjack_seats s on s.table_id=t.id where t.code=upper(trim(p_code)) and s.user_id=u;
 if t_id is null then raise exception 'You are not seated at this table'; end if;
 insert into public.blackjack_chat_messages(table_id,user_id,display_name,message,kind) values(t_id,u,display_name,clean,kind_value);
 return jsonb_build_object('ok',true);
end $$;

create or replace function karden_private.blackjack_chat_list(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); t_id uuid; result jsonb;
begin
 if u is null then raise exception 'Sign in first'; end if;
 select t.id into t_id from public.blackjack_tables t where t.code=upper(trim(p_code))
 and exists(select 1 from public.blackjack_seats s where s.table_id=t.id and s.user_id=u);
 if t_id is null then raise exception 'You are not seated at this table'; end if;
 select coalesce(jsonb_agg(x order by x->>'created_at'),'[]'::jsonb) into result from (
  select jsonb_build_object('id',m.id,'user_id',m.user_id,'name',m.display_name,'message',m.message,'kind',m.kind,'created_at',m.created_at) x
  from public.blackjack_chat_messages m where m.table_id=t_id order by m.created_at desc limit 80
 ) q;
 return result;
end $$;

create or replace function karden_private.game3_chat_send(p_code text,p_message text,p_kind text default 'text')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); r_id uuid; display_name text; clean text:=trim(coalesce(p_message,'')); kind_value text:=coalesce(p_kind,'text');
begin
 if u is null then raise exception 'Sign in first'; end if;
 if char_length(clean) not between 1 and 300 then raise exception 'Message must be between 1 and 300 characters'; end if;
 if kind_value not in ('text','reaction') then raise exception 'Invalid message type'; end if;
 select r.id,case when r.host_id=u then r.player1_name else r.player2_name end into r_id,display_name
 from public.karden_game3_rooms r where r.code=upper(trim(p_code)) and (r.host_id=u or r.player2_id=u);
 if r_id is null then raise exception 'You are not a player in this match'; end if;
 insert into public.karden_game3_chat_messages(room_id,user_id,display_name,message,kind) values(r_id,u,display_name,clean,kind_value);
 return jsonb_build_object('ok',true);
end $$;

create or replace function karden_private.game3_chat_list(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); r_id uuid; result jsonb;
begin
 if u is null then raise exception 'Sign in first'; end if;
 select r.id into r_id from public.karden_game3_rooms r where r.code=upper(trim(p_code)) and (r.host_id=u or r.player2_id=u);
 if r_id is null then raise exception 'You are not a player in this match'; end if;
 select coalesce(jsonb_agg(x order by x->>'created_at'),'[]'::jsonb) into result from (
  select jsonb_build_object('id',m.id,'user_id',m.user_id,'name',m.display_name,'message',m.message,'kind',m.kind,'created_at',m.created_at) x
  from public.karden_game3_chat_messages m where m.room_id=r_id order by m.created_at desc limit 80
 ) q;
 return result;
end $$;

create or replace function karden_private.game5_chat_send(p_code text,p_message text,p_kind text default 'text')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); r_id uuid; display_name text; clean text:=trim(coalesce(p_message,'')); kind_value text:=coalesce(p_kind,'text');
begin
 if u is null then raise exception 'Sign in first'; end if;
 if char_length(clean) not between 1 and 300 then raise exception 'Message must be between 1 and 300 characters'; end if;
 if kind_value not in ('text','reaction') then raise exception 'Invalid message type'; end if;
 select r.id,case when r.host_id=u then r.player1_name else r.player2_name end into r_id,display_name
 from public.karden_game5_rooms r where r.code=upper(trim(p_code)) and (r.host_id=u or r.player2_id=u);
 if r_id is null then raise exception 'You are not a player in this match'; end if;
 insert into public.karden_game5_chat_messages(room_id,user_id,display_name,message,kind) values(r_id,u,display_name,clean,kind_value);
 return jsonb_build_object('ok',true);
end $$;

create or replace function karden_private.game5_chat_list(p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); r_id uuid; result jsonb;
begin
 if u is null then raise exception 'Sign in first'; end if;
 select r.id into r_id from public.karden_game5_rooms r where r.code=upper(trim(p_code)) and (r.host_id=u or r.player2_id=u);
 if r_id is null then raise exception 'You are not a player in this match'; end if;
 select coalesce(jsonb_agg(x order by x->>'created_at'),'[]'::jsonb) into result from (
  select jsonb_build_object('id',m.id,'user_id',m.user_id,'name',m.display_name,'message',m.message,'kind',m.kind,'created_at',m.created_at) x
  from public.karden_game5_chat_messages m where m.room_id=r_id order by m.created_at desc limit 80
 ) q;
 return result;
end $$;

create or replace function public.blackjack_chat_send(p_code text,p_message text,p_kind text default 'text')
returns jsonb language sql security invoker set search_path='' as $$ select karden_private.blackjack_chat_send(p_code,p_message,p_kind) $$;
create or replace function public.blackjack_chat_list(p_code text)
returns jsonb language sql security invoker set search_path='' as $$ select karden_private.blackjack_chat_list(p_code) $$;
create or replace function public.karden_game3_chat_send(p_code text,p_message text,p_kind text default 'text')
returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game3_chat_send(p_code,p_message,p_kind) $$;
create or replace function public.karden_game3_chat_list(p_code text)
returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game3_chat_list(p_code) $$;
create or replace function public.karden_game5_chat_send(p_code text,p_message text,p_kind text default 'text')
returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_chat_send(p_code,p_message,p_kind) $$;
create or replace function public.karden_game5_chat_list(p_code text)
returns jsonb language sql security invoker set search_path='' as $$ select karden_private.game5_chat_list(p_code) $$;

revoke all on function karden_private.blackjack_chat_send(text,text,text),karden_private.blackjack_chat_list(text),
 karden_private.game3_chat_send(text,text,text),karden_private.game3_chat_list(text),
 karden_private.game5_chat_send(text,text,text),karden_private.game5_chat_list(text) from public,anon,authenticated;
grant usage on schema karden_private to authenticated;
grant execute on function karden_private.blackjack_chat_send(text,text,text),karden_private.blackjack_chat_list(text),
 karden_private.game3_chat_send(text,text,text),karden_private.game3_chat_list(text),
 karden_private.game5_chat_send(text,text,text),karden_private.game5_chat_list(text) to authenticated;
revoke all on function public.blackjack_chat_send(text,text,text),public.blackjack_chat_list(text),
 public.karden_game3_chat_send(text,text,text),public.karden_game3_chat_list(text),
 public.karden_game5_chat_send(text,text,text),public.karden_game5_chat_list(text) from public,anon;
grant execute on function public.blackjack_chat_send(text,text,text),public.blackjack_chat_list(text),
 public.karden_game3_chat_send(text,text,text),public.karden_game3_chat_list(text),
 public.karden_game5_chat_send(text,text,text),public.karden_game5_chat_list(text) to authenticated;
notify pgrst, 'reload schema';
