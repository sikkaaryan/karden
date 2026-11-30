do $$
declare
  f text;
  old text;
  new text;
  pos int;
begin
  f := pg_get_functiondef('karden_private.tp_hand_score(jsonb,text,jsonb,jsonb)'::regprocedure);
  old := 'for r in reverse 14..3 loop';
  pos := strpos(f, old);
  if pos = 0 then raise exception 'Could not locate trail detection loop'; end if;
  f := overlay(f placing 'for r in reverse 14..2 loop' from pos for length(old));
  execute f;

  f := pg_get_functiondef('karden_private.tp_start(text,text,integer)'::regprocedure);
  f := replace(f, 'ranks text[];', 'ranks text[]; display_cards jsonb;');
  old := $old$select array_agg(distinct x->>'rank') into ranks from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) q;
  cfg:=jsonb_build_object('joker_ranks',to_jsonb(ranks),'display_cards',(select jsonb_agg(x) from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) z));$old$;
  new := $new$select coalesce(jsonb_agg(x),'[]'::jsonb) into display_cards
    from (select value x from jsonb_array_elements(d) order by random() limit p_display_count) q;
  select coalesce(array_agg(distinct x->>'rank'),'{}') into ranks
    from jsonb_array_elements(display_cards) x;
  cfg:=jsonb_build_object('joker_ranks',to_jsonb(ranks),'display_cards',display_cards);$new$;
  if position(old in f)=0 then raise exception 'Could not locate Display Joker configuration block'; end if;
  f := replace(f, old, new);
  execute f;

  f := pg_get_functiondef('karden_private.tp_action(text,text,bigint,jsonb)'::regprocedure);
  old := 'cost:=case when me.is_seen then t.current_bet*2 else t.current_bet end;';
  new := 'cost:=case when me.is_seen and t.last_bet_type=''blind'' then t.current_bet*2 else t.current_bet end;';
  if position(old in f)=0 then raise exception 'Could not locate Show cost calculation'; end if;
  f := replace(f, old, new);
  execute f;
end $$;