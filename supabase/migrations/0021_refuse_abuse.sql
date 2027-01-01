-- Words nobody may leave for somebody else.
--
-- The app stores want abusive text stopped before it is posted, not only reported
-- afterwards. This is a short list of slurs, threats and sexual abuse. Ordinary
-- swearing is left alone: these are notes between friends. It reads text only, so
-- photos still depend on reports.
--
-- It runs on the tables rather than in the app, so every way in is covered.
-- Add a word, in small letters without punctuation:
--   insert into public.refused_words (word) values ('…');

create table public.refused_words (
  word      text primary key check (word = lower(btrim(word)) and word <> ''),
  -- Korean joins endings onto a word, so there it is looked for anywhere.
  anywhere  boolean not null default false
);
alter table public.refused_words enable row level security;
revoke all on public.refused_words from public, anon, authenticated;

insert into public.refused_words (word) values
  ('nigger'), ('nigga'), ('faggot'), ('tranny'), ('kike'), ('spic'), ('wetback'),
  ('gook'), ('paki'), ('raghead'), ('towelhead'), ('retard'),
  ('cunt'), ('whore'), ('slut'),
  ('kill yourself'), ('kill urself'), ('kys'), ('go die'), ('hang yourself'),
  ('i will kill you'), ('ill kill you'), ('im going to kill you'), ('gonna kill you'),
  ('rape you'), ('rape her'), ('rape him'), ('get raped'),
  ('child porn'), ('kiddie porn'), ('send nudes'),
  ('papatayin kita'), ('magpakamatay ka'), ('pokpok'), ('kantot'), ('gagahasain kita');
insert into public.refused_words (word, anywhere) values
  ('씨발', true), ('시발년', true), ('병신', true), ('개새끼', true), ('창녀', true),
  ('죽여버', true), ('죽어버려', true), ('자살해라', true), ('강간', true);

/* Evens out the usual disguises: capitals, n1gg3r, dots between words, loooong letters. */
create or replace function public.has_refused_words(p_text text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with said as (
    select regexp_replace(
             regexp_replace(
               translate(replace(replace(lower(coalesce(p_text, '')), '''', ''), '’', ''), '013457@$', 'oieastas'),
               '[[:space:][:punct:]]+', ' ', 'g'),
             '(.)\1{2,}', '\1\1', 'g') as words
  )
  select exists (
    select 1 from public.refused_words r, said
     where case when r.anywhere then position(r.word in said.words) > 0
                else said.words ~ ('\m' || r.word || '(s|z)?\M') end
  );
$$;
-- Nobody gets to ask it directly, which would be a way to read the list.
revoke all on function public.has_refused_words(text) from public, anon, authenticated;

/* Checks the columns it is given, and on a change only the ones that changed. */
create or replace function public.refuse_abuse()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_column text;
  v_new    text;
  v_old    text;
begin
  foreach v_column in array tg_argv loop
    execute format('select ($1).%I::text', v_column) into v_new using new;
    if tg_op = 'UPDATE' then
      execute format('select ($1).%I::text', v_column) into v_old using old;
      continue when v_new is not distinct from v_old;
    end if;
    if public.has_refused_words(v_new) then
      raise exception 'some of those words aren’t welcome here. try saying it another way' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.refuse_abuse() from public, anon, authenticated;

create trigger refuse_abuse before insert or update on public.haunts
  for each row execute function public.refuse_abuse('name', 'story', 'arrival_note');
create trigger refuse_abuse before insert or update on public.passes
  for each row execute function public.refuse_abuse('note');
create trigger refuse_abuse before insert or update on public.invites
  for each row execute function public.refuse_abuse('note');
create trigger refuse_abuse before insert or update on public.profiles
  for each row execute function public.refuse_abuse('handle');
