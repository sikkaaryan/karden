-- Teen Patti hierarchy: Trail > Pure Sequence > Sequence > Color > Pair > High Card.
-- Muflis inverts this hierarchy, and winner labels must match the same categories.
do $$
declare v text;
begin
 v:=pg_get_functiondef('karden_private.tp_hand_score(jsonb,text,jsonb,jsonb)'::regprocedure);
 v:=replace(v,$a$if jok>=3 then return jsonb_build_object('category',5,'tie',jsonb_build_array(14,14,14)); end if;$a$,$b$if jok>=3 then return jsonb_build_object('category',6,'tie',jsonb_build_array(14,14,14)); end if;$b$);
 v:=replace(v,$a$return jsonb_build_object('category',5,'tie',jsonb_build_array(r,r,r));$a$,$b$return jsonb_build_object('category',6,'tie',jsonb_build_array(r,r,r));$b$);
 v:=replace(v,$a$case when flush then 6 else 3 end$a$,$b$case when flush then 5 else 4 end$b$);
 v:=replace(v,$a$if flush then return jsonb_build_object('category',4,'tie',to_jsonb(coalesce(tie,array[0,0,0]))); end if;$a$,$b$if flush then return jsonb_build_object('category',3,'tie',to_jsonb(coalesce(tie,array[0,0,0]))); end if;$b$);
 execute v;
 v:=pg_get_functiondef('karden_private.tp_snapshot(text)'::regprocedure);
 v:=replace(v,$a$when 6 then 'Pure Sequence' when 5 then 'Trail' when 4 then 'Color' when 3 then 'Sequence' when 2 then 'Pair' else 'High Card' end$a$,
               $b$when 6 then 'Trail' when 5 then 'Pure Sequence' when 4 then 'Sequence' when 3 then 'Color' when 2 then 'Pair' else 'High Card' end$b$);
 execute v;
end $$;