-- Haunt: telling a phone that something happened.
--
-- Two moments reach a locked phone: a row in `notifications`, which is already
-- exactly the news the app shows, and someone asking to be friends or saying yes.
-- The message goes through Expo's push service, which hands it to Apple or Google.
--
-- Nearby alerts are not here. The phone works those out by itself, so nobody's
-- position has to leave it.
--
-- Safe to run before push is set up: with no tokens saved, nothing is ever sent.

create extension if not exists pg_net with schema extensions;

create table public.push_tokens (
  -- One per phone. It follows whoever is signed in there now.
  token       text primary key check (token ~ '^Expo(nent)?PushToken\[[^\]]{1,200}\]$'),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  -- Saved again on every launch, so a phone that is gone stops being tried.
  seen_at     timestamptz not null default now()
);
create index push_tokens_profile_idx on public.push_tokens (profile_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from public, anon, authenticated;

create or replace function public.save_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  insert into public.push_tokens (token, profile_id)
  values (p_token, auth.uid())
  on conflict (token) do update set profile_id = excluded.profile_id, seen_at = now();
end;
$$;

create or replace function public.forget_push_token(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_tokens where token = p_token and profile_id = auth.uid();
$$;

/*
 * Queues a message to every phone somebody uses. The request is sent after the
 * transaction, so a slow push service can't hold up a visit, and a failure here
 * is a warning: news still shows in the app, and must never undo what caused it.
 */
create or replace function public.push_to(p_profile uuid, p_body text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_messages jsonb;
begin
  select jsonb_agg(jsonb_build_object(
           'to', token, 'body', p_body, 'data', p_data,
           'sound', 'default', 'channelId', 'news'))
    into v_messages
    from public.push_tokens
   where profile_id = p_profile
     and seen_at > now() - interval '90 days';
  if v_messages is not null then
    perform net.http_post(
      url     := 'https://exp.host/--/api/v2/push/send',
      body    := v_messages,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
exception when others then
  raise warning 'push not sent: %', sqlerrm;
end;
$$;
revoke all on function public.push_to(uuid, text, jsonb) from public, anon, authenticated;

create or replace function public.push_news()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.push_to(new.recipient_id, new.body,
                         jsonb_build_object('kind', new.kind, 'hauntId', new.haunt_id));
  return new;
end;
$$;
revoke all on function public.push_news() from public, anon, authenticated;

create trigger push_news
after insert on public.notifications
for each row execute function public.push_news();

create or replace function public.push_friendship()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;
  if new.status = 'pending' then
    perform public.push_to(
      new.addressee_id,
      '@' || (select handle from public.profiles where id = new.requester_id)
        || ' wants to know your places',
      '{"kind": "friend"}'::jsonb);
  elsif new.status = 'accepted' then
    perform public.push_to(
      new.requester_id,
      '@' || (select handle from public.profiles where id = new.addressee_id)
        || ' said yes. you know each other now',
      '{"kind": "friend"}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function public.push_friendship() from public, anon, authenticated;

create trigger push_friendship
after insert or update on public.friendships
for each row execute function public.push_friendship();

revoke all on function public.save_push_token(text)   from public, anon;
revoke all on function public.forget_push_token(text) from public, anon;
grant execute on function public.save_push_token(text)   to authenticated;
grant execute on function public.forget_push_token(text) to authenticated;
