-- Unified friend invitations for every multiplayer game room.
-- Keeps the existing KARDEN invite flow intact while adding game-aware invites
-- for Blackjack, Teen Patti, UNO, Tic Tac Toe and Rock Paper Scissors.

create table if not exists public.karden_game_room_invites (
  id uuid primary key default gen_random_uuid(),
  game_type text not null check (game_type in ('blackjack','teen_patti','uno','tic_tac_toe','rock_paper_scissors')),
  room_code text not null,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint karden_game_room_invites_not_self check (inviter_id <> invitee_id)
);
create unique index if not exists karden_game_room_invites_pending_unique
  on public.karden_game_room_invites(game_type,room_code,inviter_id,invitee_id)
  where status='pending';
create index if not exists karden_game_room_invites_inbox_idx
  on public.karden_game_room_invites(invitee_id,status,created_at desc);
alter table public.karden_game_room_invites enable row level security;
revoke all on public.karden_game_room_invites from anon, authenticated;

create or replace function karden_private.karden_send_game_room_invite(
  p_game_type text, p_code text, p_friend_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_code text := upper(trim(p_code));
  v_room_id uuid;
  v_capacity integer;
  v_count integer;
  v_open boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in to invite a friend'; end if;
  if p_friend_id=auth.uid() then raise exception 'You cannot invite yourself'; end if;
  if p_game_type not in ('blackjack','teen_patti','uno','tic_tac_toe','rock_paper_scissors') then
    raise exception 'Unsupported multiplayer game';
  end if;
  if not exists(select 1 from public.karden_friendships f where f.status='accepted'
    and ((f.requester_id=auth.uid() and f.addressee_id=p_friend_id)
      or (f.addressee_id=auth.uid() and f.requester_id=p_friend_id))) then
    raise exception 'You can only invite accepted friends';
  end if;

  if p_game_type='blackjack' then
    select id into v_room_id from public.blackjack_tables where code=v_code and status='waiting';
    if v_room_id is not null then
      select count(*) into v_count from public.blackjack_seats where table_id=v_room_id;
      v_capacity:=4; v_open:=true;
      if not exists(select 1 from public.blackjack_seats where table_id=v_room_id and user_id=auth.uid()) then
        raise exception 'Join the table before inviting friends';
      end if;
      if exists(select 1 from public.blackjack_seats where table_id=v_room_id and user_id=p_friend_id) then
        return jsonb_build_object('status','joined','message','Your friend is already at the table');
      end if;
    end if;
  elsif p_game_type='teen_patti' then
    select id into v_room_id from public.teen_patti_rooms where code=v_code and phase='lobby';
    if v_room_id is not null then
      select count(*) into v_count from public.teen_patti_seats where room_id=v_room_id;
      v_capacity:=6; v_open:=true;
      if not exists(select 1 from public.teen_patti_seats where room_id=v_room_id and user_id=auth.uid()) then
        raise exception 'Join the table before inviting friends';
      end if;
      if exists(select 1 from public.teen_patti_seats where room_id=v_room_id and user_id=p_friend_id) then
        return jsonb_build_object('status','joined','message','Your friend is already at the table');
      end if;
    end if;
  elsif p_game_type='uno' then
    select id,max_players into v_room_id,v_capacity from public.uno_rooms where code=v_code and status='lobby';
    if v_room_id is not null then
      select count(*) into v_count from public.uno_players where room_id=v_room_id;
      v_open:=true;
      if not exists(select 1 from public.uno_players where room_id=v_room_id and user_id=auth.uid()) then
        raise exception 'Join the table before inviting friends';
      end if;
      if exists(select 1 from public.uno_players where room_id=v_room_id and user_id=p_friend_id) then
        return jsonb_build_object('status','joined','message','Your friend is already at the table');
      end if;
    end if;
  elsif p_game_type='tic_tac_toe' then
    select id into v_room_id from public.karden_game3_rooms
      where code=v_code and status='waiting' and player2_id is null;
    if v_room_id is not null then
      v_count:=1; v_capacity:=2; v_open:=true;
      if not exists(select 1 from public.karden_game3_rooms where id=v_room_id and host_id=auth.uid()) then
        raise exception 'Only the match host can invite a friend';
      end if;
    end if;
  elsif p_game_type='rock_paper_scissors' then
    select id into v_room_id from public.karden_game5_rooms
      where code=v_code and status='waiting' and player2_id is null;
    if v_room_id is not null then
      v_count:=1; v_capacity:=2; v_open:=true;
      if not exists(select 1 from public.karden_game5_rooms where id=v_room_id and host_id=auth.uid()) then
        raise exception 'Only the match host can invite a friend';
      end if;
    end if;
  end if;

  if not v_open or v_room_id is null then raise exception 'This room is no longer accepting invitations'; end if;
  if v_count>=v_capacity then raise exception 'This room is full';
  end if;

  insert into public.karden_game_room_invites(game_type,room_code,inviter_id,invitee_id)
  values(p_game_type,v_code,auth.uid(),p_friend_id)
  on conflict (game_type,room_code,inviter_id,invitee_id) where status='pending'
  do update set created_at=now();
  return jsonb_build_object('status','pending','message','Game invitation sent');
end
$function$;

create or replace function karden_private.karden_game_room_invites()
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_incoming jsonb;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'gameType',i.game_type,'roomCode',i.room_code,
    'inviterId',i.inviter_id,'inviterName',p.display_name,'inviterAvatar',p.avatar,
    'createdAt',i.created_at
  ) order by i.created_at desc),'[]'::jsonb)
  into v_incoming
  from public.karden_game_room_invites i
  join public.karden_profiles p on p.user_id=i.inviter_id
  where i.invitee_id=auth.uid() and i.status='pending'
    and (
      (i.game_type='blackjack' and exists(select 1 from public.blackjack_tables r where r.code=i.room_code and r.status='waiting' and (select count(*) from public.blackjack_seats s where s.table_id=r.id)<4))
      or (i.game_type='teen_patti' and exists(select 1 from public.teen_patti_rooms r where r.code=i.room_code and r.phase='lobby' and (select count(*) from public.teen_patti_seats s where s.room_id=r.id)<6))
      or (i.game_type='uno' and exists(select 1 from public.uno_rooms r where r.code=i.room_code and r.status='lobby' and (select count(*) from public.uno_players s where s.room_id=r.id)<r.max_players))
      or (i.game_type='tic_tac_toe' and exists(select 1 from public.karden_game3_rooms r where r.code=i.room_code and r.status='waiting' and r.player2_id is null))
      or (i.game_type='rock_paper_scissors' and exists(select 1 from public.karden_game5_rooms r where r.code=i.room_code and r.status='waiting' and r.player2_id is null))
    );
  return jsonb_build_object('incoming',v_incoming);
