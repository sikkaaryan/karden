create or replace function karden_private.game5_code()
returns text language plpgsql volatile security definer set search_path=''
as $$
declare c text;
begin
 loop
  c:=upper(substr(encode(extensions.gen_random_bytes(5),'hex'),1,6));
  exit when not exists(select 1 from public.karden_game5_rooms where code=c);
 end loop;
 return c;
end $$;
revoke all on function karden_private.game5_code() from public,anon,authenticated;