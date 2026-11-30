-- Isolated, server-authoritative Classic UNO rooms.
create table if not exists public.uno_rooms(
 id uuid primary key default gen_random_uuid(), code text not null unique,
 host_id uuid not null, status text not null default 'lobby' check(status in ('lobby','playing','finished')),
 target integer not null check(target between 50 and 5000), max_players integer not null check(max_players between 2 and 4),
 current_player_id uuid, updated_at timestamptz not null default now()
);
create table if not exists public.uno_players(
 id uuid primary key default gen_random_uuid(), room_id uuid not null references public.uno_rooms(id) on delete cascade,
 user_id uuid not null, display_name text not null, seat integer not null, score integer not null default 0,
 unique(room_id,user_id),unique(room_id,seat)
);
create table if not exists karden_private.uno_state(
 room_id uuid primary key references public.uno_rooms(id) on delete cascade,state jsonb not null default '{}'::jsonb
);
alter table public.uno_rooms enable row level security;
alter table public.uno_players enable row level security;
alter table karden_private.uno_state enable row level security;
revoke all on public.uno_rooms,public.uno_players,karden_private.uno_state from anon,authenticated;
create or replace function karden_private.uno_deck() returns jsonb language plpgsql volatile set search_path='' as $$
declare d jsonb:='[]'; c text; v text; n int; i int;
begin
 for c in select unnest(array['red','yellow','green','blue']) loop
  d:=d||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'color',c,'value','0'));
  foreach v in array array['1','2','3','4','5','6','7','8','9','Skip','Reverse','Draw 2'] loop
   for n in 1..2 loop d:=d||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'color',c,'value',v)); end loop;
  end loop;
 end loop;
 for i in 1..4 loop
  d:=d||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'color','wild','value','Wild'));
  d:=d||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'color','wild','value','Draw 4'));
 end loop;
 return d;
end $$;
create or replace function public.uno_create_room(p_name text,p_target int,p_max_players int) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); code text; rid uuid; pid uuid;
begin
 if uid is null then raise exception 'Guest session required'; end if;
 if length(trim(p_name)) not between 1 and 24 or p_target not between 50 and 5000 or p_max_players not between 2 and 4 then raise exception 'Invalid room settings'; end if;
 loop code:=upper(substr(md5(random()::text||clock_timestamp()::text),1,6)); exit when not exists(select 1 from public.uno_rooms where uno_rooms.code=code); end loop;
 insert into public.uno_rooms(code,host_id,target,max_players) values(code,uid,p_target,p_max_players) returning id into rid;
 insert into public.uno_players(room_id,user_id,display_name,seat) values(rid,uid,trim(p_name),1) returning id into pid;
 insert into karden_private.uno_state(room_id,state) values(rid,jsonb_build_object('players',jsonb_build_array(jsonb_build_object('id',pid,'hand','[]'::jsonb)),'drawPile','[]'::jsonb,'discardPile','[]'::jsonb,'direction',1,'activeColor',null,'unoPending',null,'winnerId',null,'lastAction','Room created'));
 return jsonb_build_object('code',code,'roomId',rid);
