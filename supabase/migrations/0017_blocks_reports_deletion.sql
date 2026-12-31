-- Haunt: blocking, reporting, and leaving for good.
--
-- The app stores ask for all three of any app where people see what others made.
-- They are rules about who sees what, so they live here and not in the app:
-- the web app obeys them too, without being changed.
--
--   blocking   hides two people from each other, both ways, without saying so
--   reporting  tells the owner, and takes the place off the reporter's own map
--   deleting   removes the account and everything that hangs from it
--
-- Read reports with supabase/maintenance/reports-check.sql.

-- ---------------------------------------------------------------- tables ----

create table public.blocks (
  blocker_id  uuid not null references public.profiles (id) on delete cascade,
  blocked_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  -- A report outlives the account that made it, without its name.
  reporter_id  uuid references public.profiles (id) on delete set null,
  -- Whoever it is about. Once they delete their account there is nobody to act on.
  subject_id   uuid not null references public.profiles (id) on delete cascade,
  haunt_id     uuid references public.haunts (id) on delete set null,
  reason       text not null
                 check (reason in ('hurtful', 'sexual', 'child', 'danger', 'private', 'spam', 'other')),
  details      text not null default '' check (char_length(details) <= 1000),
  -- What it said when it was reported, in case it is changed afterwards.
  seen         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  handled_at   timestamptz
);
create index reports_haunt_idx on public.reports (haunt_id, reporter_id);
create index reports_open_idx on public.reports (created_at) where handled_at is null;

-- No policies on purpose: only the functions below may touch these. Someone who
-- could read `blocks` would learn that they had been blocked.
alter table public.blocks  enable row level security;
alter table public.reports enable row level security;
revoke all on public.blocks  from public, anon, authenticated;
revoke all on public.reports from public, anon, authenticated;

-- ------------------------------------------------------ who sees what now ----

/* Either one having blocked the other counts for both. */
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a)
  );
$$;
revoke all on function public.blocked_between(uuid, uuid) from public, anon, authenticated;

-- As in 0007, less the places of anyone blocked and those the viewer reported.
create or replace function public.can_see_haunt(p_haunt uuid, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.haunts h
    where h.id = p_haunt
      and p_viewer is not null
      and (
        h.finder_id = p_viewer
        or (
          not public.blocked_between(h.finder_id, p_viewer)
          and not exists (
            select 1 from public.reports r
            where r.haunt_id = h.id and r.reporter_id = p_viewer
          )
          and (
            exists (
              select 1 from public.haunt_founders f
              where f.haunt_id = h.id and f.profile_id = p_viewer
            )
            or exists (
              select 1 from public.passes pa
              where pa.haunt_id = h.id and pa.to_id = p_viewer
            )
            or h.audience <> 'self'
          )
        )
      )
  );
$$;

-- As in 0002, and never the handle of someone blocked: they read as anonymous.
create or replace function public.can_see_profile(p_subject uuid, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_subject = p_viewer
      or (
        not public.blocked_between(p_subject, p_viewer)
        and (
          public.is_friend(p_subject, p_viewer)
          or public.is_friend_of_friend(p_subject, p_viewer)
          or exists (
            select 1 from public.friendships f
            where f.status = 'pending'
              and ((f.requester_id = p_subject and f.addressee_id = p_viewer)
                or (f.requester_id = p_viewer and f.addressee_id = p_subject))
          )
        )
      );
$$;

-- As in 0003, but the words of someone blocked go along with their name.
create or replace function public.haunt_lineage(p_haunt uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with founder_count as (
    select count(*) as n from public.haunt_founders where haunt_id = p_haunt
  ),
  entries as (
    select
      f.profile_id as actor_id,
      case when (select n from founder_count) > 1
           then 'founded together' else 'found this place' end as action,
      h.created_at as happened_at,
      null::text as note,
      0 as ordinal
    from public.haunt_founders f
    join public.haunts h on h.id = f.haunt_id
    where f.haunt_id = p_haunt

    union all

    select v.visitor_id, 'made it here', v.logged_at, null::text, 1
    from public.visits v
    where v.haunt_id = p_haunt
      and v.logged_at is not null
      -- Founders are already listed above; don't repeat them as visitors.
      and not exists (
        select 1 from public.haunt_founders f
        where f.haunt_id = p_haunt and f.profile_id = v.visitor_id
      )

    union all

    select
      pa.from_id,
      'passed it to ' || case
        when pa.to_id = p_viewer then 'you'
        when public.can_see_profile(pa.to_id, p_viewer) then '@' || recipient.handle
        else 'someone'
      end,
      pa.created_at,
      pa.note,
      2
    from public.passes pa
    join public.profiles recipient on recipient.id = pa.to_id
    where pa.haunt_id = p_haunt
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'handle', case when named then '@' || actor.handle else null end,
        'role', case
          when e.actor_id = p_viewer then 'you'
          when not named then 'anon'
          when e.ordinal = 2 then 'passer'
          when e.ordinal = 0 and e.action = 'found this place' then 'finder'
          else 'visitor'
        end,
        'action', e.action,
        'happened_at', e.happened_at,
        'note', case when public.blocked_between(e.actor_id, p_viewer) then null else e.note end
      )
      order by e.happened_at, e.ordinal
    ),
    '[]'::jsonb
  )
  from entries e
  join public.profiles actor on actor.id = e.actor_id
  cross join lateral (select public.can_see_profile(e.actor_id, p_viewer) as named) v;
