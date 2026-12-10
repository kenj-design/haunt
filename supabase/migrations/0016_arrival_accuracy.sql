-- A bounded GPS accuracy allowance helps real visitors with imprecise fixes.
-- Keep the existing three-argument RPC for older clients, with strict behavior.
create or replace function public.arrive_at_haunt(
  p_haunt uuid,
  p_lat   double precision,
  p_lng   double precision,
  p_accuracy_m double precision
)
returns void
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_actor    uuid := auth.uid();
  v_haunt    public.haunts%rowtype;
  v_here     geography;
  v_distance double precision;
  v_allowance double precision;
begin
  if v_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_lat is null or p_lng is null then
    raise exception 'haunt needs to know where you are' using errcode = '42501';
  end if;

  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid location' using errcode = '22023';
  end if;
  if p_accuracy_m is not null and (p_accuracy_m < 0 or p_accuracy_m >= 'Infinity'::double precision) then
    raise exception 'invalid location accuracy' using errcode = '22023';
  end if;
  -- Accuracy is supplied by the device and cannot be trusted as proof of location.
  v_allowance := least(coalesce(p_accuracy_m, 0), 50);

  select * into v_haunt from public.haunts where id = p_haunt;
  if not found or not public.can_see_haunt(p_haunt, v_actor) then
    raise exception 'no haunt with that id' using errcode = 'P0002';
  end if;
  -- A friend of a friend has no note to unseal; they cannot arrive at something
  -- they are not yet allowed to know the shape of.
  if public.haunt_is_shrouded(p_haunt, v_actor) then
    raise exception 'this one is not yours to open yet' using errcode = '42501';
  end if;

  v_here := ST_SetSRID(
    ST_MakePoint(p_lng, p_lat), 4326
  )::geography;
  v_distance := ST_Distance(v_haunt.zone, v_here);

  if v_distance > v_haunt.zone_radius_m + v_allowance then
    -- Reports the shortfall, not the true distance to the point: telling someone
    -- exactly how far the centre is would let them triangulate it.
    if p_accuracy_m > 50 then
      raise exception 'location is uncertain; try again outdoors' using errcode = '42501';
    end if;
    raise exception 'you are still about % m away',
      greatest(10, round((v_distance - v_haunt.zone_radius_m - v_allowance) / 10) * 10)
      using errcode = '42501';
  end if;

  insert into public.visits (haunt_id, visitor_id, near_at, arrived_at)
  values (p_haunt, v_actor, now(), now())
  on conflict (haunt_id, visitor_id)
  do update set arrived_at = coalesce(visits.arrived_at, now());
end;
$$;

revoke all on function public.arrive_at_haunt(uuid, double precision, double precision, double precision) from public, anon;
grant execute on function public.arrive_at_haunt(uuid, double precision, double precision, double precision) to authenticated;
