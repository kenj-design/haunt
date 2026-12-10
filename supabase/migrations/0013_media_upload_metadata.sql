-- Haunt: stop refusing every photo upload.
--
-- 0010's haunt_media_upload_allowed() rejected uploads whose size or mimetype
-- was missing. Supabase Storage evaluates the storage.objects insert policy
-- before it has written the object's metadata, so `metadata ->> 'size'` and
-- `metadata ->> 'mimetype'` are null at that moment for every real upload, and
-- every upload failed with "new row violates row-level security policy".
--
-- Missing metadata now means "not known yet" instead of "refuse". The bucket
-- itself still caps each object at 5 MB and accepts only image/* (set in 0010
-- and enforced by Storage on the bytes), and the per-account byte budget still
-- counts every object already stored. When metadata is present (updates,
-- direct inserts) it is checked exactly as before.

create or replace function public.haunt_media_upload_allowed(
  p_name      text,
  p_size_text text,
  p_mime      text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage, pg_temp
as $$
declare
  v_actor       uuid := auth.uid();
  v_control     public.app_controls%rowtype;
  v_anonymous   boolean;
  v_limit       bigint;
  v_size        bigint := 0;
  v_folders     text[];
  v_existing    bigint;
begin
  if v_actor is null then
    return false;
  end if;

  select * into v_control
    from public.app_controls
   where id = 1;
  if not found or not v_control.media_uploads_enabled then
    return false;
  end if;

  if p_size_text is not null then
    if p_size_text !~ '^[0-9]+$' then
      return false;
    end if;
    v_size := p_size_text::bigint;
    if v_size <= 0 or v_size > 5242880 then
      return false;
    end if;
  end if;
  if p_mime is not null and p_mime !~ '^image/' then
    return false;
  end if;

  v_folders := storage.foldername(p_name);
  if coalesce(array_length(v_folders, 1), 0) <> 2
     or v_folders[1] <> v_actor::text
     or v_folders[2] !~ '^[0-9a-fA-F-]{36}$'
     or storage.filename(p_name) !~ '^photo-[0-2]\.(jpg|jpeg|png|webp|gif|heic|heif)$'
  then
    return false;
  end if;

  v_anonymous := coalesce(auth.jwt() ->> 'is_anonymous', 'true') <> 'false';
  if v_anonymous then
    return false;
  end if;

  v_limit := v_control.member_media_bytes_limit;

  select coalesce(sum(
    case
      when (metadata ->> 'size') ~ '^[0-9]+$'
        then (metadata ->> 'size')::bigint
      else 0
    end
  ), 0)
    into v_existing
    from storage.objects
   where bucket_id = 'haunt-media'
     and (storage.foldername(name))[1] = v_actor::text
     and name <> p_name;

  return v_existing + v_size <= v_limit;
end;
$$;

revoke all on function public.haunt_media_upload_allowed(text, text, text) from public, anon;
grant execute on function public.haunt_media_upload_allowed(text, text, text) to authenticated;