end $$;
create or replace function public.uno_join_room(p_name text,p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r public.uno_rooms; pid uuid; seatno int;
begin
 if uid is null then raise exception 'Guest session required'; end if;
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 if not found or r.status<>'lobby' then raise exception 'Room unavailable'; end if;
 if exists(select 1 from public.uno_players where room_id=r.id and user_id=uid) then select id into pid from public.uno_players where room_id=r.id and user_id=uid; return jsonb_build_object('code',r.code,'playerId',pid); end if;
 select coalesce(max(seat),0)+1 into seatno from public.uno_players where room_id=r.id;
 if seatno>r.max_players then raise exception 'Room is full'; end if;
 insert into public.uno_players(room_id,user_id,display_name,seat) values(r.id,uid,trim(p_name),seatno) returning id into pid;
 return jsonb_build_object('code',r.code,'playerId',pid);
end $$;
create or replace function public.uno_start(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; deck jsonb; plist jsonb:='[]'; p record; i int; top jsonb; starter int:=0; cnt int;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 if not found or r.host_id<>auth.uid() then raise exception 'Host only'; end if;
 if r.status<>'lobby' then raise exception 'Game already started'; end if;
 select count(*) into cnt from public.uno_players where room_id=r.id;
 if cnt<2 then raise exception 'At least two players required'; end if;
 select coalesce(jsonb_agg(value order by random()),'[]'::jsonb) into deck from jsonb_array_elements(karden_private.uno_deck()) as t(value);
 for p in select * from public.uno_players where room_id=r.id order by seat loop
  st:=jsonb_build_object('id',p.id,'hand','[]'::jsonb);
  for i in 1..7 loop st:=jsonb_set(st,'{hand}',(st->'hand')||jsonb_build_array(deck->0)); deck:=deck-0; end loop;
  plist:=plist||jsonb_build_array(st);
 end loop;
 top:=deck->0; deck:=deck-0;
 while top->>'color'='wild' loop deck:=deck||jsonb_build_array(top); top:=deck->0; deck:=deck-0; end loop;
 update karden_private.uno_state set state=jsonb_build_object('players',plist,'drawPile',deck,'discardPile',jsonb_build_array(top),'direction',1,'activeColor',top->>'color','unoPending',null,'winnerId',null,'lastAction','Game started') where room_id=r.id;
 select id into r.current_player_id from public.uno_players where room_id=r.id order by seat limit 1;
 update public.uno_rooms set status='playing',current_player_id=r.current_player_id,updated_at=now() where id=r.id;
 return jsonb_build_object('started',true);
end $$;
create or replace function public.uno_snapshot(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; me uuid; myhand jsonb; top jsonb; ps jsonb;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code));
 if not found then raise exception 'Room not found'; end if;
 select id into me from public.uno_players where room_id=r.id and user_id=auth.uid();
 if me is null then raise exception 'Not a room member'; end if;
 select state into st from karden_private.uno_state where room_id=r.id;
 select coalesce(x->'hand','[]') into myhand from jsonb_array_elements(coalesce(st->'players','[]')) x where x->>'id'=me::text;
 select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'seat',p.seat,'score',p.score,'isHost',p.user_id=r.host_id,'cardCount',coalesce(jsonb_array_length(x->'hand'),0))) into ps from public.uno_players p left join lateral (select value x from jsonb_array_elements(coalesce(st->'players','[]')) where value->>'id'=p.id::text) q on true where p.room_id=r.id;
 top:=st->'discardPile'->(jsonb_array_length(coalesce(st->'discardPile','[]'))-1);
 return jsonb_build_object('roomId',r.id,'code',r.code,'status',r.status,'target',r.target,'players',coalesce(ps,'[]'),'hand',coalesce(myhand,'[]'),'top',top,'drawCount',jsonb_array_length(coalesce(st->'drawPile','[]')),'currentPlayerId',r.current_player_id,'meId',me,'direction',coalesce((st->>'direction')::int,1),'activeColor',st->>'activeColor','unoPending',st->>'unoPending','winnerId',st->>'winnerId','lastAction',st->>'lastAction','pendingChallenge',coalesce((st->>'pendingChallenge')::boolean,false),'challengeBy',st->>'challengeBy');
end $$;
create or replace function karden_private.uno_advance(rid uuid,fromseat int,dir int) returns uuid language plpgsql set search_path='' as $$
declare n uuid;
begin
 select id into n from public.uno_players where room_id=rid and (case when dir=1 then seat>fromseat else seat<fromseat end) order by case when dir=1 then seat end asc,case when dir=-1 then seat end desc limit 1;
 if n is null then select id into n from public.uno_players where room_id=rid order by case when dir=1 then seat end asc,case when dir=-1 then seat end desc limit 1; end if;
 return n;
