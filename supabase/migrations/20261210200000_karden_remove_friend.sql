create or replace function karden_private.karden_remove_friend(p_friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_removed integer;
begin
  if auth.uid() is null then
    raise exception 'Guest session required';
  end if;
  if p_friend_id is null or p_friend_id = auth.uid() then
    raise exception 'Invalid friend';
  end if;

  delete from public.karden_friendships
  where status = 'accepted'
    and (
      (requester_id = auth.uid() and addressee_id = p_friend_id)
      or (requester_id = p_friend_id and addressee_id = auth.uid())
    );

  get diagnostics v_removed = row_count;
  if v_removed = 0 then
    raise exception 'Friend not found';
  end if;

  return jsonb_build_object('removed', true);
end;
$$;

revoke all on function karden_private.karden_remove_friend(uuid) from public, anon;
grant execute on function karden_private.karden_remove_friend(uuid) to authenticated;

create or replace function public.karden_remove_friend(p_friend_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select karden_private.karden_remove_friend($1);
$$;

revoke all on function public.karden_remove_friend(uuid) from public, anon;
grant execute on function public.karden_remove_friend(uuid) to authenticated;
