-- Stable friend codes and private friend-request RPCs.
alter table public.karden_profiles
  add column if not exists friend_code text;
alter table public.karden_profiles
  alter column friend_code set default upper(substr(md5(gen_random_uuid()::text),1,10));
update public.karden_profiles
set friend_code=upper(substr(md5(gen_random_uuid()::text),1,10))
where friend_code is null;
alter table public.karden_profiles
  alter column friend_code set not null;
create unique index if not exists karden_profiles_friend_code_uidx
  on public.karden_profiles(friend_code);

create table if not exists public.karden_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null,
  addressee_id uuid not null,
  status text not null default 'pending' check(status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint karden_friendships_not_self check(requester_id <> addressee_id),
  constraint karden_friendships_pair_unique unique(requester_id,addressee_id)
);
create index if not exists karden_friendships_addressee_status_idx
  on public.karden_friendships(addressee_id,status);
alter table public.karden_friendships enable row level security;
revoke all on public.karden_friendships from anon,authenticated;

create or replace function karden_private.karden_my_profile()
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_profile public.karden_profiles;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  insert into public.karden_profiles(user_id) values(auth.uid()) on conflict(user_id) do nothing;
  select * into v_profile from public.karden_profiles where user_id=auth.uid();
  return jsonb_build_object(
    'displayName',v_profile.display_name,'avatar',v_profile.avatar,
    'gamesPlayed',v_profile.games_played,'wins',v_profile.wins,
    'losses',v_profile.losses,'draws',v_profile.draws,
    'friendCode',v_profile.friend_code
  );
end
$function$;
revoke all on function karden_private.karden_my_profile() from public,anon;
grant execute on function karden_private.karden_my_profile() to authenticated;

create or replace function karden_private.karden_add_friend(p_friend_code text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_friend uuid;
  v_existing public.karden_friendships;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select user_id into v_friend from public.karden_profiles
  where friend_code=upper(trim(p_friend_code));
  if v_friend is null then raise exception 'No KARDEN player has that friend code'; end if;
  if v_friend=auth.uid() then raise exception 'That is your own friend code'; end if;

  select * into v_existing from public.karden_friendships
  where (requester_id=auth.uid() and addressee_id=v_friend)
     or (requester_id=v_friend and addressee_id=auth.uid())
  order by case when status='accepted' then 0 else 1 end
  limit 1 for update;
  if found and v_existing.status='accepted' then
    return jsonb_build_object('status','accepted','message','You are already friends');
  end if;
  if found and v_existing.requester_id=v_friend then
    update public.karden_friendships set status='accepted',updated_at=now()
    where id=v_existing.id;
    return jsonb_build_object('status','accepted','message','Friend request accepted');
  end if;
  if found then
    return jsonb_build_object('status','pending','message','Friend request already sent');
  end if;
  insert into public.karden_friendships(requester_id,addressee_id,status)
  values(auth.uid(),v_friend,'pending');
  return jsonb_build_object('status','pending','message','Friend request sent');
end
$function$;
revoke all on function karden_private.karden_add_friend(text) from public,anon;
grant execute on function karden_private.karden_add_friend(text) to authenticated;

create or replace function karden_private.karden_friend_list()
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_friends jsonb; v_incoming jsonb; v_outgoing jsonb;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'userId',p.user_id,'name',p.display_name,'avatar',p.avatar,'friendCode',p.friend_code
  ) order by p.display_name),'[]'::jsonb)
  into v_friends
  from public.karden_friendships f
  join public.karden_profiles p on p.user_id=case when f.requester_id=auth.uid() then f.addressee_id else f.requester_id end
  where f.status='accepted' and (f.requester_id=auth.uid() or f.addressee_id=auth.uid());

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId',p.user_id,'name',p.display_name,'avatar',p.avatar,'friendCode',p.friend_code
  ) order by f.created_at),'[]'::jsonb)
  into v_incoming
  from public.karden_friendships f
  join public.karden_profiles p on p.user_id=f.requester_id
  where f.addressee_id=auth.uid() and f.status='pending';

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId',p.user_id,'name',p.display_name,'avatar',p.avatar,'friendCode',p.friend_code
  ) order by f.created_at),'[]'::jsonb)
  into v_outgoing
  from public.karden_friendships f
  join public.karden_profiles p on p.user_id=f.addressee_id
  where f.requester_id=auth.uid() and f.status='pending';

  return jsonb_build_object('friends',v_friends,'incoming',v_incoming,'outgoing',v_outgoing);
end
$function$;
revoke all on function karden_private.karden_friend_list() from public,anon;
grant execute on function karden_private.karden_friend_list() to authenticated;

create or replace function karden_private.karden_respond_friend_request(p_requester_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_request public.karden_friendships;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  select * into v_request from public.karden_friendships
  where requester_id=p_requester_id and addressee_id=auth.uid() and status='pending'
  for update;
  if not found then raise exception 'Friend request not found'; end if;
  if p_accept then
    update public.karden_friendships set status='accepted',updated_at=now() where id=v_request.id;
    return jsonb_build_object('accepted',true);
  end if;
  delete from public.karden_friendships where id=v_request.id;
  return jsonb_build_object('accepted',false);
end
$function$;
revoke all on function karden_private.karden_respond_friend_request(uuid,boolean) from public,anon;
grant execute on function karden_private.karden_respond_friend_request(uuid,boolean) to authenticated;

create or replace function karden_private.karden_remove_friend(p_friend_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  delete from public.karden_friendships
  where (requester_id=auth.uid() and addressee_id=p_friend_id)
     or (requester_id=p_friend_id and addressee_id=auth.uid());
  return jsonb_build_object('removed',true);
end
$function$;
revoke all on function karden_private.karden_remove_friend(uuid) from public,anon;
grant execute on function karden_private.karden_remove_friend(uuid) to authenticated;

create or replace function public.karden_add_friend(p_friend_code text)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_add_friend($1); $function$;
revoke all on function public.karden_add_friend(text) from public,anon;
grant execute on function public.karden_add_friend(text) to authenticated;

create or replace function public.karden_friend_list()
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_friend_list(); $function$;
revoke all on function public.karden_friend_list() from public,anon;
grant execute on function public.karden_friend_list() to authenticated;

create or replace function public.karden_respond_friend_request(p_requester_id uuid,p_accept boolean)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_respond_friend_request($1,$2); $function$;
revoke all on function public.karden_respond_friend_request(uuid,boolean) from public,anon;
grant execute on function public.karden_respond_friend_request(uuid,boolean) to authenticated;

create or replace function public.karden_remove_friend(p_friend_id uuid)
returns jsonb language sql set search_path to ''
as $function$ select karden_private.karden_remove_friend($1); $function$;
revoke all on function public.karden_remove_friend(uuid) from public,anon;
grant execute on function public.karden_remove_friend(uuid) to authenticated;
