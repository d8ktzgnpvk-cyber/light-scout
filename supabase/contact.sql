-- Contact form (Account page → Contact us).
-- Each message is saved here and emailed through Resend by the database itself (pg_net).
-- Run this once in Supabase → SQL Editor. Then add the two secrets described in SETUP.md
-- ("Contact form"): the Resend API key and the address messages go to. Neither is kept in this repo.

create extension if not exists pg_net;

create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 120),
  email text not null check (char_length(email) <= 200 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  topic text not null default '' check (char_length(topic) <= 40),
  message text not null check (char_length(message) between 1 and 5000),
  send_request bigint
);

alter table public.contact_messages enable row level security;

-- Signed-in users can send; nobody can read messages back through the app (read them in the dashboard).
drop policy if exists "send contact messages" on public.contact_messages;
create policy "send contact messages" on public.contact_messages
  for insert to authenticated with check (user_id = auth.uid());
-- Newer projects don't grant table access to signed-in users by default; sending needs insert only.
grant insert on public.contact_messages to authenticated;

create or replace function public.contact_send() returns trigger
language plpgsql security definer set search_path = public, extensions
as $$
declare
  k text;
  dest text;
  rid bigint;
begin
  -- A few messages an hour per account is plenty; stops a stuck button or abuse.
  if (select count(*) from public.contact_messages
      where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many messages. Please try again later.';
  end if;

  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into dest from vault.decrypted_secrets where name = 'contact_to';
  if k is null or dest is null then
    return new; -- saved, not emailed, until the secrets are added
  end if;

  select net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'Light Scout <contact@mail.ericjhaase.com>',
      'to', jsonb_build_array(dest),
      'reply_to', new.email,
      'subject', 'Light Scout: ' || coalesce(nullif(new.topic, ''), 'Message') || ' from ' || coalesce(nullif(new.name, ''), new.email),
      'text', 'From: ' || coalesce(nullif(new.name, ''), '(no name)') || ' <' || new.email || '>' || E'\n'
              || 'Topic: ' || coalesce(nullif(new.topic, ''), '-') || E'\n'
              || 'Sent: ' || to_char(now() at time zone 'America/Los_Angeles', 'Mon DD, YYYY HH12:MI AM') || ' (LA)' || E'\n\n'
              || new.message || E'\n\n— Reply to this email to answer them.'
    )
  ) into rid;
  new.send_request := rid;
  return new;
end;
$$;

drop trigger if exists contact_send on public.contact_messages;
create trigger contact_send before insert on public.contact_messages
  for each row execute function public.contact_send();