end $$;
create or replace function public.uno_draw(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid; idx int; hand jsonb; pile jsonb; discard jsonb; card jsonb; seatno int; nxt uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into pid,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 if r.status<>'playing' or pid is null or pid<>r.current_player_id then raise exception 'Not your turn'; end if;
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if st->>'unoPending' is not null then raise exception 'Call or challenge UNO before continuing'; end if; if st->>'pendingChallenge'='true' and st->>'challengeBy'=pid::text then raise exception 'Challenge or accept the Draw Four first'; end if; if st->>'pendingChallenge'='true' and st->>'challengeBy'=pid::text then raise exception 'Challenge or accept the Draw Four first'; end if;
 select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=pid::text;
 pile:=st->'drawPile'; discard:=st->'discardPile';
 if jsonb_array_length(pile)=0 then
  if jsonb_array_length(discard)<2 then raise exception 'No cards left'; end if;
  select coalesce(jsonb_agg(value order by random()),'[]'::jsonb) into pile from jsonb_array_elements(discard-(jsonb_array_length(discard)-1)) as t(value);
  discard:=jsonb_build_array(discard->(jsonb_array_length(discard)-1));
  st:=jsonb_set(st,'{discardPile}',discard);
 end if;
 card:=pile->0; pile:=pile-0; hand:=hand||jsonb_build_array(card); st:=jsonb_set(st,'{drawnBy}',to_jsonb(pid::text)); st:=jsonb_set(st,'{drawnCard}',to_jsonb(card->>'id')); st:=jsonb_set(st,'{drawnBy}',to_jsonb(pid::text)); st:=jsonb_set(st,'{drawnCard}',to_jsonb(card->>'id'));
 st:=jsonb_set(st,array['players',idx::text,'hand'],hand); st:=jsonb_set(st,'{drawPile}',pile); st:=jsonb_set(st,'{lastAction}',to_jsonb('Card drawn'));
 update karden_private.uno_state set state=st where room_id=r.id;
 if jsonb_array_length(hand)>0 then nxt:=karden_private.uno_advance(r.id,seatno,coalesce((st->>'direction')::int,1)); update public.uno_rooms set current_player_id=nxt where id=r.id; end if;
 return jsonb_build_object('drawn',true);
end $$;
create or replace function public.uno_play(p_code text,p_card_id text,p_chosen_color text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid; seatno int; idx int; hand jsonb; card jsonb; top jsonb; active text; prev_active text; nextid uuid; dir int; v text; penalty int:=0; nextseat int; challenger uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into pid,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 if r.status<>'playing' or pid is null or pid<>r.current_player_id then raise exception 'Not your turn'; end if;
 select state into st from karden_private.uno_state where room_id=r.id for update;
 select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=pid::text;
 select value into card from jsonb_array_elements(hand) where value->>'id'=p_card_id;
 if card is null then raise exception 'Card not in your hand'; end if;
 top:=st->'discardPile'->(jsonb_array_length(st->'discardPile')-1); active:=st->>'activeColor'; prev_active:=active;
 if st->>'drawnBy'=pid::text and st->>'drawnCard'<>p_card_id then raise exception 'You may only play the card you just drew'; end if; if st->>'drawnBy'=pid::text and st->>'drawnCard'<>p_card_id then raise exception 'You may only play the card you just drew'; end if; if card->>'color'<>'wild' and card->>'color'<>active and card->>'value'<>top->>'value' then raise exception 'Card does not match'; end if;
 if card->>'value'='Draw 4' and exists(select 1 from jsonb_array_elements(hand) x where x->>'color'=active and x->>'color'<>'wild') then raise exception 'Wild Draw Four is only legal when you have no matching colour'; end if;
 select coalesce(jsonb_agg(x),'[]') into hand from jsonb_array_elements(hand) x where x->>'id'<>p_card_id;
 my_count:=jsonb_array_length(hand); st:=jsonb_set(st,array['players',idx::text,'hand'],hand); st:=jsonb_set(st,'{discardPile}',(st->'discardPile')||jsonb_build_array(card)); st:=st-'drawnBy'-'drawnCard'; st:=st-'drawnBy'-'drawnCard';
 v:=card->>'value'; dir:=coalesce((st->>'direction')::int,1);
 if card->>'color'='wild' then if p_chosen_color not in ('red','yellow','green','blue') then raise exception 'Choose a colour'; end if; active:=p_chosen_color; else active:=card->>'color'; end if;
 st:=jsonb_set(st,'{activeColor}',to_jsonb(active));
 select id into nextid from public.uno_players where room_id=r.id and seat>seatno order by seat limit 1;
 if dir=-1 then select id into nextid from public.uno_players where room_id=r.id and seat<seatno order by seat desc limit 1; end if;
 if nextid is null then select id into nextid from public.uno_players where room_id=r.id order by case when dir=1 then seat end,case when dir=-1 then seat end desc limit 1; end if;
 if v='Reverse' then dir:=-dir; st:=jsonb_set(st,'{direction}',to_jsonb(dir)); if (select count(*) from public.uno_players where room_id=r.id)=2 then nextid:=pid; end if;
 elsif v='Skip' then select seat into nextseat from public.uno_players where id=nextid; nextid:=karden_private.uno_advance(r.id,nextseat,dir);
 elsif v='Draw 2' then penalty:=2;
 elsif v='Draw 4' then st:=jsonb_set(st,'{pendingChallenge}', 'true'); st:=jsonb_set(st,'{challengeBy}',to_jsonb(nextid::text)); st:=jsonb_set(st,'{wildFourPlayer}',to_jsonb(pid::text)); st:=jsonb_set(st,'{wildFourHadColor}',to_jsonb(exists(select 1 from jsonb_array_elements(st->'players'->idx->'hand') x where x->>'color'=active)));
 end if;
 if penalty>0 then
  for idx in select ordinality-1 from jsonb_array_elements(st->'players') with ordinality where value->>'id'=nextid::text loop
   hand:=st->'players'->idx->'hand';
   for seatno in 1..penalty loop
    if jsonb_array_length(st->'drawPile')=0 then exit; end if;
    hand:=hand||jsonb_build_array(st->'drawPile'->0); st:=jsonb_set(st,'{drawPile}',st->'drawPile'-0);
   end loop;
   st:=jsonb_set(st,array['players',idx::text,'hand'],hand);
  end loop;
  select seat into nextseat from public.uno_players where id=nextid; nextid:=karden_private.uno_advance(r.id,nextseat,dir);
 end if;
 if my_count=0 then
  update public.uno_players set score=score+(select coalesce(sum(case when h.value->>'value' in ('Skip','Reverse','Draw 2') then 20 when h.value->>'value'='Draw 4' then 50 when h.value->>'value'='Wild' then 50 else (h.value->>'value')::int end),0) from jsonb_array_elements(st->'players') as pl(value) cross join lateral jsonb_array_elements(pl.value->'hand') as h(value) where pl.value->>'id'<>pid::text) where id=pid returning score into penalty;
  st:=jsonb_set(st,'{winnerId}',to_jsonb(pid::text));
  if penalty>=r.target then update public.uno_rooms set status='finished' where id=r.id; else update public.uno_rooms set status='lobby',current_player_id=null where id=r.id; end if;
 end if;
 if my_count=1 then st:=jsonb_set(st,'{unoPending}',to_jsonb(pid::text)); else st:=jsonb_set(st,'{unoPending}','null'::jsonb); end if;
 st:=jsonb_set(st,'{lastAction}',to_jsonb('Card played'));
 update karden_private.uno_state set state=st where room_id=r.id;
 update public.uno_rooms set current_player_id=case when st->>'unoPending'=pid::text then pid else nextid end,updated_at=now() where id=r.id and status='playing';
 return jsonb_build_object('played',true);
end $$;
create or replace function public.uno_call(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update; select id into pid from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if st->>'unoPending' is distinct from pid::text then raise exception 'UNO is not pending for you'; end if;
 st:=jsonb_set(st,'{unoPending}','null'::jsonb); st:=jsonb_set(st,'{lastAction}',to_jsonb('UNO!'));
 update karden_private.uno_state set state=st where room_id=r.id;
 update public.uno_rooms set current_player_id=karden_private.uno_advance(r.id,(select seat from public.uno_players where id=pid),coalesce((st->>'direction')::int,1)) where id=r.id;
 return jsonb_build_object('called',true);
end $$;
create or replace function public.uno_burst(p_code text,p_target_player uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; me uuid; idx int; hand jsonb; pile jsonb; i int;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update; select id into me from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if me is null or st->>'unoPending' is distinct from p_target_player::text or me=p_target_player then raise exception 'No valid UNO callout'; end if;
 select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=p_target_player::text;
 pile:=st->'drawPile';
 for i in 1..2 loop if jsonb_array_length(pile)>0 then hand:=hand||jsonb_build_array(pile->0); pile:=pile-0; end if; end loop;
 st:=jsonb_set(st,array['players',idx::text,'hand'],hand); st:=jsonb_set(st,'{drawPile}',pile); st:=jsonb_set(st,'{unoPending}','null'::jsonb); st:=jsonb_set(st,'{lastAction}',to_jsonb('BURST! Two-card penalty'));
 update karden_private.uno_state set state=st where room_id=r.id;
 update public.uno_rooms set current_player_id=karden_private.uno_advance(r.id,(select seat from public.uno_players where id=p_target_player),coalesce((st->>'direction')::int,1)) where id=r.id;
 return jsonb_build_object('burst',true);
end $$;
revoke all on function karden_private.uno_deck() from public,anon,authenticated;
revoke all on function public.uno_create_room(text,int,int),public.uno_join_room(text,text),public.uno_start(text),public.uno_snapshot(text),public.uno_draw(text),public.uno_play(text,text,text),public.uno_call(text),public.uno_burst(text,uuid),public.uno_pass(text),public.uno_challenge(text) from public,anon;
grant execute on function public.uno_create_room(text,int,int),public.uno_join_room(text,text),public.uno_start(text),public.uno_snapshot(text),public.uno_draw(text),public.uno_play(text,text,text),public.uno_call(text),public.uno_burst(text,uuid),public.uno_pass(text),public.uno_challenge(text) to authenticated;
create or replace function public.uno_pass(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid; seatno int; nxt uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into pid,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if pid is null or pid<>r.current_player_id or st->>'drawnBy' is distinct from pid::text then raise exception 'You cannot pass now'; end if;
 st:=st-'drawnBy'-'drawnCard'; update karden_private.uno_state set state=st where room_id=r.id;
 nxt:=karden_private.uno_advance(r.id,seatno,coalesce((st->>'direction')::int,1));
 update public.uno_rooms set current_player_id=nxt where id=r.id; return jsonb_build_object('passed',true);
end $$;
create or replace function public.uno_challenge(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; me uuid; offender uuid; idx int; hand jsonb; pile jsonb; n int; nextid uuid; seatno int;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into me,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if me is null or st->>'pendingChallenge'<>'true' or st->>'challengeBy'<>me::text then raise exception 'No challenge available'; end if;
 offender:=(st->>'wildFourPlayer')::uuid;
 if coalesce((st->>'wildFourHadColor')::boolean,false) then
  select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=offender::text;
  pile:=st->'drawPile'; for n in 1..4 loop if jsonb_array_length(pile)>0 then hand:=hand||jsonb_build_array(pile->0);pile:=pile-0;end if;end loop;
  st:=jsonb_set(st,array['players',idx::text,'hand'],hand);st:=jsonb_set(st,'{drawPile}',pile);nextid:=me;
  st:=jsonb_set(st,'{lastAction}',to_jsonb('Challenge successful — Wild Draw Four penalty returned'));
 else
  select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=me::text;
  pile:=st->'drawPile'; for n in 1..6 loop if jsonb_array_length(pile)>0 then hand:=hand||jsonb_build_array(pile->0);pile:=pile-0;end if;end loop;
  st:=jsonb_set(st,array['players',idx::text,'hand'],hand);st:=jsonb_set(st,'{drawPile}',pile);
  nextid:=karden_private.uno_advance(r.id,seatno,coalesce((st->>'direction')::int,1));st:=jsonb_set(st,'{lastAction}',to_jsonb('Challenge failed — draw six'));
 end if;
 st:=st-'pendingChallenge'-'challengeBy'-'wildFourPlayer'-'wildFourHadColor';
 update karden_private.uno_state set state=st where room_id=r.id; update public.uno_rooms set current_player_id=nextid where id=r.id;
 return jsonb_build_object('challenged',true);
end $$;

create or replace function public.uno_pass(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; pid uuid; seatno int; nxt uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into pid,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if pid is null or pid<>r.current_player_id or st->>'drawnBy' is distinct from pid::text then raise exception 'You cannot pass now'; end if;
 st:=st-'drawnBy'-'drawnCard'; update karden_private.uno_state set state=st where room_id=r.id;
 nxt:=karden_private.uno_advance(r.id,seatno,coalesce((st->>'direction')::int,1));
 update public.uno_rooms set current_player_id=nxt where id=r.id; return jsonb_build_object('passed',true);
end $$;
create or replace function public.uno_challenge(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; me uuid; offender uuid; idx int; hand jsonb; pile jsonb; n int; nextid uuid; seatno int;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into me,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if st->>'pendingChallenge'<>'true' or st->>'challengeBy'<>me::text then raise exception 'No challenge available'; end if;
 offender:=(st->>'wildFourPlayer')::uuid;
 if coalesce((st->>'wildFourHadColor')::boolean,false) then
  select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=offender::text;
  pile:=st->'drawPile'; for n in 1..4 loop if jsonb_array_length(pile)>0 then hand:=hand||jsonb_build_array(pile->0);pile:=pile-0;end if;end loop;
  st:=jsonb_set(st,array['players',idx::text,'hand'],hand);st:=jsonb_set(st,'{drawPile}',pile);nextid:=me;
  st:=jsonb_set(st,'{lastAction}',to_jsonb('Challenge successful — offender draws four'));
 else
  select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=me::text;
  pile:=st->'drawPile'; for n in 1..6 loop if jsonb_array_length(pile)>0 then hand:=hand||jsonb_build_array(pile->0);pile:=pile-0;end if;end loop;
  st:=jsonb_set(st,array['players',idx::text,'hand'],hand);st:=jsonb_set(st,'{drawPile}',pile);
  nextid:=karden_private.uno_advance(r.id,seatno,coalesce((st->>'direction')::int,1));st:=jsonb_set(st,'{lastAction}',to_jsonb('Challenge failed — draw six'));
 end if;
 st:=st-'pendingChallenge'-'challengeBy'-'wildFourPlayer'-'wildFourHadColor';
 update karden_private.uno_state set state=st where room_id=r.id; update public.uno_rooms set current_player_id=nextid where id=r.id;
 return jsonb_build_object('challenged',true);
end $$;
create or replace function public.uno_accept_draw4(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.uno_rooms; st jsonb; me uuid; idx int; hand jsonb; pile jsonb; i int; seatno int; nxt uuid;
begin
 select * into r from public.uno_rooms where code=upper(trim(p_code)) for update;
 select id,seat into me,seatno from public.uno_players where room_id=r.id and user_id=auth.uid();
 select state into st from karden_private.uno_state where room_id=r.id for update;
 if me is null or st->>'pendingChallenge'<>'true' or st->>'challengeBy'<>me::text then raise exception 'No Draw Four to accept'; end if;
 select ordinality-1,value->'hand' into idx,hand from jsonb_array_elements(st->'players') with ordinality where value->>'id'=me::text;
 pile:=st->'drawPile'; for i in 1..4 loop if jsonb_array_length(pile)>0 then hand:=hand||jsonb_build_array(pile->0);pile:=pile-0;end if;end loop;
 st:=jsonb_set(st,array['players',idx::text,'hand'],hand);st:=jsonb_set(st,'{drawPile}',pile);
 st:=st-'pendingChallenge'-'challengeBy'-'wildFourPlayer'-'wildFourHadColor';
 st:=jsonb_set(st,'{lastAction}',to_jsonb('Draw Four accepted — four cards'));
 update karden_private.uno_state set state=st where room_id=r.id;
 nxt:=karden_private.uno_advance(r.id,seatno,coalesce((st->>'direction')::int,1));
 nxt:=karden_private.uno_advance(r.id,(select seat from public.uno_players where id=nxt),coalesce((st->>'direction')::int,1));
 update public.uno_rooms set current_player_id=nxt where id=r.id;
 return jsonb_build_object('accepted',true);
end $$;
revoke all on function public.uno_pass(text),public.uno_challenge(text),public.uno_accept_draw4(text) from public,anon;
grant execute on function public.uno_pass(text),public.uno_challenge(text),public.uno_accept_draw4(text) to authenticated;
