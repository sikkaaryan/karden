do $$
declare f text; old text; new text;
begin
 f:=pg_get_functiondef('karden_private.tp_action(text,text,bigint,jsonb)'::regprocedure);
 old:='if t.phase<>''betting'' and not (t.phase=''discard'' and p_action=''blind'') then raise exception ''Wait until every player has discarded''; end if;';
 new:='if t.phase<>''betting'' and not (t.phase=''discard'' and p_action in (''blind'',''chaal'')) then raise exception ''Wait until every player has discarded''; end if;';
 if position(old in f)=0 then raise exception 'Could not locate discard-phase action guard'; end if;
 f:=replace(f,old,new);
 execute f;
end $$;
