-- Allow the smaller zones offered by the drop form.
alter table public.haunts
  drop constraint if exists haunts_zone_radius_m_check;
alter table public.haunts
  add constraint haunts_zone_radius_m_check check (zone_radius_m between 10 and 1000),
  alter column zone_radius_m set default 20;