$$;

-- As in 0003, less the handles and notes of anyone blocked.
-- PostGIS names are left bare: it is in `public` on some projects and in
-- `extensions` on others, and the search path below covers both.
create or replace function public.haunt_feed(
  p_lat double precision default null,
  p_lng double precision default null,
  p_haunt uuid default null
)
returns table (
  id                             uuid,
  name                           text,
  finder_handle                  text,
  vibe_tags                      text[],
  best_time_tags                 text[],
  story                          text,
  arrival_note                   text,
  arrival_note_kind              text,
  arrival_note_audio_path        text,
  arrival_note_audio_duration_s  int,
  audience                       text,
  lifespan                       text,
  expires_on                     date,
  sleep_until                    timestamptz,
  retired                        boolean,
  zone_radius_m                  int,
  zone_lat                       double precision,
  zone_lng                       double precision,
  shroud_path                    jsonb,
  shroud_seed                    int,
  shroud_temperament             smallint,
  sigil_path                     jsonb,
  photo_gradient                 text,
  photo_paths                    text[],
  audio_path                     text,
  audio_duration_s               int,
  visitor_count                  int,
  founder_handles                text[],
  status                         text,
  visibility                     text,
  distance_m                     double precision,
  passed_by_handle               text,
  passer_note                    text,
  health                         jsonb,
  lineage                        jsonb
)
language sql
stable
security definer
set search_path = extensions, public, pg_temp
as $$
  with viewer as (select auth.uid() as id),
  visible as (
    select h.*, public.haunt_is_shrouded(h.id, (select id from viewer)) as shrouded
    from public.haunts h
    where (p_haunt is null or h.id = p_haunt)
      and public.can_see_haunt(h.id, (select id from viewer))
  ),
  -- The most recent pass to this viewer is the one that reached them.
  received as (
    select distinct on (pa.haunt_id)
      pa.haunt_id, pa.note, sender.handle as sender_handle
    from public.passes pa
    join public.profiles sender on sender.id = pa.from_id
    where pa.to_id = (select id from viewer)
      and not public.blocked_between(pa.from_id, (select id from viewer))
    order by pa.haunt_id, pa.created_at desc
  )
  select
    v.id,
    case when v.shrouded then '???' else v.name end,
    case when v.shrouded then null else '@' || finder.handle end,
    case when v.shrouded then '{}'::text[] else v.vibe_tags end,
    case when v.shrouded then '{}'::text[] else v.best_time_tags end,
    case when v.shrouded then '' else v.story end,
    -- The arrival note stays sealed until the viewer has actually arrived.
    case when v.shrouded or own_visit.arrived_at is null then '' else v.arrival_note end,
    case when v.shrouded or own_visit.arrived_at is null then null else v.arrival_note_kind end,
    case when v.shrouded or own_visit.arrived_at is null then null else v.arrival_note_audio_path end,
    case when v.shrouded or own_visit.arrived_at is null then null else v.arrival_note_audio_duration_s end,
    v.audience,
    v.lifespan,
    case when v.shrouded then null else v.expires_on end,
    v.sleep_until,
    v.retired,
    v.zone_radius_m,
    -- Snapped to a grid as wide as the zone: roughly radius/111320 degrees.
    ST_Y(
      ST_SnapToGrid(v.zone::geometry, v.zone_radius_m / 111320.0)
    ),
    ST_X(
      ST_SnapToGrid(v.zone::geometry, v.zone_radius_m / 111320.0)
    ),
    v.shroud_path,
    v.shroud_seed,
    v.shroud_temperament,
    case when v.shrouded then null else v.sigil_path end,
    v.photo_gradient,
    case when v.shrouded then '{}'::text[] else v.photo_paths end,
    case when v.shrouded then null else v.audio_path end,
    case when v.shrouded then null else v.audio_duration_s end,
    coalesce(logged.n, 0)::int,
    case when v.shrouded then '{}'::text[] else coalesce(founders.handles, '{}'::text[]) end,
    case
      when own_visit.logged_at is not null then 'visited'
      when own_visit.arrived_at is not null then 'arrived'
      else 'locked'
    end,
    case when v.shrouded then 'fof' else 'friend' end,
    case
      when p_lat is null or p_lng is null then null
      else ST_Distance(
        v.zone,
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
      )
    end,
    case when v.shrouded then null else '@' || received.sender_handle end,
    case when v.shrouded then null else received.note end,
    -- Only the finder is handed the numbers; RLS on haunt_health says the same.
    case
      when v.finder_id = (select id from viewer) then
        jsonb_build_object(
          'score', hh.score, 'velocity', hh.velocity,
          'network_distance', hh.network_distance, 'conversion', hh.conversion
        )
      else null
    end,
    case when v.shrouded then '[]'::jsonb
         else public.haunt_lineage(v.id, (select id from viewer)) end
  from visible v
  join public.profiles finder on finder.id = v.finder_id
  left join public.visits own_visit
    on own_visit.haunt_id = v.id and own_visit.visitor_id = (select id from viewer)
  left join received on received.haunt_id = v.id
  left join public.haunt_health hh on hh.haunt_id = v.id
  left join lateral (
    select count(*) as n from public.visits vv
    where vv.haunt_id = v.id and vv.logged_at is not null
  ) logged on true
  left join lateral (
    select array_agg('@' || p.handle order by p.handle) as handles
    from public.haunt_founders f
    join public.profiles p on p.id = f.profile_id
    where f.haunt_id = v.id
      and not public.blocked_between(f.profile_id, (select id from viewer))
  ) founders on true
  where not v.retired
    and (v.expires_on is null or v.expires_on >= current_date)
    and (v.sleep_until is null or v.sleep_until <= now());
