CREATE OR REPLACE FUNCTION karden_private.karden_update_profile(p_display_name text, p_avatar text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare v_name text; v_avatar text; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Guest session required'; end if;
  v_name:=btrim(coalesce(p_display_name,''));
  v_avatar:=coalesce(p_avatar,'ace');
  if char_length(v_name) not between 1 and 24 then raise exception 'Name must be between 1 and 24 characters'; end if;
  if char_length(v_avatar)>512 then raise exception 'Invalid avatar'; end if;
  if v_avatar not in ('ace','♠','♥','♦','♣','🦊','🐺','🦅','🐉','🦁','🦉','🦋') then
    v_prefix:='https://osqnoflarmkgwbrxtvwi.supabase.co/storage/v1/object/public/karden-avatars/'||auth.uid()::text||'/avatar';
    if v_avatar<>v_prefix or not exists(select 1 from storage.objects where bucket_id='karden-avatars' and name=auth.uid()::text||'/avatar') then
      raise exception 'Avatar must be a built-in symbol or your uploaded photo';
    end if;
  end if;
  insert into public.karden_profiles(user_id,display_name,avatar) values(auth.uid(),v_name,v_avatar)
  on conflict(user_id) do update set display_name=excluded.display_name,avatar=excluded.avatar,updated_at=now();
  return karden_private.karden_my_profile();
end
$function$;

CREATE OR REPLACE FUNCTION karden_private.validate_player_avatar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
declare v_prefix text; v_object_name text;
begin
  if new.avatar is null or char_length(new.avatar)>512 then raise exception 'Invalid avatar'; end if;
  if new.avatar in ('ace','♠','♥','♦','♣','🦊','🐺','🦅','🐉','🦁','🦉','🦋') then return new; end if;
  v_prefix:='https://osqnoflarmkgwbrxtvwi.supabase.co/storage/v1/object/public/karden-avatars/'||new.user_id::text||'/';
  if left(new.avatar,char_length(v_prefix))<>v_prefix then
    raise exception 'Avatar must be a built-in symbol or your own uploaded photo';
  end if;
  v_object_name:=substring(new.avatar from char_length(v_prefix)+1);
  if v_object_name='' or position('..' in v_object_name)>0
     or not exists(select 1 from storage.objects where bucket_id='karden-avatars'
       and name=new.user_id::text||'/'||v_object_name) then
    raise exception 'Uploaded avatar was not found';
  end if;
  return new;
end
$function$;
