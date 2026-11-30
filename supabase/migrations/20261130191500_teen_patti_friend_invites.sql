create table if not exists public.teen_patti_invites (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint teen_patti_invites_not_self check (inviter_id <> invitee_id)
);
create unique index if not exists teen_patti_invites_pending_unique
  on public.teen_patti_invites(room_code,inviter_id,invitee_id) where status='pending';
create index if not exists teen_patti_invites_inbox_idx
  on public.teen_patti_invites(invitee_id,status,created_at desc);
alter table public.teen_patti_invites enable row level security;
revoke all on public.teen_patti_invites from anon, authenticated;

create or replace function karden_private.teen_patti_send_invite(p_code text,p_friend_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_room public.teen_patti_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 if p_friend_id=auth.uid() then raise exception 'You cannot invite yourself'; end if;
 if not exists(select 1 from public.karden_friendships f where f.status='accepted'
   and ((f.requester_id=auth.uid() and f.addressee_id=p_friend_id) or (f.addressee_id=auth.uid() and f.requester_id=p_friend_id))) then
   raise exception 'You can only invite accepted friends';
 end if;
 select * into v_room from public.teen_patti_rooms where code=upper(trim(p_code)) and status='waiting' for update;
 if not found then
   select * into v_room from public.teen_patti_rooms where code=upper(trim(p_code)) and phase='lobby' for update;
 end if;
 if v_room.id is null then raise exception 'This Teen Patti table is no longer accepting invitations'; end if;
 if not exists(select 1 from public.teen_patti_seats s where s.room_id=v_room.id and s.user_id=auth.uid()) then
   raise exception 'Join the table before inviting friends';
 end if;
 if exists(select 1 from public.teen_patti_seats s where s.room_id=v_room.id and s.user_id=p_friend_id) then
   return jsonb_build_object('status','joined','message','Your friend is already at the table');
 end if;
 if (select count(*) from public.teen_patti_seats s where s.room_id=v_room.id and s.is_connected)=6 then
   raise exception 'This table is full';
 end if;
 insert into public.teen_patti_invites(room_code,inviter_id,invitee_id)
 values(upper(trim(p_code)),auth.uid(),p_friend_id)
 on conflict (room_code,inviter_id,invitee_id) where status='pending'
 do update set created_at=now();
 return jsonb_build_object('status','pending','message','Teen Patti invitation sent');
end $$;

create or replace function karden_private.teen_patti_invites()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_incoming jsonb;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'roomCode',i.room_code,'inviterId',i.inviter_id,
   'inviterName',p.display_name,'inviterAvatar',p.avatar,'createdAt',i.created_at
 ) order by i.created_at desc),'[]'::jsonb)
 into v_incoming
 from public.teen_patti_invites i
 join public.karden_profiles p on p.user_id=i.inviter_id
 join public.teen_patti_rooms r on r.code=i.room_code
 where i.invitee_id=auth.uid() and i.status='pending' and r.phase='lobby';
 return jsonb_build_object('incoming',v_incoming);
end $$;

create or replace function karden_private.teen_patti_respond_invite(p_invite_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_invite public.teen_patti_invites; v_room public.teen_patti_rooms;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select * into v_invite from public.teen_patti_invites
 where id=p_invite_id and invitee_id=auth.uid() and status='pending' for update;
 if not found then raise exception 'This invitation is no longer available'; end if;
 select * into v_room from public.teen_patti_rooms where code=v_invite.room_code and phase='lobby' for update;
 if not found then
   update public.teen_patti_invites set status='cancelled',responded_at=now() where id=v_invite.id;
   raise exception 'This Teen Patti table is no longer available';
 end if;
 update public.teen_patti_invites set status=case when p_accept then 'accepted' else 'declined' end,responded_at=now()
 where id=v_invite.id;
 return jsonb_build_object('accepted',p_accept,'roomCode',v_invite.room_code);
end $$;

create or replace function karden_private.teen_patti_friend_list()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_friends jsonb;
begin
 if auth.uid() is null then raise exception 'Guest session required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'userId',p.user_id,'name',p.display_name,'avatar',p.avatar,
   'online',(
     exists(select 1 from public.karden_players kp where kp.user_id=p.user_id and kp.last_seen_at>now()-interval '45 seconds')
     or exists(select 1 from public.teen_patti_seats ts where ts.user_id=p.user_id and ts.last_seen_at>now()-interval '45 seconds')
   )
 ) order by p.display_name),'[]'::jsonb)
 into v_friends
 from public.karden_friendships f
 join public.karden_profiles p on p.user_id=case when f.requester_id=auth.uid() then f.addressee_id else f.requester_id end
 where f.status='accepted' and (f.requester_id=auth.uid() or f.addressee_id=auth.uid());
 return jsonb_build_object('friends',v_friends);
end $$;

create or replace function public.teen_patti_send_invite(p_code text,p_friend_id uuid)
returns jsonb language sql set search_path='' as $$ select karden_private.teen_patti_send_invite($1,$2); $$;
create or replace function public.teen_patti_invites()
returns jsonb language sql set search_path='' as $$ select karden_private.teen_patti_invites(); $$;
create or replace function public.teen_patti_respond_invite(p_invite_id uuid,p_accept boolean)
returns jsonb language sql set search_path='' as $$ select karden_private.teen_patti_respond_invite($1,$2); $$;
create or replace function public.teen_patti_friend_list()
returns jsonb language sql set search_path='' as $$ select karden_private.teen_patti_friend_list(); $$;

revoke all on function karden_private.teen_patti_send_invite(text,uuid) from public,anon,authenticated;
revoke all on function karden_private.teen_patti_invites() from public,anon,authenticated;
revoke all on function karden_private.teen_patti_respond_invite(uuid,boolean) from public,anon,authenticated;
revoke all on function karden_private.teen_patti_friend_list() from public,anon,authenticated;
revoke all on function public.teen_patti_send_invite(text,uuid) from public,anon;
revoke all on function public.teen_patti_invites() from public,anon;
revoke all on function public.teen_patti_respond_invite(uuid,boolean) from public,anon;
revoke all on function public.teen_patti_friend_list() from public,anon;
grant execute on function public.teen_patti_send_invite(text,uuid) to authenticated;
grant execute on function public.teen_patti_invites() to authenticated;
grant execute on function public.teen_patti_respond_invite(uuid,boolean) to authenticated;
grant execute on function public.teen_patti_friend_list() to authenticated;