$$;

-- As in 0003, but it no longer asks about a place that has since been hidden.
create or replace function public.missed_visit_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select v.haunt_id
  from public.visits v
  where v.visitor_id = auth.uid()
    and v.arrived_at is null
    and v.dismissed_at is null
    and public.can_see_haunt(v.haunt_id, auth.uid())
  order by v.near_at desc
  limit 1;
$$;

-- -------------------------------------------------------------- blocking ----

/*
 * Nobody blocked can ask, by any path. They get the same words as for a handle
 * that doesn't exist, so asking is not a way to find out.
 */
create or replace function public.refuse_blocked_friendship()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.blocks
    where blocker_id = auth.uid()
      and blocked_id in (new.requester_id, new.addressee_id)
  ) then
    raise exception 'you blocked them. unblock them first' using errcode = '42501';
  end if;
  if public.blocked_between(new.requester_id, new.addressee_id) then
    raise exception 'no one goes by that name' using errcode = 'P0002';
  end if;
  return new;
end;
$$;
revoke all on function public.refuse_blocked_friendship() from public, anon, authenticated;

create trigger refuse_blocked_friendship
before insert or update on public.friendships
for each row execute function public.refuse_blocked_friendship();

/* Ends the friendship and clears the news between them. Nobody is told. */
create or replace function public.block_person(p_handle text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor  uuid := auth.uid();
  v_target uuid;
begin
  if v_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select id into v_target
    from public.profiles where handle = lower(ltrim(btrim(p_handle), '@'));
  if v_target is null then
    raise exception 'no one goes by that name' using errcode = 'P0002';
  end if;
  if v_target = v_actor then
    raise exception 'that one is you' using errcode = '23514';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (v_actor, v_target)
  on conflict do nothing;

  delete from public.friendships
   where least(requester_id, addressee_id) = least(v_actor, v_target)
     and greatest(requester_id, addressee_id) = greatest(v_actor, v_target);

  delete from public.notifications
   where (recipient_id = v_actor and actor_id = v_target)
      or (recipient_id = v_target and actor_id = v_actor);
end;
$$;

/* They can find each other again, but have to ask to be friends. */
create or replace function public.unblock_person(p_handle text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  delete from public.blocks b
   using public.profiles p
   where b.blocker_id = auth.uid()
     and b.blocked_id = p.id
     and p.handle = lower(ltrim(btrim(p_handle), '@'));
end;
$$;

/* Only the ones the caller blocked. Never who blocked the caller. */
create or replace function public.blocked_people()
returns table (handle text)
language sql
stable
security definer
set search_path = public
as $$
  select '@' || p.handle
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by p.handle;
$$;

-- ------------------------------------------------------------- reporting ----

/* Shared by both kinds. Enough for anyone honest, too few to bury the owner in. */
create or replace function public.check_report_limit(p_actor uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if (select count(*) from public.reports
       where reporter_id = p_actor
         and created_at >= now() - interval '24 hours') >= 30 then
    raise exception 'that is a lot of reports for one day. try again tomorrow'
      using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function public.check_report_limit(uuid) from public, anon, authenticated;

create or replace function public.report_haunt(p_haunt uuid, p_reason text, p_details text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_haunt public.haunts%rowtype;
begin
  perform public.check_report_limit(v_actor);
  -- Already reported: a lost answer sent again, not a second report.
  if exists (select 1 from public.reports where haunt_id = p_haunt and reporter_id = v_actor) then
    return;
  end if;

  select * into v_haunt from public.haunts where id = p_haunt;
  if not found or not public.can_see_haunt(p_haunt, v_actor) then
    raise exception 'no haunt with that id' using errcode = 'P0002';
  end if;
  if v_haunt.finder_id = v_actor then
    raise exception 'that one is yours' using errcode = '23514';
  end if;

  insert into public.reports (reporter_id, subject_id, haunt_id, reason, details, seen)
  values (
    v_actor, v_haunt.finder_id, p_haunt, p_reason, left(btrim(coalesce(p_details, '')), 1000),
    jsonb_build_object(
      'handle', (select handle from public.profiles where id = v_haunt.finder_id),
      'name', v_haunt.name, 'story', v_haunt.story,
      'arrival_note', v_haunt.arrival_note, 'photo_paths', to_jsonb(v_haunt.photo_paths)
    )
  );
end;
$$;

create or replace function public.report_person(p_handle text, p_reason text, p_details text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor  uuid := auth.uid();
  v_target uuid;
begin
  perform public.check_report_limit(v_actor);
  select id into v_target
    from public.profiles where handle = lower(ltrim(btrim(p_handle), '@'));
  if v_target is null then
    raise exception 'no one goes by that name' using errcode = 'P0002';
  end if;
  if v_target = v_actor then
    raise exception 'that one is you' using errcode = '23514';
  end if;

  insert into public.reports (reporter_id, subject_id, reason, details, seen)
  values (
    v_actor, v_target, p_reason, left(btrim(coalesce(p_details, '')), 1000),
    jsonb_build_object(
      'handle', (select handle from public.profiles where id = v_target),
      'notes_to_reporter', (
        select coalesce(jsonb_agg(pa.note order by pa.created_at desc), '[]'::jsonb)
        from public.passes pa where pa.from_id = v_target and pa.to_id = v_actor
      )
    )
  );
end;
$$;

-- -------------------------------------------------------------- deleting ----

/*
 * Deletes the caller's account. Every table hangs from `profiles`, which hangs
 * from the login, so the places, visits, passes, keepsakes and friendships go in
 * the same moment.
 *
 * Photo files are not rows. The app removes those first, and calls this with
 * `false` before it does: a server that can't delete accounts must say so while
 * the photos are still there.
 */
create or replace function public.delete_account(p_really boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_really then
    delete from auth.users where id = auth.uid();
  end if;
end;
$$;

-- ---------------------------------------------------------------- grants ----

revoke all on function public.block_person(text)               from public, anon;
revoke all on function public.unblock_person(text)             from public, anon;
revoke all on function public.blocked_people()                 from public, anon;
revoke all on function public.report_haunt(uuid, text, text)   from public, anon;
revoke all on function public.report_person(text, text, text)  from public, anon;
revoke all on function public.delete_account(boolean)          from public, anon;

grant execute on function public.block_person(text)              to authenticated;
grant execute on function public.unblock_person(text)            to authenticated;
grant execute on function public.blocked_people()                to authenticated;
grant execute on function public.report_haunt(uuid, text, text)  to authenticated;
grant execute on function public.report_person(text, text, text) to authenticated;
grant execute on function public.delete_account(boolean)         to authenticated;
