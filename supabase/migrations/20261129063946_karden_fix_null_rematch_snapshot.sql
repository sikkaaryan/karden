-- Do not append hasVoted to JSON null. jsonb concatenation would turn it into
-- [null, {"hasVoted": false}], which the client mistakes for an active rematch.
create or replace function public.karden_room_snapshot(p_code text)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_snapshot jsonb;
  v_rematch jsonb;
begin
  v_snapshot := karden_private.karden_room_snapshot(p_code);
  v_rematch := v_snapshot->'rematch';
  if jsonb_typeof(v_rematch) = 'object' then
    v_rematch := v_rematch || jsonb_build_object(
      'hasVoted', coalesce(v_rematch->'votes'->>auth.uid()::text, 'false') = 'true'
    );
    v_snapshot := jsonb_set(v_snapshot, '{rematch}', v_rematch);
  end if;
  return v_snapshot;
end
$function$;

revoke all on function public.karden_room_snapshot(text) from public, anon;
grant execute on function public.karden_room_snapshot(text) to authenticated;
