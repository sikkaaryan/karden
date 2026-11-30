-- Remove the duplicate post-action Side Show comparison. The comparison is
-- performed once in the main action branch; the common turn-advance logic
-- then runs exactly once.
do $$
declare
 v text;
 p integer;
 s integer;
 e integer;
begin
 v := pg_get_functiondef('karden_private.tp_action(text,text,bigint,jsonb)'::regprocedure);
 p := strpos(v, 'if live=1 then');
 if p > 0 then
  s := strpos(substring(v from p), 'elsif p_action=''side_show'' then') + p - 1;
  if s >= p then
   e := strpos(substring(v from s), 'elsif p_action=''show'' then') + s - 1;
   if e > s then
    v := overlay(v placing '' from s for e-s);
    execute v;
   end if;
  end if;
 end if;
end $$;