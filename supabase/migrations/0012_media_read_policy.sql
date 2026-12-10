-- Haunt: let signed-in people upload and read photos again.
--
-- 0007 revoked all access to public.haunts from `authenticated`, but the
-- storage read policy from 0002 still queried public.haunts directly as the
-- caller. Postgres checks table privileges for every relation a query names,
-- whether or not that branch of the OR would be reached, so every storage call
-- that evaluated the policy failed with "permission denied for table haunts".
-- That included the app's own uploads (upsert reads before it writes) and
-- loading a friend's photos.
--
-- The haunt lookup moves into a security definer function, like the rest of
-- the visibility checks. The rule itself is unchanged: your own folder, or a
-- haunt you can see in full.

create or replace function public.can_read_haunt_media(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, storage, pg_temp
as $$
  select auth.uid() is not null
     and (
       (storage.foldername(p_name))[1] = auth.uid()::text
       or exists (
         select 1
           from public.haunts h
          where h.id::text = (storage.foldername(p_name))[2]
            and public.can_see_haunt(h.id, auth.uid())
            and not public.haunt_is_shrouded(h.id, auth.uid())
       )
     );
$$;

revoke all on function public.can_read_haunt_media(text) from public, anon;
grant execute on function public.can_read_haunt_media(text) to authenticated;

drop policy if exists haunt_media_select on storage.objects;
create policy haunt_media_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'haunt-media'
    and public.can_read_haunt_media(name)
  );
