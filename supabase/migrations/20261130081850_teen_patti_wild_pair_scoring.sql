-- One wildcard and two different natural ranks can form a pair.
-- In Muflis mode choose the lowest available pair rank; otherwise choose the highest.
do $$
declare v text;
begin
 v:=pg_get_functiondef('karden_private.tp_hand_score(jsonb,text,jsonb,jsonb)'::regprocedure);
 v:=replace(v,
  $a$if pairn=1 or jok>0 and cardinality(vals)=2 and vals[1]=vals[2] then
   select x into r from unnest(vals) x group by x order by count(*) desc,x desc limit 1;$a$,
  $b$if pairn=1 or jok>0 and cardinality(vals)>=1 then
   select x into r from unnest(vals) x group by x order by count(*) desc,case when p_variation='muflis' then x else -x end limit 1;$b$);
 execute v;
end $$;