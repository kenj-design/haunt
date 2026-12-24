-- PERMANENT. Deletes every account still on a retired recovery code, with its
-- places and everything on them. Run recovery-accounts-check.sql first, and
-- set `expected` to the number of rows it returned: if the count has changed
-- since, this stops and deletes nothing.
--
-- `@username.haunt.invalid` accounts do not match: the pattern needs the `@`
-- directly before `haunt.invalid`. Photo files are not rows, so they are left
-- behind; `scripts/supabase-maintenance.mjs cleanup` removes orphaned ones.
do $$
declare
  expected constant integer := null; -- fill in from the check
  found integer;
begin
  select count(*) into found from auth.users where email like '%@haunt.invalid';
  if expected is null or found <> expected then
    raise exception 'expected % accounts, found %; nothing deleted', expected, found;
  end if;
  delete from auth.users where email like '%@haunt.invalid';
end;
$$;
