-- Carry the latest blind/chaal amount forward for the next player.
-- Muflis reverses tie-break direction as well as category ranking.
-- Include the winner's revealed cards and hand category in every snapshot.
do $$
declare v text;
begin
 v := pg_get_functiondef('karden_private.tp_action(text,text,bigint,jsonb)'::regprocedure);
 v := replace(v,
   $a$if t.phase<>'betting' then raise exception 'Wait until every player has discarded'; end if;$a$,
   $b$if t.phase<>'betting' and not (t.phase='discard' and p_action='blind') then raise exception 'Wait until every player has discarded'; end if;$b$);
 v := replace(v,
   $a$update public.teen_patti_rooms set pot=pot+cost,current_bet=case when p_action='blind' then cost else current_bet end,last_action_at=now() where id=t.id;$a$,
   $b$update public.teen_patti_rooms set pot=pot+cost,current_bet=cost,last_action_at=now() where id=t.id;$b$);
 v := replace(v,
   $a$score->'tie'>best->'tie'$a$,
   $b$case when t.variation='muflis' then score->'tie'<best->'tie' else score->'tie'>best->'tie' end$b$);
 execute v;
 v := pg_get_functiondef('karden_private.tp_snapshot(text)'::regprocedure);
 v := replace(v,
   $a$'winner_id',t.winner_id,'players',coalesce(players,'[]'::jsonb),'balance',coalesce(bal,0),$a$,
   $b$'winner_id',t.winner_id,
     'winner_cards',(select s.cards from public.teen_patti_seats s where s.room_id=t.id and s.user_id=t.winner_id),
     'winner_hand_label',(select case (karden_private.tp_hand_score(s.cards,t.variation,t.variation_config,s.assumed_card)->>'category')::int
       when 6 then 'Pure Sequence' when 5 then 'Trail' when 4 then 'Color' when 3 then 'Sequence' when 2 then 'Pair' else 'High Card' end
       from public.teen_patti_seats s where s.room_id=t.id and s.user_id=t.winner_id),
     'players',coalesce(players,'[]'::jsonb),'balance',coalesce(bal,0),$b$);
 execute v;
end $$;