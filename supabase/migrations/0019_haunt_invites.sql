/*
 * Handing a place to someone who isn't on Haunt yet.
 *
 * A pass needs a friend to go to. An invite is a pass with nobody on the other
 * end: a link, which becomes a pass for whoever opens it first once they have an
 * account. It gives them that one place and nothing else. They ask the sender to
 * be friends, and the sender decides, so a link that ends up with the wrong
 * person never shows them everything somebody has left.
 */

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  -- Only a fingerprint: reading this table doesn't let anyone use an invite.
  code_hash   bytea not null unique,
  haunt_id    uuid not null references public.haunts (id) on delete cascade,
  from_id     uuid not null references public.profiles (id) on delete cascade,
  note        text not null check (char_length(note) between 1 and 180),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days',
  -- Apart from who, so an invite stays used if that person deletes their account.
  claimed_at  timestamptz,
  claimed_by  uuid references public.profiles (id) on delete set null
);
create index invites_from_idx on public.invites (from_id, created_at desc);

alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;

/* Makes an invite and returns its code, which is never readable again. */
create or replace function public.make_invite(p_haunt uuid, p_note text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_note  text := btrim(coalesce(p_note, ''));
  v_code  text := replace(gen_random_uuid()::text, '-', '');
begin
  if v_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if v_note = '' then
    raise exception 'a pass always carries a note' using errcode = '23514';
  end if;
  if not exists (
    select 1
      from public.visits v
      join public.haunts h on h.id = v.haunt_id
     where v.haunt_id = p_haunt and v.visitor_id = v_actor and v.logged_at is not null
       and not h.retired
       and public.can_see_haunt(h.id, v_actor)
  ) then
    raise exception 'you can pass a haunt once you have been' using errcode = '42501';
  end if;
  if (select count(*) from public.invites
       where from_id = v_actor and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'that’s enough invites for today' using errcode = 'P0001';
  end if;

  insert into public.invites (code_hash, haunt_id, from_id, note)
  values (sha256(convert_to(v_code, 'UTF8')), p_haunt, v_actor, v_note);
  return v_code;
end;
$$;

/*
 * What an invite says, to anyone holding its link and before they have an
 * account: who sent it, the place's name and the note. Never where it is.
 * No rows means there is nothing to open, without saying why.
 */
create or replace function public.read_invite(p_code text)
returns table (from_handle text, haunt_name text, note text, used boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when u.used then null else '@' || p.handle end,
    case when u.used then null else h.name end,
    case when u.used then null else i.note end,
    u.used
  from public.invites i
  join public.haunts h on h.id = i.haunt_id
  join public.profiles p on p.id = i.from_id
  cross join lateral (
    select i.claimed_at is not null and i.claimed_by is distinct from auth.uid() as used
  ) u
  where i.code_hash = sha256(convert_to(lower(p_code), 'UTF8'))
    and (i.claimed_at is not null or i.expires_at > now())
    and not h.retired
    and (h.expires_on is null or h.expires_on >= current_date)
    and not public.blocked_between(i.from_id, auth.uid());
$$;

/*
 * Turns an invite into a pass for the caller, and returns the place.
 * Opening it twice is fine for the same person: the first answer may be lost.
 */
create or replace function public.accept_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor  uuid := auth.uid();
  v_invite public.invites%rowtype;
begin
  if v_actor is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not coalesce((select onboarded from public.profiles where id = v_actor), false) then
    raise exception 'choose a name first' using errcode = '42501';
  end if;

  -- Held, so two people opening it together can't both have it.
  select * into v_invite
    from public.invites
   where code_hash = sha256(convert_to(lower(p_code), 'UTF8'))
     for update;

  if not found
     or public.blocked_between(v_invite.from_id, v_actor)
     or (v_invite.claimed_at is null and v_invite.expires_at <= now()) then
    raise exception 'that invite isn’t open any more' using errcode = 'P0002';
  end if;
  if v_invite.from_id = v_actor then
    raise exception 'that’s your own invite. it’s for someone else' using errcode = '23514';
  end if;
  if v_invite.claimed_at is not null then
    if v_invite.claimed_by is distinct from v_actor then
      raise exception 'someone else has already opened that invite' using errcode = '42501';
    end if;
    return v_invite.haunt_id;
  end if;

  update public.invites set claimed_at = now(), claimed_by = v_actor where id = v_invite.id;
  insert into public.passes (haunt_id, from_id, to_id, note)
  values (v_invite.haunt_id, v_invite.from_id, v_actor, v_invite.note)
  on conflict (haunt_id, from_id, to_id)
  do update set note = excluded.note, created_at = now();
  -- Asked, never assumed. Nothing changes between people who have already met.
  insert into public.friendships (requester_id, addressee_id)
  values (v_actor, v_invite.from_id)
  on conflict do nothing;

  -- Whoever found it may have blocked them, or it may have gone. Then none of
  -- this happened.
  if not exists (
    select 1 from public.haunts h
     where h.id = v_invite.haunt_id and not h.retired
       and (h.expires_on is null or h.expires_on >= current_date)
       and public.can_see_haunt(h.id, v_actor)
  ) then
    raise exception 'that invite isn’t open any more' using errcode = 'P0002';
  end if;
  return v_invite.haunt_id;
end;
$$;

revoke all on function public.make_invite(uuid, text) from public, anon;
revoke all on function public.read_invite(text)       from public;
revoke all on function public.accept_invite(text)     from public, anon;
grant execute on function public.make_invite(uuid, text) to authenticated;
grant execute on function public.read_invite(text)       to anon, authenticated;
grant execute on function public.accept_invite(text)     to authenticated;
