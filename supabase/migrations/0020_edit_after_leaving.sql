-- A little while to fix the words on a place just left.
--
-- Whoever found it may add or change the note, or correct the name, for thirty
-- minutes. After that it stays as it is: people will have read it by then, and a
-- note nobody can quietly rewrite is worth walking to.

/*
 * `created_at` is when the place reached the server, so one left without a signal
 * gets its full time once it is on the map. The app stops offering this at thirty
 * minutes; the extra one here is for a change sent in the last few seconds.
 */
create or replace function public.edit_haunt(p_haunt uuid, p_name text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_left  timestamptz;
  v_name  text := btrim(coalesce(p_name, ''));
  v_note  text := btrim(coalesce(p_note, ''));
begin
  if v_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if char_length(v_name) not between 1 and 50 then
    raise exception 'a name is 1 to 50 characters' using errcode = '22023';
  end if;
  if char_length(v_note) > 280 then
    raise exception 'a note is 280 characters at most' using errcode = '22023';
  end if;

  select created_at into v_left
    from public.haunts
   where id = p_haunt and finder_id = v_actor;
  if not found then
    raise exception 'only its finder can change a haunt' using errcode = '42501';
  end if;
  if v_left < now() - interval '31 minutes' then
    raise exception 'the 30 minutes to change this place are up' using errcode = '42501';
  end if;

  update public.haunts
     set name = v_name,
         arrival_note = v_note,
         arrival_note_kind = case when v_note = '' then null else 'text' end,
         arrival_note_audio_path = null,
         arrival_note_audio_duration_s = null
   where id = p_haunt;
end;
$$;

revoke all on function public.edit_haunt(uuid, text, text) from public, anon;
grant execute on function public.edit_haunt(uuid, text, text) to authenticated;
