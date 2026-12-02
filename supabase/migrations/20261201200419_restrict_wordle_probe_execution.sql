REVOKE ALL ON FUNCTION public.karden_wordle_probe() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.karden_wordle_probe() FROM anon;
REVOKE ALL ON FUNCTION public.karden_wordle_probe() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.karden_wordle_probe() TO service_role;
