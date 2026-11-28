-- All friend reads and writes go through auth-checked SECURITY DEFINER RPCs.
-- Deny direct Data API access as defense in depth.
drop policy if exists karden_friendships_deny_direct_access on public.karden_friendships;
create policy karden_friendships_deny_direct_access
on public.karden_friendships
for all
to anon, authenticated
using (false)
with check (false);
