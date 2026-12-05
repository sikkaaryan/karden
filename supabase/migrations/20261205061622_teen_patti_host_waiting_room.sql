-- Teen Patti: expose room ownership and make the creator the initial host.
-- The dealer still selects variations and starts subsequent rounds.
create or replace function public.teen_patti_snapshot(p_code text)
returns jsonb
language sql
security definer
set search_path=''
as $$
  select karden_private.tp_snapshot(p_code)
    || jsonb_build_object(
      'is_host',
      exists (
        select 1
        from public.teen_patti_rooms r
        where r.code = upper(trim(p_code))
          and r.host_id = auth.uid()
      )
    );
$$;

create or replace function public.teen_patti_start(p_code text,p_variation text,p_display_count int default 1)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_room public.teen_patti_rooms;
begin
  select * into v_room
  from public.teen_patti_rooms
  where code = upper(trim(p_code));

  if not found then raise exception 'Table not found'; end if;

  if v_room.phase = 'lobby' and v_room.host_id <> auth.uid() then
    raise exception 'Only the room host can start the table';
  end if;

  return karden_private.tp_start(p_code,p_variation,p_display_count);
end;
$$;

revoke all on function public.teen_patti_snapshot(text), public.teen_patti_start(text,text,int) from public, anon;
grant execute on function public.teen_patti_snapshot(text), public.teen_patti_start(text,text,int) to authenticated;