end
$function$;

create or replace function karden_private.karden_respond_game_room_invite(
  p_invite_id uuid, p_accept boolean
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_invite public.karden_game_room_invites;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select * into v_invite from public.karden_game_room_invites
  where id=p_invite_id and invitee_id=auth.uid() and status='pending' for update;
  if not found then raise exception 'This game invitation is no longer available'; end if;
  update public.karden_game_room_invites
    set status=case when p_accept then 'accepted' else 'declined' end, responded_at=now()
    where id=v_invite.id;
  return jsonb_build_object('accepted',p_accept,'gameType',v_invite.game_type,'roomCode',v_invite.room_code);
end
$function$;

revoke all on function karden_private.karden_send_game_room_invite(text,text,uuid) from public,anon;
revoke all on function karden_private.karden_game_room_invites() from public,anon;
revoke all on function karden_private.karden_respond_game_room_invite(uuid,boolean) from public,anon;
grant execute on function karden_private.karden_send_game_room_invite(text,text,uuid) to authenticated;
grant execute on function karden_private.karden_game_room_invites() to authenticated;
grant execute on function karden_private.karden_respond_game_room_invite(uuid,boolean) to authenticated;

create or replace function public.karden_send_game_room_invite(p_game_type text,p_code text,p_friend_id uuid)
returns jsonb language sql set search_path='' as
$function$ select karden_private.karden_send_game_room_invite($1,$2,$3); $function$;
create or replace function public.karden_game_room_invites()
returns jsonb language sql set search_path='' as
$function$ select karden_private.karden_game_room_invites(); $function$;
create or replace function public.karden_respond_game_room_invite(p_invite_id uuid,p_accept boolean)
returns jsonb language sql set search_path='' as
$function$ select karden_private.karden_respond_game_room_invite($1,$2); $function$;
revoke all on function public.karden_send_game_room_invite(text,text,uuid) from public,anon;
revoke all on function public.karden_game_room_invites() from public,anon;
revoke all on function public.karden_respond_game_room_invite(uuid,boolean) from public,anon;
grant execute on function public.karden_send_game_room_invite(text,text,uuid) to authenticated;
grant execute on function public.karden_game_room_invites() to authenticated;
grant execute on function public.karden_respond_game_room_invite(uuid,boolean) to authenticated;
