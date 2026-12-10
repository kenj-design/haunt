-- Preserve the chosen mark using the existing privacy-filtered sigil field.
create or replace function public.drop_haunt(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_actor  uuid := auth.uid();
  v_haunt  uuid;
  v_friend uuid;
  v_handle text;
  v_sigil jsonb := p_payload -> 'sigil_path';
begin
  if v_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if v_sigil is not null and v_sigil <> 'null'::jsonb then
    if jsonb_typeof(v_sigil) <> 'array' then
      raise exception 'invalid symbol';
    end if;
    if jsonb_array_length(v_sigil) < 2 or jsonb_array_length(v_sigil) > 512 or exists (
      select 1 from jsonb_array_elements(v_sigil) as point
      where jsonb_typeof(point) <> 'object'
        or jsonb_typeof(point -> 'x') is distinct from 'number'
        or jsonb_typeof(point -> 'y') is distinct from 'number'
        or (point ? 'move' and jsonb_typeof(point -> 'move') <> 'boolean')
        or (point ->> 'x')::numeric not between 0 and 1
        or (point ->> 'y')::numeric not between 0 and 1
    ) then
      raise exception 'invalid symbol';
    end if;
  else
    v_sigil := null;
  end if;

  insert into public.haunts (
    id, finder_id, name, story, arrival_note, arrival_note_kind,
    arrival_note_audio_path, arrival_note_audio_duration_s,
    audience, lifespan, expires_on, zone, zone_radius_m,
    vibe_tags, best_time_tags, photo_gradient, photo_paths, shroud_temperament, sigil_path
  )
  values (
    -- The client may name the id so photos can be uploaded to their final path
    -- before the row exists. A collision is a unique violation, not a takeover:
    -- the insert policy still pins finder_id to the caller.
    coalesce((nullif(p_payload ->> 'id', ''))::uuid, gen_random_uuid()),
    v_actor,
    p_payload ->> 'name',
    coalesce(p_payload ->> 'story', ''),
    coalesce(p_payload ->> 'arrival_note', ''),
    nullif(p_payload ->> 'arrival_note_kind', ''),
    nullif(p_payload ->> 'arrival_note_audio_path', ''),
    (p_payload ->> 'arrival_note_audio_duration_s')::int,
    coalesce(p_payload ->> 'audience', 'self'),
    coalesce(p_payload ->> 'lifespan', 'lasting'),
    (nullif(p_payload ->> 'expires_on', ''))::date,
    ST_SetSRID(
      ST_MakePoint((p_payload ->> 'lng')::double precision,
                              (p_payload ->> 'lat')::double precision),
      4326
    )::geography,
    coalesce((p_payload ->> 'zone_radius_m')::int, 20),
    coalesce(
      array(select jsonb_array_elements_text(p_payload -> 'vibe_tags')), '{}'::text[]
    ),
    coalesce(
      array(select jsonb_array_elements_text(p_payload -> 'best_time_tags')), '{}'::text[]
    ),
    p_payload ->> 'photo_gradient',
    coalesce(
      array(select jsonb_array_elements_text(p_payload -> 'photo_paths')), '{}'::text[]
    ),
    coalesce((p_payload ->> 'shroud_temperament')::smallint, 0),
    v_sigil
  )
  returning id into v_haunt;

  insert into public.haunt_founders (haunt_id, profile_id) values (v_haunt, v_actor);

  -- Anyone who was there too, if they are actually a friend.
  for v_handle in
    select jsonb_array_elements_text(coalesce(p_payload -> 'founded_with', '[]'::jsonb))
  loop
    select id into v_friend
      from public.profiles
     where handle = lower(ltrim(v_handle, '@'));

    if v_friend is not null and public.is_friend(v_actor, v_friend) then
      insert into public.haunt_founders (haunt_id, profile_id)
      values (v_haunt, v_friend)
      on conflict do nothing;
    end if;
  end loop;

  insert into public.haunt_health (haunt_id) values (v_haunt);

  insert into public.visits (haunt_id, visitor_id, arrived_at, logged_at)
  values (v_haunt, v_actor, now(), now());

  return v_haunt;
end;
$$;
